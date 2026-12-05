'use strict';
// Copy the inspected procedure into a new local fixture; never write to the source database.
const fs = require('node:fs');
const { parseEnv } = require('node:util');
const assert = require('node:assert/strict');
const { Client } = require('pg');
const { reverseStockBalance } = require('../dist/accounting/k020101/reverse-stock-balance');

async function main() {
  if (process.env.PGHOST !== '127.0.0.1' || process.env.PGPORT !== '55433' || process.env.PGUSER !== 'awa_auth_test' || !/^awa_auth_test[0-9]+$/.test(process.env.PGDATABASE || '')) throw new Error('Dedicated local fixture required');
  const env = parseEnv(fs.readFileSync('.env.local', 'utf8'));
  const source = new Client({ host: env.PGHOST, port: Number(env.PGPORT || 5432), database: env.PGDATABASE, user: env.PGUSER, password: env.PGPASSWORD });
  const db = new Client();
  try {
    await source.connect(); await db.connect();
    if ((await db.query("SELECT 1 FROM pg_namespace WHERE nspname='dbo'")).rowCount) throw new Error('Fixture database must be empty');
    await source.query('BEGIN READ ONLY');
    const definitions = await source.query("SELECT pg_get_functiondef(p.oid) definition FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='dbo' AND p.proname='deleteton13'");
    if (definitions.rowCount !== 1) throw new Error('Expected one source procedure');
    await source.query('ROLLBACK');
    await db.query(`CREATE EXTENSION citext; CREATE SCHEMA dbo; CREATE SCHEMA tsqlcompat;
      CREATE DOMAIN dbo.udt_para_ma_dm AS citext;
      CREATE TABLE dbo.ct70(stt_rec citext, ma_kho citext, ma_vt citext, dvt_hai citext, sl_nhap_dvt_hai numeric, sl_xuat_dvt_hai numeric, ma_vv citext, lot_nbr citext);
      CREATE TABLE dbo.dmkho(ma_kho citext, ton_kho_vv int);
      CREATE TABLE dbo.dmvt(ma_vt citext, vt_ton_lot int);
      CREATE TABLE dbo.cdvtvv13(ma_kho citext,ma_vt citext,dvt citext,ma_vv citext,lot_nbr citext,ton13 numeric);
      CREATE FUNCTION tsqlcompat.drop_temp(name text) RETURNS void LANGUAGE plpgsql AS $$ BEGIN EXECUTE format('DROP TABLE IF EXISTS pg_temp.%I', name); END $$;
      CREATE FUNCTION tsqlcompat.to_num(v numeric) RETURNS numeric LANGUAGE sql IMMUTABLE AS $$ SELECT v $$;
      SET search_path=dbo,tsqlcompat,public`);
    await db.query(definitions.rows[0].definition);
    await db.query(`INSERT INTO dbo.dmkho VALUES ('K',1),('N',0);
      INSERT INTO dbo.dmvt VALUES ('V',1),('W',0);
      INSERT INTO dbo.cdvtvv13 VALUES ('K','V','EA','PROJECT','LOT',100),('N','W','EA',NULL,NULL,20),('K','W','EA','PROJECT','',NULL),('K','V','EA','OTHER','LOT',50);
      INSERT INTO dbo.ct70 VALUES ('PK1TEST','K','V','EA',10,2,'PROJECT','LOT'),('PK1TEST','K','V','EA',0,3,'PROJECT','LOT'),
        ('PK1TEST','N','W','EA',0,4,'IGNORED','IGNORED'),('PK1TEST','K','W','EA',NULL,1,'PROJECT','IGNORED'),
        ('OTHER','K','V','EA',30,0,'PROJECT','LOT')`);
    const snapshot = async () => (await db.query('SELECT ma_kho::text,ma_vt::text,dvt::text,ma_vv::text,lot_nbr::text,ton13::text FROM dbo.cdvtvv13 ORDER BY ma_kho,ma_vt,ma_vv NULLS FIRST')).rows;
    const before = await snapshot();
    for (const value of ['PK1TEST','OTHER','MISSING',null]) {
      await db.query('BEGIN'); await db.query('CALL dbo.deleteton13($1)', [value]); const expected = await snapshot(); await db.query('ROLLBACK');
      if (value === 'PK1TEST') {
        assert.equal(expected.find(row => row.ma_vv === 'PROJECT' && row.ma_vt === 'V').ton13, '95');
        assert.equal(expected.find(row => row.ma_kho === 'N').ton13, '24');
      }
      await db.query('BEGIN'); await reverseStockBalance(db, value); assert.deepEqual(await snapshot(), expected, String(value)); await db.query('ROLLBACK');
      assert.deepEqual(await snapshot(), before, 'rollback');
    }
    console.log('Stock balance reversal matches copied routine on four fixtures and rollback');
  } finally { await source.end(); await db.end(); }
}
main().catch(error => { console.error('Stock balance comparison failed:', error.code || '', error.message); process.exitCode = 1; });
