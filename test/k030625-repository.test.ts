import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { ServiceUnavailableException } from '@nestjs/common';
import { QueryResult, QueryResultRow } from 'pg';
import { DatabaseExecutor, DatabaseService } from '../src/database/database.service';
import { InvalidCatalogSearch } from '../src/catalog/shared/search-options';
import { K030625Repository } from '../src/accounting/k030625/k030625.repository';

class RecordingDatabase extends DatabaseService {
  readonly calls: { sql: string; values: unknown[] }[] = [];

  override async query<T extends QueryResultRow>(sql: string, values: unknown[]): Promise<QueryResult<T>> {
    this.calls.push({ sql, values });
    const rows = sql.includes('COUNT(*)')
      ? [{ total: '1' }]
      : [{ stt_rec: 1, ma_nt: 'USD', nam: 2000, ky: 1, ty_gia: '1' }];
    return { command: 'SELECT', rowCount: rows.length, oid: 0, fields: [], rows } as unknown as QueryResult<T>;
  }
}

class WriteDatabase extends DatabaseService {
  readonly calls: { sql: string; values: unknown[] }[] = [];
  commits = 0;
  rollbacks = 0;
  failAudit = false;
  insertError: unknown;
  updateError: unknown;
  insertRowCount = 1;
  sourceExists = true;
  updateRowCount = 1;
  deleteRowCount = 1;

