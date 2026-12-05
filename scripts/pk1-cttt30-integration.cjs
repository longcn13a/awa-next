'use strict';
const assert = require('node:assert/strict');
const { Client } = require('pg');
const { insertPk1Payables } = require('../dist/accounting/k020101/post-pk1-cttt30');
async function main() {
  if (process.env.PGHOST !== '127.0.0.1' || process.env.PGPORT !== '55433' || process.env.PGUSER !== 'awa_auth_test' || !/^awa_auth_test[0-9]+$/.test(process.env.PGDATABASE || '')) throw new Error('Dedicated local fixture required');
  const db = new Client(); await db.connect();
  try {
    if ((await db.query("SELECT 1 FROM pg_namespace WHERE nspname='dbo'")).rowCount) throw new Error('Fixture database must be empty');
    await db.query(`CREATE EXTENSION citext; CREATE SCHEMA dbo; CREATE SCHEMA tsqlcompat;
      CREATE TABLE tsqlcompat.mssql_columns(table_name text,column_name text,max_length int);
      INSERT INTO tsqlcompat.mssql_columns VALUES ('cttt30','so_ct0',8);
      CREATE TABLE dbo.options(name citext,value citext);
      INSERT INTO dbo.options VALUES ('M_WS_ID','Z');
      CREATE TABLE dbo.dmnhtk0 (ma_nh citext, cong_no citext);
      CREATE TABLE dbo.dmtk (tk citext, nh_tk0 citext, ma_nt citext);
      CREATE TABLE dbo.cttt30 (stt_rec citext,stt_rec_pn citext,ma_ct citext,ma_tt integer,ma_kh citext,tk citext,so_ct0 text,so_seri text,t_tien_nt numeric,t_tien numeric,t_tt_nt numeric,tien_hd numeric,ma_phi citext,unmapped_num numeric);
      CREATE TEMP TABLE awa_pk1_payment_header (stt_rec citext,ma_ct citext,ma_qs citext,ngay_ct timestamp,so_ct citext,dien_giai citext,ty_gia numeric,ty_giaf numeric,ma_gd citext,ma_dvcs citext,user_id int,date0 timestamp,time0 citext,user_id0 int,status citext);
      CREATE TEMP TABLE awa_pk1_payment_detail (stt_rec citext,ngay_ct0 timestamp,so_ct0 citext,so_seri0 citext,ma_kh_i citext,tk_i citext,ps_co numeric,ps_co_nt numeric,ma_thck citext,han_tt numeric,ma_phi_i citext);
      INSERT INTO dbo.dmnhtk0 VALUES ('P','2'),('R','1');
      INSERT INTO dbo.dmtk VALUES ('3311','P','USD'),('3312','P','VND'),('131','R','USD');
      INSERT INTO awa_pk1_payment_header (stt_rec,ma_ct,ngay_ct) VALUES ('REC','PK1','2024-01-01');
      INSERT INTO awa_pk1_payment_detail (stt_rec,ngay_ct0,so_ct0,so_seri0,ma_kh_i,tk_i,ps_co,ps_co_nt,ma_phi_i) VALUES
        ('REC','2024-01-01','1','SER','KH','3311',100,4,'COST'),
        ('REC','2024-01-01','2','SER','KH','3312',200,5,'OTHER'),
        ('REC','2024-01-01','3','SER','KH','131',300,6,'NO'),
        ('REC','1900-01-01','4','SER','KH','3311',400,7,'NO'),
        ('REC','2024-01-01','','SER','KH','3311',500,8,'NO'),
        ('REC','2024-01-01','6','SER','','3311',600,9,'NO'),
        ('REC','2024-01-01','7','SER','KH','3311',0,10,'NO');`);
    const config = { baseCurrency: 'vnd', accountPrefixes: '331,222', detailFields: ['ma_phi_i'], ledgerFields: ['ma_phi','unmapped_num'] };
    await db.query('BEGIN'); assert.equal(await insertPk1Payables(db, config), 2);
    assert.equal((await db.query('SELECT count(*)::int AS n FROM dbo.cttt30 WHERE unmapped_num IS NOT NULL')).rows[0].n,0);
    assert.deepEqual((await db.query('SELECT stt_rec::text FROM dbo.cttt30 ORDER BY stt_rec')).rows.map(r => r.stt_rec), ['Z0000001PK1','Z0000002PK1']);
    await db.query('ROLLBACK');
    await db.query('BEGIN'); assert.equal(await insertPk1Payables(db, {...config,accountPrefixes:'3311'}), 1);
    const rows = (await db.query('SELECT stt_rec,stt_rec_pn,tk,so_ct0,so_seri,t_tien_nt,t_tien,t_tt_nt,tien_hd,ma_phi FROM dbo.cttt30 ORDER BY tk')).rows;
    assert.deepEqual(rows, [
      {stt_rec:'Z0000001PK1',stt_rec_pn:'REC',tk:'3311',so_ct0:'       1',so_seri:'     SER',t_tien_nt:'4',t_tien:'100',t_tt_nt:'4',tien_hd:'4',ma_phi:'COST'},
    ]);
    await db.query('ROLLBACK');
    assert.equal((await db.query('SELECT count(*)::int n FROM dbo.cttt30')).rows[0].n,0);
    await db.query('BEGIN'); assert.equal(await insertPk1Payables(db, {...config,accountPrefixes:'3312'}),1);
    assert.deepEqual((await db.query('SELECT t_tien_nt,tien_hd FROM dbo.cttt30')).rows[0],{t_tien_nt:'0',tien_hd:'200'}); await db.query('ROLLBACK');
    await db.query('BEGIN'); assert.equal(await insertPk1Payables(db,{...config,accountPrefixes:null}),0); await db.query('ROLLBACK');
    await db.query("INSERT INTO dbo.cttt30(stt_rec,ma_ct,ma_tt) VALUES ('Z0000042PK1','PK1',0)");
    await db.query('BEGIN'); assert.equal(await insertPk1Payables(db,config),2);
    assert.deepEqual((await db.query("SELECT stt_rec::text FROM dbo.cttt30 WHERE stt_rec_pn='REC' ORDER BY stt_rec")).rows.map(r => r.stt_rec), ['Z0000043PK1','Z0000044PK1']); await db.query('ROLLBACK');
    await db.query("INSERT INTO dbo.cttt30(stt_rec,ma_ct,ma_tt) VALUES ('Z0000043PK1','OTHER',0)");
    await db.query('BEGIN'); await assert.rejects(insertPk1Payables(db,config),/already exists/);
    assert.equal((await db.query("SELECT count(*)::int n FROM dbo.cttt30 WHERE stt_rec_pn='REC'")).rows[0].n,0); await db.query('ROLLBACK');
    await db.query("DELETE FROM dbo.cttt30; INSERT INTO dbo.cttt30(stt_rec,ma_ct,ma_tt) VALUES ('Z9999999PK1','PK1',0)");
    await db.query('BEGIN'); await assert.rejects(insertPk1Payables(db,config),/exceeds supported/);
    assert.equal((await db.query("SELECT count(*)::int n FROM dbo.cttt30 WHERE stt_rec_pn='REC'")).rows[0].n,0); await db.query('ROLLBACK');
    await assert.rejects(insertPk1Payables(db,{...config,detailFields:['x;drop']}),/Unsupported/);
    console.log('PK1 payable filtering, numbering, currency and rollback passed on isolated PostgreSQL fixture');
  } finally { await db.end(); }
}
main().catch(error => { console.error('PK1 payable fixture failed:', error.code || error.message); process.exitCode=1; });
