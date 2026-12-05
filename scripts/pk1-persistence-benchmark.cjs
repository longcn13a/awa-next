'use strict';
// Run against a new dedicated local fixture database; never use application data.
const assert = require('node:assert/strict');
const { performance } = require('node:perf_hooks');
const { Client } = require('pg');
const { persistVoucherRows } = require('../dist/accounting/k020101/voucher-persistence');
const { hasDuplicateInputInvoice, hasAnyDuplicateInputInvoice } = require('../dist/accounting/k020101/duplicate-input-invoice');
const batch = process.argv.includes('--batch');
if (batch && typeof hasAnyDuplicateInputInvoice !== 'function') throw new Error('Build the batched implementation before --batch');

async function main() {
  if (process.env.PGHOST !== '127.0.0.1' || process.env.PGPORT !== '55433' || process.env.PGUSER !== 'awa_auth_test' || !/^awa_auth_test[0-9]+$/.test(process.env.PGDATABASE || '')) throw new Error('Dedicated local fixture required');
  const db = new Client(); await db.connect();
  try {
    if ((await db.query("SELECT 1 FROM pg_namespace WHERE nspname='dbo'")).rowCount) throw new Error('Fixture database must be empty');
    const master = 'ma_dvcs ma_ct ma_gd ngay_ct ngay_lct so_ct ma_nt ty_gia ty_giaf t_tien_nt t_tien status dien_giai ma_qs date user_id sysflag date0 user_id0 ws_id'.split(' ');
    const detail = 'stt_rec stt_rec0 ma_ct ngay_ct so_ct ma_kh_i ma_vv_i tk_i ma_td_i ma_td2_i ma_td3_i gc_td1_i gc_td2_i gc_td3_i ma_sp ma_phi_i so_lsx_i ma_bpht_i ma_ku_i ma_hdm_i ma_td4_i dien_giaii ma_thck nh_dk ps_no_nt ps_co_nt ps_no ps_co sl_td1_i sl_td2_i sl_td3_i han_tt'.split(' ');
    const tax = 'stt_rec stt_rec0 ma_ct ngay_ct so_ct ngay_ct0 ma_nt ty_gia ty_giaf date user_id date0 user_id0 so_ct0 so_seri0 ma_kh ten_kh dia_chi ma_so_thue ma_vv ten_vt ma_thue tk_thue_no ma_td ma_td2 ma_td3 ma_phi ma_bpht ma_ms ghi_chu kh_mau_hd t_tien_nt t_tien thue_suat t_thue_nt t_thue t_tt_nt t_tt'.split(' ');
    const columns = names => names.map(name => `"${name}" text`).join(',');
    await db.query(`CREATE EXTENSION citext; CREATE SCHEMA dbo; CREATE SCHEMA tsqlcompat; CREATE DOMAIN dbo.udt_para_ma_dm AS citext;
      CREATE FUNCTION tsqlcompat.str_to_datetime(text,integer) RETURNS timestamp LANGUAGE sql IMMUTABLE AS $$ SELECT to_date($1,'YYYYMMDD')::timestamp $$;
      CREATE TABLE dbo.ph11 (stt_rec text PRIMARY KEY, ${columns(master)}); CREATE TABLE dbo.ct11 (${columns(detail)}); CREATE TABLE dbo.ct11gt (${columns(tax)});
      CREATE TABLE dbo.ctgt30(stt_rec citext,so_ct0 citext,so_seri0 citext,ngay_ct0 timestamp,ma_so_thue citext);
      INSERT INTO dbo.ph11(stt_rec) VALUES ('FIXTURE')`);
    const output=[];
    for (const size of [1, 100, 1000]) {
      const detailRows=Array.from({length:size},(_,i)=>({tk_i:'111', ps_no:'10.125', dien_giaii:`row ${i}`}));
      const taxRows=Array.from({length:size},(_,i)=>({so_ct0:`INV${i}`,so_seri0:'S',ma_so_thue:'TEST',ngay_ct0:'2024-01-02',t_thue:'0.5'}));
      const input={sttRec:'FIXTURE',userId:7,now:new Date('2024-01-01T00:00:00Z'),master:{ma_ct:'PK1',so_ct:'001',ma_nt:'VND'},detail:detailRows,detailTax:taxRows};
      const results=[];
      for(let iteration=0;iteration<3;iteration++){
        await db.query('BEGIN');let calls=0;
        const tx={query:async(sql,values)=>{calls++;return db.query(sql,values)}};
        const start=performance.now();
        const invoices = taxRows.map(row => ({sttRec:'FIXTURE',invoiceNumber:row.so_ct0,series:row.so_seri0,invoiceDate:'20240102',taxCode:row.ma_so_thue}));
        if (batch) assert.equal(await hasAnyDuplicateInputInvoice(tx, invoices), false);
        else for(const invoice of invoices) assert.equal(await hasDuplicateInputInvoice(tx,invoice),false);
        await persistVoucherRows(tx,input);
        const elapsed=performance.now()-start;
        const counts=(await db.query('SELECT (SELECT count(*) FROM dbo.ct11)::int AS detail,(SELECT count(*) FROM dbo.ct11gt)::int AS tax')).rows[0];
        assert.deepEqual(counts,{detail:size,tax:size});await db.query('ROLLBACK');
        results.push({ms:Math.round(elapsed*100)/100,queries:calls});
      }
      output.push({size,results});
    }
    console.log(JSON.stringify({label:batch?'batched duplicate check and persistence':'baseline rowwise duplicate check and persistence',samples:output}));
  } finally { await db.end(); }
}
main().catch(e=>{console.error('PK1 benchmark failed:',e.code||e.message);process.exitCode=1});
