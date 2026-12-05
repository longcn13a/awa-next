import { DatabaseExecutor } from '../../database/database.service';

export interface PostingFieldLists { detail: string[]; tax: string[]; ledger: string[] }

/** Extract PostTable field lists. Caller must use one transaction/client. */
export async function getPostingFieldLists(tx: DatabaseExecutor, voucherType: string | null): Promise<PostingFieldLists> {
  await tx.query('DROP TABLE IF EXISTS pg_temp.awa_pk1_posttable_fields', []);
  await tx.query(`CREATE TEMP TABLE awa_pk1_posttable_fields ON COMMIT DROP AS
    SELECT * FROM dbo.dmctct WHERE post=1 AND ma_ct LIKE $1::dbo.udt_para_ma_dm AND ma_dm NOT LIKE 'dmlot%'`, [voucherType]);
  const result = await tx.query<{ detail: string | null; tax: string | null; ledger: string | null }>(`SELECT
      CASE WHEN a.status=1 AND COALESCE(b.field_ct, '')::citext NOT LIKE '' THEN b.field_ct ELSE NULL END AS detail,
      CASE WHEN a.status2=1 AND COALESCE(b.field_gt, '')::citext NOT LIKE '' THEN b.field_gt ELSE NULL END AS tax,
      CASE WHEN (a.status=1 OR a.status2=1) AND COALESCE(b.field_ct00, '')::citext NOT LIKE '' THEN b.field_ct00 ELSE NULL END AS ledger
    FROM pg_temp.awa_pk1_posttable_fields a LEFT JOIN dbo.dmdm b ON a.ma_dm=b.ma_dm`, []);
  const lists: PostingFieldLists = { detail: [], tax: [], ledger: [] };
  for (const row of result.rows) {
    if (row.detail !== null) lists.detail.push(row.detail);
    if (row.tax !== null) lists.tax.push(row.tax);
    if (row.ledger !== null) lists.ledger.push(row.ledger);
  }
  return lists;
}
