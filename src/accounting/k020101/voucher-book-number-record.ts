import { DatabaseExecutor } from '../../database/database.service';

/** Update or insert the recorded voucher number in the caller's transaction. */
export async function saveVoucherBookNumber(tx: DatabaseExecutor, voucherId: string | null, book: string | null, number: string | null): Promise<void> {
  const updated = await tx.query(`UPDATE dbo.dmqssoct SET ma_qs=$2::dbo.udt_ma_qs, so_ct=$3::dbo.udt_so_ct
    WHERE stt_rec=$1::dbo.udt_stt_rec`, [voucherId, book, number]);
  // Preserve the original update-then-insert behavior; concurrency protection remains deferred.
  if (updated.rowCount === 0) await tx.query(`INSERT INTO dbo.dmqssoct(stt_rec,ma_qs,so_ct)
    VALUES ($1::dbo.udt_stt_rec,$2::dbo.udt_ma_qs,$3::dbo.udt_so_ct)`, [voucherId, book, number]);
}
