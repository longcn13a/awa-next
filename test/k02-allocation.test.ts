import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { Pool } from 'pg';
import { K020110OperationsRepository } from '../src/accounting/k020110/k020110-operations.repository';
import { K020112Repository } from '../src/accounting/k020112/k020112.repository';
import { nextDefinitionId, parseDefinition } from '../src/accounting/k020112/k020112-input';
import { K020120Repository } from '../src/accounting/k020120/k020120.repository';
import { DatabaseService } from '../src/database/database.service';

test('allocation definitions preserve decimal strings and generate fiscal dates and identifiers', () => {
  const fields = parseDefinition({ ma_bt: 'X', ten_bt: 'Chi phí', nam_bd: '2024', ky_bd: '2',
    nam_kt: '2024', ky_kt: '2', tien: '12.34' }, true);
  assert.deepEqual([fields.tien, fields.ngay_bd, fields.ngay_kt], ['12.34', '2024-02-01', '2024-02-29']);
  assert.equal(nextDefinitionId('B', 'A0000123PK2'), 'B0000124PK2');
  assert.equal(nextDefinitionId('A', 'A9999999PK2'), null);
  assert.throws(() => parseDefinition({ ma_bt: 'X', ten_bt: 'Chi phí', ky_bd: 0 }, true));
});

