import 'reflect-metadata';
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import * as jwt from 'jsonwebtoken';
import { ServiceUnavailableException } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, NestFastifyApplication } from '@nestjs/platform-fastify';
import { AppModule } from '../src/app.module';
import { DatabaseService } from '../src/database/database.service';

test('unit search allows all units for logged-in users and binds untrusted inputs', async () => {
  const previous = process.env.LEGACY_AUTH_SECRET;
  process.env.LEGACY_AUTH_SECRET = 'fixture-secret';
  const app = await NestFactory.create<NestFastifyApplication>(AppModule, new FastifyAdapter(), { logger: false });
  const db = app.get(DatabaseService);
  const calls: Array<{ sql: string; values: unknown[] }> = [];
  let failure = false;
  db.query = (async (sql: string, values: unknown[]) => {
    if (sql.startsWith('SELECT expired_at')) return { rows: [{ expired_at: new Date(Date.now() + 60000), user_id: null }] };
    if (sql.startsWith('SELECT user_id FROM dbo.userinfo')) return { rows: [{ user_id: 1 }] };
    calls.push({ sql, values });
    if (failure) throw new ServiceUnavailableException('Database unavailable');
    return { rows: sql.startsWith('SELECT COUNT') ? [{ total: '2' }] : [{ ma_dvcs: 'A', sl_td1: '2.25' }, { ma_dvcs: 'B', sl_td1: '3' }] };
  }) as DatabaseService['query'];
  try {
    await app.init();
    const server = app.getHttpAdapter().getInstance();
    await server.ready();
    const token = jwt.sign({ id: 1, expiredAt: new Date(Date.now() + 60000).toISOString(), user: { user_id: 1, user_name: 'fixture' } }, 'fixture-secret@!5#', { expiresIn: '1h' });
    const call = (payload: object, includeToken = true) => server.inject({ method: 'PUT', url: '/k012051/unit-list', headers: includeToken ? { token } : {}, payload });
    assert.equal((await call({}, false)).json().code, 'SYS002');
    assert.equal(calls.length, 0);
    for (const invalid of [{ select: 'ma_dvcs; DROP TABLE dbo.dmdvcs' }, { sort: 'ma_dvcs; DROP TABLE dbo.dmdvcs' }, { select: 'ma_nt' }, { limit: 1001 }, { search: 'x'.repeat(257) }]) {
      assert.equal((await call(invalid)).json().code, 'SYS051');
    }
    assert.equal(calls.length, 0);
    const result = await call({ select: 'ma_dvcs,sl_td1', search: "A%'_", limit: 5, skip: 2, sort: 'ma_dvcs DESC' });
    assert.deepEqual(result.json(), { code: 200, message: '', data: { total: 2, rows: [{ ma_dvcs: 'A', sl_td1: 2.25 }, { ma_dvcs: 'B', sl_td1: 3 }] } });
    assert.match(calls[0].sql, /SELECT ma_dvcs, sl_td1 FROM dbo\.dmdvcs/);
    assert.match(calls[0].sql, /ma_dvcs LIKE \$1 OR ten_dvcs LIKE \$1 OR ten_dvcs2 LIKE \$1 OR search LIKE \$1/);
    assert.deepEqual(calls[0].values, ["%A\\%'_%", 5, 2]);
    assert.ok(!calls[0].sql.includes("A%'_"));
    calls.length = 0;
    await call({});
    assert.match(calls[0].sql, /WHERE 1=1 ORDER BY ten_dvcs ASC/);
    assert.deepEqual(calls[0].values, [10, 0]);
    failure = true;
    assert.equal((await call({})).statusCode, 503);
  } finally {
    await app.close();
    if (previous === undefined) delete process.env.LEGACY_AUTH_SECRET;
    else process.env.LEGACY_AUTH_SECRET = previous;
  }
});
