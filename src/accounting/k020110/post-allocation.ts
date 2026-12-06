import { DatabaseExecutor } from '../../database/database.service';
import { setVoucherBookNumber } from '../k020101/voucher-book-number';
import { invalidAllocation } from './k020110-input';

export async function postAllocation(tx: DatabaseExecutor, book: string, finalNumber: string): Promise<void> {
  await tx.query(`
    DELETE FROM dbo.ct00 AS posting
    USING pg_temp.t$ctpbdk AS staged, dbo.ctpbdk AS previous
    WHERE posting.ma_ct = 'PK2' AND posting.stt_rec = previous.stt_rec
      AND (previous.stt_rec_bt, previous.nam, previous.ky) = (staged.stt_rec_bt, staged.nam, staged.ky)`, []);
  await tx.query(`
    UPDATE pg_temp.t$ctpbdk AS staged SET stt_rec = previous.stt_rec
    FROM dbo.ctpbdk AS previous
    WHERE (previous.stt_rec_bt, previous.nam, previous.ky) = (staged.stt_rec_bt, staged.nam, staged.ky)`, []);

  const result = await tx.query<{ year: number; period: number; workstation: string; last: number; pending: number }>(`
    WITH period AS (SELECT nam, ky FROM pg_temp.t$ctpbdk LIMIT 1)
    SELECT nam::integer AS year, ky::integer AS period,
      coalesce((SELECT nullif(left(value::text, 1), '') FROM dbo.options
        WHERE rtrim(name)::citext = 'M_WS_ID' LIMIT 1), 'A') AS workstation,
      coalesce((SELECT max(substring(rtrim(stt_rec::text), 6, 3)::integer) FROM dbo.ctpbdk
        WHERE ctpbdk.nam = period.nam AND ctpbdk.ky = period.ky
          AND substring(rtrim(stt_rec::text), 6, 3) ~ '^[0-9]{3}$'), 0) AS last,
      (SELECT count(*)::integer FROM pg_temp.t$ctpbdk WHERE rtrim(coalesce(stt_rec, '')) = '') AS pending
    FROM period`, []);
  const { year, period, workstation, last, pending } = result.rows[0];
  if (last + pending > 999) invalidAllocation('Detail');
  const prefix = workstation + String(year).slice(-2) + String(period).padStart(2, '0');
  await tx.query(`
    WITH pending AS (
      SELECT ctid, row_number() OVER (ORDER BY ctid) AS ordinal
      FROM pg_temp.t$ctpbdk WHERE rtrim(coalesce(stt_rec, '')) = ''
    )
    UPDATE pg_temp.t$ctpbdk AS staged
    SET stt_rec = $1::text || lpad(($2::integer + pending.ordinal)::text, 3, '0') || 'PK2'
    FROM pending WHERE staged.ctid = pending.ctid`, [prefix, last]);

  await tx.query(`
    DELETE FROM dbo.ctpbdk AS previous USING pg_temp.t$ctpbdk AS staged
    WHERE (previous.stt_rec_bt, previous.nam, previous.ky) = (staged.stt_rec_bt, staged.nam, staged.ky)`, []);
  await tx.query('INSERT INTO dbo.ctpbdk SELECT * FROM pg_temp.t$ctpbdk', []);

  // Ledger postings use the allocation name. The saved allocation retains the submitted note.
  await tx.query(`
    UPDATE pg_temp.t$ctpbdk AS staged SET ghi_chu = definition.ten_bt
    FROM dbo.dmpbdk AS definition WHERE staged.stt_rec_bt = definition.stt_rec_bt`, []);
  await tx.query(`
    INSERT INTO dbo.ct00 (
      stt_rec, stt_rec0, ma_ct, ngay_ct, ngay_lct, so_ct, ma_qs, dien_giai, dien_giai0, nh_dk,
      tk, tk_du, ma_nt, ps_no_nt, ps_co_nt, ps_no, ps_co, ma_dvcs, ma_kh, ma_bp, ma_bpht, ma_vv,
      ma_hd, ma_hdm, ma_ku, ma_phi, so_lsx, ma_sp, ma_td, ma_td2, ma_td3, status, date0, time0,
      user_id0, date, time, user_id
    )
    SELECT stt_rec, '001', 'PK2', ngay_ct, ngay_ct, so_ct, ma_qs, ghi_chu, ghi_chu, '001',
      posting.tk, posting.tk_du, ma_nt, posting.ps_no_nt, posting.ps_co_nt, posting.ps_no, posting.ps_co,
      ma_dvcs, ma_kh, ma_bp, ma_bpht, ma_vv, ma_hd, ma_hdm, ma_ku, ma_phi, so_lsx, ma_sp, ma_td,
      ma_td2, ma_td3, status, date0, time0, user_id0, date, time, user_id
    FROM pg_temp.t$ctpbdk
    CROSS JOIN LATERAL (VALUES
      (tk_no, tk_co, tien_ky_nt, 0, tien_ky, 0),
      (tk_co, tk_no, 0, tien_ky_nt, 0, tien_ky)
    ) AS posting(tk, tk_du, ps_no_nt, ps_co_nt, ps_no, ps_co)`, []);

  // All rows use the same book, and the assigned numbers increase within the batch.
  await setVoucherBookNumber(tx, book, finalNumber);
  await tx.query(`
    UPDATE dbo.dmqssoct AS recorded SET ma_qs = staged.ma_qs, so_ct = staged.so_ct
    FROM pg_temp.t$ctpbdk AS staged WHERE recorded.stt_rec = staged.stt_rec`, []);
  await tx.query(`
    INSERT INTO dbo.dmqssoct (stt_rec, ma_qs, so_ct)
    SELECT staged.stt_rec, staged.ma_qs, staged.so_ct FROM pg_temp.t$ctpbdk AS staged
    WHERE NOT EXISTS (SELECT 1 FROM dbo.dmqssoct AS recorded WHERE recorded.stt_rec = staged.stt_rec)`, []);
}
