import { ForbiddenException, Inject, Injectable } from '@nestjs/common';
import { MenuPermissionActor } from '../../auth/menu-permission.service';
import { DatabaseExecutor, DatabaseService } from '../../database/database.service';
import { updateUserLog } from '../../system/audit-log';
import { calculateAllocation, clearAllocation, dropAllocationStaging } from './calculate-allocation';

type Fields = Record<string, string | number | null>;
const menu = '02.01.40';
const headerFields = ['ma_qs','so_ct','ten_bt','tk_no','doi_tuong','ma_dt','cach_pb','tien_pb',
  'cach_hs','ds_tk_no','ds_tk_co','trang_thai'] as const;
const detailFields = ['tk_no','tk_co','he_so','ma_bpht','ma_vv','ma_phi','ma_sp','ma_hd','ma_hdm',
  'ma_td','ma_td2','ma_td3','ds_tk_hs_no','ds_tk_hs_co'] as const;
const voucherHeaders = new Set(['dmpbph','cthhd',
  ...Array.from({ length:100 },(_, index)=>'ph'+String(index).padStart(2,'0'))]);
const scope = `EXISTS (SELECT 1 FROM dbo.userinfo actor WHERE actor.user_id=$2
  AND (actor.is_admin::text='1' OR EXISTS (SELECT 1 FROM unnest(string_to_array(actor.ma_dvcs::text, ',')) AS unit(code)
    WHERE btrim(unit.code)::citext=header.ma_dvcs)))`;

@Injectable()
export class K020140Repository {
  constructor(@Inject(DatabaseService) private readonly db: DatabaseService) {}

  async details(id: string, user: number) {
    return (await this.db.query(`SELECT d.* FROM dbo.dmpbct d JOIN dbo.dmpbph header USING (stt_rec)
      WHERE d.stt_rec=$1::citext AND ${scope}
      ORDER BY d.stt NULLS FIRST,d.stt_rec NULLS FIRST,d.tk_no NULLS FIRST,d.tk_co NULLS FIRST`, [id, user])).rows;
  }

  async get(id: string, user: number) {
    const master = await this.db.query(`SELECT * FROM dbo.dmpbph header WHERE stt_rec=$1::citext AND ${scope}`, [id,user]);
    if (!master.rows.length) return null;
    const details = await this.details(id, user);
    return details.length ? { master: master.rows[0], detail: details[0] } : null;
  }

  async master(year: number, period: number, unit: string, copy: boolean, actor: MenuPermissionActor) {
    const read = async (db: DatabaseExecutor) => (await db.query(`SELECT header.*, 0 AS tag,
        methods.ten_cach_hs,methods.ten_cach_hs2, ways.ten_cach_pb,ways.ten_cach_pb2,
        CASE WHEN header.stt_pb='' THEN '' ELSE 'PK4' END AS ma_ct, a.ten_tk AS ten_tk_no, a.ten_tk2 AS ten_tk_no2,
        editor.user_name,creator.user_name AS user_name0, post.ten_post,post.ten_post2,post.ten_act,post.ten_act2,
        target.ten_dt_pb,target.ten_dt_pb2,
        CASE WHEN header.trang_thai='0' THEN '0 - Không còn sử dụng' ELSE '1 - Còn sử dụng' END AS ten_trang_thai,
        CASE WHEN header.trang_thai='0' THEN '0 - None' ELSE '1 - Using' END AS ten_trang_thai2
      FROM dbo.dmpbph header LEFT JOIN dbo.dmtk a ON a.tk=header.tk_no
      LEFT JOIN dbo.userinfo editor ON editor.user_id=header.user_id
      LEFT JOIN dbo.userinfo creator ON creator.user_id=header.user_id0
      LEFT JOIN dbo.dmpost post ON post.ma_post=header.status AND post.ma_ct='PK4'
      LEFT JOIN dbo.dmcachhs methods ON methods.cach_hs=header.cach_hs
      LEFT JOIN dbo.dmcachpb ways ON ways.cach_pb=header.cach_pb
      LEFT JOIN dbo.dmdtpb target ON target.doi_tuong_pb=header.doi_tuong
      WHERE header.ma_dvcs=$1::citext AND ${scope} AND header.nam=$3 AND header.ky=$4
      ORDER BY header.stt NULLS FIRST`, [unit, actor.user_id, year, period])).rows;
    if (!copy) return read(this.db);
    return this.db.transaction(async tx => {
      await this.checkUnit(tx, unit, actor.user_id);
      await this.copyPrevious(tx, year, period, unit, actor);
      return read(tx);
    });
  }

