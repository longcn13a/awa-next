'use strict';
const fs = require('node:fs');
const { parseEnv } = require('node:util');
const assert = require('node:assert/strict');
const { Client } = require('pg');
const { postPk1InvoiceNumber } = require('../dist/accounting/k020101/post-invoice-number');
async function main() {
  if (process.env.PGHOST !== '127.0.0.1' || process.env.PGPORT !== '55433' || process.env.PGUSER !== 'awa_auth_test' || !/^awa_auth_test[0-9]+$/.test(process.env.PGDATABASE || '')) throw new Error('Dedicated local fixture required');
  const env = parseEnv(fs.readFileSync('.env.local', 'utf8'));
  const source = new Client({ host: env.PGHOST, port: Number(env.PGPORT || 5432), database: env.PGDATABASE, user: env.PGUSER, password: env.PGPASSWORD });
  const db = new Client();
  try {
    await source.connect(); await db.connect();
    if ((await db.query("SELECT 1 FROM pg_namespace WHERE nspname='dbo'")).rowCount) throw new Error('Fixture database must be empty');
    await source.query('BEGIN READ ONLY');
    const definitions = await source.query(`SELECT p.proname, pg_get_functiondef(p.oid) AS def FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
      WHERE n.nspname='dbo' AND (lower(p.proname)='glctpk1-postcthhd' OR (p.proname IN ('trim','isnumber') AND oidvectortypes(p.proargtypes)='citext'))`);
    await source.query('ROLLBACK');
    if (definitions.rowCount !== 3) throw new Error('Expected three source definitions');
    await db.query(`CREATE EXTENSION citext; CREATE SCHEMA dbo; CREATE SCHEMA tsqlcompat;
      CREATE DOMAIN dbo.udt_para_ma_dm AS citext;
      CREATE TABLE dbo.ph11(stt_rec citext,ma_qs citext,so_ct citext,status citext,ngay_ct date);
      CREATE TABLE dbo.dmqs(ma_qs citext,transform citext);
      CREATE TABLE dbo.cthhd(stt_rec citext,ma_ct citext,ma_qs citext,ngay_ct date,so_ct citext,tt_huy int,so_ct1 citext,so_ct2 citext,so_luong numeric);
      CREATE FUNCTION tsqlcompat.drop_temp(v text) RETURNS void LANGUAGE plpgsql AS $$ BEGIN EXECUTE 'DROP TABLE IF EXISTS pg_temp.' || quote_ident(v); END $$;
      CREATE FUNCTION dbo.trim(p text) RETURNS text LANGUAGE sql IMMUTABLE AS $$ SELECT btrim(p, ' ') $$;
      SET search_path=dbo,tsqlcompat,public`);
    for (const name of ['trim', 'isnumber', 'GLCTPK1-PostCTHHD']) await db.query(definitions.rows.find(row => row.proname.toLowerCase() === name.toLowerCase()).def);
    const cases = [ ['AA{000}ZZ','AA123ZZ'], ['AA{000}ZZ','aa012zz'], ['AA{000}ZZ','AAx12ZZ'], ['AA{000}ZZ','OTHER'], ['AA{000}ZZ',''], [null,'AA123ZZ'], ['AA{000}ZZ',null] ];
    for (const [format, number] of cases) {
      await db.query('DELETE FROM dbo.ph11; DELETE FROM dbo.dmqs; DELETE FROM dbo.cthhd');
      await db.query("INSERT INTO dbo.ph11 VALUES ('REC','BOOK',$1,'1','2024-01-01')",[number]);
      await db.query("INSERT INTO dbo.dmqs VALUES ('BOOK',$1)",[format]);
      await db.query("INSERT INTO dbo.cthhd(stt_rec,ma_ct,so_ct) VALUES ('REC','PK1','old'),('REC','OTHER','preserve'),('OTHER','PK1','preserve')");
      const snapshot = async () => (await db.query('SELECT stt_rec::text,ma_ct::text,ma_qs::text,ngay_ct::text,so_ct::text,tt_huy,so_luong::text FROM dbo.cthhd ORDER BY stt_rec,ma_ct,so_ct')).rows;
      await db.query('BEGIN'); await db.query('CALL dbo."GLCTPK1-PostCTHHD"($1)', ['REC']); const expected = await snapshot(); await db.query('ROLLBACK');
      await db.query('BEGIN'); await postPk1InvoiceNumber(db,'REC'); assert.deepEqual(await snapshot(), expected); await db.query('ROLLBACK');
    }
    console.log('PK1 invoice number matches copied routine in seven fixtures and rollback');
  } finally { await source.end(); await db.end(); }
}
main().catch(e => { console.error('Invoice number comparison failed:', e.code || e.message); process.exitCode=1; });
