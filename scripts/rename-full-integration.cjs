'use strict';
require('reflect-metadata');
const assert = require('node:assert/strict');
const { Client } = require('pg');
const { renameList } = require('../dist/catalog/shared/rename-list');
const { updateRenameSearch } = require('../dist/catalog/shared/rename-search');

async function main() {
  if (process.env.PGHOST !== '127.0.0.1' || process.env.PGPORT !== '55433' || process.env.PGUSER !== 'awa_auth_test' || !/^awa_auth_test[0-9]+$/.test(process.env.PGDATABASE || '')) throw new Error('Dedicated local database required');
  const tx = new Client(); await tx.connect();
  try {
    if ((await tx.query("SELECT 1 FROM pg_namespace WHERE nspname='dbo'")).rowCount) throw new Error('Empty database required');
    await tx.query(`CREATE SCHEMA dbo; CREATE SCHEMA sys; CREATE SCHEMA tsqlcompat; CREATE EXTENSION citext;
      CREATE VIEW tsqlcompat.information_schema_columns AS SELECT c.relname::citext AS table_name, a.attname::citext AS column_name
        FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace
        JOIN pg_catalog.pg_attribute a ON a.attrelid=c.oid WHERE n.nspname='dbo' AND c.relkind IN ('r','p','v','m') AND a.attnum>0 AND NOT a.attisdropped;
      CREATE FUNCTION dbo.split(p citext, separator citext) RETURNS TABLE(items citext) LANGUAGE plpgsql AS $$
      DECLARE part text := ''; character text; BEGIN
        IF p IS NULL OR rtrim(p::text) = '' THEN RETURN; END IF;
        FOR i IN 1..length(rtrim(p::text)) LOOP character := substr(p::text,i,1);
          IF lower(character)=lower(left(separator::text,1)) THEN items := part; RETURN NEXT; part := '';
          ELSE part := part || character; END IF;
        END LOOP; items := part; RETURN NEXT; END $$;
      CREATE DOMAIN dbo.udt_para_ma_dm AS citext CHECK(length(VALUE::text)<=128);
      CREATE TABLE dbo.dmdm (ma_dm citext, doi_ma citext, table_name citext, value citext, doi_ma_table citext, store_gopsd citext, table_view citext, "key" citext, field_search citext);
      INSERT INTO dbo.dmdm VALUES
       ('dmqs','ma_qs','dmqs','ma_qs','',NULL,'v_dmqs','ma_qs','ma_qs;ten'),
       ('dmdvcs','ma_dvcs;ma_dvcs_i','dmdvcs','ma_dvcs','dmdvcs',NULL,'v_dmdvcs','ma_dvcs','ma_dvcs;ten'),
       ('ref','','voucher_refs','','',NULL,'v_voucher_refs','id','id;ma_qs');
      CREATE TABLE dbo.dmqs (ma_qs citext,ten citext,search citext); CREATE VIEW dbo.v_dmqs AS SELECT * FROM dbo.dmqs;
      CREATE TABLE dbo.dmuserqs (user_id int, ma_qs citext);
      CREATE TABLE dbo.voucher_refs (id citext,ma_qs citext,search citext); CREATE VIEW dbo.v_voucher_refs AS SELECT * FROM dbo.voucher_refs;
      CREATE TABLE dbo.dmdvcs (ma_dvcs citext,ten citext,search citext); CREATE VIEW dbo.v_dmdvcs AS SELECT * FROM dbo.dmdvcs;
      CREATE TABLE dbo.unit_refs (ma_dvcs citext, ma_dvcs_i citext);
      CREATE VIEW sys.objects AS SELECT c.oid::int AS object_id,c.relname::citext AS name,'U'::citext AS type FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='dbo' AND c.relkind='r';
      CREATE VIEW sys.columns AS SELECT a.attrelid::int AS object_id,a.attname::citext AS name FROM pg_attribute a WHERE a.attnum>0 AND NOT a.attisdropped;
      CREATE TABLE dbo.vietnamchar (stt int,key citext); INSERT INTO dbo.vietnamchar VALUES (1,'a'),(2,'áÁ');
      CREATE TABLE dbo.sysvar (name citext,value citext); INSERT INTO dbo.sysvar VALUES ('M_SEARCH','-');
      INSERT INTO dbo.dmqs VALUES ('OLD','Old','before'),('NEW','Á-new','before'),('ROLL','Rollback','before');
      INSERT INTO dbo.dmuserqs VALUES (1,'OLD'),(1,'NEW'),(2,'OLD');
      INSERT INTO dbo.voucher_refs VALUES ('R1','OLD','before'),('R2','ROLL','before');
      INSERT INTO dbo.dmdvcs VALUES ('A','Á-unit','before'); INSERT INTO dbo.unit_refs VALUES ('A','A')`);
    const snapshot = async () => ({
      books: (await tx.query('SELECT * FROM dbo.dmqs ORDER BY ma_qs')).rows,
      bookUsers: (await tx.query('SELECT * FROM dbo.dmuserqs ORDER BY user_id, ma_qs')).rows,
      bookRefs: (await tx.query('SELECT * FROM dbo.voucher_refs ORDER BY id')).rows,
      units: (await tx.query('SELECT * FROM dbo.dmdvcs ORDER BY ma_dvcs')).rows,
      unitRefs: (await tx.query('SELECT * FROM dbo.unit_refs ORDER BY ma_dvcs')).rows,
    });
    const before = await snapshot();
    for (const [category, oldCode, newCode] of [['dmqs','OLD','OLD'], ['dmqs','OLD','old'], ['dmdvcs','A','A'], ['dmdvcs','A','a']]) {
      await tx.query('BEGIN'); await tx.query('SET LOCAL search_path TO dbo,public');
      await assert.rejects(renameList(tx, category, oldCode, newCode, updateRenameSearch), error => error.getStatus?.() === 400);
      assert.deepEqual(await snapshot(), before);
      await tx.query('ROLLBACK');
      assert.deepEqual(await snapshot(), before);
    }
    await tx.query('BEGIN'); await tx.query('SET LOCAL search_path TO dbo,public');
    await renameList(tx, 'dmqs', 'OLD', 'NEW', updateRenameSearch);
    await renameList(tx, 'dmdvcs', 'A', 'B', updateRenameSearch);
    assert.deepEqual((await tx.query('SELECT ma_qs::text FROM dbo.dmqs ORDER BY ma_qs')).rows, [{ ma_qs: 'NEW' },{ ma_qs: 'ROLL' }]);
    assert.deepEqual((await tx.query('SELECT user_id,ma_qs::text FROM dbo.dmuserqs ORDER BY user_id')).rows, [{ user_id: 1, ma_qs: 'NEW' }, { user_id: 2, ma_qs: 'NEW' }]);
    const ref = (await tx.query("SELECT ma_qs::text,search::text FROM dbo.voucher_refs WHERE id='R1'")).rows[0];
    assert.equal(ref.ma_qs, 'NEW'); assert.match(ref.search, /NEW/); assert.match(ref.search, /R1/);
    const unit = (await tx.query('SELECT ma_dvcs::text,search::text FROM dbo.dmdvcs')).rows[0];
    assert.equal(unit.ma_dvcs, 'B'); assert.match(unit.search, /unit/);
    assert.deepEqual((await tx.query('SELECT ma_dvcs::text,ma_dvcs_i::text FROM dbo.unit_refs')).rows, [{ ma_dvcs: 'B', ma_dvcs_i: 'B' }]);
    await tx.query('COMMIT');
    await tx.query("INSERT INTO dbo.sysvar VALUES ('M_SEARCH','.')");
    await tx.query('BEGIN'); await tx.query('SET LOCAL search_path TO dbo,public');
    await assert.rejects(renameList(tx, 'dmqs', 'ROLL', 'FAIL', updateRenameSearch));
    await tx.query('ROLLBACK');
    assert.equal((await tx.query("SELECT ma_qs::text FROM dbo.dmqs WHERE ma_qs='ROLL'")).rowCount, 1);
    assert.equal((await tx.query("SELECT ma_qs::text FROM dbo.voucher_refs WHERE id='R2'")).rows[0].ma_qs, 'ROLL');
    console.log('Rename with search PostgreSQL fixture, duplicate and rollback passed');
  } finally { await tx.end(); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
