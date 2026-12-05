import 'reflect-metadata';
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import * as jwt from 'jsonwebtoken';
import { ServiceUnavailableException } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, NestFastifyApplication } from '@nestjs/platform-fastify';
import { AppModule } from '../src/app.module';
import { DatabaseService } from '../src/database/database.service';
import { DropdownResponseCacheInterceptor } from '../src/catalog/dropdown/dropdown-response-cache.interceptor';

test('dropdowns require active login and return independent currency and unit results', async () => {
  const previous = process.env.LEGACY_AUTH_SECRET;
  process.env.LEGACY_AUTH_SECRET = 'fixture-secret';
  const app = await NestFactory.create<NestFastifyApplication>(AppModule, new FastifyAdapter(), { logger: false });
  const db = app.get(DatabaseService);
  let fail = false;
  let catalogCalls = 0;
  db.query = (async (sql: string, values: unknown[]) => {
    if (sql.startsWith('SELECT expired_at')) return { rows: [{ expired_at: new Date(Date.now() + 60000), user_id: null }] };
    if (sql.startsWith('SELECT user_id FROM dbo.userinfo')) return { rows: [{ user_id: 1 }] };
    if (sql.startsWith('SELECT is_admin')) return { rows: [{ is_admin: 1, ma_dvcs: 'A' }] };
    catalogCalls++;
    if (fail) throw new ServiceUnavailableException('Database unavailable');
    if (sql.includes('dbo.v_dmnhkh')) {
      assert.deepEqual(values.slice(-2), [51, 0]);
      if (sql.includes('WHERE loai_nh = $1')) assert.deepEqual(values.slice(0, -2), [2]);
      return { rows: [{ loai_nh: '2', ma_nh: 'A', sl_td1: '1.5' }] };
    }
    if (sql.includes('dbo.v_dmphi')) {
      assert.deepEqual(values.slice(-2), [51, 0]);
      if (sql.includes('WHERE ma_phi = $1')) assert.deepEqual(values.slice(0, -2), ["x' OR true --"]);
      assert.ok(!sql.includes("x' OR true --"));
      return { rows: [{ ma_phi: "x' OR true --" }] };
    }
    assert.deepEqual(values, [51, 0]);
    if (sql.includes('dbo.v_dmnt')) return { rows: [{ ma_nt: 'TEST', ten_nt: 'Currency', loai_tg: '1' }] };
    if (sql.includes('dbo.dmdvcs')) return { rows: [{ ma_dvcs: 'A', ten_dvcs: 'Unit', ten_dvcs2: null }, { ma_dvcs: 'B', ten_dvcs: 'Unit B', ten_dvcs2: null }] };
    if (sql.includes('dbo.v_dmdvt')) return { rows: [{ ma_dvt: 'BOX', ten_dvt: 'Box', ten_dvt2: null }] };
    throw new Error('Unexpected query');
  }) as DatabaseService['query'];
  try {
    await app.init();
    const server = app.getHttpAdapter().getInstance();
    await server.ready();
    const token = jwt.sign({ id: 1, expiredAt: new Date(Date.now() + 60000).toISOString(), user: { user_id: 1, user_name: 'fixture' } }, 'fixture-secret@!5#', { expiresIn: '1h' });
    const get = (url: string, authenticated = true) => server.inject({ method: 'GET', url, headers: authenticated ? { token } : {} });
    assert.equal((await get('/dropdown/dmnt', false)).json().code, 'SYS002');
    assert.equal((await get('/dropdown/get-dmdvcs', false)).json().code, 'SYS002');
    assert.equal((await get('/dropdown/units-dvt', false)).json().code, 'SYS002');
    assert.equal((await get('/dropdown/get-dmnhkh', false)).json().code, 'SYS002');
    assert.equal((await get('/dropdown/get-dmphi', false)).json().code, 'SYS002');
    assert.equal(catalogCalls, 0);
    const currencies = (await get('/dropdown/dmnt')).json();
    assert.deepEqual(currencies.data.rows, [{ ma_nt: 'TEST', ten_nt: 'Currency', loai_tg: '1' }]);
    assert.deepEqual(currencies.data.pagination, { limit: 50, offset: 0, hasMore: false, nextOffset: null });
    assert.equal((await get('/dropdown/get-dmdvcs')).json().data.rows.length, 2);
    assert.deepEqual((await get('/dropdown/units-dvt')).json().data.rows, [{ ma_dvt: 'BOX', ten_dvt: 'Box', ten_dvt2: null }]);
    assert.deepEqual((await get('/dropdown/get-dmnhkh?loai_nh=2')).json().data.rows, [{ ma_nh: 'A', loai_nh: 2, sl_td1: 1.5 }]);
    assert.equal((await get('/dropdown/get-dmnhkh')).json().data.rows.length, 1);
    assert.deepEqual((await get('/dropdown/get-dmphi?ma_phi=' + encodeURIComponent("x' OR true --"))).json().data.rows, [{ ma_phi: "x' OR true --" }]);
    assert.equal((await get('/dropdown/get-dmphi')).json().data.rows.length, 1);
    assert.equal((await get('/dropdown/get-dmnhkh?loai_nh=2abc')).statusCode, 400);
    assert.equal((await get('/dropdown/get-dmphi?ma_phi=' + 'x'.repeat(257))).statusCode, 400);
    fail = true;
    app.get(DropdownResponseCacheInterceptor).clear();
    assert.equal((await get('/dropdown/dmnt')).statusCode, 503);
    assert.equal((await get('/dropdown/get-dmdvcs')).statusCode, 503);
    assert.equal((await get('/dropdown/units-dvt')).statusCode, 503);
    assert.equal((await get('/dropdown/get-dmnhkh?loai_nh=2')).statusCode, 503);
    assert.equal((await get('/dropdown/get-dmphi?ma_phi=A')).statusCode, 503);
  } finally {
    await app.close();
    if (previous === undefined) delete process.env.LEGACY_AUTH_SECRET;
    else process.env.LEGACY_AUTH_SECRET = previous;
  }
});

