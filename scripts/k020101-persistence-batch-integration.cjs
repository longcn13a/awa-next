'use strict';
// Use only a fresh database in the dedicated local PostgreSQL test cluster.
const assert = require('node:assert/strict');
const { Client } = require('pg');
const { performance } = require('node:perf_hooks');
const { persistVoucherRows } = require('../dist/accounting/k020101/voucher-persistence');

async function main() {
  if (process.env.PGHOST !== '127.0.0.1' || process.env.PGPORT !== '55433' || process.env.PGUSER !== 'awa_auth_test' || !/^awa_auth_test[0-9]+$/.test(process.env.PGDATABASE || '')) throw new Error('Dedicated local fixture required');
  const db = new Client(); await db.connect();
  try {
    if ((await db.query("SELECT 1 FROM pg_namespace WHERE nspname='dbo'")).rowCount) throw new Error('Fixture database must be empty');
    const master = 'ma_dvcs ma_ct ma_gd ngay_ct ngay_lct so_ct ma_nt ty_gia ty_giaf t_tien_nt t_tien status dien_giai ma_qs date user_id sysflag date0 user_id0 ws_id'.split(' ');
    const detail = 'stt_rec stt_rec0 ma_ct ngay_ct so_ct ma_kh_i ma_vv_i tk_i ma_td_i ma_td2_i ma_td3_i gc_td1_i gc_td2_i gc_td3_i ma_sp ma_phi_i so_lsx_i ma_bpht_i ma_ku_i ma_hdm_i ma_td4_i dien_giaii ma_thck nh_dk ps_no_nt ps_co_nt ps_no ps_co sl_td1_i sl_td2_i sl_td3_i han_tt'.split(' ');
    const tax = 'stt_rec stt_rec0 ma_ct ngay_ct so_ct ngay_ct0 ma_nt ty_gia ty_giaf date user_id date0 user_id0 so_ct0 so_seri0 ma_kh ten_kh dia_chi ma_so_thue ma_vv ten_vt ma_thue tk_thue_no ma_td ma_td2 ma_td3 ma_phi ma_bpht ma_ms ghi_chu kh_mau_hd t_tien_nt t_tien thue_suat t_thue_nt t_thue t_tt_nt t_tt'.split(' ');
    const columns = names => names.map(name => `"${name}" text`).join(',');
    await db.query(`CREATE SCHEMA dbo; CREATE TABLE dbo.ph11(stt_rec text PRIMARY KEY,${columns(master)});
      CREATE TABLE dbo.ct11(${columns(detail)},CHECK(tk_i <> 'FAIL')); CREATE TABLE dbo.ct11gt(${columns(tax)});
      CREATE TABLE dbo.trace(n int); INSERT INTO dbo.ph11(stt_rec,so_ct) VALUES ('REC','old')`);
    const data = { sttRec:'REC', userId:7, now:new Date('2024-01-01T00:00:00Z'), master:{ ma_ct:'PK1',so_ct:"A' OR 1=1",ty_gia:'1.25' },
      detail:Array.from({length:250},(_,i)=>({ tk_i:'TK'+i, ps_no:i%3?'1.25':null, dien_giaii:'Viet '+i })),
      detailTax:Array.from({length:250},(_,i)=>({ so_ct0:'INV'+i, t_thue:i%2?'0.13':null })) };
    const snapshot = async () => ({
      master:(await db.query('SELECT row_to_json(t)::text AS v FROM dbo.ph11 t')).rows,
      detail:(await db.query('SELECT row_to_json(t)::text AS v FROM dbo.ct11 t ORDER BY stt_rec0')).rows,
      tax:(await db.query('SELECT row_to_json(t)::text AS v FROM dbo.ct11gt t ORDER BY stt_rec0')).rows,
    });
    async function run(forceRows) {
      let inserts=0; const tx={query:async(sql,values)=>{
        if (/^INSERT INTO dbo\.(ct11|ct11gt) /i.test(sql)) inserts++;
        if (forceRows && sql.includes('FROM pg_class c WHERE c.oid=to_regclass($1)')) return {rows:[{safe:false}]};
        return db.query(sql,values);
      }};
      await db.query('BEGIN'); const start=performance.now(); await persistVoucherRows(tx,data); const ms=performance.now()-start;
      const output=await snapshot(); await db.query('ROLLBACK'); return {output,inserts,ms};
    }
    const original=await run(true), batch=await run(false);
    assert.deepEqual(batch.output,original.output); assert.equal(original.inserts,500); assert.equal(batch.inserts,6);
    assert.equal(batch.output.detail[0].v.includes('0001'),true); assert.equal(batch.output.detail[249].v.includes('0250'),true);
    await db.query(`CREATE FUNCTION dbo.statement_trace() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN INSERT INTO dbo.trace VALUES (1); RETURN NULL; END $$;
      CREATE TRIGGER statement_trace AFTER INSERT ON dbo.ct11 FOR EACH STATEMENT EXECUTE FUNCTION dbo.statement_trace();`);
    const fallback=await run(false); assert.deepEqual(fallback.output,original.output); assert.equal(fallback.inserts,253);
    await db.query('BEGIN'); await persistVoucherRows(db,{...data,detail:data.detail.slice(0,3),detailTax:[]});
    assert.equal((await db.query('SELECT count(*)::int AS n FROM dbo.trace')).rows[0].n,3); await db.query('ROLLBACK');
    await db.query('BEGIN'); await assert.rejects(persistVoucherRows(db,{...data,detail:[{tk_i:'111'},{tk_i:'FAIL'}],detailTax:[]})); await db.query('ROLLBACK');
    assert.equal((await db.query('SELECT count(*)::int AS n FROM dbo.ct11')).rows[0].n,0);
    // Reproduce the exact verified trigger body and arguments used by the configured schema.
    await db.query(`DROP TRIGGER statement_trace ON dbo.ct11; CREATE SCHEMA tsqlcompat;
      CREATE FUNCTION tsqlcompat.round_smalldatetime() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE j jsonb := to_jsonb(NEW); c text; v timestamp; r timestamp; changed boolean := false;
BEGIN
  FOREACH c IN ARRAY TG_ARGV LOOP
    IF j ? c AND j->>c IS NOT NULL THEN
      v := (j->>c)::timestamp;
      r := date_trunc('minute', v + interval '30 seconds');
      IF r <> v THEN j := jsonb_set(j, ARRAY[c], to_jsonb(r)); changed := true; END IF;
    END IF;
  END LOOP;
  IF changed THEN NEW := jsonb_populate_record(NEW, j); END IF;
  RETURN NEW;
END $$;
      CREATE TRIGGER verified_date BEFORE INSERT OR UPDATE ON dbo.ct11 FOR EACH ROW EXECUTE FUNCTION tsqlcompat.round_smalldatetime('han_sd_lot','ngay_ct','ngay_ct_tc','ngay_ct0','ngay_s1_i','ngay_s2_i','ngay_td1_i');
      CREATE TRIGGER verified_date BEFORE INSERT OR UPDATE ON dbo.ct11gt FOR EACH ROW EXECUTE FUNCTION tsqlcompat.round_smalldatetime('date','date0','han_sd_lot','ngay_ct','ngay_ct0','ngay_s1','ngay_s2','ngay_td1','ngay_td2','ngay_td3')`);
    const verifiedBaseline=await run(true), verifiedBatch=await run(false);
    assert.deepEqual(verifiedBatch.output,verifiedBaseline.output); assert.equal(verifiedBatch.inserts,6);
    // A WHEN expression can have side effects; it must not be assumed row-local.
    await db.query(`DROP TRIGGER verified_date ON dbo.ct11;
      CREATE TRIGGER conditional_date BEFORE INSERT OR UPDATE ON dbo.ct11 FOR EACH ROW WHEN (NEW.stt_rec <> '')
        EXECUTE FUNCTION tsqlcompat.round_smalldatetime('han_sd_lot','ngay_ct','ngay_ct_tc','ngay_ct0','ngay_s1_i','ngay_s2_i','ngay_td1_i')`);
    const conditional=await run(false); assert.deepEqual(conditional.output,verifiedBaseline.output); assert.equal(conditional.inserts,253);
    // Even a function with the expected name must not be batched if its body differs.
    await db.query(`CREATE OR REPLACE FUNCTION tsqlcompat.round_smalldatetime() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RETURN NEW; END $$;
      CREATE TRIGGER unexpected_row BEFORE INSERT ON dbo.ct11gt FOR EACH ROW EXECUTE FUNCTION tsqlcompat.round_smalldatetime()`);
    const unverified=await run(false); assert.deepEqual(unverified.output,original.output); assert.equal(unverified.inserts,500);
    console.log(`PK1 batch parity/trigger/rollback passed; INSERT statements 500 -> 6; local fixture ${original.ms.toFixed(1)}ms -> ${batch.ms.toFixed(1)}ms (single run)`);
  } finally { await db.end(); }
}
main().catch(e=>{console.error('PK1 batch fixture failed:',e.code||e.message);process.exitCode=1});
