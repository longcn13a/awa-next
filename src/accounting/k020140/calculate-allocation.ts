import { BadRequestException } from '@nestjs/common';
import { DatabaseExecutor } from '../../database/database.service';

const dimensionFields = ['ma_bpht','ma_vv','ma_phi','ma_sp','ma_hd','ma_hdm','ma_td','ma_td2','ma_td3'] as const;
const objectFields = ['ma_bpht','ma_vv','ma_phi','ma_td','ma_td2','ma_td3'] as const;

export async function clearAllocation(tx: DatabaseExecutor, ids: string[]): Promise<void> {
  await tx.query("DELETE FROM dbo.ct00 WHERE stt_rec=ANY($1::citext[]) AND ma_ct='PK4'",[ids]);
  await tx.query(`UPDATE dbo.dmpbph SET stt_pb='', status='2',
    tien_pb=CASE WHEN cach_pb='1' THEN 0 ELSE tien_pb END WHERE stt_rec=ANY($1::citext[])`,[ids]);
  await tx.query('UPDATE dbo.dmpbct SET tien_pb=0 WHERE stt_rec=ANY($1::citext[])',[ids]);
}

export async function calculateAllocation(tx: DatabaseExecutor, id: string, user: number): Promise<void> {
  await clearAllocation(tx,[id]);
  // Opening day and month follow the accounting period convention in Glbtpb_taobt.
  await tx.query(`CREATE TEMP TABLE k020140_header ON COMMIT DROP AS
    SELECT h.*, dates.start_date, dates.start_date + interval '1 month' - interval '1 day' AS end_date
    FROM dbo.dmpbph h LEFT JOIN LATERAL (
      SELECT make_date(h.nam::integer,h.ky,extract(day FROM start.ngay_dn)::integer)
        + make_interval(months => extract(month FROM start.ngay_dn)::integer-1) AS start_date
      FROM dbo.dmstt start LIMIT 1
    ) dates ON true WHERE h.stt_rec=$1::citext AND (h.trang_thai='1' OR h.trang_thai IS NULL)`,[id]);

  // Empty account-list entries match every account, as in legacy InList.
  await tx.query(`CREATE TEMP TABLE k020140_lines ON COMMIT DROP AS
    WITH input AS (
      SELECT d.*, h.cach_hs, h.start_date,h.end_date,h.ma_dvcs,
        bool_or(coalesce(d.ds_tk_hs_no,'')='' AND coalesce(d.ds_tk_hs_co,'')='')
          OVER (ORDER BY d.stt_rec0 ROWS UNBOUNDED PRECEDING) AS split_by_dimensions,
        CASE WHEN coalesce(d.ds_tk_hs_no,'')='' AND coalesce(d.ds_tk_hs_co,'')=''
             THEN coalesce(h.ds_tk_no,'') ELSE coalesce(d.ds_tk_hs_no,'') END AS debit_list,
        CASE WHEN coalesce(d.ds_tk_hs_no,'')='' AND coalesce(d.ds_tk_hs_co,'')=''
             THEN coalesce(h.ds_tk_co,'') ELSE coalesce(d.ds_tk_hs_co,'') END AS credit_list
      FROM dbo.dmpbct d JOIN pg_temp.k020140_header h USING(stt_rec)
    ), computed AS (
      SELECT i.*, CASE WHEN i.cach_hs='1' THEN i.he_so ELSE coalesce((
        SELECT sum(CASE WHEN i.debit_list='' THEN coalesce(p.ps_co,0) ELSE coalesce(p.ps_no,0) END)
        FROM dbo.ct00 p WHERE p.ma_dvcs=i.ma_dvcs AND p.ngay_ct BETWEEN i.start_date AND i.end_date
          AND (
        coalesce(btrim((CASE WHEN i.debit_list='' THEN i.credit_list ELSE i.debit_list END)::text),'')=''
        OR EXISTS (SELECT 1 FROM unnest(string_to_array((CASE WHEN i.debit_list='' THEN i.credit_list ELSE i.debit_list END)::text,',')) list(code)
          WHERE btrim(p.tk::text)::citext LIKE (btrim(code)||'%')::citext))
        AND (
        coalesce(btrim((CASE WHEN i.debit_list='' THEN i.debit_list ELSE i.credit_list END)::text),'')=''
        OR EXISTS (SELECT 1 FROM unnest(string_to_array((CASE WHEN i.debit_list='' THEN i.debit_list ELSE i.credit_list END)::text,',')) list(code)
          WHERE btrim(p.tk_du::text)::citext LIKE (btrim(code)||'%')::citext))
          AND (NOT i.split_by_dimensions OR (${dimensionFields.map(name =>
            `(rtrim(coalesce(i.${name},''))='' OR coalesce(i.${name},'')=coalesce(p.${name},''))`).join(' AND ')}))
      ),0) END AS coefficient
      FROM input i
    ) SELECT * FROM computed`,[]);

  await tx.query(`UPDATE dbo.dmpbct d SET he_so=l.coefficient FROM pg_temp.k020140_lines l
    WHERE d.stt_rec=l.stt_rec AND d.stt_rec0=l.stt_rec0 AND l.cach_hs IS DISTINCT FROM '1'`,[]);

  await tx.query(`CREATE TEMP TABLE k020140_source ON COMMIT DROP AS
    SELECT h.stt_rec,p.tk,sum(p.ps_no-p.ps_co) AS amount
    FROM pg_temp.k020140_header h JOIN dbo.ct00 p ON p.ma_dvcs=h.ma_dvcs
      AND p.ngay_ct BETWEEN h.start_date AND h.end_date AND p.tk LIKE (rtrim(h.tk_no)||'%')::citext
    WHERE h.cach_pb='1' AND (${objectFields.map((name,i) =>
      `(h.doi_tuong IS DISTINCT FROM '${i+1}' OR coalesce(p.${name},'')=coalesce(h.ma_dt,''))`).join(' AND ')})
    GROUP BY h.stt_rec,p.tk HAVING sum(p.ps_no-p.ps_co)<>0
    UNION ALL
    SELECT stt_rec,tk_no,tien_pb FROM pg_temp.k020140_header WHERE cach_pb IS DISTINCT FROM '1' AND tien_pb<>0`,[]);

  await tx.query(`UPDATE dbo.dmpbph h SET stt_pb=h.stt_rec,status='2',
    tien_pb=coalesce((SELECT sum(amount) FROM pg_temp.k020140_source),0)
    WHERE h.stt_rec IN (SELECT stt_rec FROM pg_temp.k020140_header)`,[]);

  const total = await tx.query<{ should_post: boolean; has_coefficient: boolean; decimals: number | null }>(`SELECT
    coalesce((SELECT sum(amount)<>0 FROM pg_temp.k020140_source),false) AS should_post,
    coalesce((SELECT sum(coefficient)<>0 FROM pg_temp.k020140_lines),false) AS has_coefficient,
    (SELECT rtrim(value::text)::integer FROM dbo.sysvar WHERE name='M_ROUND' LIMIT 1) AS decimals`,[]);
  if (!total.rows[0].should_post) return;
  if (!total.rows[0].has_coefficient) {
    throw new BadRequestException({ code:'ACTION004',message:'Allocation coefficients sum to zero.',data:null });
  }
  if (total.rows[0].decimals === null) {
    throw new BadRequestException({ code:'ACTION004',message:'Allocation rounding is missing.',data:null });
  }

  await tx.query(`CREATE TEMP TABLE k020140_amounts ON COMMIT DROP AS
    WITH numbered_sources AS (
      SELECT s.*, row_number() OVER (ORDER BY tk) AS sequence FROM pg_temp.k020140_source s
    ), preliminary AS (
      SELECT l.*,s.tk AS source_tk,s.sequence,
        round(s.amount * l.coefficient,$1::integer) AS rounded
      FROM numbered_sources s JOIN pg_temp.k020140_lines l USING(stt_rec)
      WHERE coalesce(l.coefficient,0)<>0
    ), numbered_postings AS (
      SELECT p.*,row_number() OVER (ORDER BY stt_rec0,sequence) AS ordinal,
        sum(rounded) OVER () AS rounded_total FROM preliminary p
    )
    SELECT p.*,rounded + CASE WHEN ordinal=1 THEN
      (SELECT sum(amount) FROM pg_temp.k020140_source)-rounded_total ELSE 0 END AS allocation
    FROM numbered_postings p`,[total.rows[0].decimals]);

  await tx.query(`INSERT INTO dbo.ct00 (stt_rec,stt_rec0,nh_dk,ngay_ct,ngay_lct,ma_ct,ma_qs,so_ct,
      ma_dvcs,ma_bpht,ma_vv,ma_phi,ma_td,ma_td2,ma_td3,tk,tk_du,dien_giai,dien_giai0,ps_no_nt,ps_no,
      ps_co_nt,ps_co,date,time,user_id,date0,time0,user_id0)
    SELECT l.stt_rec,l.stt_rec0,l.sequence::text::citext,h.ngay_ct,h.ngay_ct,'PK4',h.ma_qs,h.so_ct,
      h.ma_dvcs,l.ma_bpht,p.ma_vv,l.ma_phi,l.ma_td,l.ma_td2,l.ma_td3,p.tk,p.tk_du,h.ten_bt,h.ten_bt,0,
      p.debit,0,p.credit,current_date,to_char(localtime,'HH24:MI:SS'),$1,current_date,to_char(localtime,'HH24:MI:SS'),$1
    FROM pg_temp.k020140_amounts l JOIN pg_temp.k020140_header h USING(stt_rec)
    CROSS JOIN LATERAL (VALUES
      (l.tk_no,l.source_tk,l.ma_vv,l.allocation,0),
      (l.source_tk,l.tk_no,CASE WHEN h.doi_tuong='2' THEN coalesce(h.ma_dt,'')::citext ELSE coalesce(l.ma_vv,'') END,0,l.allocation)
    ) p(tk,tk_du,ma_vv,debit,credit) WHERE l.allocation<>0`,[user]);

  await tx.query(`WITH totals AS (SELECT stt_rec,stt_rec0,sum(allocation) AS amount
      FROM pg_temp.k020140_amounts GROUP BY stt_rec,stt_rec0)
    UPDATE dbo.dmpbct d SET tien_pb=coalesce(t.amount,0),status='2' FROM pg_temp.k020140_lines l
    LEFT JOIN totals t USING(stt_rec,stt_rec0) WHERE d.stt_rec=l.stt_rec AND d.stt_rec0=l.stt_rec0`,[]);
}

export async function dropAllocationStaging(tx: DatabaseExecutor): Promise<void> {
  await tx.query(`DROP TABLE IF EXISTS pg_temp.k020140_amounts,pg_temp.k020140_source,
    pg_temp.k020140_lines,pg_temp.k020140_header`,[]);
}
