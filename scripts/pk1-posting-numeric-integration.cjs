'use strict';
const assert=require('node:assert/strict');
const {Client}=require('pg');
const {preparePk1PostingStaging}=require('../dist/accounting/k020101/prepare-posting-staging');
const {getPostingFieldLists}=require('../dist/accounting/k020101/posttable-fields');
const {insertPk1Ct00}=require('../dist/accounting/k020101/post-pk1-ct00');
const {insertPk1Ctgt30}=require('../dist/accounting/k020101/post-pk1-ctgt30');
const {insertPk1Receivables}=require('../dist/accounting/k020101/post-pk1-cttt20');
const {insertPk1Payables}=require('../dist/accounting/k020101/post-pk1-cttt30');
async function main(){
  if(process.env.PGHOST!=='127.0.0.1'||process.env.PGPORT!=='55433'||process.env.PGUSER!=='awa_auth_test'||!/^awa_auth_test[0-9]+$/.test(process.env.PGDATABASE||''))throw new Error('Dedicated local fixture required');
  const db=new Client();await db.connect();
  try{
    if((await db.query("SELECT 1 FROM pg_namespace WHERE nspname='dbo'")).rowCount)throw new Error('Fixture database must be empty');
    const ph='stt_rec ma_ct ngay_ct so_ct ma_qs dien_giai ma_dvcs ma_gd ngay_lct ma_nt ty_gia ty_giaf status user_id date0 time0 user_id0 ma_bpht'.split(' ');
    const ct='stt_rec stt_rec0 dien_giaii tk_i ngay_ct0 so_ct0 so_seri0 ma_thck han_tt ps_no_nt ps_no ps_co_nt ps_co nh_dk ma_kh_i ma_vv_i'.split(' ');
    const gt='stt_rec stt_rec0 ma_ct ngay_ct so_ct ngay_ct0 so_ct0 so_seri0 mau_bc ma_kh ten_kh dia_chi ma_so_thue ma_nt ty_gia ma_kho ten_vt so_luong gia_nt gia t_tien_nt t_tien thue_suat t_thue_nt t_thue t_tt t_tt_nt tk_thue_no ma_kh2 tk_du ghi_chu date time user_id date0 time0 user_id0 status ma_thue loai_ct ma_gd ma_ms kh_mau_hd ma_vv sl_td2'.split(' ');
    const numeric=new Set('sl_td2 ty_gia ty_giaf user_id user_id0 han_tt ps_no_nt ps_no ps_co_nt ps_co so_luong gia_nt gia t_tien_nt t_tien thue_suat t_thue_nt t_thue t_tt t_tt_nt'.split(' '));
    const dates=new Set('ngay_ct ngay_ct0 ngay_lct date date0'.split(' '));
    const cols=a=>a.map(name=>`"${name}" ${dates.has(name)?'timestamp':numeric.has(name)?'numeric':'citext'}`).join(',');
    await db.query(`CREATE EXTENSION citext;CREATE SCHEMA dbo;CREATE DOMAIN dbo.udt_para_ma_dm AS citext;
      CREATE TABLE dbo.dmct(ma_ct citext,m_phdbf citext,m_ctdbf citext,m_ctgtdbf citext);
      CREATE TABLE dbo.ph11(${cols(ph)});CREATE TABLE dbo.ct11(${cols(ct)});CREATE TABLE dbo.ct11gt(${cols(gt)});
      INSERT INTO dbo.dmct VALUES('PK1','PH11','CT11','CT11GT');
      INSERT INTO dbo.ph11(stt_rec,ma_ct,ngay_ct,so_ct,ma_nt,ma_dvcs) VALUES('REC','PK1','2024-01-01','001','VND',NULL);
      INSERT INTO dbo.ct11(stt_rec,stt_rec0,tk_i,ngay_ct0,so_ct0,ps_no,ps_co,nh_dk,ma_kh_i,ma_vv_i) VALUES('REC','0001','111',NULL,'a',10,0,'1','CUSTOMER','JOB'),('REC','0002','222',NULL,'b',NULL,10,'1','CUSTOMER',NULL);
      INSERT INTO dbo.ct11gt(stt_rec,stt_rec0,so_ct0,ma_vv,sl_td2) VALUES('REC','0001','invoice','JOB',12.75),('REC','0002','   ','EMPTY',2),('REC','0003',NULL,'NULL',NULL)`);
    const fields={detail:['ma_vv_i'],tax:['ma_vv','sl_td2'],ledger:['ma_vv','sl_td2']};
    await db.query('BEGIN');await preparePk1PostingStaging(db,'REC',fields);
    assert.deepEqual((await db.query('SELECT stt_rec0,tk,ps_no,ma_vv_i,ngay_hd FROM pg_temp.awa_pk1_post_source ORDER BY stt_rec0')).rows,[
      {stt_rec0:'0001',tk:'111',ps_no:'10',ma_vv_i:'JOB',ngay_hd:null},{stt_rec0:'0002',tk:'222',ps_no:'0',ma_vv_i:'',ngay_hd:null}]);
    assert.equal((await db.query('SELECT ma_dvcs FROM pg_temp.awa_pk1_payment_header')).rows[0].ma_dvcs,'');
    assert.deepEqual((await db.query('SELECT so_ct0,ma_vv FROM pg_temp.awa_pk1_tax_detail')).rows,[{so_ct0:'invoice',ma_vv:'JOB'}]);
    assert.equal((await db.query('SELECT count(*)::int n FROM pg_temp.awa_pk1_payment_detail')).rows[0].n,2);
    await assert.rejects(preparePk1PostingStaging(db,'REC',{...fields,detail:['tk_i']}));
    await db.query('ROLLBACK');
    await db.query('BEGIN');await assert.rejects(preparePk1PostingStaging(db,'REC',{...fields,tax:['bad; DROP TABLE dbo.ph11']}));await db.query('ROLLBACK');
    await db.query("UPDATE dbo.dmct SET m_ctdbf='other'");await db.query('BEGIN');await assert.rejects(preparePk1PostingStaging(db,'REC',fields));await db.query('ROLLBACK');
    assert.equal((await db.query('SELECT count(*)::int n FROM dbo.ph11')).rows[0].n,1);
    await db.query(`UPDATE dbo.dmct SET m_ctdbf='ct11'; UPDATE dbo.ct11 SET ngay_ct0='2024-01-01';
      CREATE SCHEMA tsqlcompat; CREATE DOMAIN dbo.udt_ma_nt AS citext;
      CREATE TABLE dbo.dmctct(ma_ct citext,ma_dm citext,post int,status int,status2 int);
      CREATE TABLE dbo.dmdm(ma_dm citext,field_ct citext,field_gt citext,field_ct00 citext);
      INSERT INTO dbo.dmctct VALUES('PK1','dmvv',1,1,1),('PK1','m_sl_td2',1,0,1);INSERT INTO dbo.dmdm VALUES('dmvv','ma_vv_i','ma_vv','ma_vv'),('m_sl_td2','sl_td2_i','sl_td2','sl_td2');
      CREATE TABLE dbo.dmtk(tk citext,nh_tk0 citext,ma_nt citext);INSERT INTO dbo.dmtk VALUES('111','AR','VND'),('222','AP','VND');
      CREATE TABLE dbo.dmnhtk0(ma_nh citext,cong_no citext);INSERT INTO dbo.dmnhtk0 VALUES('AR','1'),('AP','2');
      CREATE TABLE dbo.options(name citext,value citext);INSERT INTO dbo.options VALUES('M_WS_ID','A');
      CREATE TABLE tsqlcompat.mssql_columns(table_name text,column_name text,max_length int);INSERT INTO tsqlcompat.mssql_columns VALUES('cttt30','so_ct0',12);
      CREATE TABLE dbo.ct00(stt_rec citext,stt_rec0 citext,tk citext,tk_du citext,ps_no numeric,ps_co numeric,ma_vv citext,sl_td2 numeric);
      CREATE TABLE dbo.ctgt30(stt_rec citext,stt_rec0 citext,ma_nt citext,t_tien_nt numeric,t_thue_nt numeric,ma_vv citext,sl_td2 numeric);
      CREATE TABLE dbo.cttt20(stt_rec citext,tk citext,t_tien2 numeric,t_tien_nt2 numeric,ma_vv citext);
      CREATE TABLE dbo.cttt30(stt_rec citext,stt_rec_pn citext,ma_ct citext,ma_tt numeric,tk citext,t_tien numeric,t_tien_nt numeric,ma_vv citext);
      CREATE TABLE dbo.fixture_failure(name text);INSERT INTO dbo.fixture_failure VALUES('');
      CREATE FUNCTION dbo.fixture_reject_post() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF (SELECT name FROM dbo.fixture_failure)=TG_TABLE_NAME THEN RAISE EXCEPTION 'fixture post failure'; END IF; RETURN NEW; END $$;
      CREATE TRIGGER fixture_reject_post BEFORE INSERT ON dbo.ct00 FOR EACH ROW EXECUTE FUNCTION dbo.fixture_reject_post();
      CREATE TRIGGER fixture_reject_post BEFORE INSERT ON dbo.ctgt30 FOR EACH ROW EXECUTE FUNCTION dbo.fixture_reject_post();
      CREATE TRIGGER fixture_reject_post BEFORE INSERT ON dbo.cttt20 FOR EACH ROW EXECUTE FUNCTION dbo.fixture_reject_post();
      CREATE TRIGGER fixture_reject_post BEFORE INSERT ON dbo.cttt30 FOR EACH ROW EXECUTE FUNCTION dbo.fixture_reject_post()`);
    async function post(){
      const lists=await getPostingFieldLists(db,'PK1');
      await preparePk1PostingStaging(db,'REC',lists);
      const config={detailFields:lists.detail,ledgerFields:lists.ledger,baseCurrency:'VND',accountPrefixes:'111,222',postDetailType:false};
      return [await insertPk1Ct00(db,config),await insertPk1Ctgt30(db,{taxFields:lists.tax,ledgerFields:lists.ledger,baseCurrency:'VND'}),await insertPk1Receivables(db,config),await insertPk1Payables(db,config)];
    }
    for(const fail of ['ct00','ctgt30','cttt20','cttt30']){
      await db.query('UPDATE dbo.fixture_failure SET name=$1',[fail]);await db.query('BEGIN');
      await assert.rejects(post(),/fixture post failure/);await db.query('ROLLBACK');
      for(const table of ['ct00','ctgt30','cttt20','cttt30'])assert.equal((await db.query(`SELECT count(*)::int n FROM dbo.${table}`)).rows[0].n,0,`${fail}/${table}`);
    }
    await db.query("UPDATE dbo.fixture_failure SET name=''");await db.query('BEGIN');
    assert.deepEqual(await post(),[2,1,1,1]); assert.equal((await db.query('SELECT sl_td2 FROM dbo.ctgt30')).rows[0].sl_td2,'12.75'); assert.deepEqual((await db.query('SELECT sl_td2 FROM dbo.ct00 ORDER BY stt_rec0')).rows.map(r=>r.sl_td2),[null,null]); await db.query('COMMIT');
    console.log('PK1 posting fixture: numeric dynamic field sl_td2 passed');
  }finally{await db.end()}
}
main().catch(e=>{console.error('PK1 staging fixture failed:',e.message);process.exitCode=1});
