import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { QueryResult, QueryResultRow } from 'pg';
import { DatabaseExecutor, DatabaseService } from '../src/database/database.service';
import { InvalidCatalogSearch } from '../src/catalog/shared/search-options';
import { K030419Repository } from '../src/accounting/k030419/k030419.repository';

class RecordingDatabase extends DatabaseService {
  readonly calls: { sql: string; values: unknown[] }[] = [];

  override async query<T extends QueryResultRow>(sql: string, values: unknown[]): Promise<QueryResult<T>> {
    this.calls.push({ sql, values });
    const rows = sql.includes('COUNT(*)') ? [{ total: '1' }] : [{ tk: '100', warning: '1' }];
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
  referenced = false;
  deleteRowCount = 1;
  missingReferenceMetadata = false;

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
      if (!this.missingReferenceMetadata) {
        rows = [{ doi_ma: 'tk', table_name: 'dmtkchk', xoa_table: 'cdhd;cdtk' }];
        rowCount = 1;
      }
    } else if (sql.includes('FROM pg_catalog.pg_class')) {
      rows = [{ table_name: 'cdhd', column_name: 'tk' }];
      rowCount = 1;
    } else if (sql.startsWith('SELECT (EXISTS')) {
      rows = [{ found: this.referenced }];
      rowCount = 1;
    } else if (sql.startsWith('INSERT INTO dbo.dmtkchk')) {
      rowCount = this.insertRowCount;
      if (rowCount) rows = [{ tk: values[0] }];
    } else if (sql.includes('WHERE tk = $1::citext AND tk <>')) {
      if (this.duplicate) { rows = [{}]; rowCount = 1; }
    } else if (sql.includes('FROM dbo.dmtkchk WHERE tk = $1::citext LIMIT 1')) {
      rows = [{}]; rowCount = 1;
    } else if (sql.startsWith('UPDATE dbo.dmtkchk')) {
      rows = [{ tk: values[0] }]; rowCount = 1;
    } else if (sql.startsWith('SELECT 1 FROM dbo.dmtkchk')) {
      rows = [{}]; rowCount = 1;
    } else if (sql.startsWith('DELETE FROM dbo.dmtkchk')) {
      rowCount = this.deleteRowCount;
      if (rowCount) rows = [{ tk: values[0] }];
    } else if (sql.startsWith('SELECT 1 FROM dbo.sysvar')) {
      rows = [];
    } else if (sql.startsWith('SELECT 1 FROM dbo.userlog2')) {
      rows = [];
    }
    return { command: sql.startsWith('INSERT') ? 'INSERT' : 'SELECT', rowCount, oid: 0, fields: [], rows } as unknown as QueryResult<T>;
  }
}

test('K030419 repository binds search and rejects unapproved view identifiers', async () => {
  const database = new RecordingDatabase();
  const repository = new K030419Repository(database);
  try {
    assert.deepEqual(
      await repository.search({ search: '%', select: 'tk,warning', sort: 'tk DESC', limit: 5, skip: 2 }),
      { rows: [{ tk: '100', warning: '1' }], total: 1 },
    );
    assert.match(database.calls[0].sql, /tk LIKE \$1::citext/);
    assert.deepEqual(database.calls[0].values, ['%\\%%', 5, 2]);
    assert.deepEqual(database.calls[1].values, ['%\\%%']);
    await repository.search({});
    assert.match(database.calls[2].sql, /ORDER BY tk ASC LIMIT \$1 OFFSET \$2/);
    await assert.rejects(repository.search({ sort: 'tk; DROP TABLE dmtkchk' }), InvalidCatalogSearch);
    assert.equal(database.calls.length, 4);
  } finally {
    await database.onApplicationShutdown();
  }
});

test('K030419 add and update audit in the same transaction', async () => {
  const database = new WriteDatabase();
  const repository = new K030419Repository(database);
  const actor = { user_id: 7, user_name: 'authenticated' };
  try {
    assert.equal(await repository.create('100', { chktype: '1', warning: '2', ma_nt: 'VND' }, actor), 'success');
    const insert = database.calls.find(call => call.sql.startsWith('INSERT INTO dbo.dmtkchk'));
    assert.ok(insert);
    assert.match(insert.sql, /date, user_id, date0, user_id0, user_name, user_name0/);
    assert.deepEqual(insert.values, ['100', '1', '2', 0, 'VND', 7, 'authenticated']);
    assert.equal(database.calls.some(call => call.sql.startsWith('INSERT INTO dbo.userlog2') && call.values[2] === 'add'), true);

    assert.equal(await repository.update('100', '101', { tien_min: 12.5 }, actor), 'success');
    const update = database.calls.find(call => call.sql.startsWith('UPDATE dbo.dmtkchk'));
    assert.ok(update);
    assert.match(update.sql, /tk = \$1, tien_min = \$2, date = localtimestamp, user_id = \$3, user_name = \$4/);
    assert.deepEqual(update.values, ['101', 12.5, 7, 'authenticated', '100']);
    assert.equal(database.calls.some(call => call.sql.startsWith('INSERT INTO dbo.userlog2') && call.values[2] === 'edit'), true);
    assert.equal(database.commits, 2);

    database.failAudit = true;
    await assert.rejects(repository.update('100', '102', {}, actor), /audit failure/);
    assert.equal(database.rollbacks, 1);
    database.failAudit = false;

    assert.equal(await repository.delete('100', actor), 'success');
    assert.equal(database.calls.some(call => call.sql.startsWith('INSERT INTO dbo.userlog2') && call.values[2] === 'delete'), true);

    database.referenced = true;
    const deletesBeforeReferenceBlock = database.calls.filter(call => call.sql.startsWith('DELETE FROM dbo.dmtkchk')).length;
    assert.equal(await repository.delete('100', actor), 'used');
    assert.equal(database.calls.filter(call => call.sql.startsWith('DELETE FROM dbo.dmtkchk')).length, deletesBeforeReferenceBlock);

    database.referenced = false;
    database.deleteRowCount = 0;
    assert.equal(await repository.delete('100', actor), 'missing');

    database.missingReferenceMetadata = true;
    await assert.rejects(repository.delete('100', actor), /K030419 delete-reference metadata is incomplete/);
  } finally {
    await database.onApplicationShutdown();
  }
});
