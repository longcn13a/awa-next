import { DatabaseExecutor } from '../../database/database.service';

/** Check the PK1 cutoff inside the transaction handling the voucher. */
export async function isPk1DateClosed(tx: DatabaseExecutor, voucherDate: Date | string | null): Promise<boolean> {
  const result = await tx.query<{ closed: boolean }>(`SELECT EXISTS (
    SELECT 1 FROM dbo.dmct WHERE ma_ct LIKE 'PK1' AND ngay_ks >= $1::timestamp
  ) AS closed`, [voucherDate]);
  if (result.rows.length !== 1 || typeof result.rows[0].closed !== 'boolean') throw new Error('Invalid voucher closing-date result');
  return result.rows[0].closed;
}
