import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { QueryResult, QueryResultRow } from 'pg';
import { DatabaseExecutor, DatabaseService } from '../src/database/database.service';
import { InvalidCatalogSearch } from '../src/catalog/shared/search-options';
import { K030120Repository } from '../src/accounting/k030120/k030120.repository';

class RecordingDatabase extends DatabaseService {
  readonly calls: { sql: string; values: unknown[] }[] = [];

  override async query<T extends QueryResultRow>(sql: string, values: unknown[]): Promise<QueryResult<T>> {
    this.calls.push({ sql, values });
    const rows = sql.includes('COUNT(*)') ? [{ total: '1' }] : [{ stt_rec: 12, tk: '100%' }];
    return { command: 'SELECT', rowCount: rows.length, oid: 0, fields: [], rows } as unknown as QueryResult<T>;
  }
}

class WriteDatabase extends DatabaseService {
  readonly calls: { sql: string; values: unknown[] }[] = [];
  commits = 0;
  rollbacks = 0;
  failAudit = false;
  duplicate = false;
  insertRowCount = 1;
  updateRowCount = 1;
  deleteRowCount = 1;
  deleteExists = true;
  hasPeriod = true;

  override async transaction<T>(work: (executor: DatabaseExecutor) => Promise<T>): Promise<T> {
    const executor: DatabaseExecutor = {
      query: <R extends QueryResultRow>(sql: string, values: unknown[]) => this.query<R>(sql, values),
    };
    try {
      const result = await work(executor);
      this.commits++;
      return result;
    } catch (cause) {
      this.rollbacks++;
      throw cause;
    }
  }

  override async query<T extends QueryResultRow>(sql: string, values: unknown[]): Promise<QueryResult<T>> {
    this.calls.push({ sql, values });
    let rows: QueryResultRow[] = [];
    let rowCount = 0;
    if (this.failAudit && sql.startsWith('INSERT INTO dbo.userlog2')) throw new Error('audit failure');
    if (sql.includes('extract(year FROM ngay_ky1)')) {
      rows = this.hasPeriod ? [{ year: 2026 }] : [];
      rowCount = rows.length;
    } else if (sql.includes('SELECT ma_dvcs, ma_ku, tk FROM dbo.cdku')) {
      rows = [{ ma_dvcs: 'DV', ma_ku: 'KU', tk: 'TK' }];
      rowCount = 1;
    } else if (sql.includes('pg_advisory_xact_lock')) {
      rowCount = 1;
    } else if (sql.startsWith('SELECT 1 FROM dbo.cdku WHERE stt_rec')) {
      rows = this.deleteExists ? [{}] : [];
      rowCount = rows.length;
    } else if (sql.includes('SELECT 1 FROM dbo.cdku')) {
      rows = this.duplicate ? [{}] : [];
      rowCount = rows.length;
    } else if (sql.startsWith('INSERT INTO dbo.cdku')) {
      rowCount = this.insertRowCount;
      if (rowCount) rows = [{ stt_rec: 12 }];
    } else if (sql.startsWith('UPDATE dbo.cdku')) {
      rowCount = this.updateRowCount;
      if (rowCount) rows = [{ stt_rec: values[0] }];
    } else if (sql.startsWith('DELETE FROM dbo.cdku')) {
      rowCount = this.deleteRowCount;
      if (rowCount) rows = [{ stt_rec: values[0] }];
    }
    return {
      command: sql.startsWith('INSERT') ? 'INSERT' : 'SELECT',
      rowCount, oid: 0, fields: [], rows,
    } as unknown as QueryResult<T>;
  }
}

