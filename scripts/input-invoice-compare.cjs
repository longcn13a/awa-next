'use strict';
// Copy only routine definitions from the configured catalog; use a new isolated fixture database.
const fs = require('node:fs');
const { parseEnv } = require('node:util');
const assert = require('node:assert/strict');
const { Client } = require('pg');
const { hasDuplicateInputInvoice } = require('../dist/accounting/k020101/duplicate-input-invoice');

async function main() {
  if (process.env.PGHOST !== '127.0.0.1' || process.env.PGPORT !== '55433' || process.env.PGUSER !== 'awa_auth_test' || !/^awa_auth_test[0-9]+$/.test(process.env.PGDATABASE || '')) throw new Error('Dedicated local fixture required');
  const env = parseEnv(fs.readFileSync('.env.local', 'utf8'));
  const source = new Client({ host: env.PGHOST, port: Number(env.PGPORT || 5432), database: env.PGDATABASE, user: env.PGUSER, password: env.PGPASSWORD });
  const fixture = new Client();
  try {
    await source.connect(); await fixture.connect();
    if ((await fixture.query("SELECT 1 FROM pg_namespace WHERE nspname='dbo'")).rowCount) throw new Error('Fixture database must be empty');
    await source.query('BEGIN READ ONLY');
    const definitions = await source.query(`SELECT n.nspname, p.proname, pg_get_functiondef(p.oid) AS definition
      FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
      WHERE (n.nspname='dbo' AND p.proname='checkexistshdvao')
         OR (n.nspname='tsqlcompat' AND p.proname IN ('str_to_datetime', 'to_datetime'))`);
    if (definitions.rows.length !== 3) throw new Error('Expected one procedure and two date functions');
    await source.query('ROLLBACK');
    await fixture.query(`CREATE EXTENSION citext; CREATE SCHEMA dbo; CREATE SCHEMA tsqlcompat;
      CREATE DOMAIN dbo.udt_para_ma_dm AS citext;
      CREATE TABLE dbo.ctgt30(stt_rec citext, so_ct0 citext, so_seri0 citext, ngay_ct0 timestamp, ma_so_thue citext);
      CREATE FUNCTION tsqlcompat.rs_add(refcursor) RETURNS void LANGUAGE sql AS $$ SELECT $$;
      SET search_path=dbo,tsqlcompat,public`);
    for (const name of ['to_datetime', 'str_to_datetime', 'checkexistshdvao']) {
      const definition = definitions.rows.find(row => row.proname === name);
      await fixture.query(definition.definition);
    }
    await fixture.query(`INSERT INTO dbo.ctgt30 VALUES
      ('OTHER','  INV01  ',' AbC ','2024-01-02',' TAX01 '),
      ('SELF','INV02','SER','2024-01-03','TAX02'),
      ('OTHER',NULL,'SER','2024-01-03','TAX02')`);
    const scenarios = [
      [{ sttRec: 'SELF', invoiceNumber: 'inv01', series: 'abc', invoiceDate: '20240102', taxCode: 'tax01' }, true],
      [{ sttRec: 'SELF', invoiceNumber: 'INV02', series: 'SER', invoiceDate: '03/01/2024', taxCode: 'TAX02' }, false],
      [{ sttRec: 'SELF', invoiceNumber: 'INV01', series: 'ABC', invoiceDate: '20240103', taxCode: 'TAX01' }, false],
      [{ sttRec: 'SELF', invoiceNumber: null, series: 'SER', invoiceDate: '20240103', taxCode: 'TAX02' }, false],
      [{ sttRec: null, invoiceNumber: 'INV01', series: 'ABC', invoiceDate: '20240102', taxCode: 'TAX01' }, false],
      [{ sttRec: 'SELF', invoiceNumber: 'INV01', series: 'ABC', invoiceDate: null, taxCode: 'TAX01' }, false],
      [{ sttRec: 'SELF', invoiceNumber: "INV01' OR true --", series: 'ABC', invoiceDate: '20240102', taxCode: 'TAX01' }, false],
    ];
    for (const [input, expected] of scenarios) {
      await fixture.query('BEGIN');
      const out = await fixture.query('CALL dbo.checkexistshdvao($1,$2,$3,$4,$5,$6)', [input.sttRec, input.invoiceNumber, input.series, input.invoiceDate, input.taxCode, 'compare_cursor']);
      assert.equal(out.rows.length, 1);
      const oldResult = await fixture.query('FETCH ALL FROM compare_cursor');
      assert.equal(Boolean(oldResult.rows[0].status), expected);
      assert.equal(await hasDuplicateInputInvoice(fixture, input), expected);
      await fixture.query('ROLLBACK');
    }
    console.log('Copied CheckExistsHDVao and application helper agree in seven isolated scenarios');
  } finally { await source.end(); await fixture.end(); }
}
main().catch(error => { console.error('Invoice comparison failed:', error.code || '', error.message); process.exitCode = 1; });
