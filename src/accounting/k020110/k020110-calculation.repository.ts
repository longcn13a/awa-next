import { ForbiddenException, Inject, Injectable } from '@nestjs/common';
import { MenuPermissionActor } from '../../auth/menu-permission.service';
import { DatabaseService } from '../../database/database.service';
import { updateUserLog } from '../../system/audit-log';
import { allocationBook, formatAllocationNumber } from './k020110-voucher-number';
import { postAllocation } from './post-allocation';
import { AllocationRow, invalidAllocation } from './k020110-input';

@Injectable()
export class K020110CalculationRepository {
  constructor(@Inject(DatabaseService) private readonly db: DatabaseService) {}

  async calculate(book: string, rows: AllocationRow[], actor: MenuPermissionActor): Promise<void> {
    await this.db.transaction(async tx => {
      const scope = await tx.query<{ allowed: boolean }>(`
        SELECT (u.is_admin::text = '1' OR NOT EXISTS (
          SELECT 1 FROM unnest($2::text[]) AS unit(code)
          WHERE NOT EXISTS (
            SELECT 1 FROM unnest(string_to_array(u.ma_dvcs::text, ',')) AS permitted(code)
            WHERE btrim(permitted.code)::citext = unit.code::citext
          )
        )) AS allowed FROM dbo.userinfo AS u
        WHERE u.user_id = $1 AND coalesce(u.trang_thai, '1') = '1'`,
      [actor.user_id, [...new Set(rows.map(row => row.ma_dvcs))]]);
      if (scope.rows[0]?.allowed !== true) throw new ForbiddenException();

      const sequence = await allocationBook(tx, book);
      const staged = rows.map((row, index) => ({ ...row, so_ct: formatAllocationNumber(sequence, index + 1) }));

      await tx.query('CREATE TEMP TABLE t$ctpbdk (LIKE dbo.ctpbdk) ON COMMIT DROP', []);
      await tx.query(`
        INSERT INTO pg_temp.t$ctpbdk (
          ma_dvcs,stt_rec_bt,nam_bd,ky_bd,nam,ky,tk_no,tk_co,tien,tien_nt,tien_pb,tien_pb_nt,tien_cl,tien_cl_nt,
          tien_ky,tien_ky_nt,ma_kh,ma_bp,ma_bpht,ma_vv,ma_hd,ma_hdm,ma_ku,ma_phi,so_lsx,ma_sp,ma_td,ma_td2,ma_td3,
          ngay_ct,so_ct,ma_ct,ma_qs,ghi_chu,date0,user_id0,date,user_id
        )
        SELECT ma_dvcs,stt_rec_bt,nam,ky,nam,ky,tk_no,tk_co,tien,tien_nt,tien_pb,tien_pb_nt,tien_cl,tien_cl_nt,
          tien_ky,tien_ky_nt,ma_kh,ma_bp,ma_bpht,ma_vv,ma_hd,ma_hdm,ma_ku,ma_phi,so_lsx,ma_sp,ma_td,ma_td2,ma_td3,
          ngay_ct,so_ct,'PK2',$2,ghi_chu,localtimestamp,$3,localtimestamp,$3
        FROM jsonb_populate_recordset(NULL::dbo.ctpbdk, $1::jsonb)`, [JSON.stringify(staged), book, actor.user_id]);
      // The legacy replacement key omits the division. Reject ambiguous or cross-division matches.
      const conflicts = await tx.query(`
        SELECT 1 FROM pg_temp.t$ctpbdk AS s
        LEFT JOIN dbo.ctpbdk AS p USING (stt_rec_bt, nam, ky)
        GROUP BY s.stt_rec_bt
        HAVING count(*) > 1 OR bool_or(p.stt_rec_bt IS NOT NULL AND p.ma_dvcs IS DISTINCT FROM s.ma_dvcs)`, []);
      if (conflicts.rows.length) invalidAllocation('Detail');

      await postAllocation(tx, book, staged[staged.length - 1].so_ct);
      await updateUserLog(tx, actor.user_name, '02.01.10', 'calculate');
    });
  }
}