test('simple dropdowns use fixed queries and reject unauthenticated access', async () => {
  const previous = process.env.LEGACY_AUTH_SECRET;
  process.env.LEGACY_AUTH_SECRET = 'fixture-secret';
  const app = await NestFactory.create<NestFastifyApplication>(AppModule, new FastifyAdapter(), { logger: false });
  const db = app.get(DatabaseService);
  const views: Record<string, string> = { units: 'v_dmdvcs', accounts: 'v_dmtk', materials: 'v_dmvt', 'materials-type': 'v_dmloaivt', 'pp-tk': 'v_dmvtgiatk', taxs: 'v_dmthue', lots: 'v_dmkho', 'get-dmkieukh': 'dmkieukh', 'get-dmnhomts': 'dmnhomts', 'get-dmplts': 'dmplts', 'get-dmbp': 'v_dmbp', 'get-dmcachhs': 'dmcachhs', 'get-dmcachpb': 'dmcachpb', 'get-dmdtpb': 'dmdtpb', 'get-dmnv': 'v_dmnv' };
  Object.assign(views, { 'get-dmplcc': 'dmplcc', 'get-dmtgcc': 'dmplcc', 'get-dmkieupb': 'dmkieupb', 'get-dmthck': 'v_dmthck', 'get-dmthue30': 'v_dmthue30', 'get-dmms': 'v_dmms', 'get-dmhd': 'dmhd', 'get-dmcc': 'dmcc' });
  let query = '';
  db.query = (async (sql: string, values: unknown[]) => {
    if (sql.startsWith('SELECT expired_at')) return { rows: [{ expired_at: new Date(Date.now() + 60000), user_id: null }] };
    if (sql.startsWith('SELECT user_id FROM dbo.userinfo')) return { rows: [{ user_id: 1 }] };
    if (sql.startsWith('SELECT is_admin')) return { rows: [{ is_admin: 1, ma_dvcs: 'A' }] };
    query = sql;
    assert.deepEqual(values, [51, 0]);
    return { rows: [{ fixture: true }] };
  }) as DatabaseService['query'];
  try {
    await app.init();
    const server = app.getHttpAdapter().getInstance();
    await server.ready();
    const token = jwt.sign({ id: 1, expiredAt: new Date(Date.now() + 60000).toISOString(), user: { user_id: 1, user_name: 'fixture' } }, 'fixture-secret@!5#', { expiresIn: '1h' });
    for (const [route, view] of Object.entries(views)) {
      assert.equal((await server.inject({ method: 'GET', url: '/dropdown/' + route })).json().code, 'SYS002');
      const response = await server.inject({ method: 'GET', url: '/dropdown/' + route, headers: { token } });
      assert.deepEqual(response.json().data.rows, [{}]);
      assert.ok(query.includes('dbo.' + view));
      if (route === 'accounts') assert.match(query, /loai_tk = 1/);
      if (route === 'lots') assert.match(query, /status = '1'/);
    }
  } finally {
    await app.close();
    if (previous === undefined) delete process.env.LEGACY_AUTH_SECRET;
    else process.env.LEGACY_AUTH_SECRET = previous;
  }
});

