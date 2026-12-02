// Only for the isolated local cluster created for this integration test.
require('reflect-metadata');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { Client } = require('pg');
const CryptoJS = require('crypto-js');
const argon2 = require('argon2');
const jwt = require('jsonwebtoken');
const { NestFactory } = require('@nestjs/core');
const { FastifyAdapter } = require('@nestjs/platform-fastify');
const { AppModule } = require('../dist/app.module');

async function main() {
  if (process.env.PGHOST !== '127.0.0.1' || process.env.PGPORT !== '55433' ||
      !/^awa_auth_test[0-9]+$/.test(process.env.PGDATABASE || '') || process.env.PGUSER !== 'awa_auth_test') {
    throw new Error('Dedicated local auth test database required');
  }
  process.env.LEGACY_AUTH_SECRET = 'integration-fixture-secret';
  const db = new Client({ connectionTimeoutMillis: 5000 });
  await db.connect();
  let app;
  try {
    const target = await db.query('SELECT current_database() AS name, host(inet_server_addr()) AS host, inet_server_port() AS port');
    assert.deepEqual(target.rows[0], { name: process.env.PGDATABASE, host: '127.0.0.1', port: 55433 });
    const existing = await db.query("SELECT to_regclass('dbo.awa_auth_sessions') AS sessions, to_regclass('dbo.userinfo') AS users");
    if (existing.rows[0].sessions || existing.rows[0].users) throw new Error('Fixture tables already exist');
    await db.query('CREATE SCHEMA dbo');
    await db.query('CREATE EXTENSION citext');
    await db.query('CREATE TABLE dbo.userinfo (user_id integer PRIMARY KEY, user_name citext, e_mail citext, user_pre text, comment text, is_admin numeric, admin_root numeric, ma_dvcs text, password citext, trang_thai citext)');
    await db.query(fs.readFileSync('sql/001_auth_sessions.sql', 'utf8'));
    await db.query(fs.readFileSync('sql/002_password_hashes.sql', 'utf8'));
    const encrypted = CryptoJS.AES.encrypt('fixture-password', 'integration-fixture-secret@$!4#').toString();
    await db.query('INSERT INTO dbo.userinfo (user_id,user_name,e_mail,is_admin,admin_root,ma_dvcs,password,trang_thai) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)', [1, 'fixture-user', 'fixture@example.invalid', 0, 0, 'A,B', encrypted, '1']);

    app = await NestFactory.create(AppModule, new FastifyAdapter(), { logger: false });
    await app.init();
    const server = app.getHttpAdapter().getInstance();
    await server.ready();
    assert.deepEqual((await server.inject({ method: 'GET', url: '/health/ready' })).json(), { status: 'ok' });
    const issued = (await server.inject({ method: 'GET', url: '/auth/get-token', headers: { secret: process.env.LEGACY_AUTH_SECRET } })).json();
    assert.equal(issued.code, 200);
    const invalid = (await server.inject({ method: 'PUT', url: '/user/login', headers: { token: issued.token }, payload: { username: 'fixture-user', password: 'wrong', division: 'A' } })).json();
    assert.equal(invalid.code, 'VALIDATE004');
    assert.equal((await db.query('SELECT 1 FROM dbo.awa_password_hashes')).rowCount, 0);
    const loggedIn = (await server.inject({ method: 'PUT', url: '/user/login', headers: { token: issued.token }, payload: { username: 'fixture-user', password: 'fixture-password', division: 'B' } })).json();
    assert.equal(loggedIn.code, 200);
    assert.equal(loggedIn.data.user.user_id, 1);
    assert.equal(loggedIn.data.user.password, undefined);
    assert.equal(loggedIn.data.user.password_hash, undefined);
    await db.query('CREATE TABLE dbo.dmtgnt (ma_nt citext, ngay_ct timestamp, ty_gia numeric(19,12))');
    await db.query("INSERT INTO dbo.dmtgnt VALUES ('TEST', LOCALTIMESTAMP - interval '1 day', 2.5), ('TEST', LOCALTIMESTAMP + interval '1 day', 9), ('NULLRATE', LOCALTIMESTAMP - interval '1 day', NULL)");
    const rates = await server.inject({ method: 'PUT', url: '/system/get-rates', headers: { token: loggedIn.data.token }, payload: { ma_nt: 'TEST' } });
    assert.deepEqual(rates.json(), { code: 200, message: '', data: { rate: 2.5 } });
    const missingRate = await server.inject({ method: 'PUT', url: '/system/get-rates', headers: { token: loggedIn.data.token }, payload: { ma_nt: 'MISSING' } });
    assert.deepEqual(missingRate.json().data, { rate: 1 });
    const nullRate = await server.inject({ method: 'PUT', url: '/system/get-rates', headers: { token: loggedIn.data.token }, payload: { ma_nt: 'NULLRATE' } });
    assert.deepEqual(nullRate.json().data, { rate: 1 });
    await db.query("UPDATE dbo.userinfo SET trang_thai = '0' WHERE user_id = $1", [1]);
    const disabled = await server.inject({ method: 'PUT', url: '/system/get-rates', headers: { token: loggedIn.data.token }, payload: { ma_nt: 'TEST' } });
    assert.equal(disabled.json().code, 'SYS030');
    const disabledRefresh = await server.inject({ method: 'PUT', url: '/auth/check-token', headers: { secret: process.env.LEGACY_AUTH_SECRET }, payload: { token: loggedIn.data.token } });
    assert.equal(disabledRefresh.json().code, 'SYS030');
    await db.query("UPDATE dbo.userinfo SET trang_thai = '1' WHERE user_id = $1", [1]);
    await db.query('UPDATE dbo.userinfo SET user_name = $1 WHERE user_id = $2', ['renamed-fixture', 1]);
    assert.equal((await server.inject({ method: 'PUT', url: '/system/get-rates', headers: { token: loggedIn.data.token }, payload: { ma_nt: 'TEST' } })).json().code, 'SYS030');
    await db.query('UPDATE dbo.userinfo SET user_name = $1 WHERE user_id = $2', ['fixture-user', 1]);
    await db.query('CREATE TABLE dbo.dmnt (ma_nt citext, ten_nt citext, ten_nt2 citext, loai_tg citext, sl_td1 numeric, status citext)');
    await db.query('CREATE VIEW dbo.v_dmnt AS SELECT ma_nt, ten_nt, loai_tg FROM dbo.dmnt');
    await db.query('INSERT INTO dbo.dmnt (ma_nt, ten_nt, sl_td1, status) VALUES ($1,$2,$3,$4),($5,$6,$7,$8)', ['U%S', 'Fixture one', '2.25', '1', 'UXXS', 'Fixture two', '3', '0']);
    const currencies = await server.inject({ method: 'PUT', url: '/k012050/currency-list', headers: { token: loggedIn.data.token }, payload: { select: 'ma_nt,sl_td1', search: 'U%S', limit: 10, skip: 0, sort: 'ma_nt ASC' } });
    assert.deepEqual(currencies.json(), { code: 200, message: '', data: { total: 1, rows: [{ ma_nt: 'U%S', sl_td1: 2.25 }] } });
    const dropdown = await server.inject({ method: 'GET', url: '/k010600/currency', headers: { token: loggedIn.data.token } });
    assert.deepEqual(dropdown.json(), { code: 200, message: '', data: { rows: [{ ma_nt: 'U%S', ten_nt: 'Fixture one', ten_nt2: null }] } });
    await db.query('UPDATE dbo.userinfo SET is_admin=1 WHERE user_id=1');
    const currencyList = await server.inject({ method: 'GET', url: '/dropdown/dmnt', headers: { token: loggedIn.data.token } });
    assert.equal(currencyList.json().data.rows.length, 2);
    await db.query('CREATE TABLE dbo.dmdvcs (ma_dvcs citext, ten_dvcs citext, ten_dvcs2 citext, search citext, sl_td1 numeric)');
    await db.query('INSERT INTO dbo.dmdvcs (ma_dvcs,ten_dvcs,sl_td1) VALUES ($1,$2,$3),($4,$5,$6)', ['A%1', 'Fixture one', '2.25', 'B02', 'Fixture two', '3']);
    const units = await server.inject({ method: 'PUT', url: '/k012051/unit-list', headers: { token: loggedIn.data.token }, payload: { select: 'ma_dvcs,sl_td1', sort: 'ma_dvcs ASC' } });
    assert.deepEqual(units.json(), { code: 200, message: '', data: { total: 2, rows: [{ ma_dvcs: 'A%1', sl_td1: 2.25 }, { ma_dvcs: 'B02', sl_td1: 3 }] } });
    const unitSearch = await server.inject({ method: 'PUT', url: '/k012051/unit-list', headers: { token: loggedIn.data.token }, payload: { select: 'ma_dvcs', search: 'A%1' } });
    assert.deepEqual(unitSearch.json(), { code: 200, message: '', data: { total: 1, rows: [{ ma_dvcs: 'A%1' }] } });
    const unitDropdown = await server.inject({ method: 'GET', url: '/dropdown/get-dmdvcs', headers: { token: loggedIn.data.token } });
    assert.equal(unitDropdown.json().data.rows.length, 2);
    await db.query('CREATE TABLE dbo.v_dmdvt (ma_dvt text, ten_dvt text, ten_dvt2 text)');
    await db.query('INSERT INTO dbo.v_dmdvt (ma_dvt, ten_dvt) VALUES ($1,$2)', ['BOX', 'Box']);
    const measurements = await server.inject({ method: 'GET', url: '/dropdown/units-dvt', headers: { token: loggedIn.data.token } });
    assert.deepEqual(measurements.json().data.rows, [{ ma_dvt: 'BOX', ten_dvt: 'Box', ten_dvt2: null }]);
    await db.query('CREATE TABLE dbo.v_dmnhkh (loai_nh numeric, ma_nh text, sl_td1 numeric)');
    await db.query('INSERT INTO dbo.v_dmnhkh VALUES ($1,$2,$3),($4,$5,$6)', [1, 'A', '1.25', 2, 'B', '2.50']);
    await db.query('CREATE TABLE dbo.v_dmphi (ma_phi text, ten_phi text)');
    await db.query('INSERT INTO dbo.v_dmphi VALUES ($1,$2),($3,$4)', ['P1', 'Fixture one', 'P2', 'Fixture two']);
    const groups = await server.inject({ method: 'GET', url: '/dropdown/get-dmnhkh?loai_nh=2', headers: { token: loggedIn.data.token } });
    assert.deepEqual(groups.json().data.rows, [{ loai_nh: 2, ma_nh: 'B', sl_td1: 2.5 }]);
    const expenses = await server.inject({ method: 'GET', url: '/dropdown/get-dmphi?ma_phi=P1', headers: { token: loggedIn.data.token } });
    assert.deepEqual(expenses.json().data.rows, [{ ma_phi: 'P1', ten_phi: 'Fixture one' }]);
    await db.query('CREATE VIEW dbo.v_dmdvcs AS SELECT ma_dvcs, ten_dvcs, ten_dvcs2 FROM dbo.dmdvcs');
    await db.query('CREATE TABLE dbo.v_dmtk (tk text, ten_tk text, ten_tk2 text, loai_tk integer)');
    await db.query("INSERT INTO dbo.v_dmtk VALUES ('A','Active',NULL,1),('B','Other',NULL,2)");
    await db.query('CREATE TABLE dbo.v_dmvt (ma_vt text)');
    await db.query('CREATE TABLE dbo.v_dmloaivt (loai_vt text, ten text, ten2 text)');
    await db.query('CREATE TABLE dbo.v_dmvtgiatk (loai_cl text, ten_loai text, ten_loai2 text)');
    await db.query('CREATE TABLE dbo.v_dmthue (ma_thue text)');
    await db.query('CREATE TABLE dbo.v_dmkho (ma_kho text, ten_kho text, ten_kho2 text, status text)');
    await db.query("INSERT INTO dbo.v_dmkho VALUES ('A','Active',NULL,'1'),('B','Inactive',NULL,'0')");
    for (const table of ['dmkieukh', 'dmnhomts', 'dmplts', 'v_dmbp', 'dmcachhs', 'dmcachpb', 'dmdtpb', 'v_dmnv', 'dmplcc', 'dmkieupb']) {
      await db.query(`CREATE TABLE dbo.${table} (fixture text)`);
    }
    await db.query('CREATE TABLE dbo.v_dmthck (stt numeric, ty_le numeric)');
    await db.query('INSERT INTO dbo.v_dmthck VALUES (1, 1.25)');
    await db.query('CREATE TABLE dbo.v_dmthue30 (thue_suat numeric)');
    await db.query('INSERT INTO dbo.v_dmthue30 VALUES (10.5)');
    await db.query('CREATE TABLE dbo.v_dmms (hd_ck numeric)');
    await db.query('INSERT INTO dbo.v_dmms VALUES (1)');
    for (const route of ['units', 'accounts', 'materials', 'materials-type', 'pp-tk', 'taxs', 'lots', 'get-dmkieukh', 'get-dmnhomts', 'get-dmplts', 'get-dmbp', 'get-dmcachhs', 'get-dmcachpb', 'get-dmdtpb', 'get-dmnv', 'get-dmplcc', 'get-dmtgcc', 'get-dmkieupb', 'get-dmthck', 'get-dmthue30', 'get-dmms']) {
      const response = await server.inject({ method: 'GET', url: '/dropdown/' + route, headers: { token: loggedIn.data.token } });
      assert.equal(response.json().code, 200, route);
      if (route === 'accounts' || route === 'lots') assert.equal(response.json().data.rows.length, 1);
      if (route === 'get-dmthck') assert.equal(response.json().data.rows[0].ty_le, 1.25);
      if (route === 'get-dmthue30') assert.equal(response.json().data.rows[0].thue_suat, 10.5);
      if (route === 'get-dmms') assert.equal(response.json().data.rows[0].hd_ck, 1);
    }
    await db.query('CREATE TABLE dbo.dmhd (ma_hd text)');
    await db.query('CREATE TABLE dbo.dmcc (ma_cc_me text, ten_cc text, ten_cc2 text, ma_dvcs text)');
    await db.query('CREATE TABLE dbo.v_dmnhphi (loai_nh numeric, ten_nh text)');
    await db.query('CREATE TABLE dbo.v_dmnhthue (ma_nh text, stt numeric)');
    await db.query("INSERT INTO dbo.v_dmnhphi VALUES (1,'A'),(2,'B')");
    await db.query("INSERT INTO dbo.v_dmnhthue VALUES ('A',1),('B',2)");
    for (const route of ['get-dmhd', 'get-dmcc', 'get-dmnhphi?loai_nh=2', 'get-dmnhthue?ma_nh=B']) {
      const response = await server.inject({ method: 'GET', url: '/dropdown/' + route, headers: { token: loggedIn.data.token } });
      assert.equal(response.json().code, 200, route);
      if (route.includes('?')) assert.equal(response.json().data.rows.length, 1, route);
    }
    await db.query('CREATE TABLE dbo.dmnhomcc (nh_cc text)');
    await db.query("INSERT INTO dbo.dmnhomcc VALUES ('A'),('B')");
    await db.query('CREATE TABLE dbo.v_dmnhlot (loai_nh numeric, ma_nh text, ten_nh text, ten_nh2 text)');
    await db.query("INSERT INTO dbo.v_dmnhlot VALUES (1,'A','A',NULL),(2,'B','B',NULL)");
    await db.query('CREATE TABLE dbo.dmtktggs (loai_cl integer, status integer)');
    await db.query('INSERT INTO dbo.dmtktggs VALUES (1,1),(2,1),(4,0)');
    const tools = await server.inject({ method: 'GET', url: '/dropdown/get-dmnhomcc?loai_nh=2', headers: { token: loggedIn.data.token } });
    assert.equal(tools.json().data.rows.length, 2);
    const lotGroups = await server.inject({ method: 'GET', url: '/dropdown/lotgroups-by-loai-nh?loai_nh=2', headers: { token: loggedIn.data.token } });
    assert.equal(lotGroups.json().data.rows[0].loai_nh, 2);
    const revaluation = await server.inject({ method: 'GET', url: '/dropdown/get-dmtktggs?form_id=k030605', headers: { token: loggedIn.data.token } });
    assert.equal(revaluation.json().data.rows.length, 1);
    assert.equal(revaluation.json().data.rows[0].status, '1');
    await db.query('UPDATE dbo.userinfo SET is_admin=0 WHERE user_id=1');
    for (const table of ['v_dmbpts', 'v_dmbpcc', 'v_dmts0', 'v_dmcc0']) {
      await db.query(`CREATE TABLE dbo.${table} (ma_dvcs text, label text, kieu_kh text)`);
      await db.query(`INSERT INTO dbo.${table} VALUES ($1,$2,$3),($4,$5,$6),($7,$8,$9),($10,$11,$12)`, ['A', 'allowed', '1', 'C', 'denied', '1', '', 'blank', '1', 'AA', 'prefix', '1']);
    }
    for (const route of ['get-dmbpts', 'get-dmbpcc', 'get-dmts0', 'get-dmcc0']) {
      const list = await server.inject({ method: 'GET', url: '/dropdown/' + route, headers: { token: loggedIn.data.token } });
      assert.equal(list.json().data.rows.length, 4, route);
      const cross = await server.inject({ method: 'GET', url: '/dropdown/' + route + '?ma_dvcs=C', headers: { token: loggedIn.data.token } });
      assert.deepEqual(cross.json().data.rows.map(row => row.label), ['denied'], route);
    }
    await db.query('UPDATE dbo.userinfo SET is_admin=1 WHERE user_id=1');
    const adminScoped = await server.inject({ method: 'GET', url: '/dropdown/get-dmbpts', headers: { token: loggedIn.data.token } });
    assert.equal(adminScoped.json().data.rows.length, 4);
    await db.query("UPDATE dbo.userinfo SET is_admin=0, ma_dvcs='' WHERE user_id=1");
    const noUnits = await server.inject({ method: 'GET', url: '/dropdown/get-dmbpts', headers: { token: loggedIn.data.token } });
    assert.equal(noUnits.json().data.rows.length, 4);
    await db.query("UPDATE dbo.userinfo SET ma_dvcs='A,B' WHERE user_id=1");
    for (const table of ['v_dmlot', 'v_dmlotxuat', 'v_dmvv', 'v_dmkh', 'v_dmbpht', 'v_dmtd4', 'dmhdm', 'lsxph']) {
      await db.query(`CREATE TABLE dbo.${table} (ma_dvcs text, status text, label text, ton13 numeric, su_dung text)`);
      await db.query(`INSERT INTO dbo.${table} (ma_dvcs,status,label,ton13,su_dung) VALUES ('A','1','allowed',1,'1'),('C','1','denied',1,'1'),('AA','1','prefix',1,'1'),('','1','blank',1,'1')`);
    }
    await db.query('ALTER TABLE dbo.v_dmvt ADD COLUMN ma_dvcs text');
    await db.query("INSERT INTO dbo.v_dmvt (ma_vt,ma_dvcs) VALUES ('allowed','A'),('denied','C')");
    await db.query('ALTER TABLE dbo.v_dmkho ADD COLUMN ma_dvcs text');
    await db.query("UPDATE dbo.v_dmkho SET ma_dvcs=ma_kho");
    await db.query('ALTER TABLE dbo.dmhd ADD COLUMN ma_dvcs text');
    await db.query("INSERT INTO dbo.dmhd (ma_hd,ma_dvcs) VALUES ('A','A'),('C','C'),('AA','AA'),('blank','')");
    await db.query("INSERT INTO dbo.dmcc (ma_cc_me,ma_dvcs) VALUES ('A','A'),('C','C'),('AA','AA'),('blank','')");
    for (const route of ['materials', 'lots', 'get-dmhd', 'get-dmcc']) {
      const allowed = await server.inject({ method: 'GET', url: '/dropdown/' + route, headers: { token: loggedIn.data.token } });
      assert.equal(allowed.json().code, 200, route);
      const rows = allowed.json().data.rows;
      if (route === 'get-dmhd' || route === 'get-dmcc') assert.equal(rows.length, 4, route);
      assert.ok(rows.length > 0, route);
    }
    assert.equal((await server.inject({ method: 'GET', url: '/dropdown/get-dmnv', headers: { token: loggedIn.data.token } })).json().code, 200);
    assert.equal((await server.inject({ method: 'GET', url: '/dropdown/dmnt', headers: { token: loggedIn.data.token } })).json().code, 200);
    const unitsVisible = await server.inject({ method: 'GET', url: '/dropdown/units', headers: { token: loggedIn.data.token } });
    assert.equal(unitsVisible.json().data.rows.length, 2);
    await db.query("UPDATE dbo.userinfo SET ma_dvcs='' WHERE user_id=1");
    assert.equal((await server.inject({ method: 'GET', url: '/dropdown/get-dmhd', headers: { token: loggedIn.data.token } })).json().data.rows.length, 4);
    await db.query("UPDATE dbo.userinfo SET is_admin=1 WHERE user_id=1");
    assert.equal((await server.inject({ method: 'GET', url: '/dropdown/get-dmhd', headers: { token: loggedIn.data.token } })).json().data.rows.length, 4);
    assert.equal((await server.inject({ method: 'GET', url: '/dropdown/get-dmnv', headers: { token: loggedIn.data.token } })).json().code, 200);
    await db.query("UPDATE dbo.userinfo SET is_admin=0, ma_dvcs='A,B' WHERE user_id=1");
    for (const route of ['dmlot', 'dmlotxuat', 'get-dmvv', 'get-dmkh', 'get-dmvt', 'get-dmkho', 'get-dmbpht', 'get-dmtd4', 'get-dmhdm', 'get-lsxph']) {
      const denied = await server.inject({ method: 'GET', url: '/dropdown/' + route + '?ma_dvcs=C', headers: { token: loggedIn.data.token } });
      assert.equal(denied.json().code, 200, route);
      if (route !== 'get-dmvt' && route !== 'get-dmkho') assert.equal(denied.json().data.rows.length, 1, route);
    }
    for (const table of ['v_dmku', 'v_dmtd', 'v_dmtd2', 'v_dmtd3', 'dmtgts', 'dmmauhd30']) {
      await db.query(`CREATE TABLE dbo.${table} (fixture text)`);
    }
    for (const route of ['get-dmku', 'get-dmtd', 'get-dmtd2', 'get-dmtd3', 'get-dmtgts', 'get-dmmauhd30']) {
      const denied = await server.inject({ method: 'GET', url: '/dropdown/' + route, headers: { token: loggedIn.data.token } });
      assert.equal(denied.json().code, 200, route);
    }
    await db.query('CREATE TABLE dbo.dmts (so_the_ts text, ten_ts text, ten_ts2 text, ma_dvcs text)');
    await db.query("INSERT INTO dbo.dmts VALUES ('A','Allowed',NULL,'A'),('C','Denied',NULL,'C')");
    await db.query('CREATE TABLE dbo.v_dmtk0 (fixture text)');
    await db.query('CREATE TABLE dbo.v_dmqddvt (ma_dvt text, ten_dvt text, he_so_qd numeric, ma_vt text)');
    const assets = await server.inject({ method: 'GET', url: '/dropdown/get-dmts', headers: { token: loggedIn.data.token } });
    assert.deepEqual(assets.json().data.rows.map(row => row.so_the_ts), ['A', 'C']);
    for (const route of ['get-dmnhtk0', 'dmqdvt-by-ma-vt']) {
      assert.equal((await server.inject({ method: 'GET', url: '/dropdown/' + route, headers: { token: loggedIn.data.token } })).json().code, 200);
    }
    await db.query('CREATE TABLE dbo.fixture_effect (label text)');
    await db.query(`CREATE DOMAIN dbo.udt_para_ma_dm AS citext CHECK (length(VALUE::text) <= 128);
      CREATE DOMAIN dbo.udt_tien_nt AS numeric(16,2);
      CREATE TABLE dbo.options (name citext, value citext);
      INSERT INTO dbo.options VALUES ('M_PB_DVCS_CK','0');
      CREATE TABLE dbo.cttt20 (stt_rec citext, stt_rec_tt citext, ma_ct citext, ma_kh citext, ma_dvcs citext, ma_tt numeric, ngay_ct timestamp, han_tt numeric, tien_hd dbo.udt_tien_nt, tien_dt dbo.udt_tien_nt, ty_gia numeric);
      INSERT INTO dbo.cttt20 VALUES ('INV',NULL,'HD1','','A',0,'2024-01-01',0,100,0,1.25)`);
    for (const route of ['get-dmhd-magd1']) {
      const forbidden = await server.inject({ method: 'GET', url: '/dropdown/' + route + '?ma_dvcs=C', headers: { token: loggedIn.data.token } });
      assert.equal(forbidden.json().code, 200, route);
      const allowed = await server.inject({ method: 'GET', url: '/dropdown/' + route + '?ma_dvcs=A', headers: { token: loggedIn.data.token } });
      assert.equal(allowed.json().code, 200, route);
      assert.equal(allowed.json().data.rows.length, 1, route);
    }
    const allocation = await server.inject({ method: 'GET', url: '/dropdown/get-dmdtpbck?ma_dvcs=A', headers: { token: loggedIn.data.token } });
    assert.deepEqual(allocation.json().data.rows, []);
    assert.equal((await db.query('SELECT COUNT(*)::integer AS count FROM dbo.fixture_effect')).rows[0].count, 0);
    await db.query('CREATE TABLE dbo.dmqs (ma_dvcs text, status text)');
    await db.query("INSERT INTO dbo.dmqs VALUES ('A','1'),('C','1')");
    await db.query('CREATE TABLE dbo.v_dmqs (ma_cts text, status text)');
    await db.query("INSERT INTO dbo.v_dmqs VALUES ('PND','1')");
    await db.query('CREATE TABLE dbo.v_dmmagd (ma_ct text, ma_gd text, status text)');
    await db.query("INSERT INTO dbo.v_dmmagd VALUES ('PND','G','1')");
    await db.query('CREATE TABLE dbo.dmtk (loai_tk integer, ma_nt text, tk_cn integer)');
    await db.query("INSERT INTO dbo.dmtk VALUES (1,'USD',1),(1,'VND',0)");
    await db.query('CREATE TABLE dbo.dmpost (ma_ct text, ma_post text, ten_act text, ten_act2 text)');
    await db.query("INSERT INTO dbo.dmpost VALUES ('PXD','1','Fixture',NULL)");
    await db.query('CREATE TABLE dbo.v_dmhdsearch (ma_dvcs text, status text)');
    await db.query("INSERT INTO dbo.v_dmhdsearch VALUES ('A','1'),('C','1')");
    await db.query('ALTER TABLE dbo.v_dmkho ADD COLUMN ton_kho_vv integer');
    await db.query('UPDATE dbo.v_dmkho SET ton_kho_vv=0');
    await db.query('ALTER TABLE dbo.v_dmvt ADD COLUMN status text, ADD COLUMN vt_ton_kho integer, ADD COLUMN gia_ton integer, ADD COLUMN vt_ton_lot integer');
    await db.query("UPDATE dbo.v_dmvt SET status='1', vt_ton_kho=1, gia_ton=1, vt_ton_lot=0");
    const scopedForms = [
      ['/dropdown/get-dmqs', 2],
      ['/dropdown/warehouse-by-form-id?ma_dvcs=A&form_id=k080116', 1],
      ['/dropdown/materials-by-form-id?ma_dvcs=A&form_id=k080116', 1],
      ['/dropdown/get-dmhd-search?form_id=k080102', 2],
    ];
    for (const [url, count] of scopedForms) {
      const response = await server.inject({ method: 'GET', url, headers: { token: loggedIn.data.token } });
      assert.equal(response.json().code, 200, url);
      assert.equal(response.json().data.rows.length, count, url);
    }
    for (const url of ['/dropdown/get-dmqs?form_id=k080102', '/dropdown/get-dmmagd?form_id=k080102', '/dropdown/get-dmtk?form_id=k030610', '/dropdown/get-dmPost?form_id=k080104']) {
      assert.equal((await server.inject({ method: 'GET', url, headers: { token: loggedIn.data.token } })).json().code, 200, url);
    }
    await db.query('UPDATE dbo.userinfo SET is_admin=1 WHERE user_id=1');
    for (const url of ['/dropdown/get-dmqs?form_id=k080102', '/dropdown/get-dmmagd?form_id=k080102', '/dropdown/get-dmtk?form_id=k030610', '/dropdown/get-dmPost?form_id=k080104']) {
      const response = await server.inject({ method: 'GET', url, headers: { token: loggedIn.data.token } });
      assert.equal(response.json().code, 200, url);
      assert.equal(response.json().data.rows.length, 1, url);
    }
    for (const route of ['get-dmku', 'get-dmtd', 'get-dmtd2', 'get-dmtd3', 'get-dmtgts', 'get-dmmauhd30', 'get-dmnhtk0', 'dmqdvt-by-ma-vt']) {
      const response = await server.inject({ method: 'GET', url: '/dropdown/' + route, headers: { token: loggedIn.data.token } });
      assert.equal(response.json().code, 200, route);
    }
    await db.query('UPDATE dbo.userinfo SET is_admin=0 WHERE user_id=1');
    const missingSessionToken = jwt.sign({ id: 2147483646, expiredAt: new Date(Date.now() + 60000).toISOString(), user: { user_name: 'fixture-user' } }, 'integration-fixture-secret@!5#', { expiresIn: '1h' });
    const revoked = await server.inject({ method: 'GET', url: '/k010600/currency', headers: { token: missingSessionToken } });
    assert.equal(revoked.json().code, 'SYS003');
    const hashResult = await db.query('SELECT password_hash FROM dbo.awa_password_hashes WHERE user_id = $1', [1]);
    assert.equal(hashResult.rowCount, 1);
    assert.ok(await argon2.verify(hashResult.rows[0].password_hash, 'fixture-password'));
    assert.equal((await db.query('SELECT password::text AS password FROM dbo.userinfo WHERE user_id = $1', [1])).rows[0].password, encrypted);
    const repeat = (await server.inject({ method: 'PUT', url: '/user/login', headers: { token: issued.token }, payload: { username: 'fixture-user', password: 'fixture-password', division: 'A' } })).json();
    assert.equal(repeat.code, 200);
    const updatedEncrypted = CryptoJS.AES.encrypt('new-fixture-password', 'integration-fixture-secret@$!4#').toString();
    await db.query('UPDATE dbo.userinfo SET password = $1 WHERE user_id = $2', [updatedEncrypted, 1]);
    const stale = (await server.inject({ method: 'PUT', url: '/user/login', headers: { token: issued.token }, payload: { username: 'fixture-user', password: 'fixture-password', division: 'A' } })).json();
    assert.equal(stale.code, 'VALIDATE004');
    const changed = (await server.inject({ method: 'PUT', url: '/user/login', headers: { token: issued.token }, payload: { username: 'fixture-user', password: 'new-fixture-password', division: 'A' } })).json();
    assert.equal(changed.code, 200);
    const changedHash = await db.query('SELECT password_hash FROM dbo.awa_password_hashes WHERE user_id = $1', [1]);
    assert.ok(await argon2.verify(changedHash.rows[0].password_hash, 'new-fixture-password'));
    const expiredSession = (await server.inject({ method: 'GET', url: '/auth/get-token', headers: { secret: process.env.LEGACY_AUTH_SECRET } })).json();
    await db.query("UPDATE dbo.awa_auth_sessions SET expired_at = '2001-01-01T00:00:00Z' WHERE id = $1", [expiredSession.data.id]);
    const expiredLogin = (await server.inject({ method: 'PUT', url: '/user/login', headers: { token: expiredSession.token }, payload: { username: 'fixture-user', password: 'new-fixture-password', division: 'A' } })).json();
    assert.equal(expiredLogin.code, 'VALIDATE004');
    const stillExpired = await db.query('SELECT expired_at FROM dbo.awa_auth_sessions WHERE id = $1', [expiredSession.data.id]);
    assert.equal(stillExpired.rows[0].expired_at.toISOString(), '2001-01-01T00:00:00.000Z');
    assert.equal((await db.query('SELECT password_hash FROM dbo.awa_password_hashes WHERE user_id = $1', [1])).rows[0].password_hash, changedHash.rows[0].password_hash);
    const session = await db.query('SELECT id, updated_at, expired_at FROM dbo.awa_auth_sessions WHERE id = $1', [issued.data.id]);
    assert.equal(session.rowCount, 1);
    assert.ok(session.rows[0].expired_at > session.rows[0].updated_at);
    await db.query('INSERT INTO dbo.userinfo (user_id,user_name,is_admin,admin_root,ma_dvcs,password,trang_thai) VALUES ($1,$2,$3,$4,$5,$6,$7)', [2, 'rollback-fixture', 0, 0, 'A', encrypted, '1']);
    await db.query('INSERT INTO dbo.userinfo (user_id,user_name,is_admin,admin_root,ma_dvcs,password,trang_thai) VALUES ($1,$2,$3,$4,$5,$6,$7)', [3, 'error-fixture', 0, 0, 'A', encrypted, '1']);
    await db.query("CREATE FUNCTION dbo.test_reject_hash() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.user_id = 2 THEN RETURN NULL; END IF; IF NEW.user_id = 3 THEN RAISE EXCEPTION 'fixture database error'; END IF; RETURN NEW; END $$");
    await db.query('CREATE TRIGGER test_reject_hash BEFORE INSERT ON dbo.awa_password_hashes FOR EACH ROW EXECUTE FUNCTION dbo.test_reject_hash()');
    const rollbackToken = (await server.inject({ method: 'GET', url: '/auth/get-token', headers: { secret: process.env.LEGACY_AUTH_SECRET } })).json();
    await db.query("UPDATE dbo.awa_auth_sessions SET updated_at = '2001-01-01T00:00:00Z' WHERE id = $1", [rollbackToken.data.id]);
    const rejected = (await server.inject({ method: 'PUT', url: '/user/login', headers: { token: rollbackToken.token }, payload: { username: 'rollback-fixture', password: 'fixture-password', division: 'A' } })).json();
    assert.equal(rejected.code, 'VALIDATE004');
    const afterRejected = await db.query('SELECT updated_at FROM dbo.awa_auth_sessions WHERE id = $1', [rollbackToken.data.id]);
    assert.equal(afterRejected.rows[0].updated_at.toISOString(), '2001-01-01T00:00:00.000Z');
    assert.equal((await db.query('SELECT user_id FROM dbo.awa_password_hashes WHERE user_id = $1', [2])).rowCount, 0);
    const errorToken = (await server.inject({ method: 'GET', url: '/auth/get-token', headers: { secret: process.env.LEGACY_AUTH_SECRET } })).json();
    await db.query("UPDATE dbo.awa_auth_sessions SET updated_at = '2001-01-01T00:00:00Z' WHERE id = $1", [errorToken.data.id]);
    const failed = await server.inject({ method: 'PUT', url: '/user/login', headers: { token: errorToken.token }, payload: { username: 'error-fixture', password: 'fixture-password', division: 'A' } });
    assert.equal(failed.statusCode, 503);
    assert.equal(failed.json().message, 'Database unavailable');
    const afterFailure = await db.query('SELECT updated_at FROM dbo.awa_auth_sessions WHERE id = $1', [errorToken.data.id]);
    assert.equal(afterFailure.rows[0].updated_at.toISOString(), '2001-01-01T00:00:00.000Z');
    assert.equal((await db.query('SELECT user_id FROM dbo.awa_password_hashes WHERE user_id = $1', [3])).rowCount, 0);
    await db.query('BEGIN');
    await db.query('INSERT INTO dbo.awa_auth_sessions (id,created_at,updated_at,expired_at) VALUES ($1,now(),now(),now())', [2147483647]);
    await db.query('ROLLBACK');
    const rolledBack = await db.query('SELECT id FROM dbo.awa_auth_sessions WHERE id = $1', [2147483647]);
    assert.equal(rolledBack.rowCount, 0);
    const renewed = (await server.inject({ method: 'PUT', url: '/auth/check-token', headers: { secret: process.env.LEGACY_AUTH_SECRET }, payload: { token: changed.data.token } })).json();
    assert.equal(renewed.code, 200);
    const logout = (await server.inject({ method: 'PUT', url: '/auth/logout', headers: { token: changed.data.token } })).json();
    assert.equal(logout.code, 200);
    assert.equal((await db.query('SELECT id FROM dbo.awa_auth_sessions WHERE id = $1', [issued.data.id])).rowCount, 0);
    assert.equal((await server.inject({ method: 'GET', url: '/k010600/currency', headers: { token: renewed.data.token } })).json().code, 'SYS003');
    assert.equal((await server.inject({ method: 'PUT', url: '/auth/check-token', headers: { secret: process.env.LEGACY_AUTH_SECRET }, payload: { token: renewed.data.token } })).json().code, 'SYS003');
    assert.equal((await server.inject({ method: 'PUT', url: '/user/login', headers: { token: issued.token }, payload: { username: 'fixture-user', password: 'new-fixture-password', division: 'A' } })).json().code, 'VALIDATE004');
    console.log('Auth, currency search, stub rates, session commit and login rollback passed.');
  } finally {
    if (app) await app.close();
    await db.end();
  }
}
main().catch(error => { console.error('Auth integration test failed:', error.message); process.exitCode = 1; });
