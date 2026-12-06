// Replace the legacy temporary tables with CTEs. SQL numeric arithmetic preserves monetary scale.
export function allocationGrid(divisionFilter: string): string {
  return `
    WITH period AS (
      SELECT $1::integer AS nam, $2::integer AS ky, $1::integer * 12 + $2::integer AS serial,
        (make_date($1, $2, extract(day FROM ngay_dn)::integer)
          + extract(month FROM ngay_dn) * interval '1 month' - interval '1 day') AS ngay_ct
      FROM (SELECT (SELECT ngay_dn FROM dbo.dmstt LIMIT 1) AS ngay_dn) AS setup
    ), eligible AS (
      SELECT a.* FROM dbo.dmpbdk AS a CROSS JOIN period
      WHERE a.ma_dvcs = $3 AND ${divisionFilter}
        AND period.serial BETWEEN a.nam_bd * 12 + a.ky_bd AND a.nam_kt * 12 + a.ky_kt
    ), history AS (
      SELECT a.*, a.nam * 12 + a.ky AS serial
      FROM dbo.ctpbdk AS a CROSS JOIN period
      WHERE a.nam * 12 + a.ky <= period.serial
        AND EXISTS (SELECT 1 FROM eligible WHERE eligible.stt_rec_bt = a.stt_rec_bt
          AND eligible.ma_dvcs = a.ma_dvcs)
    ), opening AS (
      SELECT DISTINCT ON (a.stt_rec_bt, a.ma_dvcs) a.*
      FROM history AS a CROSS JOIN period WHERE a.serial < period.serial
      ORDER BY a.stt_rec_bt, a.ma_dvcs, a.serial DESC, a.stt_rec
    ), closing AS (
      SELECT DISTINCT ON (a.stt_rec_bt, a.ma_dvcs) a.*
      FROM history AS a ORDER BY a.stt_rec_bt, a.ma_dvcs, a.serial DESC, a.stt_rec
    ), source AS (
      SELECT a.*, period.nam, period.ky, period.ngay_ct,
        CASE WHEN opening.stt_rec_bt IS NULL THEN a.tien_pb
          ELSE coalesce(opening.tien_pb, 0) + coalesce(opening.tien_ky, 0) END AS pb,
        CASE WHEN opening.stt_rec_bt IS NULL THEN a.tien_pb_nt
          ELSE coalesce(opening.tien_pb_nt, 0) + coalesce(opening.tien_ky_nt, 0) END AS pb_nt,
        CASE WHEN closing.stt_rec_bt IS NOT NULL THEN coalesce(closing.tien_pb, 0) + coalesce(closing.tien_ky, 0)
          WHEN opening.stt_rec_bt IS NOT NULL THEN coalesce(opening.tien_pb, 0) + coalesce(opening.tien_ky, 0)
          ELSE coalesce(a.tien_pb, 0) END AS closing_pb,
        CASE WHEN closing.stt_rec_bt IS NOT NULL THEN coalesce(closing.tien_pb_nt, 0) + coalesce(closing.tien_ky_nt, 0)
          WHEN opening.stt_rec_bt IS NOT NULL THEN coalesce(opening.tien_pb_nt, 0) + coalesce(opening.tien_ky_nt, 0)
          ELSE coalesce(a.tien_pb_nt, 0) END AS closing_pb_nt
      FROM eligible AS a CROSS JOIN period
      LEFT JOIN opening USING (stt_rec_bt, ma_dvcs)
      LEFT JOIN closing USING (stt_rec_bt, ma_dvcs)
    ), balances AS (
      SELECT source.*,
        coalesce(tien, 0) - coalesce(pb, 0) AS cl, coalesce(tien_nt, 0) - coalesce(pb_nt, 0) AS cl_nt
      FROM source
    ), grid AS (
      SELECT balances.*,
        least(cl, coalesce(tien_ky, 0)) AS ky_amount, least(cl_nt, coalesce(tien_ky_nt, 0)) AS ky_amount_nt
      FROM balances
    )
    SELECT false AS tag, row_number() OVER (ORDER BY a.ma_bt, a.stt_rec_bt)::integer AS stt,
      a.ma_dvcs, a.stt_rec_bt, posted.stt_rec, a.nam_bd, a.ky_bd, a.nam, a.ky, a.tk_no, a.tk_co,
      a.ma_nt, a.tien, a.tien_nt, a.pb AS tien_pb, a.pb_nt AS tien_pb_nt, a.cl AS tien_cl, a.cl_nt AS tien_cl_nt,
      a.ky_amount AS tien_ky, a.ky_amount_nt AS tien_ky_nt,
      a.ma_kh, a.ma_bp, a.ma_bpht, a.ma_vv, a.ma_hd, a.ma_hdm, a.ma_ku, a.ma_phi, a.so_lsx, a.ma_sp,
      a.ma_td, a.ma_td2, a.ma_td3, a.ngay_ct, posted.so_ct, posted.ma_ct, posted.ma_qs, a.ghi_chu,
      null AS status, posted.date0, posted.time0, posted.user_id0, posted.date, posted.time,
      posted.user_id, posted.user_name, posted.user_name0,
      a.pb AS tien_pb2, a.pb_nt AS tien_pb_nt2,
      coalesce(a.tien, 0) - a.closing_pb AS tien_cl2, coalesce(a.tien_nt, 0) - a.closing_pb_nt AS tien_cl_nt2,
      a.tien_ky AS tien_pb_ky, a.tien_ky_nt AS tien_pb_ky_nt, a.ma_bt, a.ten_bt, a.ten_bt2,
      debit.ten_tk AS ten_tk_no, debit.ten_tk2 AS ten_tk_no2, credit.ten_tk AS ten_tk_co, credit.ten_tk2 AS ten_tk_co2
    FROM grid AS a
    LEFT JOIN history AS posted
      ON posted.stt_rec_bt = a.stt_rec_bt AND posted.ma_dvcs = a.ma_dvcs
      AND posted.nam = a.nam AND posted.ky = a.ky
    LEFT JOIN dbo.dmtk AS debit ON a.tk_no = debit.tk
    LEFT JOIN dbo.dmtk AS credit ON a.tk_co = credit.tk
    WHERE a.ky_amount <> 0 OR a.ky_amount_nt <> 0
    ORDER BY a.ma_bt, a.stt_rec_bt`;
}