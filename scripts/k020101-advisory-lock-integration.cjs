'use strict';
const assert = require('node:assert/strict');
const { Client } = require('pg');
const { lockPk1Write } = require('../dist/accounting/k020101/pk1-write-lock');
const { insertPk1Payables } = require('../dist/accounting/k020101/post-pk1-cttt30');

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
    for (const [c, id] of [[a,'REC_A'], [b,'REC_B']]) {
      await c.query(`SET statement_timeout='15s';
        CREATE TEMP TABLE awa_pk1_payment_header (stt_rec citext,ma_ct citext,ma_qs citext,ngay_ct timestamp,so_ct citext,dien_giai citext,ty_gia numeric,ty_giaf numeric,ma_gd citext,ma_dvcs citext,user_id int,date0 timestamp,time0 citext,user_id0 int,status citext);
        CREATE TEMP TABLE awa_pk1_payment_detail (stt_rec citext,ngay_ct0 timestamp,so_ct0 citext,so_seri0 citext,ma_kh_i citext,tk_i citext,ps_co numeric,ps_co_nt numeric,ma_thck citext,han_tt numeric)`);
      await c.query("INSERT INTO awa_pk1_payment_header(stt_rec,ma_ct,ngay_ct) VALUES($1,'PK1','2024-01-01')",[id]);
      await c.query("INSERT INTO awa_pk1_payment_detail(stt_rec,ngay_ct0,so_ct0,ma_kh_i,tk_i,ps_co) VALUES($1,'2024-01-01','1','KH','3311',10)",[id]);
    }
    const unavailable = async c => (await c.query('SELECT pg_try_advisory_xact_lock($1::int,$2::int) AS obtained',[0x415741,20101])).rows[0].obtained === false;

    // Once the first writer commits, the second rechecks and observes its number.
    await a.query('BEGIN'); await lockPk1Write(a);
    await b.query('BEGIN'); assert.equal(await unavailable(b), true);
    assert.equal((await a.query('SELECT 1 FROM dbo.ph11 WHERE so_ct=$1 LIMIT 1',['SAME'])).rowCount,0);
    await a.query('INSERT INTO dbo.ph11(so_ct) VALUES($1)',['SAME']); await a.query('COMMIT');
    await lockPk1Write(b); assert.equal((await b.query('SELECT 1 FROM dbo.ph11 WHERE so_ct=$1 LIMIT 1',['SAME'])).rowCount,1); await b.query('ROLLBACK');
    assert.equal((await setup.query("SELECT count(*)::int AS n FROM dbo.ph11 WHERE so_ct='SAME'")).rows[0].n,1);

    // Rollback drops the lock and the uncommitted number.
    await a.query('BEGIN'); await lockPk1Write(a); await a.query("INSERT INTO dbo.ph11(so_ct) VALUES('ROLLBACK')");
    await b.query('BEGIN'); assert.equal(await unavailable(b), true); await a.query('ROLLBACK');
    await lockPk1Write(b); assert.equal((await b.query("SELECT 1 FROM dbo.ph11 WHERE so_ct='ROLLBACK'")).rowCount,0);
    await b.query("INSERT INTO dbo.ph11(so_ct) VALUES('ROLLBACK')"); await b.query('COMMIT');
    assert.equal((await setup.query("SELECT count(*)::int AS n FROM dbo.ph11 WHERE so_ct='ROLLBACK'")).rows[0].n,1);

    // The real posting helper allocates distinct IDs after the first lock holder commits.
    const config = { baseCurrency:'VND', accountPrefixes:'331', detailFields:[], ledgerFields:[] };
    await a.query('BEGIN'); await lockPk1Write(a); await b.query('BEGIN'); assert.equal(await unavailable(b), true);
    assert.equal(await insertPk1Payables(a,config),1); await a.query('COMMIT');
    await lockPk1Write(b); assert.equal(await insertPk1Payables(b,config),1); await b.query('COMMIT');
    assert.deepEqual((await setup.query('SELECT stt_rec::text AS id FROM dbo.cttt30 ORDER BY stt_rec')).rows.map(x => x.id),['Z0000001PK1','Z0000002PK1']);
    await a.query('BEGIN'); await lockPk1Write(a); await b.query('BEGIN'); assert.equal(await unavailable(b), true);
    assert.equal(await insertPk1Payables(a,config),1); await a.query('ROLLBACK');
    await lockPk1Write(b); assert.equal(await insertPk1Payables(b,config),1); await b.query('COMMIT');
    assert.deepEqual((await setup.query('SELECT stt_rec::text AS id FROM dbo.cttt30 ORDER BY stt_rec')).rows.map(x => x.id),['Z0000001PK1','Z0000002PK1','Z0000003PK1']);

    // An impatient waiter fails within the DB timeout; rollback restores its connection.
    await a.query('BEGIN'); await lockPk1Write(a); await b.query('BEGIN'); await b.query("SET LOCAL lock_timeout='100ms'");
    await assert.rejects(lockPk1Write(b), e => e.code === '55P03'); await b.query('ROLLBACK'); await a.query('ROLLBACK');
    await b.query('BEGIN'); await lockPk1Write(b); await b.query('ROLLBACK');

    // Unexpected connection loss releases the transaction-scoped lock.
    const lost = new Client(); await lost.connect();
    try { await lost.query('BEGIN'); await lockPk1Write(lost); await b.query('BEGIN'); assert.equal(await unavailable(b), true); await lost.end();
      await b.query("SET LOCAL lock_timeout='3s'"); await lockPk1Write(b); await b.query('ROLLBACK');
    } finally { await lost.end().catch(() => {}); }
    console.log('PK1 advisory lock commit, rollback, timeout, connection loss and ID collision passed');
  } finally {
    await Promise.allSettled([a.query('ROLLBACK'),b.query('ROLLBACK')]);
    await Promise.allSettled([a.end(),b.end(),setup.end()]);
  }
}
main().catch(e => { console.error('PK1 advisory lock fixture failed:', e.code || e.message); process.exitCode=1; });
