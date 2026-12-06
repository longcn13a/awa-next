import { ConflictException, ForbiddenException, Inject, Injectable, ServiceUnavailableException } from '@nestjs/common';
import { MenuPermissionActor, MenuPermissionService } from '../../auth/menu-permission.service';
import { DatabaseExecutor, DatabaseService } from '../../database/database.service';
import { updateUserLog } from '../../system/audit-log';

export interface ClosingPeriod { year: number; from: number; to: number; unit: string }
const menu = '02.21.05';
const months = Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, '0'));
const referenceValues = months.map((month, i) => `(${i + 1}, a.stt_rec${month})`).join(', ');
const postingFields = ['so_ct', 'stt_rec', 'ma_qs'].flatMap(prefix => months.map(month => prefix + month));

@Injectable()
export class K022105Repository {
  constructor(
    @Inject(DatabaseService) private readonly db: DatabaseService,
    @Inject(MenuPermissionService) private readonly permissions: MenuPermissionService,
  ) {}

  private async requireUnit(tx: DatabaseExecutor, unit: string, actor: MenuPermissionActor): Promise<void> {
    const result = await tx.query<{ allowed: boolean }>(`SELECT (is_admin::text = '1' OR
      btrim($2::text)::citext IN (SELECT btrim(item)::citext FROM unnest(string_to_array(ma_dvcs::text, ',')) AS units(item))
    ) AS allowed FROM dbo.userinfo WHERE user_id = $1`, [actor.user_id, unit]);
    if (!result.rows[0]?.allowed) throw new ForbiddenException();
  }

  master(period: ClosingPeriod, actor: MenuPermissionActor) {
    return this.db.transaction(async tx => {
      await this.requireUnit(tx, period.unit, actor);
      const missing = await tx.query<{ count: number }>(`SELECT count(*)::integer AS count FROM dbo.dmkc
        WHERE nam = $1 AND coalesce(status, '1') = '1' AND btrim(coalesce(stt_kc::text, '')) = ''`, [period.year]);
      if (missing.rows[0].count) {
        await this.permissions.require(actor, menu, 'edit');
        const max = await tx.query<{ current: number }>(`SELECT coalesce(max(substring(stt_kc::text, 3, 9)::integer)
          FILTER (WHERE stt_kc::text ~ '^KC[0-9]{9}$'), 0) AS current FROM dbo.dmkc`, []);
        if (max.rows[0].current + missing.rows[0].count > 999999999) {
          throw new ConflictException('Closing definition identifier sequence exhausted.');
        }
        await tx.query(`WITH missing AS (
          SELECT ctid, row_number() OVER (ORDER BY stt, stt_rec) AS sequence
          FROM dbo.dmkc WHERE nam = $1 AND coalesce(status, '1') = '1' AND btrim(coalesce(stt_kc::text, '')) = ''
        )
        UPDATE dbo.dmkc a SET stt_kc = 'KC' || lpad(($2::integer + missing.sequence)::text, 9, '0')
        FROM missing WHERE a.ctid = missing.ctid`, [period.year, max.rows[0].current]);
      }
      const emptyFields = postingFields.map(field => `'${field}', NULL`).join(', ');
      const { rows } = await tx.query(`WITH source AS (
        SELECT EXISTS (SELECT 1 FROM dbo.dmkcctsoct WHERE nam = $1 AND btrim(ma_dvcs::text)::citext = btrim($2::text)::citext)
          OR NOT EXISTS (SELECT 1 FROM dbo.ct00 WHERE ma_ct = 'PK3' AND btrim(ma_dvcs::text)::citext = btrim($2::text)::citext)
          AS use_unit_numbers
      ), staged AS (
        SELECT (jsonb_populate_record(a, CASE WHEN source.use_unit_numbers
            THEN coalesce(to_jsonb(chosen) - ARRAY['nam','stt','stt_kc','ma_dvcs','date0','time0',
              'user_id0','date','time','user_id'], jsonb_build_object(${emptyFields}))
            ELSE '{}'::jsonb END)).*
        FROM dbo.dmkc a CROSS JOIN source LEFT JOIN dbo.dmkcctsoct chosen
          ON chosen.nam = a.nam AND chosen.stt = a.stt AND chosen.stt_kc = a.stt_kc
          AND btrim(chosen.ma_dvcs::text)::citext = btrim($2::text)::citext
        WHERE a.nam = $1 AND coalesce(a.status, '1') = '1'
      )
      SELECT 'PK3' AS ma_ct, a.*, u.user_name, creator.user_name AS user_name0,
        debit.ten_tk AS ten_tk_no, debit.ten_tk2 AS ten_tk_no2, credit.ten_tk AS ten_tk_co, credit.ten_tk2 AS ten_tk_co2,
        CASE loai_kc WHEN 1 THEN '1 - Tk có -> tk nợ' WHEN 2 THEN '2 - Tk nợ -> tk có'
          WHEN 3 THEN '3 - K/c lãi lỗ' ELSE '4 - K/c thuế gtgt' END AS ten_loai,
        CASE loai_kc WHEN 1 THEN 'Cr. Acct -> Dr. Acct' WHEN 2 THEN 'Dr. Acct -> Cr. Acct'
          WHEN 3 THEN 'Profit and loss' ELSE 'VAT tax' END AS ten_loai2,
        CASE WHEN th_kc = '1' THEN '1 - Chỉ k/c các ps có mã' ELSE '2 - K/c tất cả các ps' END AS ten_th_kc,
        CASE WHEN th_kc = '1' THEN '1 - Input code only' ELSE '2 - All' END AS ten_th_kc2,
        '1 - Còn sử dụng' AS ten_trang_thai, '1 - Using' AS ten_trang_thai2
      FROM staged a LEFT JOIN dbo.userinfo u ON a.user_id = u.user_id
      LEFT JOIN dbo.userinfo creator ON a.user_id = creator.user_id
      LEFT JOIN dbo.dmtk debit ON a.tk_no = debit.tk
      LEFT JOIN dbo.dmtk credit ON a.tk_co = credit.tk ORDER BY a.stt NULLS FIRST, a.stt_rec`, [period.year, period.unit]);
      return rows;
    });
  }

