import 'reflect-metadata';
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import * as jwt from 'jsonwebtoken';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, NestFastifyApplication } from '@nestjs/platform-fastify';
import { AppModule } from '../src/app.module';
import { DatabaseService } from '../src/database/database.service';

test('dropdown scope is read from database, not from token or requested unit', async () => {
  const previous = process.env.LEGACY_AUTH_SECRET;
  process.env.LEGACY_AUTH_SECRET = 'fixture-secret';
  const app = await NestFactory.create<NestFastifyApplication>(AppModule, new FastifyAdapter(), { logger: false });
  const db = app.get(DatabaseService);
  let admin = false;
  let scope = 'A, B';
  let query = '';
  let values: unknown[] = [];
  db.query = (async (sql: string, params: unknown[]) => {
    if (sql.startsWith('SELECT expired_at')) return { rows: [{ expired_at: new Date(Date.now() + 60000) }] };
    if (sql.startsWith('SELECT user_id FROM dbo.userinfo')) return { rows: [{ user_id: 1 }] };
    if (sql.startsWith('SELECT is_admin')) return { rows: [{ is_admin: admin ? 1 : 0, ma_dvcs: scope }] };
    query = sql; values = params;
    return { rows: [] };
  }) as DatabaseService['query'];
  try {
    await app.init();
    const server = app.getHttpAdapter().getInstance();
    await server.ready();
    const token = jwt.sign({ id: 1, expiredAt: new Date(Date.now() + 60000).toISOString(), user: { user_id: 1, user_name: 'fixture', is_admin: 1, ma_dvcs: 'C' } }, 'fixture-secret@!5#', { expiresIn: '1h' });
    for (const route of ['get-dmbpts', 'get-dmbpcc', 'get-dmts0', 'get-dmcc0']) {
      assert.equal((await server.inject({ method: 'GET', url: '/dropdown/' + route })).json().code, 'SYS002');
      const response = await server.inject({ method: 'GET', url: '/dropdown/' + route + '?ma_dvcs=C', headers: { token } });
      assert.equal(response.json().code, 200);
      assert.match(query, /unnest\(\$1::text\[\]\)/);
      assert.deepEqual(values, [['A', 'B'], 'C']);
    }
    scope = '';
    await server.inject({ method: 'GET', url: '/dropdown/get-dmbpts', headers: { token } });
    assert.deepEqual(values, [[]]);
    scope = 'A';
    for (const route of ['dmlot', 'dmlotxuat', 'get-dmvv', 'get-dmkh', 'get-dmvt', 'get-dmkho', 'get-dmbpht', 'get-dmtd4', 'get-dmhdm', 'get-lsxph', 'get-dmts']) {
      const response = await server.inject({ method: 'GET', url: '/dropdown/' + route + '?ma_dvcs=C', headers: { token } });
      assert.equal(response.json().code, 200, route);
      assert.deepEqual(values, [['A'], 'C'], route);
    }
    for (const route of ['get-dmku', 'get-dmtd', 'get-dmtd2', 'get-dmtd3', 'get-dmtgts', 'get-dmmauhd30', 'get-dmnhtk0', 'dmqdvt-by-ma-vt']) {
      assert.equal((await server.inject({ method: 'GET', url: '/dropdown/' + route, headers: { token } })).statusCode, 403, route);
    }
    for (const route of ['warehouse-by-form-id', 'materials-by-form-id']) {
      assert.equal((await server.inject({ method: 'GET', url: '/dropdown/' + route, headers: { token } })).statusCode, 400);
      assert.equal((await server.inject({ method: 'GET', url: '/dropdown/' + route + '?ma_dvcs=C&form_id=k080116', headers: { token } })).json().code, 200);
      assert.deepEqual(values, [['A'], 'C']);
      assert.match(query, route.startsWith('warehouse') ? /ton_kho_vv = 0/ : /vt_ton_kho = 1 AND gia_ton <> 3 AND vt_ton_lot <> 1/);
    }
    const restricted = await server.inject({ method: 'GET', url: '/dropdown/get-dmhd-magd1?ma_dvcs=C', headers: { token } });
    assert.equal(restricted.statusCode, 403);
    assert.equal((await server.inject({ method: 'GET', url: '/dropdown/get-dmdtpbck', headers: { token } })).statusCode, 403);
    admin = true;
    await server.inject({ method: 'GET', url: '/dropdown/get-dmbpts', headers: { token } });
    assert.deepEqual(values, []);
    assert.ok(!query.includes('unnest'));
    for (const route of ['get-dmku', 'get-dmtd', 'get-dmtd2', 'get-dmtd3', 'get-dmtgts', 'get-dmmauhd30', 'get-dmnhtk0', 'dmqdvt-by-ma-vt']) {
      assert.equal((await server.inject({ method: 'GET', url: '/dropdown/' + route, headers: { token } })).json().code, 200, route);
      assert.deepEqual(values, [], route);
    }
    await server.inject({ method: 'GET', url: '/dropdown/get-dmmagd?form_id=k080102', headers: { token } });
    assert.deepEqual(values, ['%PND%']);
    await server.inject({ method: 'GET', url: '/dropdown/get-dmtk?form_id=k030610', headers: { token } });
    assert.match(query, /loai_tk = 1 AND ma_nt IS NOT NULL/);
    assert.equal((await server.inject({ method: 'GET', url: '/dropdown/get-dmtk?tk_cn=invalid', headers: { token } })).statusCode, 400);
    await server.inject({ method: 'GET', url: '/dropdown/get-dmtk?tk_cn=1', headers: { token } });
    assert.deepEqual(values, [1]);
    await server.inject({ method: 'GET', url: '/dropdown/get-dmPost?form_id=k080104&has_all=1', headers: { token } });
    assert.deepEqual(values, ['%PXD%']);
    assert.match(query, /UNION SELECT/);
    await server.inject({ method: 'GET', url: '/dropdown/get-dmqs?form_id=k080102', headers: { token } });
    assert.deepEqual(values, ['%PND%']);
  } finally {
    await app.close();
    if (previous === undefined) delete process.env.LEGACY_AUTH_SECRET;
    else process.env.LEGACY_AUTH_SECRET = previous;
  }
});
