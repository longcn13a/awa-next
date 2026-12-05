'use strict';
// Compare copied ;20 against the code. The T-SQL executor and metadata helpers
// below are fixture-only shims, limited to the empty dynamic-field case.
const fs=require('node:fs');const {parseEnv}=require('node:util');const assert=require('node:assert/strict');const {Client}=require('pg');
const {insertPk1Receivables}=require('../dist/accounting/k020101/post-pk1-cttt20');
async function main(){
  if(process.env.PGHOST!=='127.0.0.1'||process.env.PGPORT!=='55433'||process.env.PGUSER!=='awa_auth_test'||!/^awa_auth_test[0-9]+$/.test(process.env.PGDATABASE||''))throw new Error('Dedicated local fixture required');
  const e=parseEnv(fs.readFileSync('.env.local','utf8'));const src=new Client({host:e.PGHOST,port:Number(e.PGPORT||5432),database:e.PGDATABASE,user:e.PGUSER,password:e.PGPASSWORD});const db=new Client();
  try{
    await src.connect();await db.connect();if((await db.query("SELECT 1 FROM pg_namespace WHERE nspname='dbo'")).rowCount)throw new Error('Fixture database must be empty');
    await src.query('BEGIN READ ONLY');const def=await src.query("SELECT pg_get_functiondef(p.oid) definition FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='dbo' AND lower(p.proname)='glctpk1-post;20'");await src.query('ROLLBACK');if(def.rowCount!==1)throw new Error('Expected one original procedure');
    await db.query(`CREATE EXTENSION citext;CREATE SCHEMA dbo;CREATE SCHEMA tsqlcompat;
      CREATE DOMAIN dbo.udt_para_ma_dm AS citext;CREATE DOMAIN dbo.udt_ma_nt AS citext;CREATE DOMAIN dbo.udt_tk_list AS citext;
      CREATE TABLE dbo.options(name citext,value citext);INSERT INTO dbo.options VALUES('M_TK_CN_LIST','111,222');
      CREATE TABLE dbo.dmtk(tk citext,nh_tk0 citext,ma_nt citext);INSERT INTO dbo.dmtk VALUES('111','AR','VND'),('222','AR','USD'),('333','OTHER','USD');
      CREATE TABLE dbo.dmnhtk0(ma_nh citext,cong_no citext);INSERT INTO dbo.dmnhtk0 VALUES('AR','1'),('OTHER','2');
      CREATE TABLE dbo.cttt20(stt_rec citext,stt_rec_tt citext,ma_ct citext,tk citext,ma_nt citext,so_ct citext,t_tien_nt2 numeric,t_tien2 numeric,t_tt_nt numeric,t_tt numeric,tien_hd numeric,ma_tt int);
      CREATE TEMP TABLE awa_pk1_payment_header(stt_rec citext,ma_ct citext,ma_qs citext,ngay_ct timestamp,ngay_lct timestamp,so_ct citext,dien_giai citext,ty_gia numeric,ty_giaf numeric,ma_gd citext,ma_dvcs citext,date timestamp,time citext,user_id int,date0 timestamp,time0 citext,user_id0 int,status citext);
      CREATE TEMP TABLE awa_pk1_payment_detail(stt_rec citext,ngay_ct0 timestamp,so_ct0 citext,so_seri0 citext,ma_kh_i citext,tk_i citext,ps_no_nt numeric,ps_no numeric,ma_thck citext,han_tt int);
      INSERT INTO awa_pk1_payment_header(stt_rec,ma_ct,ngay_ct,so_ct) VALUES('REC','PK1','2024-01-01','001');
      INSERT INTO awa_pk1_payment_detail VALUES
        ('REC','2024-01-02','10','S','KH','111',2.5,10.125,'',5),('REC','2024-01-03','11','S','KH','222',5.25,12.375,'',5),
        ('REC','1900-01-01','12','S','KH','111',1,2,'',5),('REC','2024-01-02','','S','KH','111',1,2,'',5),
        ('REC','2024-01-02','13','S','KH','333',1,2,'',5),('REC','2024-01-02','14','S','KH','111',1,0,'',5),
        ('OTHER','2024-01-02','15','S','KH','111',1,2,'',5);
      CREATE TEMP TABLE "t$phtmp" AS TABLE awa_pk1_payment_header;CREATE TEMP TABLE "t$cttmp" AS TABLE awa_pk1_payment_detail;
      CREATE FUNCTION dbo.trim(v citext) RETURNS citext LANGUAGE sql IMMUTABLE AS $$ SELECT btrim(v::text)::citext $$;
      CREATE FUNCTION dbo.padl(v text,n integer,p text) RETURNS text LANGUAGE sql IMMUTABLE AS $$ SELECT right(repeat(p,n)||btrim(v),n) $$;
      CREATE FUNCTION dbo.split(v text,sep text) RETURNS TABLE(items citext) LANGUAGE sql IMMUTABLE AS $$ SELECT x::citext FROM regexp_split_to_table(v,sep) x $$;
      CREATE FUNCTION tsqlcompat.exec_str(v citext) RETURNS text LANGUAGE sql IMMUTABLE AS $$ SELECT COALESCE(v::text,'') $$;
      CREATE FUNCTION tsqlcompat.drop_temp(v text) RETURNS void LANGUAGE plpgsql AS $$ BEGIN EXECUTE 'DROP TABLE IF EXISTS pg_temp.'||quote_ident(v); END $$;
      CREATE FUNCTION tsqlcompat.nonblank(v timestamp) RETURNS boolean LANGUAGE sql IMMUTABLE AS $$ SELECT coalesce(v,'1900-01-01'::timestamp)<>'1900-01-01'::timestamp $$;
      CREATE FUNCTION tsqlcompat.convert_date_text(v timestamp,fmt integer) RETURNS text LANGUAGE sql AS $$ SELECT CASE WHEN fmt=103 THEN to_char(v,'DD/MM/YYYY') ELSE to_char(v,'HH24:MI:SS') END $$;
      CREATE FUNCTION tsqlcompat.str_to_datetime(v text,fmt integer) RETURNS timestamp LANGUAGE sql AS $$ SELECT to_timestamp(v,'DD/MM/YYYY')::timestamp $$;
      CREATE PROCEDURE dbo.posttable(IN x citext,INOUT a citext,INOUT b citext,INOUT c citext) LANGUAGE plpgsql AS $$ BEGIN a:='';b:='';c:=''; END $$;
      CREATE PROCEDURE dbo.changefreecodeintable(IN x citext,IN y citext,IN z citext,INOUT p_refcur_dyn refcursor,INOUT p_refcur_dyn2 refcursor) LANGUAGE plpgsql AS $$ BEGIN END $$;
      CREATE PROCEDURE dbo.getmergefields(IN x citext,IN y citext,INOUT result citext) LANGUAGE plpgsql AS $$ BEGIN
        SELECT string_agg(quote_ident(a.attname),',' ORDER BY a.attnum) INTO result FROM pg_attribute a JOIN pg_attribute b ON b.attrelid='pg_temp."t$cttt20"'::regclass AND b.attname=a.attname AND b.attnum>0 AND NOT b.attisdropped
        WHERE a.attrelid='dbo.cttt20'::regclass AND a.attnum>0 AND NOT a.attisdropped; END $$;
      CREATE FUNCTION tsqlcompat.exec_tsql_void(p text) RETURNS void LANGUAGE plpgsql AS $$ DECLARE q text; BEGIN
        IF left(ltrim(p),6) ILIKE 'SELECT' THEN
          q:=split_part(p,';',1);q:=replace(q,'INTO #Tmp','');q:=replace(q,'#PHTmp','pg_temp."t$phtmp"');q:=replace(q,'#CTTmp','pg_temp."t$cttmp"');q:=replace(q,'#t_Dstkcn','pg_temp."t$t_dstkcn"');q:=replace(q,'dbo.[PADL]','dbo.padl');
          q:=replace(q,'RTRIM(ISNULL(ct.ngay_ct0,'''')) != ''''','ct.ngay_ct0 IS NOT NULL');q:=replace(q,'ISNULL(ct.so_ct0,'''')','COALESCE(ct.so_ct0::text,'''')');q:=replace(q,'dbo.TRIM(items)+''%''','dbo.TRIM(items)||''%''');
          DROP TABLE IF EXISTS pg_temp."t$cttt20";EXECUTE 'CREATE TEMP TABLE "t$cttt20" AS '||q;
        ELSIF left(ltrim(p),6) ILIKE 'INSERT' THEN q:=replace(p,'#cttt20','pg_temp."t$cttt20"');EXECUTE q;
        ELSE RAISE EXCEPTION 'Unexpected T-SQL fixture branch'; END IF; END $$;
      SET search_path=dbo,tsqlcompat,public`);
    await db.query(def.rows[0].definition);
    const snapshot=async()=> (await db.query('SELECT stt_rec::text,stt_rec_tt::text,ma_ct::text,tk::text,ma_nt::text,so_ct::text,t_tien_nt2::text,t_tien2::text,t_tt_nt::text,t_tt::text,tien_hd::text,ma_tt FROM dbo.cttt20 ORDER BY tk,so_ct')).rows;
    for(const currency of ['VND','USD']){
      await db.query('BEGIN');await db.query('CALL dbo."GLCTPK1-Post;20"($1,$2,$3,$4)',['REC','1',currency,'PK1']);const expected=await snapshot();assert.equal(expected.length,2,'eligible account rows');await db.query('ROLLBACK');
      await db.query('BEGIN');await insertPk1Receivables(db,{detailFields:[],ledgerFields:[],baseCurrency:currency,accountPrefixes:'111,222'});assert.deepEqual(await snapshot(),expected,currency);await db.query('ROLLBACK');
    }
    console.log('Copied GLCTPK1-Post;20 matches CTTT20 for VND/USD fixtures; dynamic SQL and metadata helpers shimmed');
  }finally{await src.end();await db.end()}
}
main().catch(e=>{console.error('PK1 receivable differential failed:',e.code||'',e.message);process.exitCode=1});
