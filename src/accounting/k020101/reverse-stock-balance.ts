import { DatabaseExecutor } from '../../database/database.service';

/** Reverse stock quantities for the voucher's existing CT70 rows. */
export async function reverseStockBalance(tx: DatabaseExecutor, voucherId: string | null): Promise<void> {
  await tx.query(`WITH stock_delta AS (
    SELECT c.ma_kho, c.ma_vt, c.dvt_hai AS dvt,
      CASE WHEN warehouse.ton_kho_vv = 1 THEN c.ma_vv ELSE '' END AS ma_vv,
      CASE WHEN item.vt_ton_lot = 1 THEN c.lot_nbr ELSE '' END AS lot_nbr,
      COALESCE(SUM(c.sl_nhap_dvt_hai - c.sl_xuat_dvt_hai), 0) AS ton
    FROM dbo.ct70 c
    LEFT JOIN dbo.dmkho warehouse ON c.ma_kho = warehouse.ma_kho
    LEFT JOIN dbo.dmvt item ON c.ma_vt = item.ma_vt
    WHERE c.stt_rec = $1::dbo.udt_para_ma_dm
    GROUP BY c.ma_kho, c.ma_vt, c.dvt_hai,
      CASE WHEN warehouse.ton_kho_vv = 1 THEN c.ma_vv ELSE '' END,
      CASE WHEN item.vt_ton_lot = 1 THEN c.lot_nbr ELSE '' END
  )
  UPDATE dbo.cdvtvv13 balance SET ton13 = balance.ton13 - stock_delta.ton
  FROM stock_delta
  WHERE balance.ma_kho = stock_delta.ma_kho AND balance.ma_vt = stock_delta.ma_vt
    AND balance.dvt = stock_delta.dvt
    AND COALESCE(balance.ma_vv, '')::citext = COALESCE(stock_delta.ma_vv, '')::citext
    AND COALESCE(balance.lot_nbr, '')::citext = COALESCE(stock_delta.lot_nbr, '')::citext`, [voucherId]);
}