test('filtered group dropdowns bind input and validate types', async () => {
  const previous = process.env.LEGACY_AUTH_SECRET;
  process.env.LEGACY_AUTH_SECRET = 'fixture-secret';
  const app = await NestFactory.create<NestFastifyApplication>(AppModule, new FastifyAdapter(), { logger: false });
  const db = app.get(DatabaseService);
  let last: { sql: string; values: unknown[] } | undefined;
  db.query = (async (sql: string, values: unknown[]) => {
    if (sql.startsWith('SELECT expired_at')) return { rows: [{ expired_at: new Date(Date.now() + 60000), user_id: null }] };
    if (sql.startsWith('SELECT user_id FROM dbo.userinfo')) return { rows: [{ user_id: 1 }] };
    if (sql.startsWith('SELECT is_admin')) return { rows: [{ is_admin: 1, ma_dvcs: 'A' }] };
    last = { sql, values };
    return { rows: [{ stt: '2' }] };
  }) as DatabaseService['query'];
  try {
    await app.init();
    const server = app.getHttpAdapter().getInstance();
    await server.ready();
    const token = jwt.sign({ id: 1, expiredAt: new Date(Date.now() + 60000).toISOString(), user: { user_id: 1, user_name: 'fixture' } }, 'fixture-secret@!5#', { expiresIn: '1h' });
    for (const [url, view, value] of [
      ['/dropdown/get-dmnhphi?loai_nh=2', 'v_dmnhphi', 2],
      ['/dropdown/get-dmnhthue?ma_nh=A%27', 'v_dmnhthue', "A'"],
    ] as const) {
      assert.equal((await server.inject({ method: 'GET', url })).json().code, 'SYS002');
      const response = await server.inject({ method: 'GET', url, headers: { token } });
      assert.equal(response.json().code, 200);
      assert.ok(last?.sql.includes('dbo.' + view));
      assert.deepEqual(last?.values, [value, 51, 0]);
      if (view === 'v_dmnhthue') assert.equal(response.json().data.rows[0].stt, 2);
    }
    assert.equal((await server.inject({ method: 'GET', url: '/dropdown/get-dmnhphi?loai_nh=2x', headers: { token } })).statusCode, 400);
    assert.equal((await server.inject({ method: 'GET', url: '/dropdown/get-dmnhthue?ma_nh=' + 'x'.repeat(257), headers: { token } })).statusCode, 400);
    const ignored = await server.inject({ method: 'GET', url: '/dropdown/get-dmnhomcc?loai_nh=2', headers: { token } });
    assert.equal(ignored.json().code, 200);
    assert.match(last?.sql ?? '', /FROM \(SELECT \* FROM dbo\.dmnhomcc\) AS dropdown_source/);
    assert.deepEqual(last?.values, [51, 0]);
    assert.equal((await server.inject({ method: 'GET', url: '/dropdown/lotgroups-by-loai-nh', headers: { token } })).statusCode, 400);
    await server.inject({ method: 'GET', url: '/dropdown/lotgroups-by-loai-nh?loai_nh=2', headers: { token } });
    assert.deepEqual(last?.values, [2, 51, 0]);
    assert.equal((await server.inject({ method: 'GET', url: '/dropdown/get-dmtktggs', headers: { token } })).statusCode, 400);
    await server.inject({ method: 'GET', url: '/dropdown/get-dmtktggs?form_id=k030605', headers: { token } });
    assert.deepEqual(last?.values, [1, 4, 5, 51, 0]);
    await server.inject({ method: 'GET', url: '/dropdown/get-dmtktggs?form_id=other', headers: { token } });
    assert.deepEqual(last?.values, [51, 0]);
  } finally {
    await app.close();
    if (previous === undefined) delete process.env.LEGACY_AUTH_SECRET;
    else process.env.LEGACY_AUTH_SECRET = previous;
  }
});
