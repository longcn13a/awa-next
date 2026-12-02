'use strict';
// Uses only a newly created database on the dedicated local fixture cluster.
const assert = require('node:assert/strict');
const { Client } = require('pg');
const { updateRenameSearch } = require('../dist/catalog/shared/rename-search');

async function main() {
  if (process.env.PGHOST !== '127.0.0.1' || process.env.PGPORT !== '55433' || process.env.PGUSER !== 'awa_auth_test' || !/^awa_auth_test[0-9]+$/.test(process.env.PGDATABASE || '')) throw new Error('Dedicated local database required');
  const db = new Client(); await db.connect();
  try {
    if ((await db.query("SELECT 1 FROM pg_namespace WHERE nspname='dbo'")).rowCount) throw new Error('Fixture database must be empty');
    await db.query(`CREATE SCHEMA dbo; CREATE SCHEMA tsqlcompat; CREATE EXTENSION citext;
      CREATE VIEW tsqlcompat.information_schema_columns AS SELECT c.relname::citext AS table_name, a.attname::citext AS column_name
        FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace
        JOIN pg_catalog.pg_attribute a ON a.attrelid=c.oid WHERE n.nspname='dbo' AND c.relkind IN ('r','p','v','m') AND a.attnum>0 AND NOT a.attisdropped;
      CREATE FUNCTION dbo.split(p citext, separator citext) RETURNS TABLE(items citext) LANGUAGE plpgsql AS $$
      DECLARE part text := ''; character text; BEGIN
        IF p IS NULL OR rtrim(p::text) = '' THEN RETURN; END IF;
        FOR i IN 1..length(rtrim(p::text)) LOOP character := substr(p::text,i,1);
          IF lower(character)=lower(left(separator::text,1)) THEN items := part; RETURN NEXT; part := '';
          ELSE part := part || character; END IF;
        END LOOP; items := part; RETURN NEXT;
      END $$;
      CREATE TABLE dbo.dmdm (ma_dm citext, doi_ma citext, doi_ma_table citext, table_name citext, table_view citext, "key" citext, field_search citext);
      INSERT INTO dbo.dmdm VALUES ('dmqs','ma_qs','dmqs;other','dmqs','v_dmqs','ma_qs','ma_qs;ten'), ('other','','','other','v_other','id','id;ten');
      CREATE TABLE dbo.dmqs (ma_qs citext, ten citext, search citext);
      CREATE VIEW dbo.v_dmqs AS SELECT * FROM dbo.dmqs;
      CREATE TABLE dbo.other (id citext, ma_qs citext, ten citext, search citext, ngay timestamp, amount numeric);
      CREATE VIEW dbo.v_other AS SELECT * FROM dbo.other;
      INSERT INTO dbo.dmqs VALUES ('NEW','Á-hello','before'),('OTHER','Keep','unchanged');
      INSERT INTO dbo.other (id,ma_qs,ten,search) VALUES ('R1','NEW','Á.two','before'),('R2','OTHER','Keep','unchanged'),('R3','NEW',NULL,'before');
      CREATE TABLE dbo.vietnamchar (stt int,key citext); INSERT INTO dbo.vietnamchar VALUES (1,'a'),(2,'áÁ');
      CREATE TABLE dbo.sysvar (name citext,value citext); INSERT INTO dbo.sysvar VALUES ('M_SEARCH','-.');`);
    await db.query('BEGIN');
    await updateRenameSearch(db, 'dmqs', 'NEW');
    const fields = async value => (await db.query("SELECT DISTINCT rtrim(ltrim(items)) AS fields FROM dbo.split($1::citext,';'::citext) WHERE lower(coalesce(items,'')) <> lower('')", [value])).rows.map(row => row.fields);
    const qFields = await fields('ma_qs;ten;');
    const oFields = await fields('id;ten;');
    assert.equal((await db.query("SELECT search FROM dbo.dmqs WHERE ma_qs='NEW'")).rows[0].search, qFields.map(key => ({ ma_qs: 'NEW', ten: 'a hello' })[key]).join(' '));
    assert.equal((await db.query("SELECT search FROM dbo.other WHERE id='R1'")).rows[0].search, oFields.map(key => ({ id: 'R1', ten: 'a two' })[key]).join(' '));
    assert.equal((await db.query("SELECT search FROM dbo.other WHERE id='R3'")).rows[0].search, 'R3');
    assert.equal((await db.query("SELECT search FROM dbo.other WHERE id='R2'")).rows[0].search, 'unchanged');
    await db.query('ROLLBACK');
    assert.equal((await db.query("SELECT search FROM dbo.dmqs WHERE ma_qs='NEW'")).rows[0].search, 'before');
    assert.equal((await db.query("SELECT search FROM dbo.other WHERE id='R1'")).rows[0].search, 'before');
    await db.query('BEGIN');
    await db.query("UPDATE dbo.dmdm SET field_search=NULL WHERE table_name='other'");
    await assert.rejects(updateRenameSearch(db, 'dmqs', 'NEW'));
    await db.query('ROLLBACK');
    await db.query('BEGIN');
    await db.query("UPDATE dbo.dmdm SET field_search='id;ngay' WHERE table_name='other'");
    await db.query("UPDATE dbo.other SET ngay='2024-01-02 15:04:05.123456' WHERE id='R1'");
    await updateRenameSearch(db, 'dmqs', 'NEW');
    const dateFields = await fields('id;ngay;');
    assert.equal((await db.query("SELECT search FROM dbo.other WHERE id='R1'")).rows[0].search, dateFields.map(key => ({ id: 'R1', ngay: '2024 01 02 15:04:05 123456' })[key]).join(' '));
    await db.query('ROLLBACK');
    assert.equal((await db.query("SELECT search FROM dbo.dmqs WHERE ma_qs='NEW'")).rows[0].search, 'before');
    await db.query('BEGIN');
    await db.query("UPDATE dbo.dmdm SET field_search='id;amount' WHERE table_name='other'");
    await assert.rejects(updateRenameSearch(db, 'dmqs', 'NEW'));
    await db.query('ROLLBACK');
    await db.query('BEGIN');
    await db.query("DELETE FROM dbo.vietnamchar WHERE stt=2");
    await db.query("INSERT INTO dbo.vietnamchar VALUES (3,'é')");
    await assert.rejects(updateRenameSearch(db, 'dmqs', 'NEW'));
    await db.query('ROLLBACK');
    assert.equal((await db.query("SELECT search FROM dbo.dmqs WHERE ma_qs='NEW'")).rows[0].search, 'before');
    console.log('Rename search PostgreSQL integration passed');
  } finally { await db.end(); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
