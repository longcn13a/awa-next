import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Pool } from 'pg';
import { accountFlags, accountTextFields, K021901Repository } from '../src/accounting/k021901/k021901.repository';
import { K027000Repository } from '../src/accounting/k027000/k027000.repository';
import { K021904Repository } from '../src/accounting/k021904/k021904.repository';
import { K022101Repository } from '../src/accounting/k022101/k022101.repository';
import { K022105Repository } from '../src/accounting/k022105/k022105.repository';
import { MenuPermissionService } from '../src/auth/menu-permission.service';
import { DatabaseService } from '../src/database/database.service';

const months = Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, '0'));
const references = ['stt_rec', 'so_ct', 'ma_qs'].flatMap(prefix => months.map(month => prefix + month + ' citext'));
const flags = 'kc_ma_bpht kc_ma_hd kc_ma_phi kc_ma_hdm kc_ma_sp kc_so_lsx kc_ma_td kc_ma_td2 kc_ma_td3 kc_ma_vv kc_vv_yn kc_td_yn kc_gt_vv'
  .split(' ').map(field => field + ' integer');
const dimensions = 'ma_vv ma_bpht ma_phi ma_hd ma_hdm ma_sp so_lsx ma_td ma_td2 ma_td3 ma_kh'
  .split(' ').map(field => field + ' citext');
const actor = { user_id: 1, user_name: 'tester' };

