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

test('active currencies require a live session and return legacy envelope', async () => {
  const previous = process.env.LEGACY_AUTH_SECRET;
  process.env.LEGACY_AUTH_SECRET = 'fixture-secret';
  const app = await NestFactory.create<NestFastifyApplication>(AppModule, new FastifyAdapter(), { logger: false });
  const db = app.get(DatabaseService);
  let calls = 0;
  let fail = false;
  db.query = (async (sql: string, values: unknown[]) => {
    if (sql.startsWith('SELECT expired_at')) return { rows: [{ expired_at: new Date(Date.now() + 60000), user_id: null }] };
    if (sql.startsWith('SELECT user_id FROM dbo.userinfo')) return { rows: [{ user_id: 1 }] };
    calls++;
    assert.match(sql, /FROM \(SELECT ma_nt, ten_nt, ten_nt2 FROM dbo\.dmnt WHERE status = \$1\) AS dropdown_source/);
    assert.deepEqual(values, ['1', 51, 0]);
    if (fail) throw new ServiceUnavailableException('Database unavailable');
    return { rows: [{ ma_nt: 'TEST', ten_nt: 'Fixture', ten_nt2: null }] };
  }) as DatabaseService['query'];
  try {
    await app.init();
    const server = app.getHttpAdapter().getInstance();
    await server.ready();
    const token = jwt.sign({ id: 1, expiredAt: new Date(Date.now() + 60000).toISOString(), user: { user_id: 1, user_name: 'fixture' } }, 'fixture-secret@!5#', { expiresIn: '1h' });
    const unauthorized = await server.inject({ method: 'GET', url: '/k010600/currency' });
    assert.equal(unauthorized.json().code, 'SYS002');
    assert.equal(calls, 0);
    const ok = await server.inject({ method: 'GET', url: '/k010600/currency', headers: { token } });
    assert.deepEqual(ok.json(), {
      code: 200, message: '', data: {
        rows: [{ ma_nt: 'TEST', ten_nt: 'Fixture', ten_nt2: null }],
        pagination: { limit: 50, offset: 0, hasMore: false, nextOffset: null },
      },
    });
    fail = true;
    app.get(DropdownResponseCacheInterceptor).clear();
    assert.equal((await server.inject({ method: 'GET', url: '/k010600/currency', headers: { token } })).statusCode, 503);
  } finally {
    await app.close();
    if (previous === undefined) delete process.env.LEGACY_AUTH_SECRET;
    else process.env.LEGACY_AUTH_SECRET = previous;
  }
});
