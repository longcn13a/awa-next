import 'reflect-metadata';
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { DatabaseExecutor } from '../src/database/database.service';
import { renameList } from '../src/catalog/shared/rename-list';

test('rename-list binds codes, validates table identity, and rebuilds search in the transaction', async () => {
  const statements: Array<{ sql: string; values: unknown[] }> = [];
  const query = (async (sql: string, values: unknown[]) => {
    statements.push({ sql, values });
    if (sql.includes('AS same')) return { rows: [{ same: false }] };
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

test('K030416 rename scopes reference updates to configured tables and preserves merge behavior', async () => {
  const statements: Array<{ sql: string; values: unknown[] }> = [];
  const objectIds = new Map([['dmku', 42], ['ct00', 43], ['ph11', 44]]);
  const tx = { query: (async (sql: string, values: unknown[]) => {
    statements.push({ sql, values });
    if (sql.includes('AS same')) return { rows: [{ same: false }] };
    if (sql.includes('FROM dbo.dmdm')) {
      return { rows: [{ doi_ma: 'ma_ku;ma_ku_i', table_name: 'dmku', value: 'ma_ku', doi_ma_table: 'dmku;ct00', store_gopsd: null }] };
    }
    if (sql.includes('FROM sys.objects')) {
      return { rows: [
        { object_id: 42, table_name: 'dmku', column_name: 'ma_ku' },
        { object_id: 43, table_name: 'ct00', column_name: 'ma_ku' },
        { object_id: 44, table_name: 'ph11', column_name: 'ma_ku' },
      ] };
    }
    if (sql.includes('to_regclass(quote_ident($1))::oid')) return { rows: [{ oid: objectIds.get(String(values[0])) }] };
    if (sql.includes('pg_catalog.pg_attribute')) return { rows: [{ ok: true }] };
    if (sql.startsWith('SELECT COUNT(*)')) return { rows: [{ total: '1' }] };
    return { rows: [] };
  }) as unknown as DatabaseExecutor['query'] };
  let searchCalled = false;

  await renameList(tx, 'dmku', "O'LD", "N'EW", async (executor, category, code) => {
    assert.equal(executor, tx);
    assert.equal(category, 'dmku');
    assert.equal(code, "N'EW");
    searchCalled = true;
  });

  assert.equal(searchCalled, true);
  assert.ok(statements.some(item => item.sql.startsWith('DELETE FROM "dmku"') && item.values[0] === "O'LD"));
  const updates = statements.filter(item => item.sql.startsWith('UPDATE '));
  assert.deepEqual(updates.map(item => item.sql.split(' ')[1]).sort(), ['"ct00"', '"dmku"']);
  assert.ok(updates.every(item => item.values[0] === "N'EW" && item.values[1] === "O'LD"));
  assert.ok(statements.every(item => !item.sql.includes("O'LD") && !item.sql.includes("N'EW")));
});

test('rename-list rejects configured callbacks before making writes', async () => {
  const statements: string[] = [];
  const tx = { query: (async (sql: string) => {
    statements.push(sql);
    if (sql.includes('AS same')) return { rows: [{ same: false }] };
    if (sql.includes('FROM dbo.dmdm')) return { rows: [{ doi_ma: 'ma_dvcs', table_name: 'dmdvcs', value: 'ma_dvcs', doi_ma_table: '', store_gopsd: 'dynamic_callback' }] };
    return { rows: [] };
  }) as unknown as DatabaseExecutor['query'] };
  await assert.rejects(renameList(tx, 'dmdvcs', 'A', 'B', async () => {}));
  assert.ok(statements.every(sql => !/^(UPDATE|DELETE|INSERT)/.test(sql)));
});

test('unit rename uses table-name order and rejects ambiguous table names before writes', async () => {
  const statements: string[] = [];
  const tx = { query: (async (sql: string) => {
    statements.push(sql);
    if (sql.includes('AS same')) return { rows: [{ same: false }] };
    if (sql.includes('FROM dbo.dmdm')) return { rows: [{ doi_ma: 'ma_dvcs', table_name: 'dmdvcs', value: 'ma_dvcs', doi_ma_table: '', store_gopsd: null }] };
    if (sql.includes('SELECT DISTINCT c.name')) {
      assert.match(sql, /SELECT DISTINCT/);
      assert.match(sql, /ORDER BY o.name NULLS FIRST/);
      return { rows: [{ table_name: 'same', column_name: 'ma_dvcs' }] };
    }
    if (sql.includes('FROM sys.objects')) return { rows: [{ object_id: 10 }, { object_id: 20 }] };
    return { rows: [] };
  }) as unknown as DatabaseExecutor['query'] };
  await assert.rejects(renameList(tx, 'dmdvcs', 'A', 'B', async () => {}));
  assert.ok(statements.every(sql => !/^(UPDATE|DELETE|INSERT)/.test(sql)));
});

test('rename rejects equivalent old and new codes before any changes for both catalogs', async () => {
  for (const category of ['dmqs', 'dmdvcs', 'dmku'] as const) {
    for (const [oldCode, newCode] of [['CODE', 'CODE'], ['Code', 'code']]) {
      const statements: Array<{ sql: string; values: unknown[] }> = [];
      const tx = { query: (async (sql: string, values: unknown[]) => {
        statements.push({ sql, values }); return { rows: [{ same: true }] };
      }) as unknown as DatabaseExecutor['query'] };
      let searchCalled = false;
      await assert.rejects(renameList(tx, category, oldCode, newCode, async () => { searchCalled = true; }),
        (error: unknown) => error instanceof Error && 'getStatus' in error && typeof error.getStatus === 'function' && error.getStatus() === 400);
      assert.equal(searchCalled, false);
      assert.equal(statements.length, 1);
      assert.match(statements[0].sql, /\$1::citext = \$2::citext/);
      assert.deepEqual(statements[0].values, [oldCode, newCode]);
    }
  }
});