test('K02 closing catalogs and posted closing read/delete run against a disposable PostgreSQL schema',
  { skip: process.env.AWA_K02_CLOSING_INTEGRATION !== '1' }, async () => {
    assert.equal(process.env.PGHOST, '127.0.0.1');
    assert.equal(process.env.PGPORT, '55436');
    assert.match(process.env.PGDATABASE ?? '', /^awa_k02_closing_synthetic(?:_[0-9]+)?$/);
    assert.equal(process.env.PGUSER, 'awa_fixture');
    const pool = new Pool();
    const db = new DatabaseService();
    try {
      assert.equal((await pool.query("SELECT to_regnamespace('dbo') AS schema")).rows[0].schema, null);
      await pool.query(`
        CREATE EXTENSION citext;
        CREATE SCHEMA dbo;
        CREATE TABLE dbo.sysvar (name citext, value citext);
        CREATE TABLE dbo.userinfo (user_id integer, user_name citext, is_admin integer, ma_dvcs citext, trang_thai citext, r_edit text);
        INSERT INTO dbo.userinfo VALUES (1, 'tester', 0, 'D1', '1', '02.21.05');
        CREATE TABLE dbo.userlog2 (date timestamp, date0 timestamp, user_name citext CHECK(user_name <> 'reject'),
          menu_id citext, action citext, count integer DEFAULT 1);
        CREATE TABLE dbo.dmdm (ma_dm citext, table_name citext, doi_ma citext, xoa_table citext);
        INSERT INTO dbo.dmdm VALUES ('dmbpht','dmbpht','ma_bpht','dept_usage'), ('dmtk0','dmtk0','tk0','account_usage');
        CREATE TABLE dbo.dept_usage (ma_bpht citext);
        CREATE TABLE dbo.account_usage (tk0 citext);
        CREATE TABLE dbo.dmbpht (ma_bpht citext, ten_bpht citext, ten_bpht2 citext, ma_dvcs citext, tk_dd citext,
          ma_tra_cuu citext, status citext, status2 citext, date timestamp, date0 timestamp,
          user_id integer, user_id0 integer, user_name citext, user_name0 citext);
        CREATE VIEW dbo.v_dmbpht AS SELECT * FROM dbo.dmbpht;
        CREATE TABLE dbo.dmtk0 (tk0 citext, ${accountTextFields.map(column => column + ' citext').join(', ')},
          ${accountFlags.map(column => column + (column === 'status' ? ' citext' : ' numeric')).join(', ')},
          loai_tk numeric, date timestamp, date0 timestamp, user_id integer, user_id0 integer,
          user_name citext, user_name0 citext);
        CREATE VIEW dbo.v_dmtk0 AS SELECT * FROM dbo.dmtk0;
        CREATE TABLE dbo.dmnhtk0 (ma_nh citext, ten_nh citext, ten_nh2 citext, user_name citext, date timestamp);
        CREATE VIEW dbo.v_dmnhtk0 AS SELECT * FROM dbo.dmnhtk0;
        INSERT INTO dbo.dmnhtk0 (ma_nh, ten_nh, ten_nh2) VALUES ('A', 'First', 'Keep'), ('B', 'Second', 'Keep');
        CREATE TABLE dbo.dmkc (stt_rec integer GENERATED ALWAYS AS IDENTITY, stt_kc citext, nam numeric(4,0),
          stt numeric(3,0), loai_kc numeric, ten_bt citext, ten_bt2 citext, tk_no citext, tk_co citext,
          date timestamp, date0 timestamp, time citext, time0 citext, user_id integer, user_id0 integer,
          status citext, th_kc citext, ${flags.join(', ')}, ${references.join(', ')});
        CREATE TABLE dbo.dmkcctsoct (stt_kc citext, nam numeric(4,0), stt numeric(3,0), ma_dvcs citext,
          ${references.join(', ')});
        CREATE TABLE dbo.ct00 (stt_rec citext, stt_rec0 citext, nh_dk citext, nh_dkc citext, ma_ct citext,
          ma_dvcs citext, ngay_ct timestamp, so_ct citext, tk citext, tk_du citext, ps_no numeric, ps_co numeric,
          date timestamp, time citext, user_id integer, date0 timestamp, time0 citext, user_id0 integer,
          ${dimensions.join(', ')});
        CREATE TABLE dbo.dmstt (ngay_dn timestamp);
        INSERT INTO dbo.dmstt VALUES ('2024-01-01');
        CREATE TABLE dbo.dmtk (tk citext, ten_tk citext, ten_tk2 citext);
        CREATE TABLE dbo.dmkh (ma_kh citext, ten_kh citext, ten_kh2 citext);
      `);

      const groups = new K021904Repository(db);
      assert.equal(await groups.update('A', 'Updated', undefined, actor.user_name), true);
      assert.deepEqual(await groups.search({ search: 'updated', select: 'ten_nh,ten_nh2' }),
        { rows: [{ ten_nh: 'Updated', ten_nh2: 'Keep' }], total: 1 });
      await assert.rejects(groups.update('A', 'Rolled back', 'Attempt', 'reject'), { status: 503 });
      assert.deepEqual(await groups.search({ search: 'updated', select: 'ten_nh,ten_nh2' }),
        { rows: [{ ten_nh: 'Updated', ten_nh2: 'Keep' }], total: 1 });

      const departments = new K027000Repository(db);
      const dept = { ten_bpht: 'Blue Team', ma_dvcs: 'D1', tk_dd: '141' };
      assert.equal(await departments.create('BLUE', dept, actor), 'success');
      assert.equal(await departments.create('OTHER', { ...dept, ma_dvcs: 'D2' }, actor), 'forbidden');
      assert.deepEqual(await departments.search({ search: 'blue', select: 'ma_bpht' }, actor),
        { rows: [{ ma_bpht: 'BLUE' }], total: 1 });
      assert.equal((await departments.get('BLUE', actor) as { isReadOnly: boolean }).isReadOnly, false);
      await pool.query("INSERT INTO dbo.dept_usage VALUES ('BLUE')");
      assert.equal((await departments.get('BLUE', actor) as { isReadOnly: boolean }).isReadOnly, true);
      assert.equal(await departments.update('BLUE', 'RED', {}, actor), 'used');
      assert.equal(await departments.delete('BLUE', actor), 'used');
      await pool.query('DELETE FROM dbo.dept_usage');
      assert.equal(await departments.update('BLUE', 'RED', { ten_bpht: 'Red Team' }, actor), 'success');
      assert.equal(await departments.delete('RED', actor), 'success');

      const accounts = new K021901Repository(db);
      assert.equal(await accounts.create('66A', { ma_nt: 'VND', ten_tk0: 'Account' }, actor), 'success');
      assert.equal(await accounts.create('66A1', { ma_nt: 'VND' }, actor), 'conflict');
      assert.equal(await accounts.create('66A', { ma_nt: 'VND' }, actor), 'exists');
      assert.equal(await accounts.update('66A', { ten_tk0: 'Renamed' }, actor), 'success');
      assert.equal((await accounts.get('66A')).ten_tk0, 'Renamed');
      await pool.query("INSERT INTO dbo.account_usage VALUES ('66A')");
      assert.equal(await accounts.delete('66A', actor), 'used');
      await pool.query('DELETE FROM dbo.account_usage');
      assert.equal(await accounts.delete('66A', actor), 'success');

      const definitions = new K022101Repository(db);
      await definitions.add({ nam: 2025, stt: 1, ten_bt: 'Transfer', tk_no: '633', tk_co: '421' }, actor);
      const rows = await definitions.grid(2026, true, actor);
      assert.equal(rows.length, 1);
      assert.equal(rows[0].stt_kc, 'KC000000001');
      await pool.query(`UPDATE dbo.dmkc SET stt_rec02 = 'P1' WHERE nam = 2026;
        INSERT INTO dbo.ct00 (stt_rec, ma_ct, ma_dvcs, ngay_ct, tk, tk_du, ps_no, ps_co)
          VALUES ('P1', 'PK3', 'D1', '2026-02-28', '633', '421', 12, 0),
            ('P1', 'PK3', 'D2', '2026-02-28', '633', '421', 12, 0)`);
      assert.equal(await definitions.delete(rows[0].stt_rec, actor), 'used');
      await assert.rejects(definitions.grid(2026, true, actor), { status: 409 });

      const closings = new K022105Repository(db, new MenuPermissionService(db));
      const period = { year: 2026, from: 2, to: 2, unit: 'D1' };
      assert.equal((await closings.master(period, actor))[0].stt_rec02, 'P1');
      assert.equal((await closings.detail(period, 'KC000000001', actor)).length, 1);
      assert.equal(await closings.check(period, ['KC000000001'], actor), true);
      await assert.rejects(closings.delete(period, ['KC000000001'], { ...actor, user_name: 'reject' }), { status: 503 });
      assert.equal(await closings.check(period, ['KC000000001'], actor), true);
      assert.equal(await closings.delete(period, ['KC000000001'], actor), true);
      assert.equal(await closings.check(period, ['KC000000001'], actor), false);
      assert.deepEqual((await pool.query('SELECT ma_dvcs FROM dbo.ct00')).rows, [{ ma_dvcs: 'D2' }]);
    } finally {
      await db.onApplicationShutdown();
      await pool.end();
    }
  });
