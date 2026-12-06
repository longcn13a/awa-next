import { calculateExchangeAllocation } from './calculate-exchange-allocation';
import { ForbiddenException, Inject, Injectable } from '@nestjs/common';
import { MenuPermissionActor } from '../../auth/menu-permission.service';
import { DatabaseExecutor, DatabaseService } from '../../database/database.service';
import { updateUserLog } from '../../system/audit-log';

export interface ExchangePeriod { year: number; period: number; unit: string }

const references = Array.from({ length: 12 }, (_,i) => 'stt_rec' + String(i+1).padStart(2,'0'));
function monthColumn(period: number): string {
  const column = references[period-1];
  if (!column) throw new RangeError('Invalid accounting period');
  return column;
}
const dates = `WITH fiscal AS (
  SELECT ngay_dn + make_interval(years => $1::integer - extract(year FROM ngay_dn)::integer) AS start
  FROM dbo.dmstt LIMIT 1
), bounds AS (
  SELECT start + make_interval(months => $2::integer-1) AS start,
    start + make_interval(months => $2::integer-1) + interval '1 month' - interval '1 day' AS finish FROM fiscal
)`;
const menu = '02.04.25';

@Injectable()
export class K020425Repository {
  constructor(@Inject(DatabaseService) private readonly db: DatabaseService) {}

  private async requireUnit(tx: DatabaseExecutor, unit: string, actor: MenuPermissionActor): Promise<void> {
    const allowed = await tx.query(`SELECT 1 FROM dbo.userinfo u WHERE u.user_id=$1
      AND (u.is_admin::text='1' OR EXISTS (
        SELECT 1 FROM unnest(string_to_array(u.ma_dvcs::text,',')) AS unit(code)
        WHERE btrim(unit.code)::citext=$2::citext))`,[actor.user_id,unit]);
    if (!allowed.rows.length) throw new ForbiddenException();
  }

  async master(period: ExchangePeriod, actor: MenuPermissionActor) {
    const { year, period: month, unit } = period;
    await this.requireUnit(this.db,unit,actor);
    return (await this.db.query(`SELECT a.*,
      CASE WHEN coalesce(a.ty_gia,0)=0 THEN rate.ty_gia ELSE a.ty_gia END AS ty_gia_moi,
      CASE WHEN coalesce(a.ty_gia,0)=0 THEN rate.ty_gia ELSE a.ty_gia END AS ty_gia,
      posting.ma_qs, calculated.tien_nt, calculated.tien, calculated.tien_cltg, 'PK8' AS ma_ct,
      editor.user_name AS user_name1, approver.user_name AS user_name2
      FROM dbo.dmcltg a
      LEFT JOIN dbo.userinfo editor ON a.user_id1=editor.user_id
      LEFT JOIN dbo.userinfo approver ON a.user_id2=approver.user_id
      LEFT JOIN dbo.dmtgntcl rate ON a.ma_nt=rate.ma_nt AND a.nam=rate.nam AND rate.ky=$2
      LEFT JOIN LATERAL (
        SELECT p.ma_qs FROM dbo.ct00 p WHERE p.stt_rec=a.${monthColumn(month)} AND p.ma_dvcs=$3::citext
          AND p.ma_ct='PK8' ORDER BY p.stt_rec0 LIMIT 1
      ) posting ON true
      LEFT JOIN LATERAL (
        SELECT c.tien_nt,c.tien,c.tien_cltg FROM dbo.dmcltgct c WHERE c.stt=a.stt AND c.ma_nt=a.ma_nt
          AND c.nam=a.nam AND c.ky=$2 AND c.stt_rec=a.${monthColumn(month)}
          AND EXISTS(SELECT 1 FROM dbo.ct00 p WHERE p.stt_rec=c.stt_rec AND p.ma_dvcs=$3::citext AND p.ma_ct='PK8')
        LIMIT 1
      ) calculated ON true
      WHERE a.nam=$1 AND a.status='1' AND a.ma_nt<>(SELECT rtrim(value::text)::citext
        FROM dbo.options WHERE name='M_MA_NT0' LIMIT 1)
      ORDER BY a.stt NULLS FIRST`,[year,month,unit])).rows;
  }

