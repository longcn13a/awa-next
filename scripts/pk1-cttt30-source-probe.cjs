'use strict';
// Narrow proof of the copied source routine's numbering loop. Dynamic T-SQL dispatch is shimmed.
const fs = require('node:fs');
const { parseEnv } = require('node:util');
const { Client } = require('pg');
async function main() {
  if (process.env.PGHOST !== '127.0.0.1' || process.env.PGPORT !== '55433' || process.env.PGUSER !== 'awa_auth_test' || !/^awa_auth_test[0-9]+$/.test(process.env.PGDATABASE || '')) throw new Error('Dedicated local fixture required');
  const e = parseEnv(fs.readFileSync('.env.local','utf8'));
  const source = new Client({host:e.PGHOST,port:Number(e.PGPORT||5432),database:e.PGDATABASE,user:e.PGUSER,password:e.PGPASSWORD});
  const db = new Client();
  try {
    await source.connect(); await db.connect();
    if ((await db.query("SELECT 1 FROM pg_namespace WHERE nspname='dbo'")).rowCount) throw new Error('Fixture database must be empty');
    await source.query('BEGIN READ ONLY');
    const def = await source.query(`SELECT pg_get_functiondef(p.oid) def FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
      WHERE n.nspname='dbo' AND p.proname='GLCTPK1-Post;30'`);
    await source.query('ROLLBACK'); if(def.rows.length!==1) throw new Error('Missing routine');
    await db.query(`CREATE EXTENSION citext; CREATE SCHEMA dbo; CREATE SCHEMA tsqlcompat;
      CREATE DOMAIN dbo.udt_tk_list AS citext;
      CREATE TABLE dbo.options(name citext,value citext); INSERT INTO dbo.options VALUES('M_WS_ID','Z'),('M_TK_CN_LIST','331');
      CREATE TABLE dbo.dmnhtk0(ma_nh citext,cong_no citext); CREATE TABLE dbo.dmtk(tk citext,nh_tk0 citext);
      CREATE TABLE dbo.cttt30(stt_rec citext,ma_ct citext,ma_tt int);
      CREATE TEMP TABLE t$cttmp(so_ct0 citext,so_seri0 citext);
      CREATE FUNCTION dbo.trim(citext) RETURNS citext LANGUAGE sql AS $$ SELECT btrim($1::text)::citext $$;
      CREATE FUNCTION dbo.fsize(text,text) RETURNS integer LANGUAGE sql AS $$ SELECT 8 $$;
      CREATE FUNCTION dbo.padl(citext,integer,text) RETURNS citext LANGUAGE sql AS $$ SELECT right(repeat($3,$2)||btrim($1::text),$2)::citext $$;
      CREATE FUNCTION dbo.padl(text,integer,text) RETURNS text LANGUAGE sql AS $$ SELECT right(repeat($3,$2)||btrim($1),$2) $$;
      CREATE FUNCTION dbo.split(citext,citext) RETURNS TABLE(items citext) LANGUAGE sql AS $$ SELECT unnest(string_to_array($1::text,$2::text))::citext $$;
      CREATE FUNCTION tsqlcompat.drop_temp(text) RETURNS void LANGUAGE plpgsql AS $$ BEGIN EXECUTE 'DROP TABLE IF EXISTS pg_temp.'||quote_ident($1); END $$;
      CREATE FUNCTION tsqlcompat.exec_str(citext) RETURNS text LANGUAGE sql AS $$ SELECT coalesce($1::text,'') $$;
      CREATE FUNCTION tsqlcompat.str(double precision, integer DEFAULT 10, integer DEFAULT 0) RETURNS text LANGUAGE sql AS $$ SELECT lpad(round($1::numeric,$3)::text,$2,' ') $$;
      CREATE FUNCTION tsqlcompat.len(text) RETURNS integer LANGUAGE sql AS $$ SELECT length(rtrim($1)) $$;
      CREATE FUNCTION tsqlcompat.replicate(text,integer) RETURNS text LANGUAGE sql AS $$ SELECT repeat($1,$2) $$;
      CREATE FUNCTION tsqlcompat.convert_date_text(timestamp,integer) RETURNS text LANGUAGE sql AS $$ SELECT CASE WHEN $2=103 THEN to_char($1,'DD/MM/YYYY') ELSE to_char($1,'HH24:MI:SS') END $$;
      CREATE FUNCTION tsqlcompat.str_to_datetime(text,integer) RETURNS timestamp LANGUAGE sql AS $$ SELECT to_timestamp($1,'DD/MM/YYYY')::timestamp $$;
      CREATE FUNCTION tsqlcompat.cat(citext,citext) RETURNS citext LANGUAGE sql AS $$ SELECT ($1::text||$2::text)::citext $$;
      CREATE OPERATOR tsqlcompat.+ (LEFTARG=citext,RIGHTARG=citext,FUNCTION=tsqlcompat.cat);
      CREATE FUNCTION tsqlcompat.cat(citext,text) RETURNS citext LANGUAGE sql AS $$ SELECT ($1::text||$2)::citext $$;
      CREATE OPERATOR tsqlcompat.+ (LEFTARG=citext,RIGHTARG=text,FUNCTION=tsqlcompat.cat);
      CREATE FUNCTION tsqlcompat.cat(text,citext) RETURNS citext LANGUAGE sql AS $$ SELECT ($1||$2::text)::citext $$;
      CREATE OPERATOR tsqlcompat.+ (LEFTARG=text,RIGHTARG=citext,FUNCTION=tsqlcompat.cat);
      CREATE PROCEDURE dbo.posttable(IN p citext, INOUT a citext, INOUT b citext, INOUT c citext) LANGUAGE plpgsql AS $$ BEGIN a:=''; b:=''; c:=''; END $$;
      CREATE PROCEDURE dbo.changefreecodeintable(IN a citext, IN b citext, IN c citext, INOUT p_refcur_dyn refcursor, INOUT p_refcur_dyn2 refcursor) LANGUAGE plpgsql AS $$ BEGIN END $$;
      CREATE PROCEDURE dbo.getmergefields(IN a citext, IN b citext, INOUT fields citext) LANGUAGE plpgsql AS $$ BEGIN fields:='stt_rec'; END $$;
      CREATE FUNCTION tsqlcompat.exec_tsql_void(p text) RETURNS void LANGUAGE plpgsql AS $$ BEGIN
        IF left(ltrim(p),6) ILIKE 'SELECT' THEN
          ALTER TABLE t$cttt30 ADD COLUMN stt_rec citext, ADD COLUMN ma_nt citext, ADD COLUMN t_tien_nt numeric, ADD COLUMN t_tien_nt0 numeric,
            ADD COLUMN t_tt_nt numeric, ADD COLUMN t_tt_nt0 numeric, ADD COLUMN date timestamp, ADD COLUMN time text;
          TRUNCATE t$cttt30;
          INSERT INTO t$cttt30(stt_rec,ma_nt) VALUES ('','USD'),('','USD'),('','USD');
        ELSIF left(ltrim(p),6) ILIKE 'INSERT' THEN INSERT INTO dbo.cttt30(stt_rec) SELECT stt_rec FROM t$cttt30;
        ELSE RAISE EXCEPTION 'Unexpected dynamic SQL'; END IF;
      END $$;
      SET search_path=dbo,tsqlcompat,public`);
    await db.query(def.rows[0].def); await db.query('BEGIN');
    await db.query('CALL dbo."GLCTPK1-Post;30"($1,$2,$3,$4)', ['REC','1','VND','PK1']);
    const ids=(await db.query('SELECT stt_rec FROM dbo.cttt30 ORDER BY stt_rec')).rows.map(r=>r.stt_rec);
    await db.query('ROLLBACK');
    if(JSON.stringify(ids)!==JSON.stringify(['Z0000001PK1','Z0000001PK1','Z0000002PK1'])) throw new Error('Unexpected numbering: '+JSON.stringify(ids));
    console.log('Copied ;30 numbering loop produced duplicate first IDs; dynamic SQL dispatch was shimmed');
  } finally { await source.end(); await db.end(); }
}
main().catch(e=>{console.error('CTTT30 source probe failed:',e.code||'',e.message);process.exitCode=1});
