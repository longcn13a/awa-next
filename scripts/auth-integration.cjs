// Only for the isolated local cluster created for this integration test.
require('reflect-metadata');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { Client } = require('pg');
const CryptoJS = require('crypto-js');
const argon2 = require('argon2');
const { NestFactory } = require('@nestjs/core');
const { FastifyAdapter } = require('@nestjs/platform-fastify');
const { AppModule } = require('../dist/app.module');

async function main() {
  if (process.env.PGHOST !== '127.0.0.1' || process.env.PGPORT !== '55433' ||
      process.env.PGDATABASE !== 'awa_auth_test3' || process.env.PGUSER !== 'awa_auth_test') {
    throw new Error('Dedicated local auth test database required');
  }
  process.env.LEGACY_AUTH_SECRET = 'integration-fixture-secret';
  const db = new Client({ connectionTimeoutMillis: 5000 });
  await db.connect();
  let app;
  try {
    const target = await db.query('SELECT current_database() AS name, host(inet_server_addr()) AS host, inet_server_port() AS port');
    assert.deepEqual(target.rows[0], { name: 'awa_auth_test3', host: '127.0.0.1', port: 55433 });
    const existing = await db.query("SELECT to_regclass('public.awa_auth_sessions') AS sessions, to_regclass('dbo.userinfo') AS users");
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
    const issued = (await server.inject({ method: 'GET', url: '/auth/get-token', headers: { secret: process.env.LEGACY_AUTH_SECRET } })).json();
    assert.equal(issued.code, 200);
    const invalid = (await server.inject({ method: 'PUT', url: '/user/login', headers: { token: issued.token }, payload: { username: 'fixture-user', password: 'wrong', division: 'A' } })).json();
    assert.equal(invalid.code, 'VALIDATE004');
    assert.equal((await db.query('SELECT 1 FROM public.awa_password_hashes')).rowCount, 0);
    const loggedIn = (await server.inject({ method: 'PUT', url: '/user/login', headers: { token: issued.token }, payload: { username: 'fixture-user', password: 'fixture-password', division: 'B' } })).json();
    assert.equal(loggedIn.code, 200);
    assert.equal(loggedIn.data.user.user_id, 1);
    assert.equal(loggedIn.data.user.password, undefined);
    assert.equal(loggedIn.data.user.password_hash, undefined);
    const hashResult = await db.query('SELECT password_hash FROM public.awa_password_hashes WHERE user_id = $1', [1]);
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
    const changedHash = await db.query('SELECT password_hash FROM public.awa_password_hashes WHERE user_id = $1', [1]);
    assert.ok(await argon2.verify(changedHash.rows[0].password_hash, 'new-fixture-password'));
    const session = await db.query('SELECT id, updated_at, expired_at FROM public.awa_auth_sessions WHERE id = $1', [issued.data.id]);
    assert.equal(session.rowCount, 1);
    assert.ok(session.rows[0].expired_at > session.rows[0].updated_at);
    await db.query('BEGIN');
    await db.query('INSERT INTO public.awa_auth_sessions (id,created_at,updated_at,expired_at) VALUES ($1,now(),now(),now())', [2147483647]);
    await db.query('ROLLBACK');
    const rolledBack = await db.query('SELECT id FROM public.awa_auth_sessions WHERE id = $1', [2147483647]);
    assert.equal(rolledBack.rowCount, 0);
    console.log('Auth HTTP, Argon2 migration, legacy password change, session persistence and rollback passed.');
  } finally {
    if (app) await app.close();
    await db.end();
  }
}
main().catch(error => { console.error('Auth integration test failed:', error.message); process.exitCode = 1; });
