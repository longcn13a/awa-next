'use strict';
// Read date function definitions only; execute and write solely in an empty test database.
const fs = require('node:fs');
const { parseEnv } = require('node:util');
const assert = require('node:assert/strict');
const { performance } = require('node:perf_hooks');
const { Client } = require('pg');
const { hasDuplicateInputInvoice, hasAnyDuplicateInputInvoice } = require('../dist/accounting/k020101/duplicate-input-invoice');

async function main() {
  if (process.env.PGHOST !== '127.0.0.1' || process.env.PGPORT !== '55433' || process.env.PGUSER !== 'awa_auth_test' || !/^awa_auth_test[0-9]+$/.test(process.env.PGDATABASE || '')) throw new Error('Dedicated local fixture required');
  const env = parseEnv(fs.readFileSync('.env.local', 'utf8'));
  const source = new Client({ host: env.PGHOST, port: Number(env.PGPORT || 5432), database: env.PGDATABASE, user: env.PGUSER, password: env.PGPASSWORD });
  const fixture = new Client();
  try {
    await source.connect(); await fixture.connect();
    if ((await fixture.query("SELECT 1 FROM pg_namespace WHERE nspname='dbo'")).rowCount) throw new Error('Fixture database must be empty');
    await source.query('BEGIN READ ONLY');
    const definitions = await source.query(`SELECT p.proname,pg_get_functiondef(p.oid) AS definition FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='tsqlcompat' AND p.proname IN ('str_to_datetime','to_datetime')`);
    await source.query('ROLLBACK');
    if (definitions.rowCount !== 2) throw new Error('Expected date function definitions');
    await fixture.query(`CREATE EXTENSION citext; CREATE SCHEMA dbo; CREATE SCHEMA tsqlcompat;
      CREATE DOMAIN dbo.udt_para_ma_dm AS citext CHECK (length(VALUE::text) <= 32);
      CREATE TABLE dbo.ctgt30(stt_rec citext,so_ct0 citext,so_seri0 citext,ngay_ct0 timestamp,ma_so_thue citext);
      SET search_path=dbo,tsqlcompat,public`);
    for (const name of ['to_datetime','str_to_datetime']) await fixture.query(definitions.rows.find(row => row.proname === name).definition);
    await fixture.query(`INSERT INTO dbo.ctgt30 VALUES ('OTHER',' INV01 ',' AbC ','2024-01-02',' TAX01 '),('SELF','INV02','SER','2024-01-03','TAX02'),('OTHER',NULL,'SER','2024-01-03','TAX02')`);
    const base = { sttRec:'SELF', invoiceNumber:'inv01', series:'abc', invoiceDate:'20240102', taxCode:'tax01' };
    const cases = [[],[base],[{...base, invoiceNumber:'missing'}],[{...base, sttRec:null}],[{...base, invoiceDate:null}],[{...base, invoiceNumber:null}],[{...base, invoiceNumber:"INV01' OR true --"}], [{...base, invoiceNumber:'missing'},base], [{...base, invoiceNumber:'INV02',series:'SER',invoiceDate:'03/01/2024',taxCode:'TAX02'}]];
    for (const invoices of cases) {
      let expected = false;
      for (const invoice of invoices) if (await hasDuplicateInputInvoice(fixture,invoice)) { expected=true; break; }
      assert.equal(await hasAnyDuplicateInputInvoice(fixture,invoices),expected);
    }
    const oversized = {...base,invoiceNumber:'X'.repeat(33)};
    await assert.rejects(hasDuplicateInputInvoice(fixture,oversized), e => e.code==='23514');
    await assert.rejects(hasAnyDuplicateInputInvoice(fixture,[oversized]), e => e.code==='23514');
    for (const invoices of [[base,oversized],[oversized,base],[base,{...base,invoiceDate:'not-a-date'}],[{...base,invoiceDate:'not-a-date'},base]]) {
      const capture = async fn => { try { return { value:await fn() }; } catch(e) { return { code:e.code }; } };
      const old = await capture(async()=>{for(const item of invoices) if(await hasDuplicateInputInvoice(fixture,item)) return true; return false;});
      assert.deepEqual(await capture(()=>hasAnyDuplicateInputInvoice(fixture,invoices)),old);
    }
    await fixture.query('BEGIN');
    await fixture.query("INSERT INTO dbo.ctgt30 VALUES ('NEW','LAST','SER','2024-01-02','TAX')");
    assert.equal(await hasAnyDuplicateInputInvoice(fixture,[{...base,invoiceNumber:'LAST',series:'SER',taxCode:'TAX'}]),true);
    await fixture.query('ROLLBACK');
    assert.equal(await hasAnyDuplicateInputInvoice(fixture,[{...base,invoiceNumber:'LAST',series:'SER',taxCode:'TAX'}]),false);
    const rows = Array.from({length:500},(_,i)=>({...base, invoiceNumber:'no-'+i}));
    let start = performance.now(); for (const invoice of rows) await hasDuplicateInputInvoice(fixture,invoice); const sequential = performance.now()-start;
    start=performance.now(); assert.equal(await hasAnyDuplicateInputInvoice(fixture,rows),false); const batch=performance.now()-start;
    console.log(`Batch parity and rollback passed; 500 rows: sequential 500 queries ${sequential.toFixed(1)}ms, batch 1 query ${batch.toFixed(1)}ms (local fixture)`);
    const maxRows = Array.from({length:9999},(_,i)=>({...base, invoiceNumber:'no-'+i}));
    start=performance.now(); assert.equal(await hasAnyDuplicateInputInvoice(fixture,maxRows),false);
    console.log(`Batch 9999 rows: ${(performance.now()-start).toFixed(1)}ms (local fixture)`);
  } finally { await source.end(); await fixture.end(); }
}
main().catch(e=>{console.error('Invoice batch comparison failed:',e.code||'',e.message);process.exitCode=1});