test('allocation and account balances work end to end on synthetic PostgreSQL', {
  skip: process.env.AWA_K02_ALLOCATION_INTEGRATION !== '1',
}, async () => {
  assert.equal(process.env.PGHOST, '127.0.0.1');
  assert.equal(process.env.PGPORT, '55436');
  assert.match(process.env.PGDATABASE ?? '', /^awa_k02_allocation_synthetic(?:_[0-9]+)?$/);
  assert.equal(process.env.PGUSER, 'awa_fixture');
  const pool = new Pool();
  const db = new DatabaseService();
  const actor = { user_id: 7, user_name: 'tester' };
  const failingActor = { ...actor, user_name: 'audit-fail' };
  try {
    assert.equal((await pool.query("SELECT to_regnamespace('dbo') AS schema")).rows[0].schema, null);
    const setupNames = 'ma_dvcs ma_bt ten_bt ten_bt2 loai_pb tk_no tk_co ma_nt ma_kh ma_bp ma_vv ma_phi ma_bpht ma_hd ma_hdm ma_ku ma_sp so_lsx ma_td ma_td2 ma_td3 ghi_chu user_name user_name0';
    const setupTimes = 'ngay_bd ngay_kt date date0';
    const amounts = 'tien tien_nt tien_pb tien_pb_nt tien_ky tien_ky_nt tien_cl tien_cl_nt';
    const columns = (names: string, type: string) => names.split(' ').map(name => name + ' ' + type).join(', ');
    await pool.query(`
      CREATE EXTENSION citext;
      CREATE SCHEMA dbo;
      CREATE TABLE dbo.userinfo(user_id integer, trang_thai citext, ma_dvcs citext, is_admin integer);
      INSERT INTO dbo.userinfo VALUES (7, '1', 'X', 0);
      CREATE TABLE dbo.dmstt(ngay_dn timestamp, ngay_ky1 timestamp);
      INSERT INTO dbo.dmstt VALUES ('2023-01-01', '2024-02-01');
      CREATE TABLE dbo.options(name citext, value citext);
      INSERT INTO dbo.options VALUES ('M_WS_ID', 'B');
      CREATE TABLE dbo.sysvar(name citext, value citext);
      CREATE TABLE dbo.userlog2 (
        date timestamp, date0 timestamp, user_name citext CHECK (user_name <> 'audit-fail'),
        menu_id citext, action citext, count integer DEFAULT 1
      );
      CREATE TABLE dbo.dmpbdk (
        stt_rec_bt citext PRIMARY KEY, nam_bd int, ky_bd int, nam_kt int, ky_kt int,
        so_ky_pb int, user_id int, user_id0 int, ${columns(setupNames, 'citext')},
        ${columns(setupTimes, 'timestamp')}, ${columns(amounts, 'numeric(16,2)')}
      );
      CREATE VIEW dbo.v_dmpbdk AS SELECT * FROM dbo.dmpbdk;
      CREATE TABLE dbo.dmtk(tk citext, ten_tk citext, ten_tk2 citext);
      CREATE TABLE dbo.ctpbdk (
        stt_rec_bt citext, stt_rec citext, ma_dvcs citext, nam integer, ky integer, ma_qs citext, ma_ct citext,
        so_ct citext, date timestamp, date0 timestamp, time citext, time0 citext, user_id int, user_id0 int,
        user_name citext, user_name0 citext, ${columns(amounts, 'numeric(16,2)')}
      );
      CREATE TABLE dbo.ct00(stt_rec citext, ma_ct citext, ma_dvcs citext);
      CREATE TABLE dbo.dmqssoct(stt_rec citext, so_ct citext);
      CREATE TABLE dbo.dmqs(ma_qs citext, transform citext, so_ct numeric);
      INSERT INTO dbo.dmqs VALUES ('BOOK', 'PK{0:000}', 3);
      CREATE TABLE dbo.cdtk(tk citext, ma_dvcs citext, nam int, du_no00 numeric(16,2), du_co00 numeric(16,2),
        tk_cn int, loai_tk int, date timestamp, user_id int);
      CREATE VIEW dbo.v_cdtk AS SELECT * FROM dbo.cdtk;
      INSERT INTO dbo.cdtk(tk,ma_dvcs,nam,du_no00,tk_cn,loai_tk) VALUES
        ('242','X',2024,3,0,1),('131','X',2024,4,1,1),('242','Y',2024,99,0,1);
    `);

    const definitions = new K020112Repository(db);
    const operations = new K020110OperationsRepository(db);
    const balances = new K020120Repository(db);
    const definition = parseDefinition({
      ma_dvcs: 'X', ma_bt: 'DEF', ten_bt: 'Phân bổ tháng', nam_bd: 2024, ky_bd: 1,
      nam_kt: 2024, ky_kt: 12, tk_no: '642', tk_co: '242', tien: '100.00', tien_nt: '20.00',
      tien_ky: '30.00', tien_ky_nt: '7.00',
    }, true);
    assert.equal(await definitions.add(definition, actor), 'ok');
    assert.equal(await definitions.add(definition, actor), 'duplicate');
    assert.equal(await definitions.update('B0000001PK2', { ten_bt: 'Tên mới' }, actor), 'ok');
    assert.equal((await definitions.get('B0000001PK2', actor))?.ten_bt, 'Tên mới');
    assert.equal((await definitions.search({ nam: 2024, ky: 2, division: 'X', select: 'v.*',
      sort: 'v.ma_dvcs, v.stt_rec_bt', limit: 10, offset: 0 }, actor)).total, 1);
    assert.equal(await definitions.add({ ...definition, ma_bt: 'REMOVE' }, actor), 'ok');
    assert.equal(await definitions.delete('B0000002PK2', actor), 'ok');
    assert.deepEqual(await operations.voucherRange('BOOK', 2), { so_ct_from: 'PK004', so_ct_to: 'PK005' });
    const key = { nam: 2024, ky: 2, stt_rec_bt: 'B0000001PK2' };
    const grid = await operations.grid(key, 'X', actor);
    assert.equal(grid.length, 1);
    assert.equal(grid[0].tien_ky, 30);
    assert.equal(grid[0].tien_cl2, 100);
    assert.deepEqual(await operations.grid(key, 'Y', actor), []);

    await pool.query(`
      INSERT INTO dbo.ctpbdk(stt_rec_bt,stt_rec,ma_dvcs,nam,ky,tien_pb,tien_ky)
      VALUES ('B0000001PK2','B2401001PK2','X',2024,1,0,90),('B0000001PK2','B2402001PK2','X',2024,2,90,10);
      INSERT INTO dbo.ct00 VALUES ('B2402001PK2','PK2','X'), ('B2402001PK2','PK1','X');
      INSERT INTO dbo.dmqssoct VALUES ('B2402001PK2','PK005');
    `);
    assert.equal(await definitions.delete(key.stt_rec_bt, actor), 'used');
    assert.equal(await operations.alreadyCalculated(key, [key.stt_rec_bt], actor), 1);
    const afterPosting = (await operations.grid(key, 'X', actor))[0];
    assert.equal(afterPosting.tien_ky, 10);
    assert.equal(afterPosting.tien_cl2, 0);
    assert.equal(afterPosting.stt_rec, 'B2402001PK2');
    await assert.rejects(operations.delete([key], failingActor), { status: 503 });
    assert.equal(await operations.alreadyCalculated(key, [key.stt_rec_bt], actor), 1);
    assert.equal(await operations.delete([key], actor), true);
    assert.equal(await operations.alreadyCalculated(key, [key.stt_rec_bt], actor), 0);
    assert.deepEqual((await pool.query('SELECT ma_ct FROM dbo.ct00')).rows, [{ ma_ct: 'PK1' }]);
    assert.equal((await pool.query('SELECT * FROM dbo.dmqssoct')).rowCount, 0);

    assert.equal((await balances.get({ tk: '242', division: 'X', year: 2024 }, actor.user_id))?.isReadOnly, false);
    assert.equal((await balances.search({ select: 'v.*', sort: 'v.tk', limit: 10, skip: 0 }, actor.user_id))?.total, 2);
    assert.equal(await balances.update({ tk: '131', division: 'X' }, { du_no00: '16.10' }, actor), 'debt');
    await assert.rejects(balances.update({ tk: '242', division: 'X' }, { du_no00: '16.10' }, failingActor), { status: 503 });
    assert.equal((await balances.get({ tk: '242', division: 'X', year: 2024 }, actor.user_id))?.du_no00, 3);
    assert.equal(await balances.update({ tk: '242', division: 'X' }, { du_no00: '16.10' }, actor), 'updated');
  } finally {
    await db.onApplicationShutdown();
    await pool.end();
  }
});