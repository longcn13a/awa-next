import assert from 'node:assert/strict';
import test from 'node:test';
import { DatabaseExecutor } from '../src/database/database.service';
import { acquirePk1AdvisoryXactLock } from '../src/accounting/k020101/pk1-lock-timeout';
import { lockPk1PayableIds, lockPk1VoucherNumber } from '../src/accounting/k020101/pk1-narrow-lock';
import { lockPk1Write } from '../src/accounting/k020101/pk1-write-lock';

type Call = { sql: string; values: unknown[] };
function fakeExecutor(previousTimeout = '0', lockError?: Error): { tx: DatabaseExecutor; calls: Call[] } {
  const calls: Call[] = [];
  const tx = {
    query: async <T extends import('pg').QueryResultRow>(sql: string, values: unknown[]) => {
      calls.push({ sql, values });
      if (sql.includes('current_setting')) return { rows: [{ value: previousTimeout }], rowCount: 1 } as unknown as import('pg').QueryResult<T>;
      if (sql.includes('pg_advisory_xact_lock') && lockError) throw lockError;
      return { rows: [], rowCount: 1 } as unknown as import('pg').QueryResult<T>;
    },
  } as DatabaseExecutor;
  return { tx, calls };
}

test('timeout is optional and an acquired lock restores the caller transaction timeout', async () => {
  const plain = fakeExecutor();
  await lockPk1Write(plain.tx);
  assert.deepEqual(plain.calls.map(call => call.sql), ['SELECT pg_advisory_xact_lock($1::integer, $2::integer)']);

  const timed = fakeExecutor('2s');
  await lockPk1VoucherNumber(timed.tx, 'DOC-1', 75);
  assert.deepEqual(timed.calls.map(call => call.sql), [
    'SELECT current_setting($1) AS value',
    'SELECT set_config($1, $2, true)',
    'SELECT pg_advisory_xact_lock($1::integer, hashtext(lower($2::citext::text)))',
    'SELECT set_config($1, $2, true)',
  ]);
  assert.deepEqual(timed.calls[1].values, ['lock_timeout', '75ms']);
  assert.deepEqual(timed.calls[3].values, ['lock_timeout', '2s']);
});

test('timeout validation happens before querying, and failed acquisition preserves the DB error', async () => {
  for (const timeout of [0, -1, 1.5, Number.MAX_SAFE_INTEGER]) {
    const invalid = fakeExecutor();
    await assert.rejects(lockPk1PayableIds(invalid.tx, timeout), /Invalid PK1 lock timeout/);
    assert.equal(invalid.calls.length, 0);
  }

  const dbError = Object.assign(new Error('lock timeout'), { code: '55P03' });
  const failed = fakeExecutor('0', dbError);
  await assert.rejects(acquirePk1AdvisoryXactLock(
    failed.tx, 'SELECT pg_advisory_xact_lock($1::integer, $2::integer)', [1, 2], 25,
  ), error => error === dbError);
  assert.equal(failed.calls.at(-1)?.sql, 'SELECT pg_advisory_xact_lock($1::integer, $2::integer)');
  assert.equal(failed.calls.some(call => call.sql.includes('set_config') && call.values[1] === '0'), false);
});

test('all PK1 lock helpers accept the optional acquisition timeout', async () => {
  const calls = fakeExecutor();
  await lockPk1Write(calls.tx, 100);
  await lockPk1PayableIds(calls.tx, 100);
  assert.equal(calls.calls.filter(call => call.sql.includes('pg_advisory_xact_lock')).length, 2);
});
