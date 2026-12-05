import { DatabaseExecutor } from '../../database/database.service';

/** Apply updatesdkh13 after ledger rows are posted, on the caller's transaction. */
export async function applyCustomerBalance(tx: DatabaseExecutor, voucherId: string | null): Promise<void> {
  await tx.query('DROP TABLE IF EXISTS pg_temp.awa_pk1_customer_delta', []);
  await tx.query(`CREATE TEMP TABLE awa_pk1_customer_delta ON COMMIT DROP AS
    SELECT c.ma_kh, COALESCE(SUM(CASE WHEN c.ps_no <> 0 THEN c.ps_no ELSE -c.ps_co END), 0) AS du
    FROM dbo.ct00 c JOIN dbo.dmtk account ON c.tk=account.tk
      JOIN dbo.dmct voucher_type ON c.ma_ct=voucher_type.ma_ct
    WHERE c.stt_rec=$1::dbo.udt_para_ma_dm AND account.tk_cn=1 GROUP BY c.ma_kh`, [voucherId]);
  // Preserve the original NOT IN NULL behavior, including existing NULL customer keys.
  await tx.query(`INSERT INTO dbo.cdkh13 (ma_kh, du13)
    SELECT DISTINCT ma_kh, 0 FROM pg_temp.awa_pk1_customer_delta
    WHERE ma_kh NOT IN (SELECT ma_kh FROM dbo.cdkh13)`, []);
  await tx.query(`UPDATE dbo.cdkh13 balance SET du13=balance.du13+delta.du
    FROM pg_temp.awa_pk1_customer_delta delta WHERE balance.ma_kh=delta.ma_kh`, []);
}
