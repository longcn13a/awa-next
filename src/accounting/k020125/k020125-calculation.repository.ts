import { Inject, Injectable, ServiceUnavailableException } from '@nestjs/common';
import { DatabaseExecutor, DatabaseService } from '../../database/database.service';
import { updateUserLog } from '../../system/audit-log';

export interface K020125CalculationInput {
  year: number;
  tk1: string;
  tk2: string;
  userName: string;
}

interface FiscalDates {
  cutoff: string;
  previousStart: string;
  currentStart: string;
  currentFinish: string;
}

async function fiscalDates(tx: DatabaseExecutor, year: number): Promise<FiscalDates> {
  const result = await tx.query<FiscalDates>(`
    WITH config AS (
      SELECT ngay_dn, extract(month FROM ngay_dn)::int AS month, extract(day FROM ngay_dn)::int AS day
      FROM dbo.dmstt WHERE ngay_dn IS NOT NULL
    ), dates AS (
      SELECT month, day,
        ngay_dn + make_interval(years => $1 - extract(year FROM ngay_dn)::int) AS fiscal_start,
        make_date($1, 1, day) + make_interval(months => month - 1) - interval '1 day' AS cutoff
      FROM config
    )
    SELECT cutoff::date::text,
      make_date(extract(year FROM cutoff)::int - ((extract(month FROM cutoff), extract(day FROM cutoff)) < (month, day))::int,
        month, day)::text AS "previousStart",
      fiscal_start::text AS "currentStart",
      (fiscal_start + interval '11 months' + interval '1 month' - interval '1 day')::text AS "currentFinish"
    FROM dates`, [year]);
  if (result.rows.length !== 1) throw new ServiceUnavailableException('Accounting period is not configured');
  return result.rows[0];
}

async function carryCustomerBalances(tx: DatabaseExecutor, year: number, dates: FiscalDates): Promise<void> {
  await tx.query(`
    CREATE TEMP TABLE k020125_customer ON COMMIT DROP AS
    WITH closed AS (
      SELECT max(ngay_ks)::date AS day FROM dbo.cdkh11 WHERE ngay_ks >= $1::date AND ngay_ks < $2::date
    ), balances AS (
      SELECT coalesce(ma_dvcs, '') AS ma_dvcs, coalesce(ma_kh, '') AS ma_kh, coalesce(tk, '') AS tk,
        coalesce(du_no00, 0) AS debit, coalesce(du_co00, 0) AS credit,
        coalesce(du_no_nt00, 0) AS debit_fx, coalesce(du_co_nt00, 0) AS credit_fx
      FROM (
        SELECT ma_dvcs, ma_kh, tk, du_no00, du_co00, du_no_nt00, du_co_nt00 FROM dbo.v_cdkh11, closed WHERE ngay_ks = day
        UNION ALL
        SELECT ma_dvcs, ma_kh, tk, du_no00, du_co00, du_no_nt00, du_co_nt00 FROM dbo.v_cdkh, closed
        WHERE day IS NULL AND nam = extract(year FROM $1::date)
      ) opening
      UNION ALL
      SELECT ma_dvcs, ma_kh, tk, ps_no, ps_co, ps_no_nt, ps_co_nt
      FROM dbo.v_ct00 AS posting, closed
      WHERE ngay_ct BETWEEN coalesce(day + 1, $1::date) AND $2::date
        AND EXISTS (SELECT 1 FROM dbo.dmtk WHERE tk = posting.tk AND tk_cn = 1 AND loai_tk = 1)
    ), totals AS (
      SELECT ma_dvcs, ma_kh, tk, sum(debit) - sum(credit) AS net, sum(debit_fx) - sum(credit_fx) AS net_fx
      FROM balances GROUP BY ma_dvcs, ma_kh, tk
    )
    SELECT coalesce(ma_dvcs, '') AS ma_dvcs, coalesce(ma_kh, '') AS ma_kh, coalesce(tk, '') AS tk,
      greatest(net, 0) AS debit, greatest(-net, 0) AS credit,
      greatest(net_fx, 0) AS debit_fx, greatest(-net_fx, 0) AS credit_fx
    FROM totals`, [dates.previousStart, dates.cutoff]);
  await tx.query('DELETE FROM dbo.cdkh WHERE nam = $1', [year]);
  await tx.query(`
    INSERT INTO dbo.cdkh (nam, ma_dvcs, ma_kh, tk, du_no00, du_co00, du_no_nt00, du_co_nt00, du_no1, du_co1, du_no_nt1, du_co_nt1)
    SELECT $1, ma_dvcs, ma_kh, tk, debit, credit, debit_fx, credit_fx, debit, credit, debit_fx, credit_fx
    FROM pg_temp.k020125_customer`, [year]);
}