  private async copyPrevious(tx: DatabaseExecutor, year: number, period: number, unit: string, actor: MenuPermissionActor) {
    const inserted = await tx.query(`WITH candidates AS MATERIALIZED (
      SELECT previous.*, row_number() OVER (ORDER BY previous.stt,previous.stt_rec) AS ordinal,
        coalesce((SELECT nullif(btrim(value::text),'') FROM dbo.options WHERE name='M_WS_ID' LIMIT 1),'A') AS workstation,
        coalesce((SELECT max(substring(rtrim(stt_rec::text) FROM '([0-9]{7})$')::integer) FROM dbo.dmpbph),0) AS last,
        (SELECT make_date($1, $2, extract(day FROM ngay_dn)::integer)
          + make_interval(months => extract(month FROM ngay_dn)::integer) - interval '1 day'
          FROM dbo.dmstt LIMIT 1) AS end_date
      FROM dbo.dmpbph previous WHERE previous.nam*12+previous.ky=$1::int*12+$2::int-1
        AND previous.ma_dvcs=$3::citext AND NOT EXISTS (SELECT 1 FROM dbo.dmpbph current
          WHERE current.nam=$1 AND current.ky=$2 AND current.tk_no=previous.tk_no)
    ), mapped AS MATERIALIZED (
      SELECT candidates.*, workstation || 'PK4' || lpad((last+ordinal)::text,7,'0') AS new_id FROM candidates
    ), headers AS (
      INSERT INTO dbo.dmpbph
        (nam,ky,stt_rec,stt_pb,ten_bt,ten_bt2,tk_no,ds_tk_no,ds_tk_co,cach_hs,cach_pb,tien_pb,
         stt,doi_tuong,ma_dt,trang_thai,so_ct_num,ma_dvcs,ma_qs,ngay_ct,so_ct,date,time,user_id,date0,time0,user_id0)
      SELECT $1,$2,new_id,'',ten_bt,ten_bt2,tk_no,ds_tk_no,ds_tk_co,cach_hs,cach_pb,
         CASE WHEN cach_pb='2' THEN tien_pb ELSE 0 END,
         stt,doi_tuong,ma_dt,trang_thai,so_ct_num,ma_dvcs,'',end_date,'',current_date,to_char(localtime,'HH24:MI:SS'),$4,
         current_date,to_char(localtime,'HH24:MI:SS'),$4 FROM mapped RETURNING stt_rec
    ), details AS (
      INSERT INTO dbo.dmpbct
        (stt_rec,ma_vv,ma_bpht,ma_td,ma_td2,ma_td3,he_so,date0,time0,user_id0,date,time,user_id,status,
         ma_phi,stt_rec0,ma_px,tk_no,tk_co,stt,tien_pb,tien_pb_nt,ma_hd,ma_hdm,ma_sp,ds_tk_hs_no,ds_tk_hs_co)
      SELECT h.stt_rec,d.ma_vv,d.ma_bpht,d.ma_td,d.ma_td2,d.ma_td3,CASE WHEN m.cach_hs='1' THEN d.he_so ELSE 0 END,
        d.date0,d.time0,d.user_id0,d.date,d.time,d.user_id,d.status,d.ma_phi,d.stt_rec0,d.ma_px,d.tk_no,d.tk_co,
        d.stt,0,d.tien_pb_nt,d.ma_hd,d.ma_hdm,d.ma_sp,d.ds_tk_hs_no,d.ds_tk_hs_co
      FROM dbo.dmpbct d JOIN mapped m USING (stt_rec) JOIN headers h ON h.stt_rec=m.new_id::citext RETURNING 1
    ) SELECT stt_rec FROM headers`, [year, period, unit, actor.user_id]);
    if (inserted.rows.length) await updateUserLog(tx, actor.user_name, menu, 'add');
  }

