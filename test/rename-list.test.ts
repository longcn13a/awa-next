import 'reflect-metadata';
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { DatabaseExecutor } from '../src/database/database.service';
import { renameList } from '../src/catalog/shared/rename-list';

test('rename-list binds codes, validates table identity, and rebuilds search in the transaction', async () => {
  const statements: Array<{ sql: string; values: unknown[] }> = [];
  const query = (async (sql: string, values: unknown[]) => {
    statements.push({ sql, values });
    if (sql.includes('FROM dbo.dmdm')) return { rows: [{ doi_ma: 'ma_qs', table_name: 'dmqs', value: 'ma_qs', doi_ma_table: '', store_gopsd: null }] };
    if (sql.includes('FROM sys.objects')) return { rows: [{ object_id: 42, table_name: 'dmqs', column_name: 'ma_qs' }] };
    if (sql.includes('to_regclass(quote_ident($1))::oid')) return { rows: [{ oid: 42 }] };
    if (sql.includes('pg_catalog.pg_attribute')) return { rows: [{ ok: true }] };
    if (sql.startsWith('SELECT COUNT(*)')) return { rows: [{ total: '1' }] };
    return { rows: [] };
  }) as DatabaseExecutor['query'];
  const tx = { query }; let called = false;
  const oldCode = "O'LD"; const newCode = "N'EW";
  await renameList(tx, 'dmqs', oldCode, newCode, async (executor, category, code) => {
    assert.equal(executor, tx); assert.equal(category, 'dmqs'); assert.equal(code, newCode); called = true;
  });
  assert.equal(called, true);
  assert.ok(statements.some(item => item.sql.startsWith('DELETE FROM "dmqs"') && item.values[0] === oldCode));
  assert.ok(statements.some(item => item.sql.startsWith('UPDATE "dmqs"') && item.values[0] === newCode && item.values[1] === oldCode));
  assert.ok(statements.every(item => !item.sql.includes(oldCode) && !item.sql.includes(newCode)));
});

test('rename-list rejects configured callbacks before making writes', async () => {
  const statements: string[] = [];
  const tx = { query: (async (sql: string) => {
    statements.push(sql);
    if (sql.includes('FROM dbo.dmdm')) return { rows: [{ doi_ma: 'ma_dvcs', table_name: 'dmdvcs', value: 'ma_dvcs', doi_ma_table: '', store_gopsd: 'dynamic_callback' }] };
    return { rows: [] };
  }) as unknown as DatabaseExecutor['query'] };
  await assert.rejects(renameList(tx, 'dmdvcs', 'A', 'B', async () => {}));
  assert.ok(statements.every(sql => !/^(UPDATE|DELETE|INSERT)/.test(sql)));
});
