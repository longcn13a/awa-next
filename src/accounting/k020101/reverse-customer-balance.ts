import { DatabaseExecutor } from '../../database/database.service';

/** Reverse the customer balances represented by this voucher's existing CT00 rows. */
export async function reverseCustomerBalance(tx: DatabaseExecutor, voucherId: string | null): Promise<void> {
  await tx.query(`WITH customer_delta AS (
    SELECT c.ma_kh, SUM(CASE WHEN c.ps_no <> 0 THEN c.ps_no ELSE -c.ps_co END) AS du
    FROM dbo.ct00 c
    JOIN dbo.dmtk account ON c.tk = account.tk
    JOIN dbo.dmct voucher_type ON c.ma_ct = voucher_type.ma_ct
    WHERE c.stt_rec = $1::dbo.udt_para_ma_dm AND account.tk_cn = 1
    GROUP BY c.ma_kh
  )
  UPDATE dbo.cdkh13 balance
    SET du13 = balance.du13 - customer_delta.du
    FROM customer_delta WHERE balance.ma_kh = customer_delta.ma_kh`, [voucherId]);
}