  async check(ids: string[], actor: MenuPermissionActor): Promise<boolean> {
    const result = await this.db.query(`SELECT 1 FROM dbo.dmpbph header
      WHERE stt_rec=ANY($1::citext[]) AND ${scope} AND coalesce(stt_pb,'')<>'' LIMIT 1`, [ids,actor.user_id]);
    return result.rows.length > 0;
  }

  async delete(id: string, actor: MenuPermissionActor): Promise<'used' | 'missing' | 'deleted'> {
    return this.db.transaction(async tx => {
      const header = await this.getHeader(tx,id,actor.user_id);
      if (!header) return 'missing';
      if (header.allocated) return 'used';
      await tx.query('DELETE FROM dbo.dmpbct WHERE stt_rec=$1::citext',[id]);
      await tx.query('DELETE FROM dbo.dmpbph WHERE stt_rec=$1::citext',[id]);
      await updateUserLog(tx,actor.user_name,menu,'delete');
      return 'deleted';
    });
  }

  async deleteAllocation(ids: string[], actor: MenuPermissionActor): Promise<boolean> {
    return this.db.transaction(async tx => {
      const allowed = await tx.query(`SELECT stt_rec FROM dbo.dmpbph header
        WHERE stt_rec=ANY($1::citext[]) AND ${scope}`,[ids,actor.user_id]);
      if (allowed.rows.length !== ids.length) return false;
      await clearAllocation(tx,ids);
      await updateUserLog(tx,actor.user_name,menu,'DELETE calculate');
      return true;
    });
  }

  async calculate(ids: string[], actor: MenuPermissionActor): Promise<boolean> {
    return this.db.transaction(async tx => {
      const allowed = await tx.query(`SELECT stt_rec FROM dbo.dmpbph header
        WHERE stt_rec=ANY($1::citext[]) AND ${scope}`,[ids,actor.user_id]);
      if (allowed.rows.length !== ids.length) return false;
      for (const id of ids) {
        await calculateAllocation(tx,id,actor.user_id);
        await dropAllocationStaging(tx);
      }
      await updateUserLog(tx,actor.user_name,menu,'calculate');
      return true;
    });
  }

  private async getHeader(tx: DatabaseExecutor,id: string,user: number) {
    return (await tx.query<{ allocated: boolean; ma_qs: string; so_ct: string }>(`SELECT
      coalesce(stt_pb,'')<>'' AS allocated, ma_qs, so_ct FROM dbo.dmpbph header
      WHERE stt_rec=$1::citext AND ${scope}`,[id,user])).rows[0];
  }

  private async checkUnit(tx: DatabaseExecutor,unit: string,user: number) {
    const result = await tx.query(`SELECT 1 FROM (SELECT $1::citext AS ma_dvcs) header WHERE ${scope}`,[unit,user]);
    if (!result.rows.length) throw new ForbiddenException();
  }

