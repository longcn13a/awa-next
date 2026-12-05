'use strict';
// Only a new database on the dedicated local cluster may be used.
const assert = require('node:assert/strict');
const { Client } = require('pg');
const { insertPk1Payables } = require('../dist/accounting/k020101/post-pk1-cttt30');

function barrier(parties) {
  let seen = 0, release, timer;
  const pending = new Promise((resolve, reject) => {
    timer = setTimeout(() => reject(new Error('Concurrency fixture barrier timed out')), 10000);
    release = () => { clearTimeout(timer); resolve(); };
  });
  return async () => { if (++seen === parties) release(); await pending; };
}

async function main() {
  if (process.env.PGHOST !== '127.0.0.1' || process.env.PGPORT !== '55433' || process.env.PGUSER !== 'awa_auth_test' || !/^awa_auth_test[0-9]+$/.test(process.env.PGDATABASE || '')) throw new Error('Dedicated local fixture required');
  const setup = new Client(), a = new Client(), b = new Client();
  await setup.connect(); await a.connect(); await b.connect();
  try {
    const target = await setup.query('SELECT current_database() AS name, host(inet_server_addr()) AS host, inet_server_port() AS port');
    assert.deepEqual(target.rows[0], { name: process.env.PGDATABASE, host: '127.0.0.1', port: 55433 });
    if ((await setup.query("SELECT 1 FROM pg_namespace WHERE nspname='dbo'")).rowCount) throw new Error('Fixture database must be empty');
    await setup.query(`CREATE EXTENSION citext; CREATE SCHEMA dbo; CREATE SCHEMA tsqlcompat;
      CREATE TABLE dbo.ph11(row_id int GENERATED ALWAYS AS IDENTITY, so_ct citext);
      CREATE TABLE tsqlcompat.mssql_columns(table_name text,column_name text,max_length int);
      INSERT INTO tsqlcompat.mssql_columns VALUES ('cttt30','so_ct0',8);
      CREATE TABLE dbo.options(name citext,value citext); INSERT INTO dbo.options VALUES ('M_WS_ID','Z');
      CREATE TABLE dbo.dmnhtk0 (ma_nh citext,cong_no citext); INSERT INTO dbo.dmnhtk0 VALUES ('P','2');
      CREATE TABLE dbo.dmtk(tk citext,nh_tk0 citext,ma_nt citext); INSERT INTO dbo.dmtk VALUES ('3311','P','VND');
      CREATE TABLE dbo.cttt30(stt_rec citext,stt_rec_pn citext,ma_ct citext,ma_tt integer,ma_kh citext,tk citext,so_ct0 text,so_seri text,t_tien_nt numeric,t_tien numeric,t_tt_nt numeric,tien_hd numeric)`);
    for (const c of [a, b]) {
      await c.query(`SET statement_timeout='15s'; SET lock_timeout='5s';
        CREATE TEMP TABLE awa_pk1_payment_header (stt_rec citext,ma_ct citext,ma_qs citext,ngay_ct timestamp,so_ct citext,dien_giai citext,ty_gia numeric,ty_giaf numeric,ma_gd citext,ma_dvcs citext,user_id int,date0 timestamp,time0 citext,user_id0 int,status citext);
        CREATE TEMP TABLE awa_pk1_payment_detail (stt_rec citext,ngay_ct0 timestamp,so_ct0 citext,so_seri0 citext,ma_kh_i citext,tk_i citext,ps_co numeric,ps_co_nt numeric,ma_thck citext,han_tt numeric)`);
    }
    await a.query("INSERT INTO awa_pk1_payment_header(stt_rec,ma_ct,ngay_ct) VALUES('REC_A','PK1','2024-01-01'); INSERT INTO awa_pk1_payment_detail(stt_rec,ngay_ct0,so_ct0,ma_kh_i,tk_i,ps_co) VALUES('REC_A','2024-01-01','1','KH','3311',10)");
    await b.query("INSERT INTO awa_pk1_payment_header(stt_rec,ma_ct,ngay_ct) VALUES('REC_B','PK1','2024-01-01'); INSERT INTO awa_pk1_payment_detail(stt_rec,ngay_ct0,so_ct0,ma_kh_i,tk_i,ps_co) VALUES('REC_B','2024-01-01','2','KH','3311',10)");

    // These two SQL statements are the add workflow's SELECT check and ensuing
    // master insert, with a barrier between them. This is not a full HTTP test.
    const bothChecked = barrier(2);
    await Promise.all([a,b].map(async c => {
      await c.query('BEGIN');
      assert.equal((await c.query('SELECT 1 FROM dbo.ph11 WHERE so_ct=$1 LIMIT 1',['DUPLICATE'])).rowCount,0);
      await bothChecked();
      await c.query('INSERT INTO dbo.ph11(so_ct) VALUES($1)',['DUPLICATE']);
      await c.query('COMMIT');
    }));
    assert.equal((await setup.query("SELECT count(*)::int AS n FROM dbo.ph11 WHERE so_ct='DUPLICATE'")).rows[0].n,2);
    console.log('Reproduced duplicate PH11 so_ct after simultaneous check and insert (SQL-level fixture)');
    const bothRollbackChecks = barrier(2);
    await Promise.all([a,b].map(async c => {
      await c.query('BEGIN');
      assert.equal((await c.query('SELECT 1 FROM dbo.ph11 WHERE so_ct=$1 LIMIT 1',['ROLLBACK'])).rowCount,0);
      await bothRollbackChecks();
      await c.query('INSERT INTO dbo.ph11(so_ct) VALUES($1)',['ROLLBACK']);
      await c.query('ROLLBACK');
    }));
    assert.equal((await setup.query("SELECT count(*)::int AS n FROM dbo.ph11 WHERE so_ct='ROLLBACK'")).rows[0].n,0);

    // Execute the actual posting helper in two transactions. Pause both after
    // its collision SELECT so both checks finish before either INSERT begins.
    const config = { baseCurrency:'VND', accountPrefixes:'331', detailFields:[], ledgerFields:[] };
    const runPosting = async (c, bothCollisionsChecked, commit) => {
      await c.query('BEGIN');
      const tx = { query: async (sql, params) => {
        const result = await c.query(sql, params);
        if (sql.includes('generate_series(1,$1::integer)')) await bothCollisionsChecked();
        return result;
      } };
      assert.equal(await insertPk1Payables(tx, config),1);
      await c.query(commit ? 'COMMIT' : 'ROLLBACK');
    };
    const bothCollisionsChecked = barrier(2);
    await Promise.all([runPosting(a,bothCollisionsChecked,true),runPosting(b,bothCollisionsChecked,true)]);
    const duplicates = await setup.query('SELECT stt_rec::text AS id,count(*)::int AS n FROM dbo.cttt30 GROUP BY stt_rec HAVING count(*)>1');
    assert.deepEqual(duplicates.rows,[{id:'Z0000001PK1',n:2}]);
    console.log('Reproduced duplicate CTTT30 ID using actual posting helper on two concurrent transactions');
    const bothRollbackCollisions = barrier(2);
    await Promise.all([runPosting(a,bothRollbackCollisions,false),runPosting(b,bothRollbackCollisions,false)]);
    assert.equal((await setup.query('SELECT count(*)::int AS n FROM dbo.cttt30')).rows[0].n,2);
    console.log('Rollback removed both concurrent fixture writes in each scenario');
  } finally {
    await Promise.allSettled([a.query('ROLLBACK'),b.query('ROLLBACK')]);
    await Promise.allSettled([a.end(),b.end(),setup.end()]);
  }
}
main().catch(e => { console.error('PK1 concurrency fixture failed:', e.code || e.message); process.exitCode = 1; });
