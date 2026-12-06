import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { Pool } from 'pg';
import { DatabaseService } from '../src/database/database.service';
import { K020110CalculationRepository } from '../src/accounting/k020110/k020110-calculation.repository';
import { parseAllocation } from '../src/accounting/k020110/k020110-input';

const row = { stt_rec_bt: 'TEST1', nam: 2026, ky: 1, ma_dvcs: 'T1', tk_no: '642',
  tk_co: '242', tien_ky: '123.45', ngay_ct: '2026-01-01', ghi_chu: "Ghi chú thử" };
const parse = (...rows: object[]) => parseAllocation({ ma_qs: 'TEST', Detail: JSON.stringify(rows) });

test('allocation rejects mixed periods, duplicate source keys and excess decimal precision', () => {
  assert.throws(() => parse(row, { ...row, stt_rec_bt: 'TEST2', ky: 2 }));
  assert.throws(() => parse(row, { ...row, stt_rec_bt: 'test1' }));
  assert.throws(() => parse({ ...row, tien_ky: '1.234' }));
  assert.equal(parse(row).rows[0].tien_ky, '123.45');
});

test('K020110 commits and replaces postings, and rolls everything back on audit failure',
  { skip: process.env.AWA_K020110_INTEGRATION !== '1' }, async () => {
    assert.equal(process.env.PGHOST, '127.0.0.1');
    assert.ok(['55436', '55437'].includes(process.env.PGPORT ?? ''));
    assert.equal(process.env.PGDATABASE, 'awa_k020110_synthetic');
    assert.equal(process.env.PGUSER, 'awa_fixture');
    const pool = new Pool();
    const db = new DatabaseService();
    const repository = new K020110CalculationRepository(db);
    try {
      const check = await pool.query("SELECT to_regnamespace('dbo') AS schema");
      assert.equal(check.rows[0].schema, null, 'Integration requires a fresh synthetic database');
      const dimensions = 'ma_kh ma_bp ma_bpht ma_vv ma_hd ma_hdm ma_ku ma_phi so_lsx ma_sp ma_td ma_td2 ma_td3'
        .split(' ').map(name => name + ' citext').join(', ');
      const amounts = 'tien tien_nt tien_pb tien_pb_nt tien_cl tien_cl_nt tien_ky tien_ky_nt'
        .split(' ').map(name => name + ' numeric(16,2)').join(', ');
      await pool.query(`
        CREATE EXTENSION citext;
        CREATE SCHEMA dbo;
        CREATE DOMAIN dbo.udt_para_ma_dm AS citext;
        CREATE TABLE dbo.ctpbdk (
          stt_rec_bt citext, stt_rec citext, nam integer, ky integer, nam_bd integer, ky_bd integer,
          ma_dvcs citext, tk_no citext, tk_co citext, ma_nt citext, ${amounts}, ${dimensions},
          ngay_ct timestamp, so_ct citext, ma_ct citext, ma_qs citext, ghi_chu citext, status citext,
          date0 timestamp, time0 citext, user_id0 integer, date timestamp, time citext, user_id integer
        );
        CREATE TABLE dbo.ct00 (
          stt_rec citext, stt_rec0 citext, ma_ct citext, ngay_ct timestamp, ngay_lct timestamp,
          so_ct citext, ma_qs citext, dien_giai citext, dien_giai0 citext, nh_dk citext,
          tk citext, tk_du citext, ma_nt citext, ps_no_nt numeric, ps_co_nt numeric, ps_no numeric,
          ps_co numeric, ma_dvcs citext, ${dimensions}, status citext, date0 timestamp, time0 citext,
          user_id0 integer, date timestamp, time citext, user_id integer
        );
        CREATE TABLE dbo.dmqs (ma_qs citext, transform citext, so_ct numeric(16,0));
        CREATE TABLE dbo.cthhd (ma_qs citext, so_ct citext);
        CREATE TABLE dbo.dmqssoct (stt_rec citext PRIMARY KEY, ma_qs citext, so_ct citext);
        CREATE TABLE dbo.dmpbdk (stt_rec_bt citext, ten_bt citext);
        CREATE TABLE dbo.options (name citext, value citext);
        CREATE TABLE dbo.sysvar (name citext, value citext);
        CREATE TABLE dbo.userinfo (user_id integer, is_admin integer, ma_dvcs citext, trang_thai citext);
        CREATE TABLE dbo.userlog2 (
          date timestamp, date0 timestamp, user_name citext CHECK (user_name <> 'fail'),
          menu_id citext, action citext, count integer DEFAULT 1
        );
        INSERT INTO dbo.userinfo VALUES (1, 0, 'T1', '1');
        INSERT INTO dbo.dmqs VALUES ('TEST', 'T{0:000}', 0);
        INSERT INTO dbo.dmpbdk VALUES ('TEST1', 'Phân bổ thử');
      `);
      const run = async (user: string, ...entries: object[]) => {
        const { book, rows } = parse(...entries);
        await repository.calculate(book, rows, { user_id: 1, user_name: user });
      };
      const state = async () => (await pool.query(`
        SELECT (SELECT jsonb_agg(to_jsonb(a) ORDER BY stt_rec) FROM dbo.ctpbdk a) AS allocations,
          (SELECT jsonb_agg(to_jsonb(p) ORDER BY stt_rec, tk) FROM dbo.ct00 p) AS postings,
          (SELECT jsonb_agg(to_jsonb(n) ORDER BY stt_rec) FROM dbo.dmqssoct n) AS numbers,
          (SELECT so_ct::text FROM dbo.dmqs) AS latest,
          (SELECT jsonb_agg(to_jsonb(l) ORDER BY user_name) FROM dbo.userlog2 l) AS audit
      `)).rows[0];

      await assert.rejects(run('tester', { ...row, ma_dvcs: 'T2' }), { status: 403 });
      await run('tester', row);
      const initial = await state();
      assert.equal(initial.allocations[0].stt_rec, 'A2601001PK2');
      assert.equal(initial.allocations[0].ghi_chu, 'Ghi chú thử');
      assert.equal(initial.postings.length, 2);
      assert.ok(initial.postings.every((p: { dien_giai: string }) => p.dien_giai === 'Phân bổ thử'));
      assert.deepEqual(initial.postings.map((p: { ps_no: number; ps_co: number }) => [p.ps_no, p.ps_co]), [[0, 123.45], [123.45, 0]]);
      assert.equal(initial.latest, '1');
      assert.equal(initial.numbers[0].so_ct, 'T001');
      assert.equal(initial.audit[0].count, 1);

      await run('tester', { ...row, tien_ky: '74.25' }, { ...row, stt_rec_bt: 'TEST2' });
      const committed = await state();
      assert.deepEqual(committed.allocations.map((a: { stt_rec: string }) => a.stt_rec), ['A2601001PK2', 'A2601002PK2']);
      assert.equal(committed.postings.length, 4);
      assert.equal(committed.latest, '3');
      assert.equal(committed.numbers[0].so_ct, 'T002');
      assert.equal(committed.numbers[1].so_ct, 'T003');
      assert.equal(committed.audit[0].count, 2);

      await assert.rejects(run('fail', { ...row, tien_ky: '999.00' }, { ...row, stt_rec_bt: 'TEST3' }), { status: 503 });
      assert.deepEqual(await state(), committed);
    } finally {
      await db.onApplicationShutdown();
      await pool.end();
    }
  });
