import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { Pool } from 'pg';
import { K020425Repository } from '../src/accounting/k020425/k020425.repository';
import { DatabaseService } from '../src/database/database.service';

test('K020425 calculates both ledger sides within the selected unit and rolls back on audit failure',
  { skip: process.env.AWA_K020425_INTEGRATION !== '1' }, async () => {
    assert.equal(process.env.PGHOST, '127.0.0.1');
    assert.ok(['55436', '55437'].includes(process.env.PGPORT ?? ''));
    assert.equal(process.env.PGDATABASE, 'awa_k020425_synthetic');
    assert.equal(process.env.PGUSER, 'awa_fixture');
    const pool = new Pool();
    const db = new DatabaseService();
    const repository = new K020425Repository(db);
    try {
      assert.equal((await pool.query("SELECT to_regnamespace('dbo') AS schema")).rows[0].schema, null);
      await pool.query(`
        CREATE EXTENSION citext;
        CREATE SCHEMA dbo;
        CREATE DOMAIN dbo.udt_tien AS numeric(16,2);
        CREATE DOMAIN dbo.udt_tien_nt AS numeric(16,2);
        CREATE TABLE dbo.dmstt (ngay_dn date);
        CREATE TABLE dbo.userinfo (user_id int, is_admin int, ma_dvcs citext);
        CREATE TABLE dbo.dmcltg (id int, stt int, nam int, tk citext, tk_cltg citext, ten_bt citext,
          ma_nt citext, ty_gia numeric, ma_qs citext, stt_rec01 citext, so_ct01 citext,
          date1 date, time1 citext, user_id1 int, date2 date, time2 citext, user_id2 int);
        CREATE TABLE dbo.dmtk (tk citext, loai_tk int, tk_cn int, nh_tk0 citext, ma_nt citext,
          ma_phi citext, ma_px citext, ma_bpht citext);
        CREATE TABLE dbo.dmnt (ma_nt citext, loai_tg int);
        CREATE TABLE dbo.dmtgntcl (ma_nt citext, nam int, ky int, ty_gia numeric);
        CREATE TABLE dbo.dmtgntcl_1 (stt_rec citext, ma_nt citext, nam int, ky int, tk citext, ty_gia numeric,
          date date, time citext, user_id int, date0 date, time0 citext, user_id0 int, user_name citext,
          user_name0 citext, search citext);
        CREATE TABLE dbo.dmcltgct (nam int, ky int, stt_rec citext, tk citext, tk_cltg citext, ma_nt citext,
          ty_gia numeric, tien_nt numeric, tien numeric, tien_cltg numeric, stt int);
        CREATE TABLE dbo.options (name citext, value citext);
        CREATE TABLE dbo.sysvar (name citext, value citext);
        CREATE TABLE dbo.cdtk (nam int, tk citext, ma_dvcs citext, du_no00 numeric, du_co00 numeric,
          du_no_nt00 numeric, du_co_nt00 numeric);
        CREATE TABLE dbo.cdkh (LIKE dbo.cdtk, ma_kh citext);
        CREATE TABLE dbo.ct00 (stt_rec citext, ma_qs citext, so_ct citext, ma_ct citext, ngay_ct date,
          ngay_lct date, dien_giai citext, dien_giai0 citext, nh_dk citext, stt_rec0 citext, ps_no numeric,
          ps_co numeric, ps_no_nt numeric, ps_co_nt numeric, ty_gia numeric, tk citext, tk_du citext,
          ma_dvcs citext, ma_kh citext, ma_nt citext, ma_phi citext, ma_px citext, ma_bpht citext,
          date date, time citext, user_id int, date0 date, time0 citext, user_id0 int);
        CREATE TABLE dbo.userlog2 (date timestamp, date0 timestamp, user_name citext CHECK(user_name <> 'fail'),
          menu_id citext, action citext, count int DEFAULT 1);
        INSERT INTO dbo.dmstt VALUES ('2026-01-01');
        INSERT INTO dbo.userinfo VALUES (1,0,'A');
        INSERT INTO dbo.dmcltg (id,stt,nam,tk,tk_cltg,ten_bt,ma_nt,ty_gia,so_ct01)
          VALUES (1,1,2026,'112','413','Exchange','USD',0,'001');
        INSERT INTO dbo.dmtk (tk,loai_tk,tk_cn,ma_nt) VALUES ('112',1,0,'USD'), ('413',1,0,'VND');
        INSERT INTO dbo.dmnt VALUES ('USD',1);
        INSERT INTO dbo.dmtgntcl VALUES ('USD',2026,1,25);
        INSERT INTO dbo.cdtk VALUES (2026,'112','A',200,0,10,0), (2026,'112','B',1000,0,100,0);
        INSERT INTO dbo.sysvar VALUES ('M_ROUND','2'), ('M_ROUND_TY_GIA','4');
      `);
      const input = { year: 2026, period: 1, unit: 'A' };
      const run = (user_name: string, unit = 'A') => repository.calculate({ ...input, unit }, [1], 'BOOK', { user_id: 1, user_name });
      await assert.rejects(run('fixture', 'B'), { status: 403 });
      assert.equal(await run('fixture'), true);
      const state = async () => (await pool.query(`SELECT
        (SELECT jsonb_agg(to_jsonb(p) ORDER BY tk) FROM dbo.ct00 p) AS postings,
        (SELECT jsonb_agg(to_jsonb(a) ORDER BY id) FROM dbo.dmcltg a) AS definitions,
        (SELECT jsonb_agg(to_jsonb(d) ORDER BY stt_rec) FROM dbo.dmcltgct d) AS details,
        (SELECT jsonb_agg(to_jsonb(r) ORDER BY stt_rec) FROM dbo.dmtgntcl_1 r) AS rates,
        (SELECT count(*)::int FROM dbo.userlog2) AS audits`)).rows[0];
      const committed = await state();
      assert.deepEqual(committed.postings.map((row: { tk: string; ps_no: number; ps_co: number }) =>
        [row.tk, row.ps_no, row.ps_co]), [['112', 50, 0], ['413', 0, 50]]);
      assert.equal(committed.details[0].tien_cltg, 50);
      assert.equal(committed.definitions[0].stt_rec01, 'A2601001PK8');
      assert.equal(committed.rates[0].ty_gia, 25);
      assert.equal(committed.audits, 1);
      await pool.query("UPDATE dbo.dmtgntcl SET ty_gia = 26");
      await assert.rejects(run('fail'), { status: 503 });
      assert.deepEqual(await state(), committed);
      await pool.query("UPDATE dbo.ct00 SET ma_dvcs = 'B'");
      const foreign = await state();
      await assert.rejects(run('fixture'), { status: 409 });
      assert.deepEqual(await state(), foreign);
    } finally {
      await db.onApplicationShutdown();
      await pool.end();
    }
  });
