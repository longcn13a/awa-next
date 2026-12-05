import 'reflect-metadata';
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import * as CryptoJS from 'crypto-js';
import * as argon2 from 'argon2';
import * as jwt from 'jsonwebtoken';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, NestFastifyApplication } from '@nestjs/platform-fastify';
import { AppModule } from '../src/app.module';
import { AuthService } from '../src/auth/auth.service';
import { DatabaseService } from '../src/database/database.service';
import { ServiceUnavailableException } from '@nestjs/common';

test('token and login HTTP contract, authorization and failure paths', async () => {
  const previous = process.env.LEGACY_AUTH_SECRET;
  process.env.LEGACY_AUTH_SECRET = 'test-only-secret';
  const app = await NestFactory.create<NestFastifyApplication>(AppModule, new FastifyAdapter(), { logger: false });
  const database = app.get(DatabaseService);
  let session: Record<string, unknown> | undefined;
  const otherSessions = new Map<number, Record<string, unknown>>();
  let queryCount = 0;
  let encrypted = CryptoJS.AES.encrypt('test-password', 'test-only-secret@$!4#').toString();
  let storedHash: string | null = null;
  let fingerprint: string | null = null;
  let rejectUpgrade = false;
  let failSessionQuery = false;
  database.query = (async (sql: string, values: unknown[]) => {
    queryCount++;
    if (sql.startsWith('INSERT INTO dbo.awa_password_hashes')) {
      assert.equal(values[3], encrypted);
      if (rejectUpgrade) return { rows: [] };
      storedHash = values[1] as string;
      fingerprint = values[2] as string;
      return { rows: [{ user_id: 1 }] };
    }
    if (sql.startsWith('INSERT')) {
      assert.match(sql, /created_at, updated_at, expired_at, user_id\) VALUES \(\$1, \$1, \$2, NULL\)/);
      session = { id: 1, createdAt: values[0], updatedAt: values[0], expiredAt: values[1], user_id: null };
      return { rows: [{ id: 1, createdAt: values[0], updatedAt: values[0], expiredAt: values[1] }] };
    }
    if (sql.startsWith('SELECT expired_at')) {
      if (failSessionQuery) throw new ServiceUnavailableException('Database unavailable');
      const requestedId = values[0] as number;
      const found = requestedId === 1 ? session : otherSessions.get(requestedId);
      return { rows: found ? [{ expired_at: found.expiredAt, user_id: found.user_id ?? null }] : [] };
    }
    if (sql.startsWith('SELECT user_id FROM dbo.userinfo')) {
      assert.deepEqual(values, [1, 'example']);
      return { rows: [{ user_id: 1 }] };
    }
    if (sql.startsWith('DELETE')) {
      if (failSessionQuery) throw new ServiceUnavailableException('Database unavailable');
      if (sql.includes('WHERE user_id = $1')) {
        assert.deepEqual(values, [1]);
        const deleted: { id: number }[] = [];
        if (session?.user_id === values[0]) {
          deleted.push({ id: 1 });
          session = undefined;
        }
        for (const [id, row] of otherSessions) {
          if (row.user_id === values[0]) {
            deleted.push({ id });
            otherSessions.delete(id);
          }
        }
        return { rows: deleted };
      }
      assert.deepEqual(values, [1]);
      const existed = !!session;
      session = undefined;
      return { rows: existed ? [{ id: 1 }] : [] };
    }
    if (sql.startsWith('SELECT')) {
      assert.deepEqual(values, ['example']);
      return { rows: [{ user_id: 1, user_name: 'example', user_pre: null, comment: null, is_admin: '0', admin_root: '0', ma_dvcs: 'A, B', password: encrypted, password_hash: storedHash, legacy_fingerprint: fingerprint }] };
    }
    if (sql.startsWith('UPDATE')) {
      assert.equal(values[0], 1);
      assert.match(sql, /expired_at > CURRENT_TIMESTAMP/);
      assert.match(sql, /user_id IS NULL OR user_id = \$4/);
      if (!session || (session.expiredAt as Date).getTime() <= Date.now()) return { rows: [] };
      if (session.user_id !== null && session.user_id !== values[3]) return { rows: [] };
      session = { ...session, updatedAt: values[1], expiredAt: values[2], user_id: values[3] };
      return { rows: [{ id: 1, createdAt: session.createdAt, updatedAt: session.updatedAt, expiredAt: session.expiredAt }] };
    }
    throw new Error('Unexpected SQL');
  }) as DatabaseService['query'];
  database.transaction = async work => work(database);

  try {
    await app.init();
    const server = app.getHttpAdapter().getInstance();
    await server.ready();
    const request = (method: 'GET' | 'PUT', url: string, headers: Record<string, string> = {}, payload?: object) => server.inject({ method, url, headers, payload });
    const denied = await request('GET', '/auth/get-token', { secret: 'wrong' });
    assert.equal(denied.statusCode, 200);
    assert.equal(denied.json().code, 'SYS008');
    assert.equal(queryCount, 0);

    const issued = (await request('GET', '/auth/get-token', { secret: 'test-only-secret' })).json();
    assert.equal(issued.code, 200);
    assert.equal(typeof issued.token, 'string');
    const token = issued.token as string;
    const expiredToken = jwt.sign({ id: 1, expiredAt: new Date(Date.now() - 1000).toISOString() }, 'test-only-secret@!5#', { expiresIn: '1h' });
    assert.equal((await request('PUT', '/user/login', { token: expiredToken }, { username: 'example', password: 'test-password', division: 'A' })).json().code, 'SYS004');
    assert.equal((await request('PUT', '/user/login')).json().code, 'SYS002');
    assert.equal((await request('PUT', '/user/login', { token: 'x'.repeat(40) })).json().code, 'SYS003');
    assert.equal((await request('PUT', '/user/login', { token }, { password: 'x' })).json().code, 'USER001');
    assert.equal((await request('PUT', '/user/login', { token }, { username: 'example', password: 'wrong', division: 'A' })).json().code, 'VALIDATE004');
    assert.equal((await request('PUT', '/user/login', { token }, { username: 'example', password: 'test-password', division: 'C' })).json().code, 'USER003');
    assert.equal((await request('PUT', '/user/login', { token }, { username: 'example', password: 'test-password' })).json().code, 'USER003');
    assert.equal(storedHash, null);
    const loggedIn = (await request('PUT', '/user/login', { token }, { username: 'example', password: 'test-password', division: 'B' })).json();
    assert.equal(loggedIn.code, 200);
    assert.equal(loggedIn.data.user.user_id, 1);
    assert.equal(session?.user_id, 1);
    assert.equal(loggedIn.data.user.password, undefined);
    assert.equal(loggedIn.data.user.password_hash, undefined);
    assert.equal(loggedIn.data.user.legacy_fingerprint, undefined);
    assert.equal(typeof loggedIn.data.token, 'string');
    assert.ok(storedHash);
    assert.ok(await argon2.verify(storedHash, 'test-password'));
    const firstHash = storedHash;
    assert.equal((await request('PUT', '/user/login', { token }, { username: 'example', password: 'test-password', division: 'A' })).json().code, 200);
    assert.equal(storedHash, firstHash);
    encrypted = CryptoJS.AES.encrypt('new-password', 'test-only-secret@$!4#').toString();
    assert.equal((await request('PUT', '/user/login', { token }, { username: 'example', password: 'test-password', division: 'A' })).json().code, 'VALIDATE004');
    assert.equal((await request('PUT', '/user/login', { token }, { username: 'example', password: 'new-password', division: 'A' })).json().code, 200);
    assert.ok(storedHash && await argon2.verify(storedHash, 'new-password'));
    encrypted = CryptoJS.AES.encrypt('another-password', 'test-only-secret@$!4#').toString();
    rejectUpgrade = true;
    assert.equal((await request('PUT', '/user/login', { token }, { username: 'example', password: 'another-password', division: 'A' })).json().code, 'VALIDATE004');
    rejectUpgrade = false;
    session.user_id = 2;
    assert.equal((await request('PUT', '/auth/check-token', { secret: 'test-only-secret' }, { token: loggedIn.data.token })).json().code, 'SYS030');
    assert.equal((await request('PUT', '/user/login', { token }, { username: 'example', password: 'another-password', division: 'A' })).json().code, 'VALIDATE004');
    assert.equal(session.user_id, 2);
    session.user_id = 1;
    assert.equal((await request('PUT', '/auth/check-token', { secret: 'test-only-secret' }, { token })).json().code, 'SYS030');
    const refreshed = (await request('PUT', '/auth/check-token', { secret: 'test-only-secret' }, { token: loggedIn.data.token })).json();
    assert.equal(typeof refreshed.data.token, 'string');
    assert.equal((jwt.decode(refreshed.data.token) as jwt.JwtPayload).expiredAt, (session?.expiredAt as Date).toISOString());
    assert.equal((await request('PUT', '/auth/check-token', { secret: 'test-only-secret' }, { token: expiredToken })).json().code, 'SYS004');
    failSessionQuery = true;
    assert.equal((await request('PUT', '/auth/check-token', { secret: 'test-only-secret' }, { token })).statusCode, 503);
    assert.equal((await request('PUT', '/auth/logout', { token: loggedIn.data.token })).statusCode, 503);
    failSessionQuery = false;
    if (!session) throw new Error('Expected fixture session');
    session.expiredAt = new Date(Date.now() - 1000);
    assert.equal((await request('PUT', '/auth/check-token', { secret: 'test-only-secret' }, { token })).json().code, 'SYS004');
    rejectUpgrade = false;
    assert.equal((await request('PUT', '/user/login', { token }, { username: 'example', password: 'another-password', division: 'A' })).json().code, 'VALIDATE004');
    assert.ok((session.expiredAt as Date).getTime() < Date.now());
    assert.equal((await request('PUT', '/auth/logout')).json().code, 'SYS002');
    assert.equal((await request('PUT', '/auth/logout', { token: 'x'.repeat(40) })).json().code, 'SYS003');
    assert.equal((await request('PUT', '/auth/logout', { token: loggedIn.data.token })).json().code, 200);
    assert.equal((await request('PUT', '/auth/logout', { token: loggedIn.data.token })).json().code, 'SYS003');
    assert.equal((await request('PUT', '/auth/check-token', { secret: 'test-only-secret' }, { token })).json().code, 'SYS003');
    assert.equal((await request('GET', '/k010600/currency', { token: loggedIn.data.token })).json().code, 'SYS003');
    assert.equal((await request('PUT', '/user/login', { token }, { username: 'example', password: 'another-password', division: 'A' })).json().code, 'VALIDATE004');

    const expires = new Date(Date.now() + 60000);
    otherSessions.set(2, { id: 2, expiredAt: expires, user_id: 1 });
    otherSessions.set(3, { id: 3, expiredAt: expires, user_id: 2 });
    otherSessions.set(4, { id: 4, expiredAt: expires, user_id: null });
    const userSessionToken = jwt.sign(
      { id: 2, expiredAt: expires.toISOString(), user: { user_id: 1, user_name: 'example' } },
      'test-only-secret@!5#',
      { expiresIn: '1h' },
    );
    const legacyToken = jwt.sign(
      { id: 4, expiredAt: expires.toISOString(), user: { user_id: 1, user_name: 'example' } },
      'test-only-secret@!5#',
      { expiresIn: '1h' },
    );
    assert.equal((await request('PUT', '/auth/check-token', { secret: 'test-only-secret' }, { token: userSessionToken })).json().code, 200);
    assert.equal((await request('PUT', '/auth/check-token', { secret: 'test-only-secret' }, { token: legacyToken })).json().code, 200);
    assert.equal(await app.get(AuthService).revokeSessionsForUser(1), 1);
    assert.equal(otherSessions.has(2), false);
    assert.equal(otherSessions.has(3), true);
    assert.equal(otherSessions.has(4), true);
    assert.equal((await request('PUT', '/auth/check-token', { secret: 'test-only-secret' }, { token: userSessionToken })).json().code, 'SYS003');
    assert.equal((await request('PUT', '/auth/check-token', { secret: 'test-only-secret' }, { token: legacyToken })).json().code, 200);
  } finally {
    await app.close();
    if (previous === undefined) delete process.env.LEGACY_AUTH_SECRET;
    else process.env.LEGACY_AUTH_SECRET = previous;
  }
});
