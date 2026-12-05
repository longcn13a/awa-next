'use strict';
// Read only source definitions; test writes occur exclusively in a new local fixture database.
const fs = require('node:fs');
const { parseEnv } = require('node:util');
const assert = require('node:assert/strict');
const { Client } = require('pg');
const { createPk1Identity } = require('../dist/accounting/k020101/voucher-identity');

async function main() {
  if (process.env.PGHOST !== '127.0.0.1' || process.env.PGPORT !== '55433' || process.env.PGUSER !== 'awa_auth_test' || !/^awa_auth_test[0-9]+$/.test(process.env.PGDATABASE || '')) throw new Error('Dedicated local fixture required');
  const env = parseEnv(fs.readFileSync('.env.local', 'utf8'));
  const source = new Client({ host: env.PGHOST, port: Number(env.PGPORT || 5432), database: env.PGDATABASE, user: env.PGUSER, password: env.PGPASSWORD });
  const fixture = new Client();
  try {
    await source.connect(); await fixture.connect();
    if ((await fixture.query("SELECT 1 FROM pg_namespace WHERE nspname='dbo'")).rowCount) throw new Error('Fixture database must be empty');
    await source.query('BEGIN READ ONLY');
    const definitions = await source.query(`SELECT n.nspname, p.proname, pg_get_function_identity_arguments(p.oid) AS args, pg_get_functiondef(p.oid) AS definition
      FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
      WHERE (n.nspname='dbo' AND p.proname='getsttrec') OR (n.nspname='tsqlcompat' AND p.proname IN ('str','ts_replace'))`);
    await source.query('ROLLBACK');
    const pick = (schema, name, args) => {
      const matches = definitions.rows.filter(row => row.nspname === schema && row.proname === name && (!args || row.args.startsWith(args)));
      if (matches.length !== 1) throw new Error('Unexpected procedure definition count');
      return matches[0].definition;
    };
    await fixture.query(`CREATE EXTENSION citext; CREATE SCHEMA dbo; CREATE SCHEMA tsqlcompat;
      CREATE DOMAIN dbo.udt_ma_ct AS citext;
      CREATE TABLE dbo.dmct(ma_ct citext, m_phdbf citext);
      INSERT INTO dbo.dmct VALUES ('PK1','ph11');
      CREATE TABLE dbo.ph11(row_id integer GENERATED ALWAYS AS IDENTITY, ws_id citext, ma_ct citext, stt_rec citext);
      CREATE TABLE dbo.syscolumns(id integer, name citext, length integer); INSERT INTO dbo.syscolumns VALUES(1,'stt_rec',11);
      CREATE FUNCTION dbo.object_id(citext) RETURNS integer LANGUAGE sql IMMUTABLE AS $$ SELECT 1 $$;
      CREATE FUNCTION tsqlcompat.concat_citext(a citext,b citext) RETURNS citext LANGUAGE sql IMMUTABLE STRICT AS $$ SELECT (a::text || b::text)::citext $$;
      CREATE OPERATOR tsqlcompat.+ (LEFTARG=citext, RIGHTARG=citext, FUNCTION=tsqlcompat.concat_citext);
      CREATE FUNCTION tsqlcompat.concat_text(a text,b text) RETURNS text LANGUAGE sql IMMUTABLE STRICT AS $$ SELECT a || b $$;
      CREATE OPERATOR tsqlcompat.+ (LEFTARG=text, RIGHTARG=text, FUNCTION=tsqlcompat.concat_text);
      CREATE FUNCTION tsqlcompat.identity_last() RETURNS bigint LANGUAGE sql AS $$ SELECT lastval() $$;
      CREATE FUNCTION tsqlcompat.rs_add(refcursor) RETURNS void LANGUAGE sql AS $$ SELECT $$;
      CREATE FUNCTION tsqlcompat.exec_tsql_open(p_cur1 refcursor,p_cur2 refcursor,p_sql text,p_params jsonb DEFAULT NULL,OUT c1 refcursor,OUT c2 refcursor)
        RETURNS record LANGUAGE plpgsql AS $$ BEGIN
          IF p_sql NOT LIKE 'insert into ph11 (ws_id, ma_ct) select %' AND p_sql NOT LIKE 'update ph11 set stt_rec = %' THEN RAISE EXCEPTION 'Unexpected statement'; END IF;
          EXECUTE p_sql; c1:=p_cur1; c2:=p_cur2;
        END $$;
      SET search_path=dbo,tsqlcompat,public`);
    await fixture.query(pick('tsqlcompat','str','p numeric'));
    await fixture.query(pick('tsqlcompat','str','v double precision'));
    await fixture.query(pick('tsqlcompat','ts_replace','s text, p text, r text'));
    await fixture.query(pick('dbo','getsttrec'));
    for (const [workstation, sequence] of [['A',1],['W1',17],['',123],['A',12345678]]) {
      await fixture.query('BEGIN');
      await fixture.query(`ALTER SEQUENCE dbo.ph11_row_id_seq RESTART WITH ${sequence}`);
      await fixture.query('CALL dbo.getsttrec($1,$2,$3,$4,$5)', ['PK1',workstation,'compare_cursor',null,null]);
      const old = (await fixture.query('FETCH ALL FROM compare_cursor')).rows[0].stt_rec;
      const oldRow = (await fixture.query('SELECT row_id, ws_id, ma_ct, stt_rec FROM dbo.ph11')).rows;
      await fixture.query('DELETE FROM dbo.ph11');
      await fixture.query(`ALTER SEQUENCE dbo.ph11_row_id_seq RESTART WITH ${sequence}`);
      const actual = await createPk1Identity(fixture, workstation);
      assert.equal(actual, old);
      assert.deepEqual((await fixture.query('SELECT row_id, ws_id, ma_ct, stt_rec FROM dbo.ph11')).rows, oldRow);
      await fixture.query('ROLLBACK');
    }
    await fixture.query('BEGIN');
    const unsafeText = "x' OR true --";
    const safeResult = await createPk1Identity(fixture, unsafeText);
    assert.ok(safeResult.startsWith(unsafeText));
    assert.equal((await fixture.query('SELECT count(*)::integer AS total FROM dbo.ph11')).rows[0].total, 1);
    await fixture.query('ROLLBACK');
    assert.equal((await fixture.query('SELECT count(*)::integer AS total FROM dbo.ph11')).rows[0].total, 0);
    await fixture.query('BEGIN');
    await fixture.query("UPDATE dbo.dmct SET m_phdbf='other_table'");
    await assert.rejects(createPk1Identity(fixture, 'A'), /Unsupported PK1 master configuration/);
    assert.equal((await fixture.query('SELECT count(*)::integer AS total FROM dbo.ph11')).rows[0].total, 0);
    await fixture.query('ROLLBACK');
    console.log('Copied GetSttRec and application helper agree in four isolated scenarios; dynamic SQL execution is shimmed');
  } finally { await source.end(); await fixture.end(); }
}
main().catch(error => { console.error('Voucher identity comparison failed:', error.code || '', error.message); process.exitCode = 1; });