  private async duplicate(tx: DatabaseExecutor, book: string, number: string, id: string): Promise<boolean> {
    const local = await tx.query('SELECT 1 FROM dbo.dmpbph WHERE so_ct=$1::citext AND ma_qs=$2::citext AND stt_rec<>$3::citext LIMIT 1',
      [number,book,id]);
    if (local.rows.length) return true;
    const types = await tx.query<{ has_types: boolean | null; relation: string | null; delivery: boolean }>(`
      SELECT nullif(book.ma_cts,'') IS NOT NULL AS has_types,
        rel.relname AS relation,
        doc.ma_ct='PXD' AS delivery
      FROM dbo.dmqs book
      LEFT JOIN LATERAL unnest(string_to_array(book.ma_cts::text, ';')) AS kind(code) ON true
      LEFT JOIN dbo.dmct doc ON doc.ma_ct LIKE btrim(kind.code)::citext
      LEFT JOIN pg_class rel ON rel.relnamespace='dbo'::regnamespace AND rel.relkind IN ('r','p')
        AND rel.relname=regexp_replace(translate(lower(btrim(doc.m_phdbf::text)), '[]', ''), '^.*\\.', '')
      WHERE book.ma_qs=$1::citext`,[book]);
    if (!types.rows.some(type => type.has_types)) return true;
    for (const type of types.rows) {
      if (!type.relation) continue;
      if (!voucherHeaders.has(type.relation)) throw new Error('Unsupported voucher header configuration');
      // The configured dbo relation must also match our voucher header allowlist.
      const existing = await tx.query(`SELECT 1 FROM dbo.${type.relation}
        WHERE rtrim(ma_qs::text)::citext=$1::citext AND so_ct=$2::citext AND stt_rec<>$3::citext LIMIT 1`,[book,number,id]);
      if (existing.rows.length) return true;
      if (type.delivery) {
        const delivery = await tx.query(`SELECT 1 FROM dbo.ph81 WHERE rtrim(ma_qs_px::text)::citext=$1::citext
          AND so_ct_px=$2::citext AND stt_rec<>$3::citext LIMIT 1`,[book,number,id]);
        if (delivery.rows.length) return true;
      }
    }
    return false;
  }

  async save(id: string | null, fields: Fields, details: Fields[], actor: MenuPermissionActor) {
    return this.db.transaction(async tx => {
      const action = id ? 'edit' : 'add';
      if (id) {
        const existing = await this.getHeader(tx,id,actor.user_id);
        if (!existing) return 'missing';
        if (existing.allocated) return 'used';
        if (await this.duplicate(tx,String(fields.ma_qs ?? existing.ma_qs ?? ''),String(fields.so_ct ?? existing.so_ct ?? ''),id)) {
          return 'duplicate';
        }
        const updated = headerFields.filter(column => Object.hasOwn(fields,column));
        await tx.query(`UPDATE dbo.dmpbph SET date=localtimestamp,user_id=$2
          ${updated.map((column,i) => ',' + column + '=$' + (i+3)).join('')} WHERE stt_rec=$1::citext`,
        [id,actor.user_id,...updated.map(column => fields[column])]);
      } else {
        await this.checkUnit(tx,String(fields.ma_dvcs ?? ''),actor.user_id);
        if (await this.duplicate(tx,String(fields.ma_qs ?? ''),String(fields.so_ct ?? ''),'')) return 'duplicate';
        const result = await tx.query<{ identifier: string | null }>(`SELECT
          CASE WHEN seq<99999999 THEN 'BPK' || lpad((seq+1)::text,8,'0') END AS identifier
          FROM (SELECT coalesce(max(substring(stt_rec::text FROM '^BPK([0-9]{8})$')::integer),0) AS seq
          FROM dbo.dmpbph) last`,[]);
        id = result.rows[0].identifier;
        if (!id) return 'missing';
        await tx.query(`INSERT INTO dbo.dmpbph
          (nam,ky,stt_rec,user_id,user_id0,date,date0,stt,ma_dvcs,ngay_ct,${headerFields.join(',')})
          VALUES (extract(year FROM current_date),extract(month FROM current_date),$1,$2,$2,localtimestamp,
          localtimestamp,$3,$4,$5,${headerFields.map((_,i) => '$' + (i+6)).join(',')})`,
        [id,actor.user_id,fields.stt ?? 0,fields.ma_dvcs ?? '',fields.ngay_ct ?? null,
          ...headerFields.map(column => fields[column] ?? (column === 'tien_pb' ? 0 : ''))]);
      }

      if (details.length) {
        await tx.query('DELETE FROM dbo.dmpbct WHERE stt_rec=$1::citext',[id]);
        await tx.query(`INSERT INTO dbo.dmpbct (stt_rec,stt_rec0,stt,${detailFields.join(',')})
          SELECT $1,lpad(stt::text,4,'0'),stt,${detailFields.join(',')}
          FROM jsonb_populate_recordset(NULL::dbo.dmpbct,$2::jsonb)`,
        [id,JSON.stringify(details.map((row,i) => ({ ...row,stt:i+1 })))]);
      }
      await updateUserLog(tx,actor.user_name,menu,action);
      return 'successful';
    });
  }
}