  override async transaction<T>(work: (executor: DatabaseExecutor) => Promise<T>): Promise<T> {
    const executor: DatabaseExecutor = {
      query: async <R extends QueryResultRow>(sql: string, values: unknown[]) => this.query<R>(sql, values),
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
    if (this.failAudit && sql.includes('dbo.userlog2')) throw new Error('audit failure');
    let rows: QueryResultRow[] = [];
    let rowCount = 0;
    if (sql.startsWith('INSERT INTO dbo.dmtgntcl')) {
      if (this.insertError !== undefined) throw this.insertError;
      rowCount = this.insertRowCount;
      if (rowCount) rows = [{ stt_rec: 1 }];
    } else if (sql.includes('FROM dbo.dmtgntcl WHERE stt_rec')) {
      if (this.sourceExists) { rows = [{}]; rowCount = 1; }
    } else if (sql.startsWith('UPDATE dbo.dmtgntcl')) {
      if (this.updateError !== undefined) throw this.updateError;
      rowCount = this.updateRowCount;
      if (rowCount) rows = [{ stt_rec: String(values[values.length - 1]) }];
    } else if (sql.startsWith('DELETE FROM dbo.dmtgntcl')) {
      rowCount = this.deleteRowCount;
      if (rowCount) rows = [{ stt_rec: String(values[0]) }];
    }
    return { command: sql.startsWith('INSERT') ? 'INSERT' : 'SELECT', rowCount, oid: 0, fields: [], rows } as unknown as QueryResult<T>;
  }
}

test('K030625 search binds escaped values and uses nam defaults', async () => {
  const database = new RecordingDatabase();
  const repository = new K030625Repository(database);
  try {
    await repository.get(1);
    assert.match(database.calls[0].sql, /stt_rec = \$1::integer/);
    assert.deepEqual(database.calls[0].values, [1]);
    assert.doesNotMatch(database.calls[0].sql, /::citext/);

    const result = await repository.search({ search: '%', select: 'ma_nt,nam,ky,ty_gia', sort: 'nam DESC', limit: 20, skip: 5 });
    assert.deepEqual(result, {
      rows: [{ stt_rec: 1, ma_nt: 'USD', nam: 2000, ky: 1, ty_gia: '1' }],
      total: 1,
    });
    assert.match(database.calls[1].sql, /nam::text LIKE \$1/);
    assert.deepEqual(database.calls[1].values, ['%\\%%', 20, 5]);
    assert.deepEqual(database.calls[2].values, ['%\\%%']);

    await repository.search({});
    assert.match(database.calls[3].sql, /ORDER BY nam ASC LIMIT \$1 OFFSET \$2/);
    assert.deepEqual(database.calls[3].values, [10, 0]);

    await repository.search({ select: 'ma_nt,ten_nt,ten_nt2', sort: 'ten_nt ASC' });
    assert.match(database.calls[5].sql, /SELECT ma_nt, ten_nt, ten_nt2 FROM dbo\.v_dmtgntcl/);
    assert.match(database.calls[5].sql, /ORDER BY ten_nt ASC/);

    await assert.rejects(repository.search({ sort: 'nam; DROP TABLE dmtgntcl' }), InvalidCatalogSearch);
    await assert.rejects(repository.search({ select: 'stt_rec' }), InvalidCatalogSearch);
    await assert.rejects(repository.search({ select: 'status' }), InvalidCatalogSearch);
  } finally {
    await database.onApplicationShutdown();
  }
});

test('K030625 maps only its named unique constraint violation to duplicate', async () => {
  const database = new WriteDatabase();
  const repository = new K030625Repository(database);
  const actor = { user_id: 7, user_name: 'authenticated' };
  const constraintError = new ServiceUnavailableException('Database unavailable', {
    cause: { code: '23505', constraint: 'uq_dmtgntcl_ma_nt_nam_ky' },
  });
  try {
    database.insertError = constraintError;
    assert.equal(await repository.create({ ma_nt: 'USD', nam: 2026, ky: 1 }, actor), 'duplicate');
    assert.equal(database.rollbacks, 1);
    assert.equal(database.calls.some(call => call.sql.includes('dbo.userlog2')), false);

    database.insertError = undefined;
    database.updateError = constraintError;
    assert.equal(await repository.update(1, { ma_nt: 'USD', nam: 2026, ky: 1 }, actor), 'duplicate');
    assert.equal(database.rollbacks, 2);
    assert.equal(database.calls.some(call => call.sql.includes('dbo.userlog2')), false);

    database.updateError = new ServiceUnavailableException('Database unavailable', {
      cause: { code: '23505', constraint: 'some_other_unique_constraint' },
    });
    await assert.rejects(repository.update(1, { ma_nt: 'USD' }, actor), ServiceUnavailableException);
  } finally {
    await database.onApplicationShutdown();
  }
});

test('K030625 writes are parameterized and audit is transactional', async () => {
  const database = new WriteDatabase();
  const repository = new K030625Repository(database);
  const actor = { user_id: 7, user_name: 'authenticated' };
  try {
    assert.equal(await repository.create({ ma_nt: 'USD' }, actor), 'success');
    const insert = database.calls.find(call => call.sql.startsWith('INSERT INTO dbo.dmtgntcl'));
    assert.ok(insert);
    assert.match(insert.sql, /stt_rec, ma_nt, nam, ky, ty_gia/);
    assert.match(insert.sql, /nextval\(pg_get_serial_sequence\('dbo\.dmtgntcl', 'stt_rec'\)::regclass\)/);
    assert.deepEqual(insert.values, ['USD', 2000, 1, '1', 7, 'authenticated']);
    assert.equal(database.calls.some(call => call.sql.startsWith('INSERT INTO dbo.userlog2') && call.values[2] === 'add'), true);

    assert.equal(await repository.update(1, { ma_nt: 'EUR', nam: 2026, ky: 6, ty_gia: '25.5' }, actor), 'success');
    const update = database.calls.find(call => call.sql.startsWith('UPDATE dbo.dmtgntcl'));
    assert.ok(update);
    assert.match(update.sql, /ma_nt = \$1, nam = \$2, ky = \$3, ty_gia = \$4/);
    assert.deepEqual(update.values, ['EUR', 2026, 6, '25.5', 7, 'authenticated', 1]);
    assert.match(update.sql, /stt_rec = \$7::integer/);
    assert.equal(database.calls.some(call => call.sql.startsWith('INSERT INTO dbo.userlog2') && call.values[2] === 'edit'), true);

    assert.equal(await repository.delete(1, actor), 'success');
    const deletion = database.calls.find(call => call.sql.startsWith('DELETE FROM dbo.dmtgntcl'));
    assert.ok(deletion);
    assert.match(deletion.sql, /stt_rec = \$1::integer/);
    assert.deepEqual(deletion.values, [1]);
    assert.equal(database.calls.some(call => call.sql.startsWith('INSERT INTO dbo.userlog2') && call.values[2] === 'delete'), true);

    database.sourceExists = false;
    assert.equal(await repository.update(999, {}, actor), 'missing');
    database.deleteRowCount = 0;
    assert.equal(await repository.delete(999, actor), 'missing');
  } finally {
    await database.onApplicationShutdown();
  }
});
