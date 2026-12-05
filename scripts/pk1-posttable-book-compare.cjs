'use strict';
const fs = require('node:fs');
const { parseEnv } = require('node:util');
const assert = require('node:assert/strict');
const { Client } = require('pg');
const { getPostingFieldLists } = require('../dist/accounting/k020101/posttable-fields');
const { saveVoucherBookNumber } = require('../dist/accounting/k020101/voucher-book-number-record');

async function main() {
  if (process.env.PGHOST !== '127.0.0.1' || process.env.PGPORT !== '55433' || process.env.PGUSER !== 'awa_auth_test' || !/^awa_auth_test[0-9]+$/.test(process.env.PGDATABASE || '')) throw new Error('Dedicated local fixture required');
  const env = parseEnv(fs.readFileSync('.env.local', 'utf8'));
  const source = new Client({ host: env.PGHOST, port: Number(env.PGPORT || 5432), database: env.PGDATABASE, user: env.PGUSER, password: env.PGPASSWORD });
  const db = new Client();
  try {
    await source.connect(); await db.connect();
    if ((await db.query("SELECT 1 FROM pg_namespace WHERE nspname='dbo'")).rowCount) throw new Error('Fixture database must be empty');
    await source.query('BEGIN READ ONLY');
    const defs = await source.query(`SELECT n.nspname,p.proname,pg_get_functiondef(p.oid) AS definition FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
      WHERE (n.nspname='dbo' AND p.proname IN ('posttable','adddmqssoct')) OR (n.nspname='tsqlcompat' AND p.proname IN ('f30_get','f30_set'))`);
    await source.query('ROLLBACK');
    if (defs.rows.length !== 4) throw new Error('Expected four source definitions');
    await db.query(`CREATE EXTENSION citext; CREATE SCHEMA dbo; CREATE SCHEMA tsqlcompat;
      CREATE DOMAIN dbo.udt_para_ma_dm AS citext; CREATE DOMAIN dbo.udt_stt_rec AS citext; CREATE DOMAIN dbo.udt_ma_qs AS citext; CREATE DOMAIN dbo.udt_so_ct AS citext;
      CREATE TABLE dbo.dmctct (ma_ct citext,ma_dm citext,post integer,status integer,status2 integer);
      CREATE TABLE dbo.dmdm (ma_dm citext,field_ct citext,field_gt citext,field_ct00 citext);
      CREATE TABLE dbo.dmqssoct (stt_rec citext,ma_qs citext,so_ct citext);
      CREATE FUNCTION tsqlcompat.drop_temp(v text) RETURNS void LANGUAGE plpgsql AS $$ BEGIN EXECUTE 'DROP TABLE IF EXISTS pg_temp.' || quote_ident(v); END $$;
      SET search_path=dbo,tsqlcompat,public`);
    for (const name of ['f30_set','f30_get','posttable','adddmqssoct']) await db.query(defs.rows.find(row => row.proname===name).definition);
    await db.query(`INSERT INTO dbo.dmdm VALUES ('dm1','ma_vv_i','','ma_vv'),('dm2','','ma_bp_i','ma_bp'),('dm2','','ma_bp_i','ma_bp'),('dmlot9','no','no','no'),('dm3','no','no','no');
      INSERT INTO dbo.dmctct VALUES
      ('PK1','dm1',1,1,0),('PK1','dm2',1,0,1),
      ('PK1','dmlot9',1,1,1),('PK1','dm3',0,1,1),
      ('PK2','dm1',1,1,1)`);
    for (const voucherType of ['PK1','pk2','MISS',null,"PK1' OR true --"]) {
      await db.query('BEGIN');
      const expected = (await db.query('CALL dbo.posttable($1,$2,$3,$4)', [voucherType,'','',''])).rows[0];
      const result = await getPostingFieldLists(db,voucherType);
      assert.deepEqual({ detail:result.detail.join(', '),tax:result.tax.join(', '),ledger:result.ledger.join(', ') },
        { detail:expected.par_cresultct,tax:expected.par_cresultgt,ledger:expected.par_cresultct00 });
      await db.query('ROLLBACK');
    }
    for (const [id, book, number] of [['NEW','A','1'],['old','B','2'],[null,'B','3'],['OTHER',null,null]]) {
      await db.query('DELETE FROM dbo.dmqssoct');
      await db.query("INSERT INTO dbo.dmqssoct VALUES ('OLD','X','0'),('old','Y','9'),('OTHER','X','1')");
      async function snapshot(original) {
        await db.query('BEGIN');
        if (original) await db.query('CALL dbo.adddmqssoct($1,$2,$3)', [id,book,number]);
        else await saveVoucherBookNumber(db,id,book,number);
        const rows=(await db.query('SELECT stt_rec::text,ma_qs::text,so_ct::text FROM dbo.dmqssoct ORDER BY stt_rec::text NULLS LAST,ma_qs::text NULLS LAST')).rows;
        await db.query('ROLLBACK'); return rows;
      }
      assert.deepEqual(await snapshot(false),await snapshot(true));
    }
    console.log('PostTable field lists and AddDMQSSoct match copied source routines on fixtures');
  } finally { await source.end(); await db.end(); }
}
main().catch(e=>{console.error('PostTable/book comparison failed:',e.message);process.exitCode=1});
