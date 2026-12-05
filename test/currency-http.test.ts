import 'reflect-metadata';
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import * as jwt from 'jsonwebtoken';
import { ServiceUnavailableException } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, NestFastifyApplication } from '@nestjs/platform-fastify';
import { AppModule } from '../src/app.module';
import { DatabaseService } from '../src/database/database.service';

test('currency search validates identifiers, binds values and preserves result contract', async () => {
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
    return { rows: sql.startsWith('SELECT COUNT') ? [{ total: '1' }] : [{ ma_nt: 'TEST', sl_td1: '2.25' }] };
  }) as DatabaseService['query'];
  try {
    await app.init();
    const server = app.getHttpAdapter().getInstance();
    await server.ready();
    const token = jwt.sign({ id: 1, expiredAt: new Date(Date.now() + 60000).toISOString(), user: { user_id: 1, user_name: 'fixture' } }, 'fixture-secret@!5#', { expiresIn: '1h' });
    const call = (payload: object, includeToken = true) => server.inject({ method: 'PUT', url: '/k012050/currency-list', headers: includeToken ? { token } : {}, payload });
    assert.equal((await call({}, false)).json().code, 'SYS002');
    assert.equal(calls.length, 0);
    for (const invalid of [{ select: 'ma_nt; DROP TABLE dbo.dmnt' }, { sort: 'ma_nt; DROP TABLE dbo.dmnt' }, { limit: -1 }, { limit: 1001 }, { search: 'x'.repeat(257) }]) {
      assert.equal((await call(invalid)).json().code, 'SYS051');
    }
    assert.equal(calls.length, 0);
    const result = await call({ select: 'ma_nt,sl_td1', search: "A%'_", limit: 5, skip: 2, sort: 'ma_nt DESC' });
    assert.deepEqual(result.json(), { code: 200, message: '', data: { total: 1, rows: [{ ma_nt: 'TEST', sl_td1: 2.25 }] } });
    assert.match(calls[0].sql, /SELECT ma_nt, sl_td1 FROM dbo\.dmnt/);
    assert.match(calls[0].sql, /ORDER BY ma_nt DESC LIMIT \$2 OFFSET \$3/);
    assert.deepEqual(calls[0].values, ["%A\\%'_%", 5, 2]);
    assert.deepEqual(calls[1].values, ["%A\\%'_%"]);
    assert.ok(!calls[0].sql.includes("A%'_"));
    failure = true;
    assert.equal((await call({})).statusCode, 503);
  } finally {
    await app.close();
    if (previous === undefined) delete process.env.LEGACY_AUTH_SECRET;
    else process.env.LEGACY_AUTH_SECRET = previous;
  }
});