async function carryStockBalances(tx: DatabaseExecutor, year: number, dates: FiscalDates): Promise<void> {
  await tx.query(`
    CREATE TEMP TABLE k020125_stock ON COMMIT DROP AS
    WITH closed AS (
      SELECT max(ngay_ks)::date AS day FROM dbo.cdvtvv11 WHERE ngay_ks >= $1::date AND ngay_ks < $2::date
    ), source AS (
      SELECT ma_kho, ma_vt, ma_vv, lot_nbr, dvt, dvt_hai,
        coalesce(ton00, 0) AS qty, coalesce(ton00_dvt_hai, 0) AS qty2,
        coalesce(du00, 0) AS amount, coalesce(du_nt00, 0) AS amount_fx
      FROM (
        SELECT ma_kho, ma_vt, ma_vv, lot_nbr, dvt, dvt_hai, ton00, ton00_dvt_hai, du00, du_nt00
        FROM dbo.v_cdvtvv11, closed WHERE ngay_ks = day
        UNION ALL
        SELECT ma_kho, ma_vt, ma_vv, lot_nbr, dvt, dvt_hai, ton00, ton00_dvt_hai, du00, du_nt00
        FROM dbo.v_cdvtvv, closed WHERE day IS NULL AND nam = extract(year FROM $1::date)
      ) opening
      UNION ALL
      SELECT ma_kho, ma_vt, ma_vv, lot_nbr, dvt, dvt_hai, sl_nhap - sl_xuat, sl_nhap_dvt_hai - sl_xuat_dvt_hai,
        tien_nhap - tien_xuat, tien_nt_n - tien_nt_x
      FROM dbo.v_ct70, closed WHERE ngay_ct BETWEEN coalesce(day + 1, $1::date) AND $2::date
    ), categorized AS (
      SELECT s.ma_kho, s.ma_vt, s.dvt_hai, s.qty, s.qty2, s.amount, s.amount_fx,
        CASE WHEN i.vt_ton_lot <> 1 AND w.ton_kho_vv = 1 THEN s.ma_vv END AS ma_vv,
        CASE WHEN i.vt_ton_lot = 1 THEN coalesce(s.lot_nbr, '') END AS lot_nbr,
        CASE WHEN EXISTS (SELECT 1 FROM dbo.options WHERE name = 'M_2DVT_CK' AND value = '1')
          THEN s.dvt ELSE i.dvt END AS dvt,
        CASE WHEN i.vt_ton_lot = 1 THEN 2 ELSE w.ton_kho_vv END AS category
      FROM source s JOIN dbo.dmvt i ON i.ma_vt = s.ma_vt
      LEFT JOIN dbo.dmkho w ON w.ma_kho = s.ma_kho AND i.vt_ton_lot <> 1
      WHERE i.gia_ton <> 3 AND (i.vt_ton_lot = 1 OR w.ton_kho_vv IN (0, 1))
    ), config AS (
      SELECT max(nullif(trim(value::text), '')::int) FILTER (WHERE name = 'M_ROUND_SL') AS scale_qty,
        max(nullif(trim(value::text), '')::int) FILTER (WHERE name = 'M_ROUND') AS scale_money,
        max(nullif(trim(value::text), '')::int) FILTER (WHERE name = 'M_ROUND_NT') AS scale_fx
      FROM dbo.sysvar WHERE name IN ('M_ROUND_SL', 'M_ROUND', 'M_ROUND_NT')
    ), totals AS (
      SELECT ma_kho, ma_vt, ma_vv, lot_nbr, dvt, dvt_hai,
        sum(qty) AS qty, sum(qty2) AS qty2, sum(amount) AS amount, sum(amount_fx) AS amount_fx
      FROM categorized GROUP BY category, ma_kho, ma_vt, ma_vv, lot_nbr, dvt, dvt_hai
    )
    SELECT coalesce(ma_kho, '') AS ma_kho, coalesce(ma_vt, '') AS ma_vt,
      coalesce(ma_vv, '') AS ma_vv, lot_nbr, coalesce(dvt, '') AS dvt, coalesce(dvt_hai, '') AS dvt_hai,
      round(coalesce(qty, 0), scale_qty) AS qty, round(coalesce(qty2, 0), scale_qty) AS qty2,
      round(coalesce(amount, 0), scale_money) AS amount, round(coalesce(amount_fx, 0), scale_fx) AS amount_fx
    FROM totals CROSS JOIN config`, [dates.previousStart, dates.cutoff]);
  await tx.query(`DELETE FROM dbo.cdvtvv opening WHERE nam = $1
    AND EXISTS (SELECT 1 FROM dbo.dmvt WHERE ma_vt = opening.ma_vt AND gia_ton <> 3)`, [year]);
  await tx.query(`
    INSERT INTO dbo.cdvtvv (nam, ma_kho, ma_vt, dvt, dvt_hai, ma_vv, lot_nbr, ton00, ton00_dvt_hai, du00, du_nt00)
    SELECT $1, ma_kho, ma_vt, dvt, dvt_hai, ma_vv, lot_nbr, qty, qty2, amount, amount_fx FROM pg_temp.k020125_stock`, [year]);
}

