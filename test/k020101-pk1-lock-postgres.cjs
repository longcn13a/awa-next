'use strict';
const assert = require('node:assert/strict');
const { Client } = require('pg');
const { lockPk1PayableIds, lockPk1VoucherNumber } = require('../dist/accounting/k020101/pk1-narrow-lock');
const { insertPk1Payables } = require('../dist/accounting/k020101/post-pk1-cttt30');

const password = process.env.AWA_PK1_TEST_PGPASSWORD;
if (typeof password !== 'string' || password.length === 0) {
  throw new Error('Set AWA_PK1_TEST_PGPASSWORD for the isolated PK1 fixture database');
}

const target = {
  host: '127.0.0.1',
  port: 55433,
  user: 'awa_auth_test',
  database: 'awa_auth_test_k020101_lock_20261205',
  password,
  ssl: false,
  sslnegotiation: 'postgres',
  application_name: 'k020101-pk1-lock-test',
};

function client() { return new Client(target); }
async function prepareStages(db, id) {
  await db.query(`CREATE TEMP TABLE awa_pk1_payment_header (
      stt_rec citext,ma_ct citext,ma_qs citext,ngay_ct timestamp,so_ct citext,dien_giai citext,
      ty_gia numeric,ty_giaf numeric,ma_gd citext,ma_dvcs citext,user_id int,date0 timestamp,
      time0 citext,user_id0 int,status citext);
    CREATE TEMP TABLE awa_pk1_payment_detail (
      stt_rec citext,ngay_ct0 timestamp,so_ct0 citext,so_seri0 citext,ma_kh_i citext,
      tk_i citext,ps_co numeric,ps_co_nt numeric,ma_thck citext,han_tt numeric)`);
  await setStage(db, id, 'KH');
}
async function setStage(db, id, customer) {
  await db.query('TRUNCATE awa_pk1_payment_header, awa_pk1_payment_detail');
  await db.query(`INSERT INTO awa_pk1_payment_header(stt_rec,ma_ct,ma_qs,ngay_ct,so_ct)
    VALUES($1,'PK1','BOOK','2024-01-01',$1)`, [id]);
  await db.query(`INSERT INTO awa_pk1_payment_detail(stt_rec,ngay_ct0,so_ct0,so_seri0,ma_kh_i,tk_i,ps_co)
    VALUES($1,'2024-01-01','001','S',$2,'3311',10)`, [id, customer]);
}
async function runPosting(db) {
  return insertPk1Payables(db, { baseCurrency: 'VND', accountPrefixes: '331', detailFields: [], ledgerFields: [] });
}
async function fixture() {
  const setup = client(), a = client(), b = client();
  try {
    await Promise.all([setup.connect(), a.connect(), b.connect()]);
    const observed = (await setup.query(
      'SELECT current_database() AS database, host(inet_server_addr()) AS host, inet_server_port() AS port',
    )).rows[0];
    assert.deepEqual(observed, { database: target.database, host: target.host, port: target.port });
    const occupied = await setup.query(`SELECT
      EXISTS (SELECT 1 FROM pg_namespace WHERE nspname='dbo') AS has_dbo,
      EXISTS (SELECT 1 FROM pg_extension WHERE extname='citext') AS has_citext,
      EXISTS (SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
        WHERE n.nspname NOT LIKE 'pg_%' AND n.nspname <> 'information_schema') AS has_relations`);
    if (occupied.rows[0].has_dbo || occupied.rows[0].has_citext || occupied.rows[0].has_relations) {
      throw new Error('Fixture database must be new and empty');
    }

    await setup.query(`CREATE EXTENSION citext;
      CREATE SCHEMA dbo; CREATE SCHEMA tsqlcompat;
      CREATE TABLE dbo.ph11(row_id int GENERATED ALWAYS AS IDENTITY, so_ct citext);
      CREATE TABLE tsqlcompat.mssql_columns(table_name text,column_name text,max_length int);
      INSERT INTO tsqlcompat.mssql_columns VALUES('cttt30','so_ct0',8);
      CREATE TABLE dbo.options(name citext,value citext);
      INSERT INTO dbo.options VALUES('M_WS_ID','Z');
      CREATE TABLE dbo.dmnhtk0(ma_nh citext,cong_no citext);
      INSERT INTO dbo.dmnhtk0 VALUES('P','2');
      CREATE TABLE dbo.dmtk(tk citext,nh_tk0 citext,ma_nt citext);
      INSERT INTO dbo.dmtk VALUES('3311','P','VND');
      CREATE TABLE dbo.cttt30(
        stt_rec citext,stt_rec_pn citext,ma_ct citext,ma_tt int,ma_kh citext CHECK(ma_kh <> 'FAIL'),
        tk citext,so_ct0 text,so_seri text,t_tien_nt numeric,t_tien numeric,t_tt_nt numeric,tien_hd numeric)`);
    for (const [db, id] of [[a, 'REC_A'], [b, 'REC_B']]) {
      await db.query("SET statement_timeout='15s'");
      await prepareStages(db, id);
    }

    // Failed posting must roll back the header insert as part of the same transaction.
    await setStage(a, 'REC_A', 'FAIL');
    await a.query('BEGIN');
    await lockPk1VoucherNumber(a, 'ROLLBACK-POSTING', 1000);
    await a.query("INSERT INTO dbo.ph11(so_ct) VALUES('ROLLBACK-POSTING')");
    await lockPk1PayableIds(a, 1000);
    await assert.rejects(runPosting(a), error => error.code === '23514');
    await a.query('ROLLBACK');
    assert.equal((await setup.query("SELECT count(*)::int AS n FROM dbo.ph11 WHERE so_ct='ROLLBACK-POSTING'")).rows[0].n, 0);
    assert.equal((await setup.query('SELECT count(*)::int AS n FROM dbo.cttt30')).rows[0].n, 0);

    // A timeout is reported by PostgreSQL, the helper restores the previous GUC after success,
    // and transaction-scoped locks release on rollback and commit.
    await a.query('BEGIN');
    await lockPk1VoucherNumber(a, 'WAIT', 1000);
    await b.query("SET lock_timeout='2s'; BEGIN");
    await assert.rejects(lockPk1VoucherNumber(b, 'wait', 100), error => error.code === '55P03');
    await b.query('ROLLBACK');
    await a.query('ROLLBACK');
    await b.query("BEGIN; SET LOCAL lock_timeout='2s'");
    await lockPk1VoucherNumber(b, 'WAIT', 1000);
    assert.equal((await b.query("SELECT current_setting('lock_timeout') AS value")).rows[0].value, '2s');
    await b.query('ROLLBACK');

    await a.query('BEGIN');
    await lockPk1VoucherNumber(a, 'RELEASE', 1000);
    await b.query('BEGIN');
    assert.equal((await b.query(
      'SELECT pg_try_advisory_xact_lock($1::integer, hashtext(lower($2::citext::text))) AS acquired',
      [0x415742, 'release'],
    )).rows[0].acquired, false);
    await a.query('COMMIT');
    await lockPk1VoucherNumber(b, 'RELEASE', 1000);
    await b.query('ROLLBACK');

    const lost = client();
    await lost.connect();
    await lost.query('BEGIN');
    await lockPk1PayableIds(lost, 1000);
    await b.query('BEGIN');
    await lost.end();
    await lockPk1PayableIds(b, 3000);
    await b.query('ROLLBACK');

    // Same-number writers serialize; distinct vouchers also serialize CTTT30 allocation.
    const insertVoucher = async (db, id, number) => {
      await db.query('BEGIN');
      try {
        await lockPk1VoucherNumber(db, number, 3000);
        const duplicate = await db.query('SELECT 1 FROM dbo.ph11 WHERE so_ct=$1 LIMIT 1', [number]);
        if (duplicate.rowCount) {
          await db.query('ROLLBACK');
          return false;
        }
        await db.query('INSERT INTO dbo.ph11(so_ct) VALUES($1)', [number]);
        await lockPk1PayableIds(db, 3000);
        if (await runPosting(db) !== 1) throw new Error('Expected one CTTT30 row');
        await db.query('COMMIT');
        return true;
      } catch (error) {
        await db.query('ROLLBACK').catch(() => {});
        throw error;
      }
    };
    await setStage(a, 'REC_A', 'KH');
    await setStage(b, 'REC_B', 'KH');
    const sameNumber = await Promise.all([
      insertVoucher(a, 'REC_A', 'SAME'),
      insertVoucher(b, 'REC_B', 'SAME'),
    ]);
    assert.equal(sameNumber.filter(Boolean).length, 1);
    await setStage(a, 'REC_A', 'KH');
    await setStage(b, 'REC_B', 'KH');
    assert.deepEqual(await Promise.all([
      insertVoucher(a, 'REC_A', 'DIFFERENT-A'),
      insertVoucher(b, 'REC_B', 'DIFFERENT-B'),
    ]), [true, true]);
    assert.equal((await setup.query('SELECT count(*)::int AS n FROM dbo.ph11')).rows[0].n, 3);
    assert.equal((await setup.query('SELECT count(*)::int AS n FROM dbo.cttt30')).rows[0].n, 3);
    assert.equal((await setup.query('SELECT count(DISTINCT stt_rec)::int AS n FROM dbo.cttt30')).rows[0].n, 3);
    console.log('PK1 PostgreSQL fixture passed: timeout, commit/rollback/disconnect release, and PH11/CTTT30 atomicity');
  } finally {
    await Promise.allSettled([a.query('ROLLBACK'), b.query('ROLLBACK')]);
    await Promise.allSettled([a.end(), b.end(), setup.end()]);
  }
}

fixture().catch(error => {
  console.error('PK1 PostgreSQL lock fixture failed:', error.code || error.message);
  process.exitCode = 1;
});
