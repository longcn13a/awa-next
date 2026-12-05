import { DatabaseExecutor } from '../../database/database.service';
import { updateUserLog } from '../../system/audit-log';
import { archiveAndDeletePk1Source } from './archive-voucher-source';
import { isPk1DateClosed } from './closed-period';
import { deletePk1ReportingRows } from './delete-voucher-reporting';
import { canEditVoucher } from './voucher-edit-check';

export type DeletePk1Result = 'deleted' | 'not_found' | 'closed' | 'linked' | 'busy';
export interface DeletePk1Request {
  sttRec: string;
  userName: string;
  // The legacy controller passes the requested date to the cutoff check.
  voucherDate: string | Date | null;
}
export interface TransactionRunner {
  transaction<T>(work: (tx: DatabaseExecutor) => Promise<T>): Promise<T>;
}

/** Compose the PK1 delete steps atomically; this is not yet exposed as an HTTP route. */
export async function deletePk1Voucher(db: TransactionRunner, request: DeletePk1Request): Promise<DeletePk1Result> {
  if (!request.sttRec || !request.sttRec.trim() || !request.userName || !request.userName.trim()) throw new Error('Invalid PK1 delete request');
  return db.transaction(async tx => {
    if (await isPk1DateClosed(tx, request.voucherDate)) return 'closed';
    if (!(await canEditVoucher(tx, request.sttRec))) return 'linked';
    const master = await tx.query<{ sysflag: string | null; ma_ct: string | null; has_date: boolean; closed: boolean }>(
      `SELECT ph.sysflag, ph.ma_ct, ph.ngay_ct IS NOT NULL AS has_date,
        EXISTS (SELECT 1 FROM dbo.dmct d WHERE d.ma_ct LIKE 'PK1' AND d.ngay_ks >= ph.ngay_ct) AS closed
       FROM dbo.ph11 ph WHERE ph.stt_rec=$1::dbo.udt_stt_rec`, [request.sttRec]);
    if (!master.rows.length) return 'not_found';
    if (master.rows.length !== 1 || master.rows[0].ma_ct?.trim().toUpperCase() !== 'PK1') throw new Error('Ambiguous PK1 voucher');
    // The legacy controller trusted the request date. A missing or closed stored
    // date now fails closed so the caller cannot bypass the accounting cutoff.
    if (!master.rows[0].has_date || master.rows[0].closed) return 'closed';
    if ((master.rows[0].sysflag || '').toUpperCase() === 'E') return 'busy';
    const flag = await tx.query("UPDATE dbo.ph11 SET sysflag='D' WHERE stt_rec=$1::dbo.udt_stt_rec", [request.sttRec]);
    if (flag.rowCount !== 1) throw new Error('PK1 delete flag failed');
    await archiveAndDeletePk1Source(tx, request.sttRec);
    await deletePk1ReportingRows(tx, request.sttRec);
    await updateUserLog(tx, request.userName, '02.01.01', 'delete');
    return 'deleted';
  });
}
