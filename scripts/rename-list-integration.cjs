'use strict';
require('reflect-metadata');
const assert = require('node:assert/strict');
const { Client } = require('pg');
const { renameList } = require('../dist/catalog/shared/rename-list');

async function main() {
  if (process.env.PGHOST !== '127.0.0.1' || process.env.PGPORT !== '55433' || process.env.PGUSER !== 'awa_auth_test' || !/^awa_auth_test[0-9]+$/.test(process.env.PGDATABASE || '')) throw new Error('Dedicated local database required');
  const tx = new Client(); await tx.connect();
  try {
    if ((await tx.query("SELECT 1 FROM pg_namespace WHERE nspname='dbo'")).rowCount) throw new Error('Empty database required');
    await tx.query(`CREATE SCHEMA dbo; CREATE SCHEMA sys; CREATE EXTENSION citext;
      CREATE DOMAIN dbo.udt_para_ma_dm AS citext CHECK(length(VALUE::text)<=128);
      CREATE TABLE dbo.dmdm (ma_dm citext, doi_ma citext, table_name citext, value citext, doi_ma_table citext, store_gopsd citext);
      INSERT INTO dbo.dmdm VALUES ('dmqs','ma_qs','dmqs','ma_qs','',NULL),('dmdvcs','ma_dvcs;ma_dvcs_i','dmdvcs','ma_dvcs','dmdvcs',NULL);
      CREATE TABLE dbo.dmqs (ma_qs citext); CREATE TABLE dbo.dmuserqs (user_id int, ma_qs citext);
      CREATE TABLE dbo.voucher_refs (ma_qs citext); CREATE TABLE dbo.dmdvcs (ma_dvcs citext);
      CREATE TABLE dbo.unit_refs (ma_dvcs citext, ma_dvcs_i citext);
      CREATE VIEW sys.objects AS SELECT c.oid::int AS object_id,c.relname::citext AS name,'U'::citext AS type FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='dbo' AND c.relkind='r';
      CREATE VIEW sys.columns AS SELECT a.attrelid::int AS object_id,a.attname::citext AS name FROM pg_attribute a WHERE a.attnum>0 AND NOT a.attisdropped;
      INSERT INTO dbo.dmqs VALUES ('OLD'),('NEW'); INSERT INTO dbo.dmuserqs VALUES (1,'OLD'),(1,'NEW'),(2,'OLD');
      INSERT INTO dbo.voucher_refs VALUES ('OLD'); INSERT INTO dbo.dmdvcs VALUES ('A'); INSERT INTO dbo.unit_refs VALUES ('A','A')`);
    await tx.query('BEGIN'); await tx.query('SET LOCAL search_path TO dbo,public');
    const calls = [];
    await renameList(tx, 'dmqs', 'OLD', 'NEW', async (_tx, category, code) => calls.push([category, code]));
    assert.deepEqual((await tx.query('SELECT ma_qs::text FROM dbo.dmqs')).rows, [{ ma_qs: 'NEW' }]);
    assert.deepEqual((await tx.query('SELECT user_id,ma_qs::text FROM dbo.dmuserqs ORDER BY user_id')).rows, [{ user_id: 1, ma_qs: 'NEW' }, { user_id: 2, ma_qs: 'NEW' }]);
    assert.equal((await tx.query('SELECT ma_qs FROM dbo.voucher_refs')).rows[0].ma_qs, 'NEW');
    await renameList(tx, 'dmdvcs', 'A', 'B', async (_tx, category, code) => calls.push([category, code]));
    assert.deepEqual((await tx.query('SELECT ma_dvcs::text,ma_dvcs_i::text FROM dbo.unit_refs')).rows, [{ ma_dvcs: 'B', ma_dvcs_i: 'B' }]);
    assert.deepEqual(calls, [['dmqs','NEW'],['dmdvcs','B']]);
    await tx.query('ROLLBACK');
    assert.equal((await tx.query('SELECT ma_dvcs FROM dbo.unit_refs')).rows[0].ma_dvcs, 'A');
    console.log('Rename list transaction PostgreSQL fixture passed; search callback was mocked');
  } finally { await tx.end(); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
