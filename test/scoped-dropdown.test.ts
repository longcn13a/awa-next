import 'reflect-metadata';
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import * as jwt from 'jsonwebtoken';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, NestFastifyApplication } from '@nestjs/platform-fastify';
import { AppModule } from '../src/app.module';
import { DatabaseService } from '../src/database/database.service';

test('dropdowns require login without restricting assigned units and retain optional filters', async () => {
  const previous = process.env.LEGACY_AUTH_SECRET;
  process.env.LEGACY_AUTH_SECRET = 'fixture-secret';
  const app = await NestFactory.create<NestFastifyApplication>(AppModule, new FastifyAdapter(), { logger: false });
  const db = app.get(DatabaseService);
  let query = '';
  let values: unknown[] = [];
  db.query = (async (sql: string, params: unknown[]) => {
    if (sql.startsWith('SELECT expired_at')) return { rows: [{ expired_at: new Date(Date.now() + 60000), user_id: null }] };
    if (sql.startsWith('SELECT user_id FROM dbo.userinfo')) return { rows: [{ user_id: 1 }] };
    query = sql; values = params;
    return { rows: [] };
  }) as DatabaseService['query'];
  db.transaction = async work => work({ query: (async (sql: string, params: unknown[]) => {
    query = sql; values = params;
    return sql.startsWith('CALL') ? { rows: [{ p_refcur: 'fixture' }] } : { rows: [{ value: 1 }] };
  }) as DatabaseService['query'] });
  try {
    await app.init();
    const server = app.getHttpAdapter().getInstance();
    await server.ready();
    const token = jwt.sign({ id: 1, expiredAt: new Date(Date.now() + 60000).toISOString(), user: { user_id: 1, user_name: 'fixture' } }, 'fixture-secret@!5#', { expiresIn: '1h' });
    const get = (url: string, authenticated = true) => server.inject({ method: 'GET', url: '/dropdown/' + url, headers: authenticated ? { token } : {} });
    for (const route of ['get-dmbpts','get-dmbpcc','get-dmts0','get-dmcc0','dmlot','dmlotxuat','get-dmvv','get-dmkh','get-dmvt','get-dmkho','get-dmbpht','get-dmtd4','get-dmhdm','get-lsxph','get-dmts']) {
      assert.equal((await get(route, false)).json().code, 'SYS002', route);
      assert.equal((await get(route)).json().code, 200, route);
      assert.deepEqual(values, [51, 0], route);
      assert.ok(!query.includes('allowed(unit)'), route);
      assert.equal((await get(route + '?ma_dvcs=C')).json().code, 200, route);
      assert.deepEqual(values, ['C', 51, 0], route);
    }
    for (const route of ['get-dmku','get-dmtd','get-dmtd2','get-dmtd3','get-dmtgts','get-dmmauhd30','get-dmnhtk0','dmqdvt-by-ma-vt']) {
      assert.equal((await get(route)).json().code, 200, route);
      assert.deepEqual(values, [51, 0], route);
    }
    for (const route of ['warehouse-by-form-id','materials-by-form-id']) {
      assert.equal((await get(route)).statusCode, 400);
      assert.equal((await get(route + '?ma_dvcs=C&form_id=k080116')).json().code, 200);
      assert.deepEqual(values, ['C', 51, 0]);
      assert.match(query, route.startsWith('warehouse') ? /ton_kho_vv = 0/ : /vt_ton_kho = 1 AND gia_ton <> 3 AND vt_ton_lot <> 1/);
    }
    assert.equal((await get('get-dmhd-magd1?ma_dvcs=C')).json().code, 200);
    assert.match(query, /FROM dbo\.cttt20/);
    assert.deepEqual(values, ['', '', 'C', 51, 0]);
    assert.equal((await get('get-dmdtpbck?ma_dvcs=C')).json().code, 200);
    assert.match(query, /SELECT CASE WHEN/);
    await get('get-dmmagd?form_id=k080102'); assert.deepEqual(values, ['%PND%', 51, 0]);
    await get('get-dmtk?form_id=k030610'); assert.match(query, /loai_tk = 1 AND ma_nt IS NOT NULL/);
    assert.equal((await get('get-dmtk?tk_cn=invalid')).statusCode, 400);
    await get('get-dmtk?tk_cn=1'); assert.deepEqual(values, [1, 51, 0]);
    await get('get-dmPost?form_id=k080104&has_all=1'); assert.deepEqual(values, ['%PXD%', 51, 0]);
    await get('get-dmqs?form_id=k080102'); assert.deepEqual(values, ['%PND%', 51, 0]);
  } finally {
    await app.close();
    if (previous === undefined) delete process.env.LEGACY_AUTH_SECRET;
    else process.env.LEGACY_AUTH_SECRET = previous;
  }
});
