'use strict';
const assert = require('node:assert/strict');
const { Client } = require('pg');
const { insertPk1Receivables } = require('../dist/accounting/k020101/post-pk1-cttt20');
async function main() {
  if (process.env.PGHOST !== '127.0.0.1' || process.env.PGPORT !== '55433' || process.env.PGUSER !== 'awa_auth_test' || !/^awa_auth_test[0-9]+$/.test(process.env.PGDATABASE || '')) throw new Error('Dedicated local fixture required');
  const db = new Client(); await db.connect();
  try {
    if ((await db.query("SELECT 1 FROM pg_namespace WHERE nspname='dbo'")).rowCount) throw new Error('Fixture database must be empty');
    await db.query(`CREATE EXTENSION citext; CREATE SCHEMA dbo;
      CREATE TABLE dbo.dmnhtk0 (ma_nh citext, cong_no citext);
      CREATE TABLE dbo.dmtk (tk citext, nh_tk0 citext, ma_nt citext);
      CREATE TABLE dbo.cttt20 (stt_rec citext, ma_kh citext, tk citext, so_ct text, ngay_ct timestamp, t_tien_nt2 numeric, t_tien2 numeric, t_tt_nt numeric, t_tt numeric, tien_hd numeric, ma_phi citext, unmapped_num numeric);
      CREATE TEMP TABLE awa_pk1_payment_header (stt_rec citext);
      CREATE TEMP TABLE awa_pk1_payment_detail (stt_rec citext, ngay_ct0 timestamp, so_ct0 citext, ma_kh_i citext, tk_i citext, ps_no numeric, ps_no_nt numeric, ma_phi_i citext);
      INSERT INTO dbo.dmnhtk0 VALUES ('R','1'),('P','2');
      INSERT INTO dbo.dmtk VALUES ('1311','R','USD'),('1312','R','VND'),('331','P','USD');
      INSERT INTO awa_pk1_payment_header VALUES ('REC');
      INSERT INTO awa_pk1_payment_detail VALUES
        ('REC','2024-01-01',' 1 ','KH','1311',100,4,'COST'),
        ('REC','2024-01-01','2','KH','1312',200,5,'OTHER'),
        ('REC','2024-01-01','3','KH','331',300,6,'NO'),
        ('REC','1900-01-01','4','KH','1311',400,7,'NO'),
        ('REC','2024-01-01','','KH','1311',500,8,'NO'),
        ('REC','2024-01-01','6','','1311',600,9,'NO'),
        ('REC','2024-01-01','7','KH','1311',0,10,'NO');`);
    const config = { baseCurrency: 'vnd', accountPrefixes: ' 131 , 222', detailFields: ['ma_phi_i'], ledgerFields: ['ma_phi','unmapped_num'] };
    await db.query('BEGIN');
    assert.equal(await insertPk1Receivables(db, config), 2);
    assert.equal((await db.query('SELECT count(*)::int AS n FROM dbo.cttt20 WHERE unmapped_num IS NOT NULL')).rows[0].n,0);
    const rows = (await db.query('SELECT tk, so_ct,t_tien_nt2,t_tien2,t_tt_nt,t_tt,tien_hd,ma_phi FROM dbo.cttt20 ORDER BY tk')).rows;
    assert.deepEqual(rows, [
      { tk:'1311', so_ct:'           1', t_tien_nt2:'4', t_tien2:'100', t_tt_nt:'4', t_tt:'100', tien_hd:'4', ma_phi:'COST' },
      { tk:'1312', so_ct:'           2', t_tien_nt2:'0', t_tien2:'200', t_tt_nt:'0', t_tt:'200', tien_hd:'200', ma_phi:'OTHER' },
    ]);
    await db.query('ROLLBACK');
    assert.equal((await db.query('SELECT count(*)::int n FROM dbo.cttt20')).rows[0].n, 0);
    await db.query('BEGIN'); assert.equal(await insertPk1Receivables(db,{...config,accountPrefixes:null}),0); await db.query('ROLLBACK');
    await assert.rejects(insertPk1Receivables(db,{...config,detailFields:['x;drop']}),/Unsupported/);
    console.log('PK1 receivable filtering, currency and rollback passed on isolated PostgreSQL fixture');
  } finally { await db.end(); }
}
main().catch(error => { console.error('PK1 receivable fixture failed:', error.code || error.message); process.exitCode=1; });
