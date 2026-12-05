'use strict';
// Compare a catalog definition in a new, dedicated local fixture database only.
const fs = require('node:fs');
const { parseEnv } = require('node:util');
const assert = require('node:assert/strict');
const { Client } = require('pg');
const { applyCustomerBalance } = require('../dist/accounting/k020101/apply-customer-balance');

async function main() {
  if (process.env.PGHOST !== '127.0.0.1' || process.env.PGPORT !== '55433' || process.env.PGUSER !== 'awa_auth_test' || !/^awa_auth_test[0-9]+$/.test(process.env.PGDATABASE || '')) throw new Error('Dedicated local fixture required');
  const env = parseEnv(fs.readFileSync('.env.local', 'utf8'));
  const source = new Client({ host: env.PGHOST, port: Number(env.PGPORT || 5432), database: env.PGDATABASE, user: env.PGUSER, password: env.PGPASSWORD });
  const db = new Client();
  try {
    await source.connect(); await db.connect();
    if ((await db.query("SELECT 1 FROM pg_namespace WHERE nspname='dbo'")).rowCount) throw new Error('Fixture database must be empty');
    await source.query('BEGIN READ ONLY');
    const definitions = await source.query("SELECT pg_get_functiondef(p.oid) definition FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='dbo' AND p.proname='updatesdkh13'");
    if (definitions.rowCount !== 1) throw new Error('Expected one source procedure');
    await source.query('ROLLBACK');
    await db.query(`CREATE EXTENSION citext; CREATE SCHEMA dbo; CREATE SCHEMA tsqlcompat;
      CREATE DOMAIN dbo.udt_para_ma_dm AS citext;
      CREATE TABLE dbo.ct00(stt_rec citext, ma_kh citext, tk citext, ma_ct citext, ps_no numeric, ps_co numeric);
      CREATE TABLE dbo.dmtk(tk citext, tk_cn integer);
      CREATE TABLE dbo.dmct(ma_ct citext);
      CREATE TABLE dbo.cdkh13(ma_kh citext, du13 numeric);
      CREATE FUNCTION tsqlcompat.to_num(v numeric) RETURNS numeric LANGUAGE sql AS $$ SELECT v $$;
      CREATE FUNCTION tsqlcompat.drop_temp(name text) RETURNS void LANGUAGE plpgsql AS $$ BEGIN
        EXECUTE format('DROP TABLE IF EXISTS pg_temp.%I', name);
      END $$;
      SET search_path=dbo,tsqlcompat,public`);
    await db.query(definitions.rows[0].definition);
    await db.query(`INSERT INTO dbo.dmtk VALUES ('131',1),('331',1),('999',0);
      INSERT INTO dbo.dmct VALUES ('PK1');
      INSERT INTO dbo.cdkh13 VALUES ('A',100),('B',200),('NULL_BAL',NULL),('UNTOUCHED',400),('A',50);
      INSERT INTO dbo.ct00 VALUES
        ('PK1TEST','A','131','PK1',10,0),('PK1TEST','A','331','PK1',0,3),
        ('PK1TEST','B','131','PK1',0,2),('PK1TEST','NULL_BAL','131','PK1',4,0),
        ('PK1TEST','A','999','PK1',500,0),('PK1TEST','A','131','UNKNOWN',100,0),
        ('PK1TEST','NEW','131','PK1',0,8),('OTHER','A','131','PK1',1000,0),('NULLCASE','B','131','PK1',NULL,2)`);
    const snapshot = async () => (await db.query('SELECT ma_kh::text,du13::text FROM dbo.cdkh13 ORDER BY ma_kh,du13 NULLS FIRST')).rows;
    const before = await snapshot();
    for (const value of ['PK1TEST','OTHER','NULLCASE','MISSING',null]) {
      await db.query('BEGIN'); await db.query('CALL dbo.updatesdkh13($1)', [value]); const original = await snapshot(); await db.query('ROLLBACK');

      await db.query('BEGIN'); await applyCustomerBalance(db, value); assert.deepEqual(await snapshot(), original, String(value)); await db.query('ROLLBACK');
      assert.deepEqual(await snapshot(), before, 'rollback');
    }
    await db.query('INSERT INTO dbo.cdkh13 (ma_kh,du13) VALUES (NULL,0)');
    await db.query('BEGIN'); await db.query('CALL dbo.updatesdkh13($1)', ['PK1TEST']); const withNull = await snapshot(); await db.query('ROLLBACK');
    await db.query('BEGIN'); await applyCustomerBalance(db, 'PK1TEST'); assert.deepEqual(await snapshot(), withNull, 'NULL key preserves NOT IN semantics'); await db.query('ROLLBACK');
    console.log('Customer balance application matches copied routine on five fixtures and rollback');
  } finally { await source.end(); await db.end(); }
}
main().catch(error => { console.error('Customer balance comparison failed:', error.code || '', error.message); process.exitCode = 1; });