  detail(period: ClosingPeriod, code: string, actor: MenuPermissionActor) {
    return this.db.transaction(async tx => {
      await this.requireUnit(tx, period.unit, actor);
      const config = await tx.query<{ start: string }>(`SELECT
        (ngay_dn + make_interval(years => $1::integer - extract(year FROM ngay_dn)::integer))::text AS start
        FROM dbo.dmstt WHERE ngay_dn IS NOT NULL`, [period.year]);
      if (config.rows.length !== 1) throw new ServiceUnavailableException('Accounting period is not configured');
      const { rows } = await tx.query(`WITH selected AS (
        SELECT ref.ky, a.stt_kc, ref.stt_rec FROM dbo.dmkc a
        CROSS JOIN LATERAL (VALUES ${referenceValues}) ref(ky, stt_rec)
        WHERE a.nam = $1 AND a.status = '1' AND a.stt_kc = $5::citext AND ref.ky BETWEEN $2 AND $3
      )
      SELECT row_number() OVER (PARTITION BY c.stt_rec ORDER BY c.stt_rec, c.nh_dk NULLS FIRST) AS stt,
        t.ky, t.stt_kc, c.stt_rec, c.stt_rec0, c.nh_dk, c.nh_dkc, c.ngay_ct, c.so_ct, c.tk AS tk_no, c.tk_du AS tk_co,
        c.ps_no + c.ps_co AS tien_ps, c.ma_vv, c.ma_bpht, c.ma_phi, c.ma_hd, c.ma_hdm, c.ma_sp, c.so_lsx, c.ma_td,
        c.ma_td2, c.ma_td3, c.ma_kh, k.ten_kh, k.ten_kh2, c.date, c.time, c.user_id, c.date0, c.time0, c.user_id0,
        u.user_name, creator.user_name AS user_name0
      FROM dbo.ct00 c JOIN selected t ON t.stt_rec = c.stt_rec
      LEFT JOIN dbo.dmkh k ON k.ma_kh = c.ma_kh LEFT JOIN dbo.userinfo u ON c.user_id = u.user_id
      LEFT JOIN dbo.userinfo creator ON c.user_id = creator.user_id
      WHERE c.ma_ct = 'PK3' AND c.ma_dvcs = $4::citext AND c.ps_no <> 0
        AND c.ngay_ct BETWEEN $6::timestamp + make_interval(months => $2::integer - 1)
          AND $6::timestamp + make_interval(months => $3::integer) - interval '1 day'
      ORDER BY c.stt_rec NULLS FIRST, c.nh_dk NULLS FIRST`, [period.year, period.from, period.to, period.unit, code, config.rows[0].start]);
      return rows;
    });
  }

  check(period: ClosingPeriod, codes: string[], actor: MenuPermissionActor) {
    return this.db.transaction(async tx => {
      await this.requireUnit(tx, period.unit, actor);
      const { rows } = await tx.query<{ calculated: boolean }>(`SELECT EXISTS (
        SELECT 1 FROM dbo.dmkc a
        CROSS JOIN LATERAL (VALUES ${referenceValues}) ref(ky, stt_rec)
        JOIN dbo.ct00 c ON c.stt_rec = ref.stt_rec AND c.ma_dvcs = $4::citext
        WHERE a.nam = $1 AND ref.ky BETWEEN $2 AND $3 AND a.stt_kc = ANY($5::citext[])
          AND btrim(coalesce(ref.stt_rec::text, '')) <> ''
      ) AS calculated`, [period.year, period.from, period.to, period.unit, codes]);
      return rows[0].calculated;
    });
  }

  delete(period: ClosingPeriod, codes: string[], actor: MenuPermissionActor) {
    return this.db.transaction(async tx => {
      await this.requireUnit(tx, period.unit, actor);
      const deleted = await tx.query(`DELETE FROM dbo.ct00 c USING (
        SELECT ref.stt_rec FROM dbo.dmkc a CROSS JOIN LATERAL (VALUES ${referenceValues}) ref(ky, stt_rec)
        WHERE a.nam = $1 AND ref.ky BETWEEN $2 AND $3 AND a.stt_kc = ANY($5::citext[])
          AND btrim(coalesce(ref.stt_rec::text, '')) <> ''
      ) refs WHERE c.ma_ct = 'PK3' AND c.ma_dvcs = $4::citext AND c.stt_rec = refs.stt_rec`,
      [period.year, period.from, period.to, period.unit, codes]);
      if (!deleted.rowCount) return false;
      await updateUserLog(tx, actor.user_name, menu, 'DELETE calculate');
      return true;
    });
  }
}
