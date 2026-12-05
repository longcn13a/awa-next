import 'reflect-metadata';
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import * as jwt from 'jsonwebtoken';
import { ServiceUnavailableException } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, NestFastifyApplication } from '@nestjs/platform-fastify';
import { AppModule } from '../src/app.module';
import { DatabaseService } from '../src/database/database.service';

test('rates requires a logged-in token and preserves the response envelope', async () => {
  const previous = process.env.LEGACY_AUTH_SECRET;
  process.env.LEGACY_AUTH_SECRET = 'fixture-secret';
  const app = await NestFactory.create<NestFastifyApplication>(AppModule, new FastifyAdapter(), { logger: false });
  const database = app.get(DatabaseService);
  let called = 0;
  let fail = false;
  let sessionFailure = false;
  let userActive = true;
  let userFailure = false;
  let session: Date | null = new Date(Date.now() + 60000);
  database.query = (async (sql: string, values: unknown[]) => {
    if (sql.startsWith('SELECT expired_at')) {
      if (sessionFailure) throw new ServiceUnavailableException('Database unavailable');
      return { rows: session ? [{ expired_at: session, user_id: null }] : [] };
    }
    if (sql.startsWith('SELECT user_id FROM dbo.userinfo')) {
      assert.deepEqual(values, [1, 'fixture']);
      if (userFailure) throw new ServiceUnavailableException('Database unavailable');
      return { rows: userActive ? [{ user_id: 1 }] : [] };
    }
    called++;
    assert.match(sql, /ma_nt = \$1::citext/);
    assert.deepEqual(values, ["USD'; SELECT 1; --"]);
    if (fail) throw new ServiceUnavailableException('Database unavailable');
    return { rows: [{ rate: '2.5' }] };
  }) as DatabaseService['query'];
  try {
    await app.init();
    const server = app.getHttpAdapter().getInstance();
    await server.ready();
    const sign = (data: object) => jwt.sign(data, 'fixture-secret@!5#', { expiresIn: '1h' });
    const base = { id: 1, expiredAt: new Date(Date.now() + 60000).toISOString() };
    const loggedIn = sign({ ...base, user: { user_id: 1, user_name: 'fixture' } });
    const call = (token?: string, payload: object = { ma_nt: 'USD' }) => server.inject({ method: 'PUT', url: '/system/get-rates', headers: token ? { token } : {}, payload });
    assert.equal((await call()).json().code, 'SYS002');
    assert.equal((await call('x'.repeat(40))).json().code, 'SYS003');
    assert.equal((await call(sign(base))).json().code, 'SYS030');
    assert.equal((await call(sign({ ...base, user: { user_name: 'fixture' } }))).json().code, 'SYS030');
    assert.equal((await call(sign({ ...base, expiredAt: new Date(Date.now() - 1000).toISOString(), user: { user_name: 'fixture' } }))).json().code, 'SYS004');
    session = null;
    assert.equal((await call(loggedIn)).json().code, 'SYS003');
    session = new Date(Date.now() - 1000);
    assert.equal((await call(loggedIn)).json().code, 'SYS004');
    session = new Date(Date.now() + 60000);
    sessionFailure = true;
    assert.equal((await call(loggedIn)).statusCode, 503);
    sessionFailure = false;
    userActive = false;
    assert.equal((await call(loggedIn)).json().code, 'SYS030');
    userActive = true;
    userFailure = true;
    assert.equal((await call(loggedIn)).statusCode, 503);
    userFailure = false;
    assert.equal((await call(loggedIn, {})).json().code, 'VALIDATE001');
    assert.equal((await call(loggedIn, { ma_nt: 123 })).json().code, 'VALIDATE002');
    assert.equal(called, 0);
    const ok = await call(loggedIn, { ma_nt: "USD'; SELECT 1; --" });
    assert.equal(ok.statusCode, 200);
    assert.deepEqual(ok.json(), { code: 200, message: '', data: { rate: 2.5 } });
    fail = true;
    assert.equal((await call(loggedIn, { ma_nt: "USD'; SELECT 1; --" })).statusCode, 503);
  } finally {
    await app.close();
    if (previous === undefined) delete process.env.LEGACY_AUTH_SECRET;
    else process.env.LEGACY_AUTH_SECRET = previous;
  }
});
