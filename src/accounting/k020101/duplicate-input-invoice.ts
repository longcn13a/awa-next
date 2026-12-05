import { DatabaseExecutor } from '../../database/database.service';

export interface InputInvoiceIdentity {
  sttRec: string | null;
  invoiceNumber: string | null;
  series: string | null;
  invoiceDate: string | null;
  taxCode: string | null;
}

/** Mirrors the database routine's trimmed citext comparisons, date conversion and NULL behavior. */
export async function hasDuplicateInputInvoice(tx: DatabaseExecutor, invoice: InputInvoiceIdentity): Promise<boolean> {
  const result = await tx.query<{ duplicate: boolean }>(`SELECT EXISTS (
    SELECT 1 FROM dbo.ctgt30
    WHERE ltrim(rtrim(so_ct0))::citext = ltrim(rtrim($2::dbo.udt_para_ma_dm))::citext
      AND ltrim(rtrim(so_seri0))::citext = ltrim(rtrim($3::dbo.udt_para_ma_dm))::citext
      AND ngay_ct0 = tsqlcompat.str_to_datetime(($4::citext::char(10))::text, 103)
      AND ltrim(rtrim(ma_so_thue))::citext = ltrim(rtrim($5::dbo.udt_para_ma_dm))::citext
      AND stt_rec <> $1::dbo.udt_para_ma_dm
  ) AS duplicate`, [invoice.sttRec, invoice.invoiceNumber, invoice.series, invoice.invoiceDate, invoice.taxCode]);
  if (result.rows.length !== 1 || typeof result.rows[0].duplicate !== 'boolean') throw new Error('Invoice duplicate check returned an invalid result');
  return result.rows[0].duplicate;
}

/** Check an input batch with one DB round trip, retaining the original casts and comparisons. */
export async function hasAnyDuplicateInputInvoice(tx: DatabaseExecutor, invoices: InputInvoiceIdentity[]): Promise<boolean> {
  if (!invoices.length) return false;
  // Recursive evaluation keeps the original first-error/first-duplicate order.
  const result = await tx.query<{ duplicate: boolean }>(`WITH RECURSIVE checked(n, duplicate) AS (
    SELECT 0, false
    UNION ALL
    SELECT checked.n + 1, EXISTS (SELECT 1 FROM dbo.ctgt30
      WHERE ltrim(rtrim(so_ct0))::citext = ltrim(rtrim(($1::jsonb -> checked.n ->> 'invoiceNumber')::dbo.udt_para_ma_dm))::citext
        AND ltrim(rtrim(so_seri0))::citext = ltrim(rtrim(($1::jsonb -> checked.n ->> 'series')::dbo.udt_para_ma_dm))::citext
        AND ngay_ct0 = tsqlcompat.str_to_datetime((($1::jsonb -> checked.n ->> 'invoiceDate')::citext::char(10))::text, 103)
        AND ltrim(rtrim(ma_so_thue))::citext = ltrim(rtrim(($1::jsonb -> checked.n ->> 'taxCode')::dbo.udt_para_ma_dm))::citext
        AND stt_rec <> ($1::jsonb -> checked.n ->> 'sttRec')::dbo.udt_para_ma_dm)
    FROM checked WHERE NOT checked.duplicate AND checked.n < jsonb_array_length($1::jsonb)
  ) SELECT EXISTS (SELECT 1 FROM checked WHERE duplicate) AS duplicate`, [JSON.stringify(invoices)]);
  if (result.rows.length !== 1 || typeof result.rows[0].duplicate !== 'boolean') throw new Error('Invoice duplicate check returned an invalid result');
  return result.rows[0].duplicate;
}