test('K030120 search binds filters and search text and allowlists selected/sorted columns', async () => {
  const database = new RecordingDatabase();
  const repository = new K030120Repository(database);
  try {
    assert.deepEqual(await repository.search({
      search: '%', ma_dvcs: 'DV%', nam: 2026, select: 'stt_rec,tk', sort: 'tk DESC', limit: 20, skip: 5,
    }), { rows: [{ stt_rec: 12, tk: '100%' }], total: 1 });
    assert.match(database.calls[0].sql, /FROM dbo\.v_cdku WHERE/);
    assert.match(database.calls[0].sql, /tk LIKE \$1::citext OR ma_ku LIKE \$1::citext/);
    assert.match(database.calls[0].sql, /ma_dvcs LIKE \$2::citext AND nam = \$3/);
    assert.match(database.calls[0].sql, /ORDER BY tk DESC LIMIT \$4 OFFSET \$5/);
    assert.deepEqual(database.calls[0].values, ['%\\%%', 'DV%', 2026, 20, 5]);
    assert.deepEqual(database.calls[1].values, ['%\\%%', 'DV%', 2026]);

    await repository.search({});
    assert.match(database.calls[2].sql, /SELECT \* FROM dbo\.v_cdku WHERE 1=1\s+ORDER BY ma_dvcs ASC, tk ASC, ma_ku ASC/);
    assert.deepEqual(database.calls[2].values, [10, 0]);
    await assert.rejects(repository.search({ sort: 'tk; DROP TABLE cdku' }), InvalidCatalogSearch);
    await assert.rejects(repository.search({ select: 'tk,secret_column' }), InvalidCatalogSearch);
    assert.equal(database.calls.length, 4);
  } finally {
    await database.onApplicationShutdown();
  }
});

test('K030120 add/update/delete bind writes and audit atomically without inventing a reference rule', async () => {
  const database = new WriteDatabase();
  const repository = new K030120Repository(database);
  const actor = { user_id: 7, user_name: 'authenticated' };
  try {
    assert.equal(await repository.add({
      tk: 'TK', ma_ku: 'KU', ma_dvcs: 'DV', du_co00: 12, du_co_nt00: 4,
    }, actor), 'success');
    const insert = database.calls.find(call => call.sql.startsWith('INSERT INTO dbo.cdku'));
    assert.ok(insert);
    assert.match(insert.sql, /nextval\(pg_get_serial_sequence\('dbo\.cdku', 'stt_rec'\)::regclass\)/);
    assert.deepEqual(insert.values, [2026, 'DV', 'TK', 'KU', 12, 4, 7, 'authenticated']);
    assert.ok(database.calls.some(call => call.sql.startsWith('INSERT INTO dbo.userlog2') && call.values[2] === 'add'));

    assert.equal(await repository.update(12, { du_co00: null }, actor), 'success');
    const update = database.calls.find(call => call.sql.startsWith('UPDATE dbo.cdku'));
    assert.ok(update);
    assert.match(update.sql, /nam = \$2, date = localtimestamp, user_id = \$3, user_name = \$4, du_co00 = \$5/);
    assert.deepEqual(update.values, [12, 2026, 7, 'authenticated', null]);
    assert.ok(database.calls.some(call => call.sql.startsWith('INSERT INTO dbo.userlog2') && call.values[2] === 'edit'));
    assert.equal(database.commits, 2);

    database.duplicate = true;
    assert.equal(await repository.add({ tk: 'TK', ma_ku: 'KU', ma_dvcs: 'DV' }, actor), 'duplicate');
    assert.equal(database.calls.filter(call => call.sql.startsWith('INSERT INTO dbo.cdku')).length, 1);
    database.duplicate = false;
    database.hasPeriod = false;
    assert.equal(await repository.add({}, actor), 'period-missing');
    database.hasPeriod = true;

    database.failAudit = true;
    const rollbackCount = database.rollbacks;
    await assert.rejects(repository.update(12, {}, actor), /audit failure/);
    assert.equal(database.rollbacks, rollbackCount + 1);
    database.failAudit = false;

    const callsBeforeDelete = database.calls.length;
    assert.equal(await repository.delete(12, actor), 'success');
    const deleteQueries = database.calls.slice(callsBeforeDelete);
    assert.deepEqual(deleteQueries.filter(call => call.sql.startsWith('DELETE FROM dbo.cdku')).map(call => call.values), [[12]]);
    assert.equal(deleteQueries.some(call => /reference|foreign|checkdelete/i.test(call.sql)), false);
    assert.ok(deleteQueries.some(call => call.sql.startsWith('INSERT INTO dbo.userlog2') && call.values[2] === 'delete'));
    database.deleteExists = false;
    assert.equal(await repository.delete(99, actor), 'missing');
  } finally {
    await database.onApplicationShutdown();
  }
});
