'use strict';
// Runs against a new database on the isolated local PostgreSQL test cluster only.
const assert = require('node:assert/strict');
const { Client } = require('pg');
const { checkDeleteListId } = require('../dist/catalog/shared/check-delete-list-id');

async function main() {
  if (process.env.PGHOST !== '127.0.0.1' || process.env.PGPORT !== '55433' || process.env.PGUSER !== 'awa_auth_test' || !/^awa_auth_test[0-9]+$/.test(process.env.PGDATABASE || '')) throw new Error('Dedicated local database required');
  const db = new Client(); await db.connect();
  try {
    if ((await db.query("SELECT 1 FROM pg_namespace WHERE nspname='dbo'")).rowCount) throw new Error('Fixture database must be empty');
    await db.query(`CREATE SCHEMA dbo; CREATE EXTENSION citext;
      CREATE TABLE dbo.dmdm (ma_dm citext, doi_ma citext, table_name citext, xoa_table citext);
      INSERT INTO dbo.dmdm VALUES ('dmnt','ma_nt','dmnt',''),('dmqs','ma_qs','dmqs','allow_ref'),('dmdvcs','ma_dvcs;ma_dvcs_i','dmdvcs','');
      CREATE TABLE dbo.dmnt (ma_nt citext); CREATE TABLE dbo.dmqs (ma_qs citext); CREATE TABLE dbo.dmdvcs (ma_dvcs citext);
      CREATE TABLE dbo."ref""quoted" (ma_nt citext); CREATE TABLE dbo.dmtgnt (ma_nt citext);
      CREATE TABLE dbo."X_skip" (ma_nt citext); CREATE TABLE dbo.allow_ref (ma_qs citext);
      CREATE TABLE dbo.not_allowed (ma_qs citext); CREATE TABLE dbo.unit_ref (ma_dvcs_i citext);
      INSERT INTO dbo.dmnt VALUES ('base'); INSERT INTO dbo.dmtgnt VALUES ('only-excluded');
      INSERT INTO dbo."X_skip" VALUES ('only-skipped'); INSERT INTO dbo."ref""quoted" VALUES ('used');
      INSERT INTO dbo.not_allowed VALUES ('other'); INSERT INTO dbo.allow_ref VALUES ('used');
      INSERT INTO dbo.unit_ref VALUES ('unit');`);
    await db.query('BEGIN');
    assert.equal(await checkDeleteListId(db, 'dmnt', 'base'), 0);
    assert.equal(await checkDeleteListId(db, 'dmnt', 'only-excluded'), 0);
    assert.equal(await checkDeleteListId(db, 'dmnt', 'only-skipped'), 0);
    assert.equal(await checkDeleteListId(db, 'dmnt', 'USED'), 1);
    assert.equal(await checkDeleteListId(db, 'dmnt', "used' OR true --"), 0);
    assert.equal(await checkDeleteListId(db, 'dmqs', 'other'), 0);
    assert.equal(await checkDeleteListId(db, 'dmqs', 'used'), 1);
    assert.equal(await checkDeleteIdUnit(db), 1);
    await db.query('ROLLBACK');
    console.log('Delete reference check PostgreSQL integration passed');
  } finally { await db.end(); }
}
const checkDeleteIdUnit = db => checkDeleteListId(db, 'dmdvcs', 'UNIT');
main().catch(error => { console.error(error); process.exitCode = 1; });
