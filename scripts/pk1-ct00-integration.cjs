'use strict';
const assert = require('node:assert/strict');
const { Client } = require('pg');
const { insertPk1Ct00 } = require('../dist/accounting/k020101/post-pk1-ct00');

async function main() {
  if (process.env.PGHOST !== '127.0.0.1' || process.env.PGPORT !== '55433' || process.env.PGUSER !== 'awa_auth_test' || !/^awa_auth_test[0-9]+$/.test(process.env.PGDATABASE || '')) throw new Error('Dedicated local fixture required');
  const db = new Client(); await db.connect();
  try {
    const identity = await db.query('SELECT current_database() AS name, host(inet_server_addr()) AS host, inet_server_port() AS port');
    assert.deepEqual(identity.rows[0], { name: process.env.PGDATABASE, host: '127.0.0.1', port: 55433 });
    if ((await db.query("SELECT 1 FROM pg_namespace WHERE nspname='dbo'")).rowCount) throw new Error('Fixture database must be empty');
    await db.query(`CREATE EXTENSION citext; CREATE SCHEMA dbo;
      CREATE TABLE dbo.ct00(stt_rec citext,stt_rec0 citext,tk citext,tk_du citext,ps_no numeric,ps_co numeric,ps_no_nt numeric,ps_co_nt numeric,ma_kh citext,ma_phi citext);
      CREATE TEMP TABLE awa_pk1_post_source(line_id int,nh_dk citext,ma_nt citext,ps_no numeric,ps_co numeric,ps_no_nt numeric,ps_co_nt numeric,dien_giai text,dien_giaii text,stt_rec citext,stt_rec0 citext,tk citext,tk_du citext,ma_kh_i citext,ma_phi_i citext);
      INSERT INTO awa_pk1_post_source VALUES
        (1,'A','USD',100,0,100,0,'Master','D','REC','0001','111','111','KH',''),
        (2,'A','USD',0,100,0,100,'Master','C','REC','0002','333','333','KH','EXP');`);
    await db.query('BEGIN');
    assert.equal(await insertPk1Ct00(db,{detailFields:['ma_phi_i'],ledgerFields:['ma_phi'],postDetailType:false,baseCurrency:'VND'}),2);
    let rows=(await db.query('SELECT stt_rec0,tk,tk_du,ps_no,ps_co,ps_no_nt,ps_co_nt,ma_phi FROM dbo.ct00 ORDER BY tk')).rows;
    assert.deepEqual(rows,[
      {stt_rec0:'0002',tk:'111',tk_du:'333',ps_no:'100',ps_co:'0',ps_no_nt:'100',ps_co_nt:'0',ma_phi:''},
      {stt_rec0:'0002',tk:'333',tk_du:'111',ps_no:'0',ps_co:'100',ps_no_nt:'0',ps_co_nt:'100',ma_phi:'EXP'},
    ]);
    await db.query('ROLLBACK');
    assert.equal((await db.query('SELECT count(*)::int AS n FROM dbo.ct00')).rows[0].n,0);
    await db.query('BEGIN');
    assert.equal(await insertPk1Ct00(db,{detailFields:['ma_phi_i'],ledgerFields:['ma_phi'],postDetailType:true,baseCurrency:'usd'}),2);
    rows=(await db.query('SELECT ps_no_nt,ps_co_nt,ma_phi FROM dbo.ct00 ORDER BY tk')).rows;
    assert.deepEqual(rows,[{ps_no_nt:'0',ps_co_nt:'0',ma_phi:'EXP'},{ps_no_nt:'0',ps_co_nt:'0',ma_phi:'EXP'}]);
    await db.query('ROLLBACK');
    await assert.rejects(insertPk1Ct00(db,{detailFields:['x;drop'],ledgerFields:[],postDetailType:false,baseCurrency:null}),/Unsupported/);
    console.log('PK1 CT00 projections, configured fields and rollback passed on isolated PostgreSQL fixture');
  } finally { await db.end(); }
}
main().catch(error => { console.error('PK1 CT00 fixture failed:', error.code || error.message); process.exitCode=1; });
