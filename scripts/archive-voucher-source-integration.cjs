'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { parseEnv } = require('node:util');
const { Client } = require('pg');
const { archiveAndDeletePk1Source } = require('../dist/accounting/k020101/archive-voucher-source');

async function main() {
  if (process.env.PGHOST !== '127.0.0.1' || process.env.PGPORT !== '55433' || process.env.PGUSER !== 'awa_auth_test' || !/^awa_auth_test[0-9]+$/.test(process.env.PGDATABASE || '')) throw new Error('Dedicated local fixture required');
  const env = parseEnv(fs.readFileSync('.env.local', 'utf8'));
  const source = new Client({ host: env.PGHOST, port: Number(env.PGPORT || 5432), database: env.PGDATABASE, user: env.PGUSER, password: env.PGPASSWORD });
  const db = new Client(); await source.connect(); await db.connect();
  try {
    if ((await db.query("SELECT 1 FROM pg_namespace WHERE nspname='dbo'")).rowCount) throw new Error('Fixture database must be empty');
    await source.query('BEGIN READ ONLY');
    const routines = await source.query("SELECT pg_get_functiondef(p.oid) definition FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='dbo' AND p.proname='getmergefields'");
    if (routines.rowCount !== 1) throw new Error('Expected one getmergefields procedure');
    await source.query('ROLLBACK');
    await db.query(`CREATE EXTENSION citext; CREATE SCHEMA dbo; CREATE DOMAIN dbo.udt_stt_rec AS citext;
      CREATE TABLE dbo.dmct(ma_ct citext,m_phdbf citext,m_ctdbf citext,m_ctgtdbf citext);
      INSERT INTO dbo.dmct VALUES ('PK1','PH11','CT11','CT11GT');
      CREATE TABLE dbo.dmqssoct(stt_rec citext);
      CREATE TABLE dbo.ct11(stt_rec citext, amount numeric, identity_source integer GENERATED ALWAYS AS IDENTITY);
      CREATE TABLE dbo.x_ct11(stt_rec citext, amount numeric, identity_source integer DEFAULT 99, archive_only text DEFAULT 'fixture');
      CREATE TABLE dbo.ph11(stt_rec citext, date timestamp, time citext, caption citext);
      CREATE TABLE dbo.x_ph11(stt_rec citext, date timestamp, time citext, caption citext);
      CREATE TABLE dbo.ct11gt(stt_rec citext, tax numeric);
      INSERT INTO dbo.dmqssoct VALUES ('ID1'),('ID2');
      INSERT INTO dbo.ct11(stt_rec,amount) VALUES ('ID1',12.5),('ID2',3);
      INSERT INTO dbo.ph11 VALUES ('ID1','2000-01-01','00:00:00','new'),('ID2','2000-01-01','00:00:00','keep');
      INSERT INTO dbo.x_ph11 VALUES ('ID1','1990-01-01','00:00:00','old');
      INSERT INTO dbo.ct11gt VALUES ('ID1',4),('ID2',5)`);
    await db.query('SET search_path=dbo,public');
    await db.query(routines.rows[0].definition);
    const merge = await db.query("CALL dbo.getmergefields('x_ct11','ct11',NULL)");
    assert.deepEqual(merge.rows[0].par_fieldsout.split(',').map(field => field.trim()), ['stt_rec','amount']);
    const snapshot = async () => {
      const result = {};
      for (const table of ['dmqssoct','ct11','x_ct11','ph11','x_ph11','ct11gt']) result[table] = (await db.query(`SELECT row_to_json(t)::text AS row FROM dbo.${table} t ORDER BY row_to_json(t)::text`)).rows;
      return result;
    };
    const before = await snapshot();
    await db.query('BEGIN'); await archiveAndDeletePk1Source(db, 'ID1');
    assert.equal((await db.query("SELECT 1 FROM dbo.dmqssoct WHERE stt_rec='ID1'")).rowCount, 0);
    assert.equal((await db.query("SELECT 1 FROM dbo.ph11 WHERE stt_rec='ID1'")).rowCount, 0);
    assert.equal((await db.query("SELECT 1 FROM dbo.ct11 WHERE stt_rec='ID1'")).rowCount, 0);
    assert.equal((await db.query("SELECT 1 FROM dbo.ct11gt WHERE stt_rec='ID1'")).rowCount, 0);
    assert.deepEqual((await db.query('SELECT stt_rec::text,amount::text,identity_source,archive_only FROM dbo.x_ct11')).rows, [{ stt_rec:'ID1', amount:'12.5', identity_source:99, archive_only:'fixture' }]);
    const archived = await db.query("SELECT caption::text,date::date = current_date AS updated, time::text FROM dbo.x_ph11 WHERE stt_rec='ID1' ORDER BY caption");
    assert.equal(archived.rowCount, 2); assert.ok(archived.rows.every(row => row.updated && /^\d\d:\d\d:\d\d$/.test(row.time)));
    await db.query('ROLLBACK'); assert.deepEqual(await snapshot(), before);
    await db.query('BEGIN'); await db.query("UPDATE dbo.dmct SET m_phdbf='ph11;DROP TABLE dbo.ph11' WHERE ma_ct='PK1'");
    await assert.rejects(archiveAndDeletePk1Source(db, 'ID1')); assert.deepEqual(await snapshot(), before); await db.query('ROLLBACK');
    await db.query('BEGIN'); await archiveAndDeletePk1Source(db, "ID1' OR true --"); assert.deepEqual(await snapshot(), before); await db.query('ROLLBACK');
    await db.query('BEGIN'); await archiveAndDeletePk1Source(db, 'ID1'); await db.query('COMMIT');
    assert.equal((await db.query("SELECT 1 FROM dbo.ph11 WHERE stt_rec='ID2'")).rowCount, 1);
    console.log('PK1 source archive and deletion fixture: commit, rollback and configuration checks passed');
  } finally { await source.end(); await db.end(); }
}
main().catch(error => { console.error('Archive fixture failed:', error.code || '', error.message); process.exitCode = 1; });
