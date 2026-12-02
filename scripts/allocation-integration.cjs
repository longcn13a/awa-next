'use strict';
// Runs only in a new database on the dedicated local test cluster.
require('reflect-metadata');
const assert = require('node:assert/strict');
const { Client } = require('pg');
const { DatabaseService } = require('../dist/database/database.service');
const { ProceduralDropdownRepository } = require('../dist/catalog/dropdown/procedural-dropdown.repository');

async function main() {
  if (process.env.PGHOST !== '127.0.0.1' || process.env.PGPORT !== '55433' || process.env.PGUSER !== 'awa_auth_test' || !/^awa_auth_test[0-9]+$/.test(process.env.PGDATABASE || '')) throw new Error('Dedicated local database required');
  const db = new Client(); await db.connect();
  const service = new DatabaseService();
  try {
    if ((await db.query("SELECT 1 FROM pg_namespace WHERE nspname='dbo'")).rowCount) throw new Error('Fixture database must be empty');
    await db.query(`CREATE SCHEMA dbo; CREATE EXTENSION citext;
      CREATE TABLE dbo.v_dmbpht (ma_bpht text, ten_bpht text, ten_bpht2 text, status text, ma_dvcs citext);
      INSERT INTO dbo.v_dmbpht VALUES ('A','Alpha','A2','1','A'),('B','Beta','B2','1','B'),('N','All','N2','1',NULL),('D','Disabled','D2','0','A'),('W','Wildcard','W2','1','A_');
      CREATE TABLE dbo.v_dmvv (ma_vv text, ten_vv text, ten_vv2 text, su_dung int, ma_dvcs citext);
      INSERT INTO dbo.v_dmvv VALUES ('P','Project','P2',1,'A'),('X','Inactive','X2',0,'A');
      CREATE TABLE dbo.v_dmphi (ma_phi text, ten_phi text, ten_phi2 text);
      INSERT INTO dbo.v_dmphi VALUES ('F','Fee','F2');
      CREATE TABLE dbo.v_dmtd (ma_td text, ten_td text, ten_td2 text, status int);
      CREATE TABLE dbo.v_dmtd2 (LIKE dbo.v_dmtd); CREATE TABLE dbo.v_dmtd3 (LIKE dbo.v_dmtd);
      INSERT INTO dbo.v_dmtd VALUES ('T1','One','One2',1),('OFF','Off','Off2',0);
      INSERT INTO dbo.v_dmtd2 VALUES ('T2','Two','Two2',1);
      INSERT INTO dbo.v_dmtd3 VALUES ('T3','Three','Three2',1)`);
    const repo = new ProceduralDropdownRepository(service);
    const codes = async (doi_tuong, ma_dvcs = 'A12') => (await repo.get('allocation', { doi_tuong, ma_dvcs })).map(row => row.ma).sort();
    assert.deepEqual(await codes('01'), ['A', 'N', 'W']);
    assert.deepEqual(await codes('1', ''), ['A', 'B', 'N', 'W']);
    assert.deepEqual(await codes('2'), ['P']);
    assert.deepEqual(await codes('3'), ['F']);
    assert.deepEqual(await codes('4'), ['T1']);
    assert.deepEqual(await codes('5'), ['T2']);
    assert.deepEqual(await codes('6'), ['T3']);
    assert.deepEqual(await codes('7'), []);
    assert.deepEqual(await codes('1.1'), []);
    await assert.rejects(codes('invalid'));
    console.log('Allocation dropdown PostgreSQL integration passed');
  } finally { await service.onApplicationShutdown(); await db.end(); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
