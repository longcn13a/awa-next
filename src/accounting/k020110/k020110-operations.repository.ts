import { ForbiddenException, Inject, Injectable } from '@nestjs/common';
import { MenuPermissionActor } from '../../auth/menu-permission.service';
import { DatabaseService } from '../../database/database.service';
import { updateUserLog } from '../../system/audit-log';
import { allocationBook, formatAllocationNumber } from './k020110-voucher-number';
import { allocationDivision } from './allocation-division';
import { legacyNumbers } from './legacy-numbers';
import { allocationGrid } from './k020110-grid';

export type AllocationKey = { stt_rec_bt: string; nam: number; ky: number };
export type AllocationPeriod = { nam: number; ky: number };

const keys = `jsonb_to_recordset($1::jsonb) AS key(stt_rec_bt citext, nam integer, ky integer)`;
const sameAllocation = '(p.stt_rec_bt, p.nam, p.ky) = (key.stt_rec_bt, key.nam, key.ky)';

@Injectable()
export class K020110OperationsRepository {
  constructor(@Inject(DatabaseService) private readonly db: DatabaseService) {}

  async voucherRange(book: string, count: number) {
    const sequence = await allocationBook(this.db, book);
    return {
      so_ct_from: formatAllocationNumber(sequence, 1),
      so_ct_to: formatAllocationNumber(sequence, count),
    };
  }

  async alreadyCalculated(period: AllocationPeriod, records: string[], actor: MenuPermissionActor): Promise<number> {
    const result = await this.db.query<{ calculated: number }>(`
      SELECT CASE WHEN EXISTS (
        SELECT 1 FROM dbo.ctpbdk AS p JOIN dbo.ct00 AS posting ON posting.stt_rec = p.stt_rec
        WHERE p.nam = $1 AND p.ky = $2 AND p.stt_rec_bt = ANY($3::citext[])
          AND ${allocationDivision('$4', 'p.ma_dvcs')}
      ) THEN 1 ELSE 0 END AS calculated`, [period.nam, period.ky, records, actor.user_id]);
    return result.rows[0].calculated;
  }

  async grid(period: AllocationPeriod, division: string, actor: MenuPermissionActor) {
    const divisionFilter = allocationDivision('$4', 'a.ma_dvcs');
    const result = await this.db.query(allocationGrid(divisionFilter), [period.nam, period.ky, division, actor.user_id]);
    return result.rows.map(row => legacyNumbers(row, [
      'nam', 'ky', 'nam_bd', 'ky_bd', 'user_id', 'user_id0', 'tien', 'tien_nt', 'tien_pb', 'tien_pb_nt',
      'tien_cl', 'tien_cl_nt', 'tien_ky', 'tien_ky_nt', 'tien_pb2', 'tien_pb_nt2',
      'tien_cl2', 'tien_cl_nt2', 'tien_pb_ky', 'tien_pb_ky_nt',
    ]));
  }

  async delete(records: AllocationKey[], actor: MenuPermissionActor): Promise<boolean> {
    return this.db.transaction(async tx => {
      const params = [JSON.stringify(records), actor.user_id];
      const scope = allocationDivision('$2', 'p.ma_dvcs');
      const blocked = await tx.query(`
        SELECT 1 FROM dbo.ctpbdk AS p JOIN ${keys} ON ${sameAllocation}
        WHERE NOT ${scope} LIMIT 1`, params);
      if (blocked.rows.length) throw new ForbiddenException();
      await tx.query(`
        DELETE FROM dbo.ct00 AS posting USING dbo.ctpbdk AS p, ${keys}
        WHERE posting.ma_ct = 'PK2' AND posting.stt_rec = p.stt_rec AND ${sameAllocation}
          AND ${scope} AND ${allocationDivision('$2', 'posting.ma_dvcs')}`, params);
      await tx.query(`
        DELETE FROM dbo.dmqssoct AS number USING dbo.ctpbdk AS p, ${keys}
        WHERE number.stt_rec = p.stt_rec AND ${sameAllocation} AND ${scope}`, params);
      const deleted = await tx.query(`DELETE FROM dbo.ctpbdk AS p USING ${keys}
        WHERE ${sameAllocation} AND ${scope}`, params);
      if (!deleted.rowCount) return false;
      await updateUserLog(tx, actor.user_name, '02.01.10', 'delCalculated');
      return true;
    });
  }
}