  async details(period: ExchangePeriod, actor: MenuPermissionActor) {
    const { year, period: month, unit } = period;
    await this.requireUnit(this.db,unit,actor);
    return (await this.db.query(`${dates}
      SELECT row_number() OVER (PARTITION BY c.stt_rec ORDER BY c.stt_rec,c.nh_dk) AS stt,
        a.id,c.stt_rec,c.stt_rec0,c.nh_dk,c.nh_dkc,c.tk AS tk_no,c.tk_du AS tk_co,
        (c.ps_no+c.ps_co) AS tien_ps,c.ma_kh,k.ten_kh,k.ten_kh2
      FROM dbo.ct00 c JOIN dbo.dmcltg a ON c.stt_rec=a.${monthColumn(month)}
      LEFT JOIN dbo.dmkh k ON c.ma_kh=k.ma_kh CROSS JOIN bounds
      WHERE a.nam=$1 AND a.status='1' AND c.ma_ct='PK8' AND c.ngay_ct BETWEEN bounds.start AND bounds.finish
        AND c.ma_dvcs=$3::citext AND c.ps_no<>0
      ORDER BY c.stt_rec NULLS FIRST,c.nh_dk NULLS FIRST`,[year,month,unit])).rows;
  }

  async check(period: ExchangePeriod, ids: number[], actor: MenuPermissionActor): Promise<boolean> {
    const { year, period: month, unit } = period;
    await this.requireUnit(this.db,unit,actor);
    const result = await this.db.query(`${dates}
      SELECT 1 FROM dbo.ct00 c JOIN dbo.dmcltg a ON c.stt_rec=a.${monthColumn(month)} CROSS JOIN bounds
      WHERE a.nam=$1 AND a.id=ANY($4::int[]) AND btrim(coalesce(a.tk_cltg::text,''))<>''
        AND c.ngay_ct BETWEEN bounds.start AND bounds.finish AND c.ma_dvcs=$3::citext LIMIT 1`,[year,month,unit,ids]);
    return result.rows.length > 0;
  }

  async calculate(period: ExchangePeriod, ids: number[], book: string, actor: MenuPermissionActor): Promise<boolean> {
    return this.db.transaction(async tx => {
      await this.requireUnit(tx, period.unit, actor);
      return calculateExchangeAllocation(tx, period, ids, book, actor);
    });
  }

  async delete(period: ExchangePeriod, ids: number[], actor: MenuPermissionActor): Promise<boolean> {
    const { year, period: month, unit } = period;
    return this.db.transaction(async tx => {
      await this.requireUnit(tx,unit,actor);
      const deleted = await tx.query<{ stt_rec: string }>(`${dates}
        DELETE FROM dbo.ct00 c USING dbo.dmcltg a,bounds
        WHERE c.stt_rec=a.${monthColumn(month)} AND a.nam=$1 AND a.id=ANY($4::int[])
          AND btrim(coalesce(a.tk_cltg::text,''))<>'' AND c.ma_ct='PK8' AND c.ma_dvcs=$3::citext
          AND c.ngay_ct BETWEEN bounds.start AND bounds.finish RETURNING c.stt_rec`,[year,month,unit,ids]);
      if (!deleted.rows.length) return false;
      const affected = [...new Set(deleted.rows.map(row=>row.stt_rec))];
      // Only clear aggregate rows when their voucher no longer has postings in any unit.
      for (const table of ['dmtgntcl_1','dmcltgct']) {
        await tx.query(`DELETE FROM dbo.${table} a WHERE a.nam=$1 AND a.ky=$2 AND a.stt_rec=ANY($3::citext[])
          AND NOT EXISTS (SELECT 1 FROM dbo.ct00 c WHERE c.stt_rec=a.stt_rec)`,[year,month,affected]);
      }
      await updateUserLog(tx,actor.user_name,menu,'DELETE calculate');
      return true;
    });
  }
}
