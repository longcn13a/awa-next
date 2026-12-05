'use strict';
const assert = require('node:assert/strict');
const { Client } = require('pg');
const { deletePk1ReportingRows } = require('../dist/accounting/k020101/delete-voucher-reporting');

async function main() {
  if (process.env.PGHOST !== '127.0.0.1' || process.env.PGPORT !== '55433' || process.env.PGUSER !== 'awa_auth_test' || !/^awa_auth_test[0-9]+$/.test(process.env.PGDATABASE || '')) throw new Error('Dedicated local fixture required');
  const db = new Client(); await db.connect();
  try {
    if ((await db.query("SELECT 1 FROM pg_namespace WHERE nspname='dbo'")).rowCount) throw new Error('Fixture database must be empty');
    await db.query(`CREATE EXTENSION citext; CREATE SCHEMA dbo;
      CREATE DOMAIN dbo.udt_stt_rec AS citext; CREATE DOMAIN dbo.udt_para_ma_dm AS citext;
      CREATE TABLE dbo.ct00(stt_rec citext, ma_kh citext, tk citext, ma_ct citext, ps_no numeric, ps_co numeric);
      CREATE TABLE dbo.dmtk(tk citext,tk_cn int); CREATE TABLE dbo.dmct(ma_ct citext); CREATE TABLE dbo.cdkh13(ma_kh citext,du13 numeric);
      CREATE TABLE dbo.ct70(stt_rec citext, ma_kho citext, ma_vt citext, dvt_hai citext, sl_nhap_dvt_hai numeric, sl_xuat_dvt_hai numeric, ma_vv citext, lot_nbr citext);
      CREATE TABLE dbo.dmkho(ma_kho citext,ton_kho_vv int); CREATE TABLE dbo.dmvt(ma_vt citext,vt_ton_lot int);
      CREATE TABLE dbo.cdvtvv13(ma_kho citext,ma_vt citext,dvt citext,ma_vv citext,lot_nbr citext,ton13 numeric);
      CREATE TABLE dbo.ctgt30(stt_rec citext); CREATE TABLE dbo.ctgt20(stt_rec citext); CREATE TABLE dbo.cttt30(stt_rec citext,stt_rec_pn citext);
      CREATE TABLE dbo.cttt20(stt_rec citext); CREATE TABLE dbo.cthhd(stt_rec citext); CREATE TABLE dbo.ct70hdm(stt_rec citext); CREATE TABLE dbo.ct70hd(stt_rec citext); CREATE TABLE dbo.ct70bh(stt_rec citext);
      INSERT INTO dbo.dmtk VALUES ('131',1); INSERT INTO dbo.dmct VALUES ('PK1'); INSERT INTO dbo.cdkh13 VALUES ('A',100);
      INSERT INTO dbo.ct00 VALUES ('ID1','A','131','PK1',10,0),('ID2','A','131','PK1',500,0);
      INSERT INTO dbo.dmkho VALUES ('K',1); INSERT INTO dbo.dmvt VALUES ('V',1); INSERT INTO dbo.cdvtvv13 VALUES ('K','V','EA','P','L',50);
      INSERT INTO dbo.ct70 VALUES ('ID1','K','V','EA',7,2,'P','L');
      INSERT INTO dbo.ctgt30 VALUES ('ID1'),('ID2'); INSERT INTO dbo.ctgt20 VALUES ('ID1'); INSERT INTO dbo.cttt20 VALUES ('ID1');
      INSERT INTO dbo.cthhd VALUES ('ID1'); INSERT INTO dbo.ct70hdm VALUES ('ID1'); INSERT INTO dbo.ct70hd VALUES ('ID1'); INSERT INTO dbo.ct70bh VALUES ('ID1');
      INSERT INTO dbo.cttt30 VALUES ('ID1',NULL),('OTHER','ID1'),('KEEP','ID2')`);
    const tables = ['ct00','ct70','ctgt30','ctgt20','cttt30','cttt20','cthhd','ct70hdm','ct70hd','ct70bh','cdkh13','cdvtvv13'];
    const snapshot = async () => { const result = {}; for (const table of tables) result[table] = (await db.query(`SELECT row_to_json(t)::text AS row FROM dbo.${table} t ORDER BY row_to_json(t)::text`)).rows; return result; };
    const before = await snapshot();
    await db.query('BEGIN'); await deletePk1ReportingRows(db,'ID1');
    assert.equal((await db.query("SELECT du13::text FROM dbo.cdkh13 WHERE ma_kh='A'")).rows[0].du13, '90');
    assert.equal((await db.query("SELECT ton13::text FROM dbo.cdvtvv13 WHERE ma_kho='K'")).rows[0].ton13, '45');
    for (const table of tables.slice(0,10)) assert.equal((await db.query(`SELECT 1 FROM dbo.${table} WHERE stt_rec='ID1'`)).rowCount, 0);
    assert.equal((await db.query("SELECT 1 FROM dbo.cttt30 WHERE stt_rec_pn='ID1'")).rowCount, 0);
    assert.equal((await db.query("SELECT 1 FROM dbo.ctgt30 WHERE stt_rec='ID2'")).rowCount, 1);
    await db.query('ROLLBACK'); assert.deepEqual(await snapshot(),before);
    await db.query('BEGIN'); await deletePk1ReportingRows(db,"ID1' OR true --"); assert.deepEqual(await snapshot(),before); await db.query('ROLLBACK');
    await db.query('BEGIN'); await deletePk1ReportingRows(db,'ID1'); await db.query('COMMIT');
    assert.equal((await db.query('SELECT count(*)::int n FROM dbo.ct00')).rows[0].n,1);
    console.log('PK1 reporting deletion fixture: balance order, commit and rollback passed');
  } finally { await db.end(); }
}
main().catch(error => { console.error('Reporting deletion fixture failed:', error.code || '', error.message); process.exitCode = 1; });
