'use strict';
// Source database is read-only; fixtures are created only in a new local test database.
const fs = require('node:fs');
const { parseEnv } = require('node:util');
const assert = require('node:assert/strict');
const { Client } = require('pg');
const { setVoucherBookNumber } = require('../dist/accounting/k020101/voucher-book-number');

async function main() {
  if (process.env.PGHOST !== '127.0.0.1' || process.env.PGPORT !== '55433' || process.env.PGUSER !== 'awa_auth_test' || !/^awa_auth_test[0-9]+$/.test(process.env.PGDATABASE || '')) throw new Error('Dedicated local fixture required');
  const env = parseEnv(fs.readFileSync('.env.local', 'utf8'));
  const source = new Client({ host: env.PGHOST, port: Number(env.PGPORT || 5432), database: env.PGDATABASE, user: env.PGUSER, password: env.PGPASSWORD });
  const db = new Client();
  try {
    await source.connect(); await db.connect();
    if ((await db.query("SELECT 1 FROM pg_namespace WHERE nspname='dbo'")).rowCount) throw new Error('Fixture database must be empty');
    await source.query('BEGIN READ ONLY');
    const defs = await source.query(`SELECT p.proname, pg_get_functiondef(p.oid) AS def FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
      WHERE n.nspname='dbo' AND ((p.proname='setsoct') OR (p.proname IN ('trim','isnumber') AND oidvectortypes(p.proargtypes)='citext'))`);
    await source.query('ROLLBACK');
    if (defs.rows.length !== 3) throw new Error('Expected source routine definitions');
    await db.query(`CREATE EXTENSION citext; CREATE SCHEMA dbo; CREATE SCHEMA tsqlcompat;
      CREATE DOMAIN dbo.udt_para_ma_dm AS citext;
      CREATE TABLE dbo.dmqs (ma_qs citext, transform citext, so_ct numeric);
      CREATE TABLE dbo.cthhd (ma_qs citext, so_ct citext);
      CREATE FUNCTION tsqlcompat.nonblank(v citext) RETURNS boolean LANGUAGE sql IMMUTABLE AS $$ SELECT rtrim(coalesce(v::text,'')) <> '' $$;
      CREATE FUNCTION tsqlcompat.drop_temp(v text) RETURNS void LANGUAGE plpgsql AS $$ BEGIN EXECUTE 'DROP TABLE IF EXISTS pg_temp.' || quote_ident(v); END $$;
      SET search_path=dbo,tsqlcompat,public`);
    await db.query("CREATE FUNCTION dbo.trim(p_string text) RETURNS text LANGUAGE sql IMMUTABLE AS $$ SELECT btrim(p_string, ' ') $$");
    for (const name of ['trim', 'isnumber', 'setsoct']) await db.query(defs.rows.find(row => row.proname === name).def);
    const cases = [
      { transform: 'AA{000}ZZ', number: 'AA123ZZ', existing: [], result: '123', originalError: '42804' },
      { transform: 'AA{000}ZZ', number: 'aa012zz', existing: ['15', '9'], result: '12', originalError: '42804' },
      { transform: 'AA{000}ZZ', number: 'AA009ZZ', existing: ['10'], result: '10' },
      { transform: 'AA{000}ZZ', number: 'AA999ZZ', existing: ['15'], result: '999', originalError: '42804' },
      { transform: 'AA{000}ZZ', number: 'unexpected', existing: ['2'], result: '42' },
      { transform: 'AA{000}ZZ', number: 'AAx12ZZ', existing: [], result: '42' },
      { transform: 'AA{000}ZZ', number: '', existing: ['4'], result: '0' },
      { transform: 'AA{000}ZZ', number: null, existing: [], result: '0' },
      { transform: null, number: 'AA123ZZ', existing: [], result: '42' },
      { transform: 'AA{000}ZZ', number: "AA123ZZ' OR TRUE --", existing: [], result: '42' },
    ];
    for (const [i, c] of cases.entries()) {
      await db.query('DELETE FROM dbo.dmqs; DELETE FROM dbo.cthhd');
      await db.query('INSERT INTO dbo.dmqs VALUES ($1,$2,42)', ['BOOK', c.transform]);
      for (const value of c.existing) await db.query('INSERT INTO dbo.cthhd VALUES ($1,$2)', ['BOOK', value]);
      async function run(original) {
        await db.query('BEGIN');
        try {
          if (original) await db.query('CALL dbo.setsoct($1,$2)', ['BOOK', c.number]);
          else await setVoucherBookNumber(db, 'BOOK', c.number);
          const value = (await db.query('SELECT so_ct::text AS value FROM dbo.dmqs')).rows[0].value;
          await db.query('ROLLBACK'); return { value };
        } catch (e) { await db.query('ROLLBACK'); return { code: e.code }; }
      }
      assert.deepEqual(await run(false), { value: c.result }, `replacement case ${i}`);
      assert.deepEqual(await run(true), c.originalError ? { code: c.originalError } : { value: c.result }, `original case ${i}`);
    }
    await db.query('DELETE FROM dbo.dmqs; DELETE FROM dbo.cthhd');
    await db.query("INSERT INTO dbo.dmqs VALUES ('BOOK','AA{000}ZZ',42)");
    await db.query('BEGIN'); await setVoucherBookNumber(db, 'BOOK', 'AA123ZZ'); await db.query('ROLLBACK');
    assert.equal((await db.query('SELECT so_ct::text AS value FROM dbo.dmqs')).rows[0].value, '42');
    console.log('SetSoct fixture passed: seven equivalent cases, three explicit 42804 corrections and rollback');
  } finally { await source.end(); await db.end(); }
}
main().catch(e => { console.error('Voucher number comparison failed:', e.message); process.exitCode = 1; });
