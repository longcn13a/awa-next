'use strict';
const assert = require('node:assert/strict');
const { Client } = require('pg');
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
    await db.query(`CREATE SCHEMA dbo; CREATE TABLE dbo.ph11 (stt_rec text PRIMARY KEY, ${columns(master)}); CREATE TABLE dbo.ct11 (${columns(detail)}, CHECK (tk_i <> 'FAIL')); CREATE TABLE dbo.ct11gt (${columns(tax)}); INSERT INTO dbo.ph11(stt_rec,so_ct) VALUES ('TEST','old'); INSERT INTO dbo.ct11(stt_rec,tk_i) VALUES ('TEST','old-detail'); INSERT INTO dbo.ct11gt(stt_rec,so_ct0) VALUES ('TEST','old-tax')`);
    const base = { sttRec: 'TEST', userId: 7, now: new Date('2024-01-01T00:00:00Z'), master: { ma_ct: 'PK1', so_ct: "A' OR 1=1", ty_gia: '1.25' }, detail: [{ tk_i: '111', ps_no: '1.25' }], detailTax: [{ so_ct0: 'invoice', t_thue: '0.12' }] };
    await db.query('BEGIN'); await persistVoucherRows(db, base); await db.query('COMMIT');
    assert.deepEqual((await db.query('SELECT so_ct,ty_gia,ty_giaf FROM dbo.ph11')).rows[0], { so_ct: "A' OR 1=1", ty_gia: '1.25', ty_giaf: '1.25' });
    assert.deepEqual((await db.query('SELECT tk_i,ps_no,stt_rec0 FROM dbo.ct11')).rows[0], { tk_i: '111', ps_no: '1.25', stt_rec0: '0001' });
    assert.equal((await db.query('SELECT so_ct0 FROM dbo.ct11gt')).rows[0].so_ct0, 'invoice');
    await db.query('BEGIN'); await persistVoucherRows(db, { ...base, detail: [], detailTax: [] }); await db.query('COMMIT');
    assert.equal((await db.query('SELECT count(*)::int AS n FROM dbo.ct11')).rows[0].n, 1);
    assert.equal((await db.query('SELECT count(*)::int AS n FROM dbo.ct11gt')).rows[0].n, 1);
    await db.query('BEGIN');
    await assert.rejects(persistVoucherRows(db, { ...base, master: { ...base.master, so_ct: 'changed' }, detail: [{ tk_i: 'FAIL' }] }));
    await db.query('ROLLBACK');
    assert.equal((await db.query('SELECT so_ct FROM dbo.ph11')).rows[0].so_ct, "A' OR 1=1");
    assert.equal((await db.query('SELECT tk_i FROM dbo.ct11')).rows[0].tk_i, '111');
    await db.query('BEGIN'); await assert.rejects(persistVoucherRows(db, { ...base, sttRec: 'MISSING' })); await db.query('ROLLBACK');
    console.log('K020101 persistence commit, preservation and rollback passed');
  } finally { await db.end(); }
}
main().catch(error => { console.error('Persistence fixture failed:', error.code || error.message); process.exitCode = 1; });
