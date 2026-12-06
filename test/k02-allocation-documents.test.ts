import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { Pool } from 'pg';
import { DatabaseService } from '../src/database/database.service';
import { K020140Repository } from '../src/accounting/k020140/k020140.repository';
import { K020420Repository } from '../src/accounting/k020420/k020420.repository';
import { K020425Repository } from '../src/accounting/k020425/k020425.repository';

test('K020140 balances allocations, K020420 protects references and K020425 scopes postings by unit',
  { skip: process.env.AWA_K02_DOCUMENTS_INTEGRATION !== '1' }, async () => {
    assert.equal(process.env.PGHOST,'127.0.0.1');
    assert.equal(process.env.PGPORT,'55436');
    assert.match(process.env.PGDATABASE ?? '',/^awa_k02_documents_synthetic(?:_[a-z0-9]+)?$/);
    assert.equal(process.env.PGUSER,'awa_fixture');
    const pool = new Pool();
    const db = new DatabaseService();
    const allocation = new K020140Repository(db);
    const exchange = new K020420Repository(db);
    const postings = new K020425Repository(db);
    const actor = { user_id:1,user_name:'test-user' };
    try {
      assert.equal((await pool.query("SELECT to_regnamespace('dbo') AS schema")).rows[0].schema,null);
      const dimensions = ['ma_bpht','ma_vv','ma_phi','ma_sp','ma_hd','ma_hdm','ma_td','ma_td2','ma_td3']
        .map(name=>name+' citext').join(',');
      const references = Array.from({ length:12 },(_,i)=>'stt_rec'+String(i+1).padStart(2,'0')+' citext').join(',');
      await pool.query(`
        CREATE EXTENSION citext;
        CREATE SCHEMA dbo;
        CREATE TABLE dbo.userinfo (user_id integer,user_name citext,is_admin integer,ma_dvcs citext);
        CREATE TABLE dbo.dmstt (ngay_dn timestamp);
        CREATE TABLE dbo.options (name citext,value citext);
        CREATE TABLE dbo.sysvar (name citext,value citext);
        CREATE TABLE dbo.dmqs (ma_qs citext,ma_cts citext);
        CREATE TABLE dbo.dmct (ma_ct citext,m_phdbf citext);
        CREATE TABLE dbo.dmtk (tk citext,ten_tk citext,ten_tk2 citext);
        CREATE TABLE dbo.dmcachhs (cach_hs citext,ten_cach_hs citext,ten_cach_hs2 citext);
        CREATE TABLE dbo.dmcachpb (cach_pb citext,ten_cach_pb citext,ten_cach_pb2 citext);
        CREATE TABLE dbo.dmdtpb (doi_tuong_pb citext,ten_dt_pb citext,ten_dt_pb2 citext);
        CREATE TABLE dbo.dmpost (ma_ct citext,ma_post citext,ten_post citext,ten_post2 citext,ten_act citext,ten_act2 citext);
        CREATE TABLE dbo.dmkh (ma_kh citext,ten_kh citext,ten_kh2 citext);
        CREATE TABLE dbo.userlog2 (user_name citext CHECK (user_name<>'fail'),menu_id citext,action citext,
          date timestamp,date0 timestamp,count integer DEFAULT 1);
        CREATE TABLE dbo.dmpbph (
          stt_rec citext PRIMARY KEY,stt_pb citext,status citext,tien_pb numeric(16,2),nam numeric,ky integer,
          cach_pb citext,cach_hs citext,ma_dvcs citext,ngay_ct timestamp,ma_qs citext,so_ct citext,ten_bt citext,
          tk_no citext,doi_tuong citext,ma_dt citext,ds_tk_no citext,ds_tk_co citext,trang_thai citext,
          stt numeric(3,0),tag smallint,ten_bt2 citext,so_ct_num numeric,user_id integer,user_id0 integer,
          date timestamp,date0 timestamp,time citext,time0 citext
        );
        CREATE TABLE dbo.dmpbct (
          stt_rec citext,stt_rec0 citext,tk_no citext,he_so numeric(16,4),tien_pb numeric(16,2),status citext,
          ds_tk_hs_no citext,ds_tk_hs_co citext,tk_co citext,stt integer,ma_px citext,tien_pb_nt numeric,
          date timestamp,date0 timestamp,time citext,time0 citext,user_id integer,user_id0 integer,${dimensions}
        );
        CREATE TABLE dbo.ct00 (
          stt_rec citext,stt_rec0 citext,nh_dk citext,ngay_ct timestamp,ngay_lct timestamp,ma_ct citext,ma_qs citext,
          so_ct citext,ma_dvcs citext,${dimensions},tk citext,tk_du citext,dien_giai citext,dien_giai0 citext,
          ps_no_nt numeric,ps_no numeric,ps_co_nt numeric,ps_co numeric,date timestamp,time citext,user_id integer,
          date0 timestamp,time0 citext,user_id0 integer,nh_dkc citext,ma_kh citext
        );
        CREATE TABLE dbo.dmcltg (
          id serial,nam numeric,stt numeric,ten_bt citext,tk citext,ma_nt citext,tk_cltg citext,status citext,
          user_id integer,user_id0 integer,date timestamp,date0 timestamp,time citext,time0 citext,tag smallint,
          no_co citext,loai_kc numeric,kc_vv_yn numeric,kc_td_yn numeric,dao_ck numeric,ma_qs citext,ty_gia numeric,
          date1 timestamp,time1 citext,user_id1 integer,date2 timestamp,time2 citext,user_id2 integer,
          date3 timestamp,time3 citext,user_id3 integer,date4 timestamp,time4 citext,user_id4 integer,${references}
        );
        CREATE TABLE dbo.dmtgntcl (ma_nt citext,nam numeric,ky integer,ty_gia numeric);
        CREATE TABLE dbo.dmcltgct (nam numeric,ky integer,stt numeric,stt_rec citext,ma_nt citext,
          tien_nt numeric,tien numeric,tien_cltg numeric);
        CREATE TABLE dbo.dmtgntcl_1 (nam numeric,ky integer,stt_rec citext);
        INSERT INTO dbo.userinfo VALUES(1,'test-user',0,'T1');
        INSERT INTO dbo.dmstt VALUES('2026-01-01');
        INSERT INTO dbo.sysvar VALUES('M_ROUND','2');
        INSERT INTO dbo.options VALUES('M_WS_ID','A'),('M_MA_NT0','VND');
        INSERT INTO dbo.dmqs VALUES('BOOK','PK4');
        INSERT INTO dbo.dmct VALUES('PK4','[dbo].[dmpbph]');
        INSERT INTO dbo.dmpbph (stt_rec,nam,ky,cach_pb,cach_hs,ma_dvcs,ngay_ct,ma_qs,so_ct,ten_bt,tk_no,trang_thai)
          VALUES ('PB1',2026,1,'1','1','T1','2026-01-31','BOOK','001','Thử','242','1');
        INSERT INTO dbo.dmpbct (stt_rec,stt_rec0,tk_no,he_so)
          VALUES ('PB1','0001','641',0.5),('PB1','0002','642',0.5);
        INSERT INTO dbo.ct00 (stt_rec,ma_ct,ma_dvcs,tk,ngay_ct,ps_no,ps_co)
          VALUES ('SRC1','OTHER','T1','2421','2026-01-15',10.01,0),('SRC2','OTHER','T1','2422','2026-01-15',20.01,0);
      `);
      const state = async () => (await pool.query(`
        SELECT (SELECT jsonb_agg(to_jsonb(a) ORDER BY stt_rec) FROM dbo.dmpbph a) AS master,
          (SELECT jsonb_agg(to_jsonb(d) ORDER BY stt_rec0) FROM dbo.dmpbct d) AS details,
          (SELECT jsonb_agg(to_jsonb(c) ORDER BY stt_rec0,nh_dk,tk) FROM dbo.ct00 c WHERE ma_ct='PK4') AS postings,
          (SELECT count(*)::int FROM dbo.userlog2) AS audits`)).rows[0];

      assert.equal(await allocation.calculate(['PB1'],actor),true);
      assert.deepEqual((await pool.query(`SELECT sum(ps_no)::text AS debit,sum(ps_co)::text AS credit
        FROM dbo.ct00 WHERE ma_ct='PK4'`)).rows[0], { debit:'30.02',credit:'30.02' });
      const committed = await state();
      assert.equal(committed.postings.length,8);
      await assert.rejects(allocation.calculate(['PB1'],{ ...actor,user_name:'fail' }),{ status:503 });
      assert.deepEqual(await state(),committed);
      assert.equal(await allocation.deleteAllocation(['PB1'],actor),true);
      assert.equal((await state()).postings,null);
      const copied = await allocation.master(2026,2,'T1',true,actor);
      assert.equal(copied.length,1);
      assert.equal(copied[0].stt_rec,'APK40000001');
      assert.equal((await allocation.details('APK40000001',1)).length,2);
      assert.equal((await allocation.master(2026,2,'T1',true,actor)).length,1);
      const fields = { ma_dvcs:'T1',ma_qs:'BOOK',so_ct:'002',ten_bt:'New name',tk_no:'642',tien_pb:'123.45' };
      assert.equal(await allocation.save(null,fields,[{ tk_no:'641',he_so:'1' }],actor),'successful');
      assert.equal(await allocation.save(null,fields,[],actor),'duplicate');
      assert.equal((await allocation.get('BPK00000001',1))?.master.ten_bt,'New name');
      assert.equal(await allocation.save('BPK00000001',{ ten_bt:'Updated name' },[],actor),'successful');
      assert.equal((await allocation.get('BPK00000001',1))?.master.ten_bt,'Updated name');
      assert.equal(await allocation.delete('BPK00000001',actor),'deleted');

      const config = { year:2026,ordinal:1,name:'FX',account:'111',currency:'USD',differenceAccount:'515',status:'1' };
      assert.equal(await exchange.add(config,actor),true);
      assert.equal(await exchange.add(config,actor),false);
      const { id } = (await pool.query('SELECT id FROM dbo.dmcltg')).rows[0];
      assert.equal(await exchange.update(id,{ ...config,name:'Updated' },actor),true);
      await pool.query(`
        UPDATE dbo.dmcltg SET stt_rec12='SRC1',stt_rec01='PK8TEST';
        INSERT INTO dbo.dmtgntcl VALUES ('USD',2026,1,25000);
        INSERT INTO dbo.dmcltgct VALUES (2026,1,1,'PK8TEST','USD',1,25000,25);
        INSERT INTO dbo.dmtgntcl_1 VALUES (2026,1,'PK8TEST');
        INSERT INTO dbo.ct00 (stt_rec,stt_rec0,ma_ct,ma_dvcs,ma_qs,tk,tk_du,ngay_ct,ps_no,ps_co)
          VALUES ('PK8TEST','0001','PK8','T1','BOOK','111','515','2026-01-15',25,0),
            ('PK8TEST','0002','PK8','T2','OTHER','111','515','2026-01-15',500,0);
      `);
      const january = { year:2026,period:1,unit:'T1' };
      const master = await postings.master(january,actor);
      assert.equal(master[0].ma_qs,'BOOK');
      assert.equal(master[0].ty_gia,'25000');
      assert.equal((await postings.details(january,actor)).length,1);
      assert.equal(await postings.check(january,[id],actor),true);
      await assert.rejects(postings.details({ ...january,unit:'T2' },actor),{ status:403 });
      await assert.rejects(postings.delete(january,[id],{ ...actor,user_name:'fail' }),{ status:503 });
      assert.equal((await postings.details(january,actor)).length,1);
      assert.equal(await postings.delete(january,[id],actor),true);
      assert.equal(await postings.check(january,[id],actor),false);
      assert.equal((await pool.query("SELECT ma_dvcs FROM dbo.ct00 WHERE stt_rec='PK8TEST'")).rows[0].ma_dvcs,'T2');
      assert.equal((await pool.query('SELECT 1 FROM dbo.dmcltgct')).rowCount,1);
      assert.equal((await exchange.grid(2027,true,actor)).length,1);
      assert.equal((await exchange.grid(2027,true,actor)).length,1);
      assert.equal(await exchange.delete(2026,'111',actor),'used');
      await pool.query("UPDATE dbo.dmcltg SET stt_rec01='',stt_rec12='' WHERE nam=2026");
      await assert.rejects(exchange.delete(2026,'111',{ ...actor,user_name:'fail' }),{ status:503 });
      assert.ok(await exchange.get(2026,'111'));
      assert.equal(await exchange.delete(2026,'111',actor),'deleted');
    } finally {
      await db.onApplicationShutdown();
      await pool.end();
    }
  });
