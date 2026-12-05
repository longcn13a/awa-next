import { DatabaseExecutor } from '../../database/database.service';

/**
 * Classify the staged PK1 lines as GLCTPK1-Post;2 does before building CT00.
 * The caller owns pg_temp.awa_pk1_post_source and its unique line_id. Monetary
 * values remain PostgreSQL numeric; this function does not post to the ledger.
 */
export async function classifyPostingLines(tx: DatabaseExecutor, baseCurrency: string | null): Promise<Record<string, unknown>[]> {
  const result = await tx.query(postingClassificationSql, [baseCurrency]);
  return result.rows;
}

export const postingClassificationSql = `WITH lines AS (
      SELECT line_id, nh_dk, ma_nt, ps_no_nt, ps_co_nt, dien_giai, dien_giaii,
        CASE WHEN ps_no <> 0 OR ps_no_nt <> 0 THEN 1 ELSE 0 END AS isdebit
      FROM pg_temp.awa_pk1_post_source
    ), counts AS (
      SELECT *, count(*) OVER (PARTITION BY nh_dk) AS group_size,
        count(*) FILTER (WHERE isdebit = 1) OVER (PARTITION BY nh_dk) AS debit_size,
        count(*) FILTER (WHERE isdebit = 0) OVER (PARTITION BY nh_dk) AS credit_size
      FROM lines
    ), flags AS (
      SELECT *, CASE WHEN nh_dk IS NOT NULL AND isdebit = 1 AND (debit_size = 1 OR credit_size = 1)
        THEN 1 ELSE 0 END AS isheader
      FROM counts
    )
    SELECT line_id, isdebit, isheader,
      CASE WHEN nh_dk IS NULL THEN 0 ELSE group_size END AS grcount,
      CASE WHEN nh_dk IS NULL THEN 0 ELSE debit_size END AS sgb,
      CASE WHEN nh_dk IS NULL THEN 999 ELSE count(*) OVER (PARTITION BY nh_dk, isheader) END AS countps,
      CASE WHEN ma_nt = $1::citext THEN 0 ELSE ps_no_nt END AS ps_no_nt,
      CASE WHEN ma_nt = $1::citext THEN 0 ELSE ps_co_nt END AS ps_co_nt,
      CASE WHEN nh_dk IS NOT NULL AND group_size > 2 THEN dien_giaii ELSE dien_giai END AS dien_giai
    FROM flags`;
