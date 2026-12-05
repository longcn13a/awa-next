'use strict';
const assert = require('node:assert/strict');
const { Client } = require('pg');
const { isPk1DateClosed } = require('../dist/accounting/k020101/closed-period');

async function main() {
  if (process.env.PGHOST !== '127.0.0.1' || process.env.PGPORT !== '55433' || process.env.PGUSER !== 'awa_auth_test' || !/^awa_auth_test[0-9]+$/.test(process.env.PGDATABASE || '')) throw new Error('Dedicated local fixture required');
  const db = new Client(); await db.connect();
  try {
    if ((await db.query("SELECT 1 FROM pg_namespace WHERE nspname='dbo'")).rowCount) throw new Error('Fixture database must be empty');
    await db.query(`CREATE EXTENSION citext; CREATE SCHEMA dbo;
      CREATE TABLE dbo.dmct (ma_ct citext, ngay_ks timestamp);
      INSERT INTO dbo.dmct VALUES ('pk1','2024-04-10 12:00:00'), ('OTHER','2099-01-01'), ('PK1', NULL)`);
    for (const [date, expected] of [
      ['2024-04-09 23:59:59', true], ['2024-04-10 12:00:00', true],
      ['2024-04-10 12:00:01', false], ['2025-01-01', false], [null, false],
    ]) {
      assert.equal(await isPk1DateClosed(db, date), expected);
      const legacy = await db.query('SELECT * FROM dbo.dmct WHERE ma_ct LIKE $1 AND ngay_ks >= $2::timestamp', ['PK1',date]);
      assert.equal(await isPk1DateClosed(db, date), legacy.rows.length > 0);
    }
    await db.query("UPDATE dbo.dmct SET ngay_ks=NULL WHERE ma_ct='PK1'");
    assert.equal(await isPk1DateClosed(db, '2024-04-01'), false);
    await assert.rejects(isPk1DateClosed(db, "2024-01-01' OR TRUE --"), { code: '22007' });
    console.log('PK1 cutoff inclusive boundary, null, case and parameter binding passed');
  } finally { await db.end(); }
}
main().catch(e => { console.error('Closing date fixture failed:', e.message); process.exitCode = 1; });
