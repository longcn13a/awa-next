'use strict';
// Synthetic DB-only contention benchmark; not a measure of the PK1 workflow.
const assert = require('node:assert/strict');
const { Pool } = require('pg');
const { performance } = require('node:perf_hooks');
const { lockPk1Write } = require('../dist/accounting/k020101/pk1-write-lock');
async function main() {
  if (process.env.PGHOST !== '127.0.0.1' || process.env.PGPORT !== '55433' || process.env.PGUSER !== 'awa_auth_test' || !/^awa_auth_test[0-9]+$/.test(process.env.PGDATABASE || '')) throw new Error('Dedicated local fixture required');
  const pool = new Pool({ max:10, connectionTimeoutMillis:10000 });
  try {
    const target = await pool.query('SELECT current_database() AS name, host(inet_server_addr()) AS host, inet_server_port() AS port');
    assert.deepEqual(target.rows[0], { name:process.env.PGDATABASE, host:'127.0.0.1', port:55433 });
    if ((await pool.query("SELECT 1 FROM pg_namespace WHERE nspname='dbo'")).rowCount) throw new Error('Fixture database must be empty');
    await pool.query('CREATE SCHEMA dbo; CREATE TABLE dbo.pk1_benchmark (id integer, value text)');
    async function scenario(workers, useLock) {
      const count = 100, durations = [], start = performance.now(); let next = 0;
      await Promise.all(Array.from({length:workers}, async () => {
        while (true) {
          const id = next++; if (id >= count) break;
          const began = performance.now(), c = await pool.connect();
          try {
            await c.query('BEGIN');
            if (useLock) await lockPk1Write(c);
            await c.query('SELECT 1');
            // Stand-in for a small transaction, not a recording of actual PK1 work.
            await c.query('SELECT pg_sleep(0.005)');
            await c.query('INSERT INTO dbo.pk1_benchmark(id,value) VALUES($1,$2)',[id,'fixture']);
            await c.query('COMMIT');
          } catch (e) { await c.query('ROLLBACK').catch(() => {}); throw e; }
          finally { c.release(); }
          durations.push(performance.now() - began);
        }
      }));
      durations.sort((a,b) => a-b); const elapsed = performance.now()-start;
      return { workers, locked:useLock, count, pool:10, simulatedWorkMs:5,
        p50_ms:+durations[Math.ceil(count*.50)-1].toFixed(2), p95_ms:+durations[Math.ceil(count*.95)-1].toFixed(2),
        elapsed_ms:+elapsed.toFixed(2), per_second:+(count*1000/elapsed).toFixed(2) };
    }
    for (const n of [1,10,50]) for (const lock of [false,true]) console.log(JSON.stringify(await scenario(n,lock)));
  } finally { await pool.end(); }
}
main().catch(e => { console.error('PK1 advisory benchmark failed:',e.code||e.message); process.exitCode=1; });
