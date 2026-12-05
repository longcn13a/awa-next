'use strict';
// Source catalog is read-only; all schema and data changes use a new dedicated local fixture database.
const fs = require('node:fs');
const { parseEnv } = require('node:util');
const assert = require('node:assert/strict');
const { Client } = require('pg');
const { canEditVoucher } = require('../dist/accounting/k020101/voucher-edit-check');

async function main() {
  if (process.env.PGHOST !== '127.0.0.1' || process.env.PGPORT !== '55433' || process.env.PGUSER !== 'awa_auth_test' || !/^awa_auth_test[0-9]+$/.test(process.env.PGDATABASE || '')) throw new Error('Dedicated local fixture required');
  const env = parseEnv(fs.readFileSync('.env.local', 'utf8'));
  const source = new Client({ host: env.PGHOST, port: Number(env.PGPORT || 5432), database: env.PGDATABASE, user: env.PGUSER, password: env.PGPASSWORD });
  const fixture = new Client();
  try {
    await source.connect(); await fixture.connect();
    if ((await fixture.query("SELECT 1 FROM pg_namespace WHERE nspname='dbo'")).rowCount) throw new Error('Fixture database must be empty');
    await source.query('BEGIN READ ONLY');
    const definitions = await source.query(`SELECT pg_get_functiondef(p.oid) AS definition FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='dbo' AND p.proname='checkeditvoucher'`);
    if (definitions.rows.length !== 1) throw new Error('Expected one source procedure');
    await source.query('ROLLBACK');
    await fixture.query(`CREATE EXTENSION citext; CREATE SCHEMA dbo; CREATE SCHEMA tsqlcompat;
      CREATE DOMAIN dbo.udt_stt_rec AS citext; CREATE DOMAIN dbo.udt_para_ma_dm AS citext;
      CREATE TABLE dbo.cttt20(stt_rec citext, stt_rec_tt citext, ma_tt integer);
      CREATE TABLE dbo.cttt30(stt_rec citext, stt_rec_pn citext, stt_rec_tt citext, ma_tt integer);
      CREATE FUNCTION tsqlcompat.rs_add(refcursor) RETURNS void LANGUAGE sql AS $$ SELECT $$;
      SET search_path=dbo,tsqlcompat,public`);
    await fixture.query(definitions.rows[0].definition);
    const scenarios = [
      { name: 'no links', rows20: [], rows30: [], expected: true },
      { name: '20 direct', rows20: [['V', null, 0], ['P', 'v', 1]], rows30: [], expected: false },
      { name: '20 indirect', rows20: [['V', 'P', 1], ['X', 'P', 0]], rows30: [], expected: false },
      { name: '30 via pn', rows20: [], rows30: [['P', 'V', null, 0], ['X', null, 'P', 1]], expected: false },
      { name: '30 indirect', rows20: [], rows30: [['V', null, 'P', 1], ['X', null, 'P', 0]], expected: false },
      { name: 'empty and null targets', rows20: [['V', null, 1], ['X', '', 0]], rows30: [['V', null, '', 1], ['X', null, null, 1]], expected: true },
      { name: 'unrelated links', rows20: [['OTHER', null, 0], ['P', 'OTHER', 1]], rows30: [], expected: true },
      { name: 'bound input', key: "V' OR true --", rows20: [['V', null, 0], ['P', 'V', 1]], rows30: [], expected: true },
    ];
    for (const scenario of scenarios) {
      await fixture.query('BEGIN');
      for (const row of scenario.rows20) await fixture.query('INSERT INTO dbo.cttt20 VALUES ($1,$2,$3)', row);
      for (const row of scenario.rows30) await fixture.query('INSERT INTO dbo.cttt30 VALUES ($1,$2,$3,$4)', row);
      const key = scenario.key || 'V';
      await fixture.query('CALL dbo.checkeditvoucher($1,$2,$3,$4,$5)', [key, '', 'compare_cursor', null, null]);
      const old = await fixture.query('FETCH ALL FROM compare_cursor');
      assert.equal(old.rows.length, 1, scenario.name);
      assert.equal(old.rows[0].status === 0, scenario.expected, scenario.name);
      assert.equal(await canEditVoucher(fixture, key), scenario.expected, scenario.name);
      await fixture.query('ROLLBACK');
    }
    console.log('Copied CheckEditVoucher and application helper agree in eight isolated scenarios');
  } finally { await source.end(); await fixture.end(); }
}
main().catch(error => { console.error('Voucher edit comparison failed:', error.code || '', error.message); process.exitCode = 1; });
