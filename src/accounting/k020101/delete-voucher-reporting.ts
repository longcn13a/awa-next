import { ServiceUnavailableException } from '@nestjs/common';
import { DatabaseExecutor } from '../../database/database.service';
import { reverseCustomerBalance } from './reverse-customer-balance';
import { reverseStockBalance } from './reverse-stock-balance';

// The fixed list is DeleteVoucher's default; the other voucher-type branches
// are deliberately outside this PK1-only helper.
const REPORTING_TABLES = ['ct00', 'ct70', 'ctgt30', 'ctgt20', 'cttt30', 'cttt20', 'cthhd', 'ct70hdm', 'ct70hd', 'ct70bh'] as const;

export async function deletePk1ReportingRows(tx: DatabaseExecutor, voucherId: string): Promise<void> {
  if (!voucherId.trim()) throw new ServiceUnavailableException('Invalid voucher identifier');
  for (const table of REPORTING_TABLES) {
    // Balances must be reversed before their underlying reporting rows disappear.
    if (table === 'ct00') await reverseCustomerBalance(tx, voucherId);
    if (table === 'ct70') await reverseStockBalance(tx, voucherId);
    await tx.query(`DELETE FROM dbo.${table} WHERE stt_rec = $1::dbo.udt_stt_rec`, [voucherId]);
  }
  await tx.query('DELETE FROM dbo.cttt30 WHERE stt_rec_pn = $1::dbo.udt_stt_rec', [voucherId]);
}