async function rebuildClosingStock(tx: DatabaseExecutor, year: number, dates: FiscalDates): Promise<void> {
  await tx.query(`
    CREATE TEMP TABLE k020125_closing ON COMMIT DROP AS
    WITH stock AS (
      SELECT ma_kho, ma_vt, ma_vv, coalesce(dvt_hai, dvt) AS dvt, coalesce(lot_nbr, '') AS lot_nbr,
        sum(coalesce(ton00_dvt_hai, ton00)) AS qty, sum(du00) AS amount, sum(du_nt00) AS amount_fx
      FROM dbo.cdvtvv AS opening WHERE nam = $1 AND ma_kho IS NOT NULL AND ma_vt IS NOT NULL
        AND EXISTS (SELECT 1 FROM dbo.dmvt WHERE ma_vt = opening.ma_vt)
      GROUP BY ma_kho, ma_vt, ma_vv, coalesce(dvt_hai, dvt), coalesce(lot_nbr, '')
      UNION ALL
      SELECT ma_kho, ma_vt, coalesce(ma_vv, ''), coalesce(coalesce(dvt_hai, dvt), ''), coalesce(lot_nbr, ''),
        coalesce(sum(coalesce(sl_nhap_dvt_hai, sl_nhap)) - sum(coalesce(sl_xuat_dvt_hai, sl_xuat)), 0),
        coalesce(sum(tien_nhap) - sum(tien_xuat), 0), coalesce(sum(tien_nt_n) - sum(tien_nt_x), 0)
      FROM dbo.ct70 WHERE ma_kho IS NOT NULL AND ma_vt IS NOT NULL
        AND ngay_ct BETWEEN $2::timestamp AND $3::timestamp
      GROUP BY ma_kho, ma_vt, ma_vv, coalesce(dvt_hai, dvt), coalesce(lot_nbr, '')
    ), normalized AS (
      SELECT ma_kho, ma_vt, dvt, qty, amount, amount_fx,
        CASE WHEN EXISTS (SELECT 1 FROM dbo.dmkho WHERE ma_kho = stock.ma_kho AND ton_kho_vv = 0)
          THEN '' ELSE ma_vv END AS ma_vv,
        CASE WHEN EXISTS (SELECT 1 FROM dbo.options WHERE name = 'M_QL_LOT_CK' AND value = '1')
          THEN lot_nbr ELSE '' END AS lot_nbr
      FROM stock
    )
    SELECT ma_kho, ma_vt, ma_vv, dvt, lot_nbr, sum(qty) AS qty, sum(amount) AS amount, sum(amount_fx) AS amount_fx
    FROM normalized GROUP BY ma_kho, ma_vt, ma_vv, dvt, lot_nbr`, [year, dates.currentStart, dates.currentFinish]);
  // The legacy endpoint rebuilds the closing table for all warehouses and items.
  await tx.query('DELETE FROM dbo.cdvtvv13 WHERE ma_kho IS NOT NULL AND ma_vt IS NOT NULL', []);
  await tx.query(`
    INSERT INTO dbo.cdvtvv13 (ma_kho, ma_vt, ma_vv, dvt, lot_nbr, ton13, du13, du_nt13)
    SELECT ma_kho, ma_vt, ma_vv, dvt, lot_nbr, qty, amount, amount_fx FROM pg_temp.k020125_closing`, []);
}

@Injectable()
export class K020125CalculationRepository {
  constructor(@Inject(DatabaseService) private readonly db: DatabaseService) {}

  async calculate(input: K020125CalculationInput): Promise<void> {
    await this.db.transaction(async tx => {
      const dates = await fiscalDates(tx, input.year);
      await carryCustomerBalances(tx, input.year, dates);
      await carryStockBalances(tx, input.year, dates);
      await rebuildClosingStock(tx, input.year, dates);
      await updateUserLog(tx, input.userName, '02.01.25', 'calculate');
    });
  }
}
