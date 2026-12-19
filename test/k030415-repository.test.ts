import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { QueryResult, QueryResultRow } from 'pg';
import { DatabaseExecutor, DatabaseService } from '../src/database/database.service';
import { InvalidCatalogSearch } from '../src/catalog/shared/search-options';
import { K030415Repository } from '../src/accounting/k030415/k030415.repository';

class RecordingDatabase extends DatabaseService {
  readonly calls: { sql: string; values: unknown[] }[] = [];

  override async query<T extends QueryResultRow>(sql: string, values: unknown[]): Promise<QueryResult<T>> {
    this.calls.push({ sql, values });
    const rows = sql.includes('COUNT(*)') ? [{ total: '1' }] : [{ tk: '001', ten_nh: 'Bank 100%' }];
    return { command: 'SELECT', rowCount: rows.length, oid: 0, fields: [], rows } as unknown as QueryResult<T>;
  }
}

class WriteDatabase extends DatabaseService {
  readonly calls: { sql: string; values: unknown[] }[] = [];
  commits = 0;
  rollbacks = 0;
  failAudit = false;
  insertRowCount = 1;
  duplicate = false;
  referencesCode = false;
  deleteRowCount = 1;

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
    if (this.failAudit && sql.startsWith('INSERT INTO dbo.userlog2')) throw new Error('audit failure');
    let rows: QueryResultRow[] = [];
    let rowCount = 0;
    if (sql.includes('FROM dbo.dmdm WHERE ma_dm')) {
      rows = [{ doi_ma: 'tk', table_name: 'dmtknh', xoa_table: 'cdtk;cdhd' }];
      rowCount = 1;
    } else if (sql.includes('FROM pg_catalog.pg_class')) {
      const excluded = values[1] as string[];
      if (!excluded.includes('cdtk')) rows = [{ table_name: 'cdtk', column_name: 'tk' }];
      rowCount = rows.length;
    } else if (sql.includes('FROM dbo."cdtk"')) {
      rows = [{ found: this.referencesCode }];
      rowCount = 1;
    } else if (sql.startsWith('DELETE FROM dbo.dmtknh')) {
      rowCount = this.deleteRowCount;
      if (rowCount) rows = [{ tk: String(values[0]) }];
    } else if (sql.startsWith('INSERT INTO dbo.dmtknh')) {
      rowCount = this.insertRowCount;
      if (rowCount) rows = [{ tk: String(values[0]) }];
    } else if (sql.includes('FROM dbo.dmtknh WHERE tk = $1::citext AND tk <>')) {
      if (this.duplicate) { rows = [{}]; rowCount = 1; }
    } else if (sql.includes('FROM dbo.dmtknh WHERE tk = $1::citext LIMIT 1')) {
      rows = [{}]; rowCount = 1;
    } else if (sql.startsWith('UPDATE dbo.dmtknh')) {
      rows = [{ tk: String(values[0]) }]; rowCount = 1;
    } else if (sql.startsWith('SELECT COUNT(*)')) {
      rows = [{ total: '1' }]; rowCount = 1;
    }
    return { command: sql.startsWith('INSERT') ? 'INSERT' : 'SELECT', rowCount, oid: 0, fields: [], rows } as unknown as QueryResult<T>;
  }
}

test('K030415 repository binds escaped search values and uses validated defaults', async () => {
  const database = new RecordingDatabase();
  const repository = new K030415Repository(database);
  try {
    const result = await repository.search({ search: '%', select: 'tk,ten_nh', sort: 'tk ASC', limit: 20, skip: 5 });
    assert.deepEqual(result, { rows: [{ tk: '001', ten_nh: 'Bank 100%' }], total: 1 });
    assert.match(database.calls[0].sql, /tk LIKE \$1::citext OR ten_nh LIKE \$1::citext/);
    assert.deepEqual(database.calls[0].values, ['%\\%%', 20, 5]);
    assert.deepEqual(database.calls[1].values, ['%\\%%']);

    await repository.search({});
    assert.match(database.calls[2].sql, /ORDER BY tk ASC, ten_nh ASC LIMIT \$1 OFFSET \$2/);
    assert.deepEqual(database.calls[2].values, [10, 0]);
    assert.deepEqual(database.calls[3].values, []);

    await assert.rejects(repository.search({ sort: 'tk; DROP TABLE dmtknh' }), InvalidCatalogSearch);
    assert.equal(database.calls.length, 4);
  } finally {
    await database.onApplicationShutdown();
  }
});

test('K030415 add/update/delete parameterize fields and run audit within the transaction', async () => {
  const database = new WriteDatabase();
  const repository = new K030415Repository(database);
  const actor = { user_id: 7, user_name: 'authenticated' };
  try {
    assert.equal(await repository.create('001', { tk_nh: 'BNK', ten_nh: 'Bank' }, actor), 'success');
    const insert = database.calls.find(call => call.sql.startsWith('INSERT INTO dbo.dmtknh'));
    assert.ok(insert);
    assert.match(insert.sql, /status, date, user_id, date0, user_id0/);
    assert.match(insert.sql, /'1', localtimestamp/);
    assert.deepEqual(insert.values.slice(0, 3), ['001', 'BNK', '']);
    assert.deepEqual(insert.values.slice(-2), [7, 'authenticated']);
    assert.equal(database.calls.some(call => call.sql.startsWith('INSERT INTO dbo.userlog2') && call.values[2] === 'add'), true);

    assert.equal(await repository.update('001', '002', { ten_nh: 'Updated', ghi_chu: null }, actor), 'success');
    const update = database.calls.find(call => call.sql.startsWith('UPDATE dbo.dmtknh'));
    assert.ok(update);
    assert.match(update.sql, /ghi_chu = \$2, ten_nh = \$3/);
    assert.deepEqual(update.values, ['002', null, 'Updated', 7, 'authenticated', '001']);
    assert.equal(database.calls.some(call => call.sql.startsWith('INSERT INTO dbo.userlog2') && call.values[2] === 'edit'), true);
    assert.equal(database.commits, 2);

    database.duplicate = true;
    assert.equal(await repository.update('001', '003', {}, actor), 'exists');
    assert.equal(database.calls.some(call => call.sql.startsWith('UPDATE dbo.dmtknh') && call.values[0] === '003'), false);

    database.duplicate = false;
    database.failAudit = true;
    await assert.rejects(repository.update('001', '004', {}, actor), /audit failure/);
    assert.equal(database.rollbacks, 1);
    assert.equal(database.commits, 3);

    database.failAudit = false;
    database.referencesCode = true;
    assert.equal(await repository.delete('001', actor), 'used');
    assert.equal(database.calls.some(call => call.sql.startsWith('DELETE FROM dbo.dmtknh')), false);

    database.referencesCode = false;
    assert.equal(await repository.delete('001', actor), 'success');
    const deletion = database.calls.find(call => call.sql.startsWith('DELETE FROM dbo.dmtknh'));
    assert.ok(deletion);
    assert.deepEqual(deletion.values, ['001']);
    assert.equal(database.calls.some(call => call.sql.startsWith('INSERT INTO dbo.userlog2') && call.values[2] === 'delete'), true);

    database.deleteRowCount = 0;
    assert.equal(await repository.delete('missing', actor), 'missing');

    database.deleteRowCount = 1;
    database.failAudit = true;
    const rollbacksBeforeDeleteAudit = database.rollbacks;
    await assert.rejects(repository.delete('001', actor), /audit failure/);
    assert.equal(database.rollbacks, rollbacksBeforeDeleteAudit + 1);
  } finally {
    await database.onApplicationShutdown();
  }
});
