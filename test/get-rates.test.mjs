import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { getRates } from '../src/system/get-rates.ts';

test('exchange rate binds currency and converts a numeric result', async () => {
  const currency = "USD'; SELECT 1; --";
  const database = {
    async query(sql, values) {
      assert.match(sql, /FROM dbo\.dmtgnt/);
      assert.match(sql, /ma_nt = \$1::citext/);
      assert.deepEqual(values, [currency]);
      return { rows: [{ rate: '2.5' }] };
    },
  };
  assert.deepEqual(await getRates(database, currency), { rate: 2.5 });
});

test('exchange rate preserves null and distinguishes no rows from DB errors', async () => {
  assert.deepEqual(await getRates({ query: async () => ({ rows: [{ rate: null }] }) }, 'USD'), { rate: null });
  assert.equal(await getRates({ query: async () => ({ rows: [] }) }, 'USD'), false);
  await assert.rejects(getRates({ query: async () => { throw new Error('database unavailable'); } }, 'USD'));
  await assert.rejects(getRates({ query: async () => ({ rows: [{ rate: 'invalid' }] }) }, 'USD'));
});
