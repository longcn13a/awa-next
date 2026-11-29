// Only for the isolated local cluster created for this integration test.
require('reflect-metadata');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { Client } = require('pg');
const CryptoJS = require('crypto-js');
const argon2 = require('argon2');
const jwt = require('jsonwebtoken');
const { NestFactory } = require('@nestjs/core');
const { FastifyAdapter } = require('@nestjs/platform-fastify');
const { AppModule } = require('../dist/app.module');

async function main() {
  if (process.env.PGHOST !== '127.0.0.1' || process.env.PGPORT !== '55433' ||
      !/^awa_auth_test[0-9]+$/.test(process.env.PGDATABASE || '') || process.env.PGUSER !== 'awa_auth_test') {
    throw new Error('Dedicated local auth test database required');
  }
  process.env.LEGACY_AUTH_SECRET = 'integration-fixture-secret';
  const db = new Client({ connectionTimeoutMillis: 5000 });
  await db.connect();
  let app;
  try {
    const target = await db.query('SELECT current_database() AS name, host(inet_server_addr()) AS host, inet_server_port() AS port');
    assert.deepEqual(target.rows[0], { name: process.env.PGDATABASE, host: '127.0.0.1', port: 55433 });
    const existing = await db.query("SELECT to_regclass('dbo.awa_auth_sessions') AS sessions, to_regclass('dbo.userinfo') AS users");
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
    assert.equal((await db.query('SELECT 1 FROM dbo.awa_password_hashes')).rowCount, 0);
    const loggedIn = (await server.inject({ method: 'PUT', url: '/user/login', headers: { token: issued.token }, payload: { username: 'fixture-user', password: 'fixture-password', division: 'B' } })).json();
    assert.equal(loggedIn.code, 200);
    assert.equal(loggedIn.data.user.user_id, 1);
    assert.equal(loggedIn.data.user.password, undefined);
    assert.equal(loggedIn.data.user.password_hash, undefined);
    await db.query('CREATE FUNCTION dbo.getrates(citext, timestamp without time zone) RETURNS numeric LANGUAGE sql AS $$ SELECT 2.5::numeric $$');
    const rates = await server.inject({ method: 'PUT', url: '/system/get-rates', headers: { token: loggedIn.data.token }, payload: { ma_nt: 'TEST' } });
    assert.deepEqual(rates.json(), { code: 200, message: '', data: { rate: 2.5 } });
    await db.query('CREATE TABLE dbo.dmnt (ma_nt citext, ten_nt citext, ten_nt2 citext, sl_td1 numeric, status citext)');
    await db.query('INSERT INTO dbo.dmnt (ma_nt, ten_nt, sl_td1, status) VALUES ($1,$2,$3,$4),($5,$6,$7,$8)', ['U%S', 'Fixture one', '2.25', '1', 'UXXS', 'Fixture two', '3', '0']);
    const currencies = await server.inject({ method: 'PUT', url: '/k012050/currency-list', headers: { token: loggedIn.data.token }, payload: { select: 'ma_nt,sl_td1', search: 'U%S', limit: 10, skip: 0, sort: 'ma_nt ASC' } });
    assert.deepEqual(currencies.json(), { code: 200, message: '', data: { total: 1, rows: [{ ma_nt: 'U%S', sl_td1: 2.25 }] } });
    const dropdown = await server.inject({ method: 'GET', url: '/k010600/currency', headers: { token: loggedIn.data.token } });
    assert.deepEqual(dropdown.json(), { code: 200, message: '', data: { rows: [{ ma_nt: 'U%S', ten_nt: 'Fixture one', ten_nt2: null }] } });
    await db.query('CREATE TABLE dbo.dmdvcs (ma_dvcs citext, ten_dvcs citext, ten_dvcs2 citext, search citext, sl_td1 numeric)');
    await db.query('INSERT INTO dbo.dmdvcs (ma_dvcs,ten_dvcs,sl_td1) VALUES ($1,$2,$3),($4,$5,$6)', ['A%1', 'Fixture one', '2.25', 'B02', 'Fixture two', '3']);
    const units = await server.inject({ method: 'PUT', url: '/k012051/unit-list', headers: { token: loggedIn.data.token }, payload: { select: 'ma_dvcs,sl_td1', sort: 'ma_dvcs ASC' } });
    assert.deepEqual(units.json(), { code: 200, message: '', data: { total: 2, rows: [{ ma_dvcs: 'A%1', sl_td1: 2.25 }, { ma_dvcs: 'B02', sl_td1: 3 }] } });
    const unitSearch = await server.inject({ method: 'PUT', url: '/k012051/unit-list', headers: { token: loggedIn.data.token }, payload: { select: 'ma_dvcs', search: 'A%1' } });
    assert.deepEqual(unitSearch.json(), { code: 200, message: '', data: { total: 1, rows: [{ ma_dvcs: 'A%1' }] } });
    const missingSessionToken = jwt.sign({ id: 2147483646, expiredAt: new Date(Date.now() + 60000).toISOString(), user: { user_name: 'fixture-user' } }, 'integration-fixture-secret@!5#', { expiresIn: '1h' });
    const revoked = await server.inject({ method: 'GET', url: '/k010600/currency', headers: { token: missingSessionToken } });
    assert.equal(revoked.json().code, 'SYS003');
    const hashResult = await db.query('SELECT password_hash FROM dbo.awa_password_hashes WHERE user_id = $1', [1]);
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
    const changedHash = await db.query('SELECT password_hash FROM dbo.awa_password_hashes WHERE user_id = $1', [1]);
    assert.ok(await argon2.verify(changedHash.rows[0].password_hash, 'new-fixture-password'));
    const session = await db.query('SELECT id, updated_at, expired_at FROM dbo.awa_auth_sessions WHERE id = $1', [issued.data.id]);
    assert.equal(session.rowCount, 1);
    assert.ok(session.rows[0].expired_at > session.rows[0].updated_at);
    await db.query('INSERT INTO dbo.userinfo (user_id,user_name,is_admin,admin_root,ma_dvcs,password,trang_thai) VALUES ($1,$2,$3,$4,$5,$6,$7)', [2, 'rollback-fixture', 0, 0, 'A', encrypted, '1']);
    await db.query('INSERT INTO dbo.userinfo (user_id,user_name,is_admin,admin_root,ma_dvcs,password,trang_thai) VALUES ($1,$2,$3,$4,$5,$6,$7)', [3, 'error-fixture', 0, 0, 'A', encrypted, '1']);
    await db.query("CREATE FUNCTION dbo.test_reject_hash() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.user_id = 2 THEN RETURN NULL; END IF; IF NEW.user_id = 3 THEN RAISE EXCEPTION 'fixture database error'; END IF; RETURN NEW; END $$");
    await db.query('CREATE TRIGGER test_reject_hash BEFORE INSERT ON dbo.awa_password_hashes FOR EACH ROW EXECUTE FUNCTION dbo.test_reject_hash()');
    const rollbackToken = (await server.inject({ method: 'GET', url: '/auth/get-token', headers: { secret: process.env.LEGACY_AUTH_SECRET } })).json();
    await db.query("UPDATE dbo.awa_auth_sessions SET updated_at = '2001-01-01T00:00:00Z' WHERE id = $1", [rollbackToken.data.id]);
    const rejected = (await server.inject({ method: 'PUT', url: '/user/login', headers: { token: rollbackToken.token }, payload: { username: 'rollback-fixture', password: 'fixture-password', division: 'A' } })).json();
    assert.equal(rejected.code, 'VALIDATE004');
    const afterRejected = await db.query('SELECT updated_at FROM dbo.awa_auth_sessions WHERE id = $1', [rollbackToken.data.id]);
    assert.equal(afterRejected.rows[0].updated_at.toISOString(), '2001-01-01T00:00:00.000Z');
    assert.equal((await db.query('SELECT user_id FROM dbo.awa_password_hashes WHERE user_id = $1', [2])).rowCount, 0);
    const errorToken = (await server.inject({ method: 'GET', url: '/auth/get-token', headers: { secret: process.env.LEGACY_AUTH_SECRET } })).json();
    await db.query("UPDATE dbo.awa_auth_sessions SET updated_at = '2001-01-01T00:00:00Z' WHERE id = $1", [errorToken.data.id]);
    const failed = await server.inject({ method: 'PUT', url: '/user/login', headers: { token: errorToken.token }, payload: { username: 'error-fixture', password: 'fixture-password', division: 'A' } });
    assert.equal(failed.statusCode, 503);
    assert.equal(failed.json().message, 'Database unavailable');
    const afterFailure = await db.query('SELECT updated_at FROM dbo.awa_auth_sessions WHERE id = $1', [errorToken.data.id]);
    assert.equal(afterFailure.rows[0].updated_at.toISOString(), '2001-01-01T00:00:00.000Z');
    assert.equal((await db.query('SELECT user_id FROM dbo.awa_password_hashes WHERE user_id = $1', [3])).rowCount, 0);
    await db.query('BEGIN');
    await db.query('INSERT INTO dbo.awa_auth_sessions (id,created_at,updated_at,expired_at) VALUES ($1,now(),now(),now())', [2147483647]);
    await db.query('ROLLBACK');
    const rolledBack = await db.query('SELECT id FROM dbo.awa_auth_sessions WHERE id = $1', [2147483647]);
    assert.equal(rolledBack.rowCount, 0);
    console.log('Auth, currency search, stub rates, session commit and login rollback passed.');
  } finally {
    if (app) await app.close();
    await db.end();
  }
}
main().catch(error => { console.error('Auth integration test failed:', error.message); process.exitCode = 1; });
