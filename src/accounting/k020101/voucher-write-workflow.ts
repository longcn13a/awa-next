import { DatabaseService, DatabaseExecutor } from '../../database/database.service';
import { updateUserLog } from '../../system/audit-log';
import { applyCustomerBalance } from './apply-customer-balance';
import { isPk1DateClosed } from './closed-period';
import { hasAnyDuplicateInputInvoice, InputInvoiceIdentity } from './duplicate-input-invoice';
import { postPk1InvoiceNumber } from './post-invoice-number';
import { insertPk1Ct00 } from './post-pk1-ct00';
import { insertPk1Ctgt30 } from './post-pk1-ctgt30';
import { insertPk1Receivables } from './post-pk1-cttt20';
import { insertPk1Payables } from './post-pk1-cttt30';
import { getPostingFieldLists } from './posttable-fields';
import { preparePk1PostingStaging } from './prepare-posting-staging';
import { reverseCustomerBalance } from './reverse-customer-balance';
import { setVoucherBookNumber } from './voucher-book-number';
import { saveVoucherBookNumber } from './voucher-book-number-record';
import { canEditVoucher } from './voucher-edit-check';
import { createPk1Identity } from './voucher-identity';
import { persistVoucherRows, VoucherChanges } from './voucher-persistence';

export class Pk1WriteRejected extends Error {}
export interface Pk1WriteInput {
  action: 'add' | 'edit';
  voucherId?: string;
  userId: number;
  userName: string;
  master: Record<string, unknown> & { ngay_ct?: Date | string | null; so_ct?: string; ma_qs?: string };
  detail: Record<string, unknown>[];
  detailTax: Record<string, unknown>[];
}

function fields(values: string[]): string[] { return values.flatMap(v => v.split(',')).map(v => v.trim()).filter(Boolean); }
async function option(tx: DatabaseExecutor, name: string): Promise<string | null> {
  const result = await tx.query<{ value: string | null }>('SELECT value FROM dbo.options WHERE name=$1::citext', [name]);
  // Multiple matching option rows have no deterministic winner in the old routines.
  if (result.rows.length > 1) throw new Pk1WriteRejected('Ambiguous voucher option configuration');
  return result.rows[0]?.value ?? null;
}
async function accountPrefixes(tx: DatabaseExecutor): Promise<string | null> {
  // The legacy routines use LIKE, where each underscore is a wildcard.
  const result = await tx.query<{ value: string | null }>("SELECT value FROM dbo.options WHERE lower(name::text) LIKE lower('M_TK_CN_LIST')", []);
  if (result.rows.length > 1) throw new Pk1WriteRejected('Ambiguous account prefix configuration');
  return result.rows[0]?.value ?? null;
}

