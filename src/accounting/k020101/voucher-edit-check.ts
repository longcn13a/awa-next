import { DatabaseExecutor } from '../../database/database.service';

/** The default CheckEditVoucher branch blocks vouchers linked to payment records. */
export async function canEditVoucher(tx: DatabaseExecutor, sttRec: string): Promise<boolean> {
  const result = await tx.query<{ blocked: boolean }>(`WITH links20 AS (
    SELECT stt_rec AS target FROM dbo.cttt20 WHERE stt_rec = $1::dbo.udt_stt_rec AND ma_tt = 0
    UNION SELECT stt_rec_tt AS target FROM dbo.cttt20 WHERE stt_rec = $1::dbo.udt_stt_rec AND ma_tt = 1
  ), links30 AS (
    SELECT stt_rec AS target FROM dbo.cttt30 WHERE (stt_rec = $1::dbo.udt_stt_rec OR stt_rec_pn = $1::dbo.udt_stt_rec) AND ma_tt = 0
    UNION SELECT stt_rec_tt AS target FROM dbo.cttt30 WHERE (stt_rec = $1::dbo.udt_stt_rec OR stt_rec_pn = $1::dbo.udt_stt_rec) AND ma_tt = 1
  ) SELECT EXISTS (SELECT 1 FROM dbo.cttt20 a WHERE COALESCE(a.stt_rec_tt, '')::citext <> '' AND EXISTS (SELECT 1 FROM links20 b WHERE a.stt_rec_tt = b.target))
    OR EXISTS (SELECT 1 FROM dbo.cttt30 a WHERE COALESCE(a.stt_rec_tt, '')::citext <> '' AND EXISTS (SELECT 1 FROM links30 b WHERE a.stt_rec_tt = b.target)) AS blocked`, [sttRec]);
  if (result.rows.length !== 1 || typeof result.rows[0].blocked !== 'boolean') throw new Error('Voucher edit check returned an invalid result');
  return !result.rows[0].blocked;
}
