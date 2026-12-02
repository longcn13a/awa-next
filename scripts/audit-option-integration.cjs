'use strict';
const assert = require('node:assert/strict');
const { Client } = require('pg');
const { updateUserLog } = require('../dist/system/audit-log');
const { updateOptionValue } = require('../dist/system/option-update');

async function main() {
  if (process.env.PGHOST !== '127.0.0.1' || process.env.PGPORT !== '55433' || process.env.PGUSER !== 'awa_auth_test' || !/^awa_auth_test[0-9]+$/.test(process.env.PGDATABASE || '')) throw new Error('Dedicated local database required');
  const db = new Client(); await db.connect();
  try {
    if ((await db.query("SELECT 1 FROM pg_namespace WHERE nspname = 'dbo'")).rowCount) throw new Error('Fixture database must be empty');
    await db.query(`CREATE SCHEMA dbo; CREATE EXTENSION citext;
      CREATE DOMAIN dbo.udt_ten_dien_giai AS citext;
      CREATE TABLE dbo.options (name citext, value citext, user_option int, dvcs_option int, stt numeric, attribute citext, type citext, descript citext, descript2 citext, "default" citext, formattype citext, inputmask citext);
      CREATE TABLE dbo.userpro (user_id int, stt numeric, attribute citext, name citext, type citext, descript citext, descript2 citext, value citext, "default" citext, formattype citext, inputmask citext);
      CREATE TABLE dbo.dmdvcspro (ma_dvcs citext, stt numeric, attribute citext, name citext, type citext, descript citext, descript2 citext, value citext, "default" citext, formattype citext, inputmask citext);
      CREATE TABLE dbo.sysvar (name citext, value citext);
      CREATE TABLE dbo.userlog2 (date timestamp, date0 timestamp, user_name citext, menu_id citext CHECK (menu_id <> 'FAIL'), action citext, count int DEFAULT 1);
      CREATE TABLE dbo.command (menu_id citext, procedure citext, bar citext, hide_yn int, parameter citext);
      CREATE TABLE dbo.dmdm (ma_dm citext, filter citext);
      CREATE TABLE dbo.menu_hddt (menu_id citext);
      CREATE TABLE dbo.ttqd (ttqd citext, mau citext, mau2 citext, nhom_bc numeric);
      CREATE TABLE dbo.dmtkdusnkbh (stt int, tk_du citext);
      CREATE TABLE dbo.dmmaubcct (mau_bc citext, field_name citext, tk citext, tk_du citext);
      CREATE FUNCTION public.fixture_numeric_text_eq(numeric,text) RETURNS boolean LANGUAGE sql IMMUTABLE AS $$ SELECT $1 = $2::numeric $$;
      CREATE OPERATOR public.= (LEFTARG = numeric, RIGHTARG = text, PROCEDURE = public.fixture_numeric_text_eq);
      INSERT INTO dbo.options (name,value,user_option,dvcs_option) VALUES ('GLOBAL','old',0,0),('USER','old',1,0),('UNIT','old',0,1),('BOTH','old',1,1),('M_HD_THUE_CK','0',0,0),('M_TT_AD_HDDT','0',0,0);
      INSERT INTO dbo.command(menu_id,hide_yn) VALUES ('04.30.24',1),('04.30.29',0);
      INSERT INTO dbo.sysvar VALUES ('M_CHECK_VOUCHER','old'); INSERT INTO dbo.dmdm VALUES ('dmct2','old');`);
    await db.query('BEGIN');
    await updateOptionValue(db, 'GLOBAL', 'new', 7, 'A');
    await updateOptionValue(db, 'USER', 'u1', 7, 'A');
    await updateOptionValue(db, 'USER', 'u2', 7, 'A');
    await updateOptionValue(db, 'UNIT', 'v1', 7, 'A');
    await updateOptionValue(db, 'UNIT', 'v2', 7, 'A');
    await updateOptionValue(db, 'BOTH', 'both', 7, 'A');
    await updateOptionValue(db, 'M_HD_THUE_CK', '1', 7, 'A');
    await updateOptionValue(db, 'M_TT_AD_HDDT', '1', 7, 'A');
    await updateUserLog(db, 'fixture', 'MENU', 'edit');
    await updateUserLog(db, 'fixture', 'MENU', 'edit');
    assert.equal((await db.query("SELECT value FROM dbo.options WHERE name='GLOBAL'")).rows[0].value, 'new');
    assert.equal((await db.query("SELECT value FROM dbo.userpro WHERE name='USER'")).rows[0].value, 'u2');
    assert.equal((await db.query("SELECT value FROM dbo.dmdvcspro WHERE name='UNIT'")).rows[0].value, 'v2');
    assert.equal((await db.query("SELECT count(*)::int n FROM dbo.userpro WHERE name='BOTH'")).rows[0].n, 1);
    assert.equal((await db.query("SELECT count(*)::int n FROM dbo.dmdvcspro WHERE name='BOTH'")).rows[0].n, 1);
    assert.equal((await db.query("SELECT value FROM dbo.sysvar WHERE name='M_CHECK_VOUCHER'")).rows[0].value, '1');
    assert.deepEqual((await db.query("SELECT hide_yn FROM dbo.command ORDER BY menu_id")).rows.map(r => r.hide_yn), [0,1]);
    assert.equal((await db.query("SELECT count FROM dbo.userlog2 WHERE menu_id='MENU'")).rows[0].count, 2);
    await db.query('COMMIT');
    await db.query('BEGIN');
    await updateOptionValue(db, 'GLOBAL', 'should-rollback', 7, 'A');
    await assert.rejects(updateUserLog(db, 'fixture', 'FAIL', 'edit'));
    await db.query('ROLLBACK');
    assert.equal((await db.query("SELECT value FROM dbo.options WHERE name='GLOBAL'")).rows[0].value, 'new');
    await db.query(`CREATE TABLE dbo.userlogs (date timestamp, time citext, user_id citext, menu_id citext, action citext, host citext);
      INSERT INTO dbo.sysvar VALUES ('M_DETAIL_USERLOG','1');`);
    await updateUserLog(db, 'fixture', 'OTHER', 'edit');
    assert.equal((await db.query("SELECT count(*)::int n FROM dbo.userlogs WHERE menu_id='OTHER'")).rows[0].n, 1);
    await db.query(`INSERT INTO dbo.ttqd VALUES ('TT133','RULE133','RULE133B',1), ('TT200','RULE200','RULE200B',1), ('QD48','RULE48','RULE48B',1);
      INSERT INTO dbo.options (name,value,user_option,dvcs_option) VALUES ('M_MAU_TT_QD2','old',0,0),('M_MAU_TT_QD','old',0,0),('M_SO_KT','1',0,0),('M_TK_CL_VT','old',0,0),('M_TK_CL_LAI','old',0,0),('M_TK_CL_LO','old',0,0);
      INSERT INTO dbo.command(menu_id,hide_yn) VALUES ('02.13.08',0),('02.13.09',0),('02.13.10',0);
      INSERT INTO dbo.dmtkdusnkbh VALUES (1,'old'),(2,'old'),(3,'old');
      INSERT INTO dbo.dmmaubcct VALUES ('GLTCHD44','DT','old','old'),('GLTCHD44','GT','old','old'),('GLTCHD44','Z_SP','old','old');`);
    for (const [type, currencyAccount] of [['RULE133','6321'], ['RULE200','63211']]) {
      await updateOptionValue(db, 'M_MAU_TT_QD2', type, 7, 'A');
      assert.equal((await db.query("SELECT value FROM dbo.options WHERE name='M_TK_CL_VT'")).rows[0].value, currencyAccount);
      assert.equal((await db.query("SELECT value FROM dbo.options WHERE name='M_MAU_TT_QD2'")).rows[0].value, type);
    }
    await updateOptionValue(db, 'M_MAU_TT_QD2', 'RULE48', 7, 'A');
    assert.equal((await db.query("SELECT value FROM dbo.options WHERE name='M_MAU_TT_QD'")).rows[0].value, 'QD48;1');
    console.log('Audit and option fixture integration passed');
  } finally { await db.end(); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
