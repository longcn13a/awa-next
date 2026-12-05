import 'reflect-metadata';
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import * as jwt from 'jsonwebtoken';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, NestFastifyApplication } from '@nestjs/platform-fastify';
import { AppModule } from '../src/app.module';
import { DatabaseService } from '../src/database/database.service';

test('legacy dropdowns require login and do not restrict results by division', async () => {
  const previous = process.env.LEGACY_AUTH_SECRET;
  process.env.LEGACY_AUTH_SECRET = 'fixture-secret';
  const app = await NestFactory.create<NestFastifyApplication>(AppModule, new FastifyAdapter(), { logger: false });
  const db = app.get(DatabaseService);
  let admin = false;
  let units = 'A, B';
  let catalogCalls = 0;
  let lastSql = '';
  let lastValues: unknown[] = [];
  db.query = (async (sql: string, values: unknown[]) => {
    if (sql.startsWith('SELECT expired_at')) return { rows: [{ expired_at: new Date(Date.now() + 60000), user_id: null }] };
    if (sql.startsWith('SELECT user_id FROM dbo.userinfo')) return { rows: [{ user_id: 1 }] };
    if (sql.startsWith('SELECT is_admin')) return { rows: [{ is_admin: admin ? 1 : 0, ma_dvcs: units }] };
    catalogCalls++; lastSql = sql; lastValues = values;
    return { rows: [{ fixture: true }] };
  }) as DatabaseService['query'];
  try {
    await app.init();
    const server = app.getHttpAdapter().getInstance();
    await server.ready();
    const token = jwt.sign({ id: 1, expiredAt: new Date(Date.now() + 60000).toISOString(), user: { user_id: 1, user_name: 'fixture', is_admin: 1 } }, 'fixture-secret@!5#', { expiresIn: '1h' });
    const get = (route: string, includeToken = true) => server.inject({ method: 'GET', url: '/dropdown/' + route, headers: includeToken ? { token } : {} });
    for (const route of ['units', 'get-dmdvcs']) {
      assert.equal((await get(route, false)).json().code, 'SYS002');
      assert.equal((await get(route)).json().code, 200);
      assert.deepEqual(lastValues, [51, 0]);
    }
    for (const route of ['materials', 'lots', 'get-dmhd', 'get-dmcc']) {
      assert.equal((await get(route)).json().code, 200, route);
      assert.ok(!lastSql.includes('unnest'));
      assert.deepEqual(lastValues.slice(-2), [51, 0]);
    }
    units = '';
    await get('materials');
    assert.deepEqual(lastValues.slice(-2), [51, 0]);
    const unscoped = ['dmnt', 'units-dvt', 'get-dmnhkh', 'get-dmphi', 'accounts', 'materials-type', 'pp-tk', 'taxs', 'get-dmkieukh', 'get-dmnhomts', 'get-dmplts', 'get-dmbp', 'get-dmcachhs', 'get-dmcachpb', 'get-dmdtpb', 'get-dmnv', 'get-dmplcc', 'get-dmtgcc', 'get-dmkieupb', 'get-dmthck', 'get-dmthue30', 'get-dmms', 'get-dmnhphi', 'get-dmnhthue', 'get-dmnhomcc', 'lotgroups-by-loai-nh?loai_nh=1', 'get-dmtktggs?form_id=fixture'];
    assert.equal(unscoped.length, 27);
    const before = catalogCalls;
    for (const route of unscoped) {
      assert.equal((await get(route, false)).json().code, 'SYS002', route);
      assert.equal((await get(route)).json().code, 200, route);
    }
    assert.equal(catalogCalls, before + unscoped.length);
    admin = true;
    for (const route of ['materials', 'lots', 'get-dmhd', 'get-dmcc', 'get-dmnv']) {
      assert.equal((await get(route)).json().code, 200, route);
      assert.ok(!lastSql.includes('unnest'));
      assert.deepEqual(lastValues.slice(-2), [51, 0]);
    }
  } finally {
    await app.close();
    if (previous === undefined) delete process.env.LEGACY_AUTH_SECRET;
    else process.env.LEGACY_AUTH_SECRET = previous;
  }
});