/** Internal workflow only. The HTTP API must not expose this until full routine parity is verified. */
export async function writePk1Voucher(db: DatabaseService, input: Pk1WriteInput): Promise<string> {
  if (!input.userName || !Number.isInteger(input.userId) || !Array.isArray(input.detail) || !Array.isArray(input.detailTax)
      || !input.master || (input.master.so_ct !== undefined && typeof input.master.so_ct !== 'string')
      || (input.master.ma_qs !== undefined && typeof input.master.ma_qs !== 'string')
      || (input.action === 'add' && (typeof input.master.so_ct !== 'string' || typeof input.master.ma_qs !== 'string'))
      || (input.action !== 'add' && input.action !== 'edit') || (input.action === 'edit' && !input.voucherId)) {
    throw new Pk1WriteRejected('Invalid normalized PK1 input');
  }
  return db.transaction(async tx => {
    if (await isPk1DateClosed(tx, input.master.ngay_ct ?? null)) throw new Pk1WriteRejected('Voucher date is closed');
    let voucherId: string;
    let workstation = '';
    if (input.action === 'add') {
      const exists = await tx.query('SELECT 1 FROM dbo.ph11 WHERE so_ct=$1 LIMIT 1', [input.master.so_ct]);
      if (exists.rowCount) throw new Pk1WriteRejected('Voucher number already exists');
      workstation = await option(tx, 'M_WS_ID') ?? '';
      voucherId = await createPk1Identity(tx, workstation);
    } else {
      voucherId = input.voucherId!;
      if (!await canEditVoucher(tx, voucherId)) throw new Pk1WriteRejected('Voucher is linked to payments');
      const master = await tx.query<{ sysflag: string | null; ma_ct: string | null; ngay_ct: Date | null }>('SELECT sysflag,ma_ct,ngay_ct FROM dbo.ph11 WHERE stt_rec=$1::dbo.udt_stt_rec', [voucherId]);
      if (master.rows.length !== 1 || (master.rows[0].ma_ct ?? '').trim().toUpperCase() !== 'PK1'
          || (master.rows[0].sysflag ?? '').toUpperCase() === 'E' || !master.rows[0].ngay_ct) throw new Pk1WriteRejected('Voucher is unavailable');
      if (await isPk1DateClosed(tx, master.rows[0].ngay_ct)) throw new Pk1WriteRejected('Original voucher date is closed');
      await tx.query("UPDATE dbo.ph11 SET sysflag='E' WHERE stt_rec=$1::dbo.udt_stt_rec", [voucherId]);
    }
    const invoiceChecks: InputInvoiceIdentity[] = [];
    for (const row of input.detailTax) {
      const text = (value: unknown): string => typeof value === 'string' ? value : '';
      const rawDate = row.ngay_ct0;
      const date = (typeof rawDate === 'string' || rawDate instanceof Date) && rawDate ? new Date(rawDate) : new Date();
      if (!Number.isFinite(date.getTime())) throw new Pk1WriteRejected('Invalid input invoice date');
      const day = `${date.getFullYear()}${String(date.getMonth() + 1).padStart(2, '0')}${String(date.getDate()).padStart(2, '0')}`;
      invoiceChecks.push({ sttRec: voucherId, invoiceNumber: text(row.so_ct0), series: text(row.so_seri0), invoiceDate: day, taxCode: text(row.ma_so_thue) });
    }
    if (await hasAnyDuplicateInputInvoice(tx, invoiceChecks)) throw new Pk1WriteRejected('Input invoice already exists');
    const changes: VoucherChanges = { sttRec: voucherId, userId: input.userId, now: new Date(), master: { ...input.master, ma_ct: 'PK1' }, detail: input.detail, detailTax: input.detailTax,
      ...(input.action === 'add' ? { created: { workstation } } : {}) };
    await persistVoucherRows(tx, changes);
    await setVoucherBookNumber(tx, input.master.ma_qs ?? null, input.master.so_ct ?? null);
    await tx.query("DELETE FROM dbo.posterrlog WHERE ma_ct LIKE 'PK1' AND stt_rec LIKE $1::dbo.udt_para_ma_dm", [voucherId]);
    await tx.query("UPDATE dbo.ph11 SET sysflag='P' WHERE stt_rec=$1::dbo.udt_para_ma_dm", [voucherId]);
    await reverseCustomerBalance(tx, voucherId);
    const lists = await getPostingFieldLists(tx, 'PK1');
    await preparePk1PostingStaging(tx, voucherId, lists);
    const header = await tx.query<{ status: string | null; ma_qs: string | null; so_ct: string | null }>('SELECT status,ma_qs,so_ct FROM pg_temp.awa_pk1_stage_master', []);
    if (header.rows.length !== 1) throw new Pk1WriteRejected('Voucher posting master is unavailable');
    const { status, ma_qs: book, so_ct: number } = header.rows[0];
    await saveVoucherBookNumber(tx, voucherId, book, number);
    await postPk1InvoiceNumber(tx, voucherId);
    for (const table of ['ct00', 'ctgt30', 'cttt20'] as const) await tx.query(`DELETE FROM dbo.${table} WHERE stt_rec=$1::dbo.udt_para_ma_dm`, [voucherId]);
    await tx.query('DELETE FROM dbo.cttt30 WHERE stt_rec_pn=$1::dbo.udt_para_ma_dm', [voucherId]);
    if (status !== '0') {
      const posting = await tx.query<{ ct00: number | string | null }>("SELECT ct00 FROM dbo.dmpost WHERE ma_ct='PK1' AND ma_post=$1::citext", [status]);
      if (Number(posting.rows.at(-1)?.ct00 ?? 0) === 1) {
        const currency = await option(tx, 'M_MA_NT0') ?? 'VND';
        const prefix = await accountPrefixes(tx);
        const detailType = await option(tx, 'M_POST_TD_TYPE');
        if (detailType !== null && !['0', '1', ''].includes(detailType.trim())) throw new Pk1WriteRejected('Unsupported posting field configuration');
        const config = { detailFields: fields(lists.detail), ledgerFields: fields(lists.ledger), baseCurrency: currency, accountPrefixes: prefix, postDetailType: detailType?.trim() === '1' };
        await insertPk1Ct00(tx, config);
        await insertPk1Ctgt30(tx, { taxFields: fields(lists.tax), ledgerFields: config.ledgerFields, baseCurrency: currency });
        await insertPk1Receivables(tx, config);
        await insertPk1Payables(tx, config);
      }
      await applyCustomerBalance(tx, voucherId);
    }
    await updateUserLog(tx, input.userName, '02.01.01', input.action);
    return voucherId;
  });
}
