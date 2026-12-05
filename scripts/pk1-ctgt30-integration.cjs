'use strict';
const assert = require('node:assert/strict');
const { Client } = require('pg');
const { insertPk1Ctgt30 } = require('../dist/accounting/k020101/post-pk1-ctgt30');

async function main() {
  if (process.env.PGHOST !== '127.0.0.1' || process.env.PGPORT !== '55433' || process.env.PGUSER !== 'awa_auth_test' || !/^awa_auth_test[0-9]+$/.test(process.env.PGDATABASE || '')) throw new Error('Dedicated local fixture required');
  const db = new Client(); await db.connect();
  try {
    if ((await db.query("SELECT 1 FROM pg_namespace WHERE nspname='dbo'")).rowCount) throw new Error('Fixture database must be empty');
    await db.query(`CREATE EXTENSION citext; CREATE SCHEMA dbo; CREATE DOMAIN dbo.udt_ma_nt AS citext;
      CREATE TABLE dbo.ctgt30 (stt_rec citext, stt_rec0 citext, ma_nt citext, gia_nt numeric, t_tien_nt numeric, t_thue_nt numeric, t_thue numeric, thue_suat0 numeric, ma_vv citext, unmapped citext, unmapped_num numeric, date date, time text);
      CREATE TEMP TABLE awa_pk1_tax_master (stt_rec citext, ma_nt citext);
      CREATE TEMP TABLE awa_pk1_tax_detail (stt_rec citext, stt_rec0 citext, gia_nt numeric, t_tien_nt numeric, t_thue_nt numeric, t_thue numeric, thue_suat numeric, ma_vv_i citext);
      INSERT INTO awa_pk1_tax_master VALUES ('PK1','VND'),('PK2','USD');
      INSERT INTO awa_pk1_tax_detail VALUES ('PK1','0001',12.5,100.2,10.02,10.02,10,'JOB1'),('PK2','0001',2.5,50.1,5.01,125000,10,'JOB2'),('OTHER','0001',0,0,0,0,0,'OTHER')`);
    const config = { taxFields:['ma_vv_i'], ledgerFields:['ma_vv','unmapped','unmapped_num'], baseCurrency:'VND' };
    await db.query('BEGIN');
    assert.equal(await insertPk1Ctgt30(db,config),2);
    let rows = (await db.query('SELECT stt_rec,gia_nt,t_tien_nt,t_thue_nt,t_thue,thue_suat0,ma_vv,unmapped,unmapped_num FROM dbo.ctgt30 ORDER BY stt_rec')).rows;
    assert.deepEqual(rows, [
      { stt_rec:'PK1',gia_nt:'0',t_tien_nt:'0',t_thue_nt:'0',t_thue:'10.02',thue_suat0:'10',ma_vv:'JOB1',unmapped:null,unmapped_num:null },
      { stt_rec:'PK2',gia_nt:'2.5',t_tien_nt:'50.1',t_thue_nt:'5.01',t_thue:'125000',thue_suat0:'10',ma_vv:'JOB2',unmapped:null,unmapped_num:null },
    ]);
    await db.query('ROLLBACK');
    assert.equal((await db.query('SELECT count(*)::int AS n FROM dbo.ctgt30')).rows[0].n,0);
    await assert.rejects(insertPk1Ctgt30(db,{...config,taxFields:['ma_vv_i; DROP TABLE dbo.ctgt30']}));
    await assert.rejects(insertPk1Ctgt30(db,{...config,taxFields:['ma_vv_i','ma_vv'],ledgerFields:['ma_vv']}));
    await assert.rejects(insertPk1Ctgt30(db,{...config,baseCurrency:null}));
    await db.query('BEGIN'); await insertPk1Ctgt30(db,config); await db.query('COMMIT');
    assert.equal((await db.query('SELECT count(*)::int AS n FROM dbo.ctgt30')).rows[0].n,2);
    console.log('PK1 tax posting fixture: currency, field mapping, rollback and commit passed');
  } finally { await db.end(); }
}
main().catch(e=>{console.error('PK1 tax posting fixture failed:',e.code||e.message);process.exitCode=1});
