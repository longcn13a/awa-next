const { Client } = require('pg');

async function main() {
  if (process.env.PGHOST !== '127.0.0.1' || process.env.PGPORT !== '55432' ||
      process.env.PGDATABASE !== 'awa_next_dev_test' || process.env.PGUSER !== 'awa_next_dev') {
    throw new Error('The local test database configuration is required');
  }
  const client = new Client({ connectionTimeoutMillis: 5000 });
  await client.connect();
  try {
    const result = await client.query('SELECT current_database() AS name');
    if (result.rows[0].name !== 'awa_next_dev_test') throw new Error('Unexpected database');
    await client.query('BEGIN');
    try {
      await client.query('CREATE TEMP TABLE awa_smoke_test (value integer) ON COMMIT DROP');
      await client.query('INSERT INTO awa_smoke_test VALUES ($1)', [42]);
      const rows = await client.query('SELECT value FROM awa_smoke_test');
      if (rows.rows[0].value !== 42) throw new Error('Test read failed');
    } finally {
      await client.query('ROLLBACK');
    }
    const check = await client.query("SELECT to_regclass('pg_temp.awa_smoke_test') AS name");
    if (check.rows[0].name !== null) throw new Error('Rollback verification failed');
    console.log('Local PostgreSQL connection, temporary write/read, and rollback passed.');
  } finally {
    await client.end();
  }
}
main().catch(() => { console.error('Local database smoke test failed.'); process.exitCode = 1; });
