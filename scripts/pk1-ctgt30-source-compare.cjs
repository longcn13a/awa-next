'use strict';
// Differential test for GLCTPK1-Post;4. Dynamic T-SQL is deliberately shimmed,
// and metadata/free-code helpers are restricted to the empty-field fixture.
const fs=require('node:fs');const {parseEnv}=require('node:util');const assert=require('node:assert/strict');const {Client}=require('pg');
const {insertPk1Ctgt30}=require('../dist/accounting/k020101/post-pk1-ctgt30');
async function main(){
  if(process.env.PGHOST!=='127.0.0.1'||process.env.PGPORT!=='55433'||process.env.PGUSER!=='awa_auth_test'||!/^awa_auth_test[0-9]+$/.test(process.env.PGDATABASE||''))throw new Error('Dedicated local fixture required');
  const e=parseEnv(fs.readFileSync('.env.local','utf8'));const src=new Client({host:e.PGHOST,port:Number(e.PGPORT||5432),database:e.PGDATABASE,user:e.PGUSER,password:e.PGPASSWORD});const db=new Client();
  try{
    await src.connect();await db.connect();if((await db.query("SELECT 1 FROM pg_namespace WHERE nspname='dbo'")).rowCount)throw new Error('Fixture database must be empty');
    await src.query('BEGIN READ ONLY');const def=await src.query("SELECT pg_get_functiondef(p.oid) AS definition FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='dbo' AND lower(p.proname)='glctpk1-post;4'");await src.query('ROLLBACK');if(def.rowCount!==1)throw new Error('Expected one original procedure');
    const ph='stt_rec ma_dvcs ma_ct ngay_lct ngay_ct ma_qs so_ct ma_nt ty_gia ty_giaf ma_gd date time user_id date0 time0 user_id0 status'.split(' ');
    const gt='stt_rec stt_rec0 mau_bc ngay_ct0 so_ct0 so_seri0 ma_kh ten_kh dia_chi ma_so_thue ten_vt so_luong gia_nt gia t_tien_nt t_tien thue_suat t_thue_nt t_thue tk_thue_no ma_kh2 tk_du ghi_chu ma_kho ma_thue ma_ms kh_mau_hd'.split(' ');
    const nums=new Set('ty_gia ty_giaf user_id user_id0 so_luong gia_nt gia t_tien_nt t_tien thue_suat t_thue_nt t_thue'.split(' '));const dates=new Set('ngay_lct ngay_ct ngay_ct0 date date0'.split(' '));
    const cols=a=>a.map(n=>`"${n}" ${nums.has(n)?'numeric':dates.has(n)?'timestamp':'citext'}`).join(',');
    await db.query(`CREATE EXTENSION citext; CREATE SCHEMA dbo; CREATE SCHEMA tsqlcompat;
      CREATE DOMAIN dbo.udt_para_ma_dm AS citext;CREATE DOMAIN dbo.udt_ma_nt AS citext;
      CREATE TABLE dbo.ctgt30(stt_rec citext,stt_rec0 citext,ma_nt citext,gia_nt numeric,t_tien_nt numeric,t_tien numeric,t_thue_nt numeric,t_thue numeric,thue_suat0 numeric);
      CREATE TEMP TABLE awa_pk1_tax_master (${cols(ph)}); CREATE TEMP TABLE awa_pk1_tax_detail (${cols(gt)});
      INSERT INTO awa_pk1_tax_master(stt_rec,ma_ct,ma_nt) VALUES('REC','PK1','VND');
      INSERT INTO awa_pk1_tax_detail(stt_rec,stt_rec0,gia_nt,t_tien_nt,t_tien,t_thue_nt,t_thue,thue_suat) VALUES
        ('REC','0001',1.25,10.125,10.125,1.0125,1.0125,10),('REC','0002',NULL,0,0,NULL,0,NULL),('OTHER','0001',1,99,99,5,5,5);
      CREATE TEMP TABLE "t$phtmp" AS TABLE awa_pk1_tax_master;CREATE TEMP TABLE "t$ctgttmp" AS TABLE awa_pk1_tax_detail;
      CREATE FUNCTION dbo.trim(v citext) RETURNS citext LANGUAGE sql IMMUTABLE AS $$ SELECT btrim(v::text)::citext $$;
      CREATE FUNCTION tsqlcompat.exec_str(v citext) RETURNS text LANGUAGE sql IMMUTABLE AS $$ SELECT COALESCE(v::text,'') $$;
      CREATE FUNCTION tsqlcompat.drop_temp(v text) RETURNS void LANGUAGE plpgsql AS $$ BEGIN EXECUTE 'DROP TABLE IF EXISTS pg_temp.'||quote_ident(v); END $$;
      CREATE FUNCTION tsqlcompat.convert_date_text(v timestamp, fmt integer) RETURNS text LANGUAGE sql AS $$ SELECT CASE WHEN fmt=103 THEN to_char(v,'DD/MM/YYYY') ELSE to_char(v,'HH24:MI:SS') END $$;
      CREATE FUNCTION tsqlcompat.str_to_datetime(v text,fmt integer) RETURNS timestamp LANGUAGE sql AS $$ SELECT to_timestamp(v,'DD/MM/YYYY')::timestamp $$;
      CREATE PROCEDURE dbo.posttable(IN x citext, INOUT a citext, INOUT b citext, INOUT c citext) LANGUAGE plpgsql AS $$ BEGIN a:='';b:='';c:=''; END $$;
      CREATE PROCEDURE dbo.changefreecodeintable(IN x citext,IN y citext,IN z citext,INOUT p_refcur_dyn refcursor,INOUT p_refcur_dyn2 refcursor) LANGUAGE plpgsql AS $$ BEGIN END $$;
      CREATE PROCEDURE dbo.getmergefields(IN x citext,IN y citext,INOUT result citext) LANGUAGE plpgsql AS $$ BEGIN
        SELECT string_agg(quote_ident(a.attname),',' ORDER BY a.attnum) INTO result FROM pg_attribute a JOIN pg_attribute b ON b.attrelid='pg_temp."t$ctgt30tmp"'::regclass AND b.attname=a.attname AND b.attnum>0 AND NOT b.attisdropped
        WHERE a.attrelid='dbo.ctgt30'::regclass AND a.attnum>0 AND NOT a.attisdropped; END $$;
      CREATE FUNCTION tsqlcompat.exec_tsql_void(p text) RETURNS void LANGUAGE plpgsql AS $$ DECLARE q text; BEGIN
        IF left(ltrim(p),6) ILIKE 'SELECT' THEN
          q:=split_part(p,';',1);q:=replace(q,'INTO #Tmp','');q:=replace(q,'#PHTmp','pg_temp."t$phtmp"');q:=replace(q,'#CTGTTmp','pg_temp."t$ctgttmp"');
          DROP TABLE IF EXISTS pg_temp."t$ctgt30tmp";EXECUTE 'CREATE TEMP TABLE "t$ctgt30tmp" AS '||q;
        ELSIF left(ltrim(p),6) ILIKE 'INSERT' THEN q:=replace(p,'#ctgt30tmp','pg_temp."t$ctgt30tmp"');EXECUTE q;
        ELSE RAISE EXCEPTION 'Unexpected T-SQL fixture branch'; END IF; END $$;
      SET search_path=dbo,tsqlcompat,public`);
    await db.query(def.rows[0].definition);
    const snapshot=async()=> (await db.query('SELECT stt_rec::text,stt_rec0::text,ma_nt::text,gia_nt::text,t_tien_nt::text,t_tien::text,t_thue_nt::text,t_thue::text,thue_suat0::text FROM dbo.ctgt30 ORDER BY stt_rec,stt_rec0')).rows;
    for(const currency of ['VND','USD']){
      await db.query('UPDATE awa_pk1_tax_master SET ma_nt=$1',[currency]);await db.query('UPDATE "t$phtmp" SET ma_nt=$1',[currency]);
      await db.query('BEGIN');await db.query('CALL dbo."GLCTPK1-Post;4"($1,$2,$3,$4)',['REC','1','VND','PK1']);const expected=await snapshot();assert.equal(expected.length,2,'eligible tax rows');await db.query('ROLLBACK');
      await db.query('BEGIN');await insertPk1Ctgt30(db,{taxFields:[],ledgerFields:[],baseCurrency:'VND'});assert.deepEqual(await snapshot(),expected,currency);await db.query('ROLLBACK');
    }
    console.log('Copied GLCTPK1-Post;4 matches CTGT30 for VND/USD fixtures; dynamic SQL and metadata helpers shimmed');
  }finally{await src.end();await db.end()}
}
main().catch(e=>{console.error('PK1 tax differential failed:',e.code||'',e.message);process.exitCode=1});
