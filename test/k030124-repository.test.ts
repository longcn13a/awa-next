import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { QueryResult, QueryResultRow } from 'pg';
import { DatabaseExecutor, DatabaseService } from '../src/database/database.service';
import { K030124Repository } from '../src/accounting/k030124/k030124.repository';

class WriteDatabase extends DatabaseService {
  readonly calls: { sql: string; values: unknown[] }[] = [];
  commits = 0;
  rollbacks = 0;
  failAudit = false;
  dateRows: QueryResultRow[] = [{
    year: 2026, cutoff: '2025-12-31', previous_start: '2025-01-01',
  }];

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
    const rows = sql.includes('$1::dbo.udt_nam::integer') ? this.dateRows : [];
    return {
      command: sql.startsWith('INSERT') ? 'INSERT' : 'SELECT',
      rowCount: rows.length, oid: 0, fields: [], rows,
    } as unknown as QueryResult<T>;
  }
}

test('K030124 rebuild scopes both inputs, binds values, and records the authenticated actor atomically', async () => {
  const database = new WriteDatabase();
  const repository = new K030124Repository(database);
  const actor = { user_id: 7, user_name: 'authenticated' };
  const input = { year2: 2026, tk: "13%' OR true --", ma_dvcs: 'DV001' };
  try {
    await repository.update(input, actor);
    const calculate = database.calls.find(call => call.sql.trimStart().startsWith('CREATE TEMP TABLE k030124_balances'));
    const remove = database.calls.find(call => call.sql.trimStart().startsWith('DELETE FROM dbo.cdku'));
    const insert = database.calls.find(call => call.sql.trimStart().startsWith('INSERT INTO dbo.cdku'));
    assert.ok(calculate);
    assert.match(calculate.sql, /FROM dbo\.cdku11/);
    assert.match(calculate.sql, /FROM dbo\.v_cdku/);
    assert.match(calculate.sql, /FROM dbo\.v_ct00/);
    assert.match(calculate.sql, /tk::citext LIKE \(rtrim\(\$3::text\) \|\| '%'\)::citext/);
    assert.match(calculate.sql, /ma_dvcs::citext = \$4::citext/);
    assert.match(calculate.sql, /sum\(debit\) - sum\(credit\)/);
    assert.doesNotMatch(calculate.sql, /v_cdku11|Cakusdkc|getsdku_dvcs|13%|OR true/);
    assert.deepEqual(calculate.values, ['2025-12-31', '2025-01-01', input.tk, input.ma_dvcs]);
    assert.ok(remove);
    assert.match(remove.sql, /nam = \$1::dbo\.udt_nam/);
    assert.match(remove.sql, /tk::citext LIKE \(rtrim\(\$2::text\) \|\| '%'\)::citext/);
    assert.match(remove.sql, /ma_dvcs::citext = \$3::citext/);
    assert.deepEqual(remove.values, [2026, input.tk, input.ma_dvcs]);
    assert.ok(insert);
    assert.match(insert.sql, /nextval\(pg_get_serial_sequence\('dbo\.cdku', 'stt_rec'\)::regclass\)/);
    assert.match(insert.sql, /user_id, date0, time0, user_id0/);
    assert.deepEqual(insert.values, [2026, actor.user_id]);
    assert.ok(database.calls.some(call => call.sql.startsWith('INSERT INTO dbo.userlog2')
      && call.values[0] === actor.user_name && call.values[1] === '03.01.24'
      && call.values[2] === 'update year'));
    assert.equal(database.commits, 1);
    assert.equal(database.rollbacks, 0);

    database.failAudit = true;
    await assert.rejects(repository.update({ year2: 2026, tk: '13', ma_dvcs: 'DV001' }, actor), /audit failure/);
    assert.equal(database.commits, 1);
    assert.equal(database.rollbacks, 1);

    database.failAudit = false;
    database.dateRows = [];
    const callsBefore = database.calls.length;
    await assert.rejects(repository.update({ year2: 2026, tk: '13', ma_dvcs: 'DV001' }, actor), /Accounting period is not configured/);
    assert.equal(database.calls.slice(callsBefore).some(call => call.sql.trimStart().startsWith('DELETE FROM dbo.cdku')), false);
  } finally {
    await database.onApplicationShutdown();
  }
});
