import { DatabaseExecutor } from '../../database/database.service';

/** Apply SetSoct within the caller's transaction. Numeric conversion avoids its PostgreSQL 42804 assignment error. */
export async function setVoucherBookNumber(tx: DatabaseExecutor, book: string | null, number: string | null): Promise<void> {
  const blank = await tx.query<{ blank: boolean }>("SELECT rtrim(COALESCE($1::dbo.udt_para_ma_dm::text,'')) = '' AS blank", [number]);
  if (blank.rows[0].blank) {
    await tx.query('UPDATE dbo.dmqs SET so_ct=0 WHERE ma_qs=$1::dbo.udt_para_ma_dm', [book]);
    return;
  }
  // The source routine loops without ORDER BY and assigns each row in turn.
  const rows = await tx.query<{ transform: string | null }>('SELECT transform FROM dbo.dmqs WHERE ma_qs=$1::dbo.udt_para_ma_dm', [book]);
  const transform = rows.rows.length ? rows.rows[rows.rows.length - 1].transform : null;
  const result = await tx.query<{ number: string | null; valid: boolean }>(`WITH p AS (
      SELECT $1::dbo.udt_para_ma_dm::text AS number, $2::citext::text AS transform
    ), candidate AS (
      SELECT CASE WHEN lower(btrim(number, ' ')) LIKE lower(btrim(substr(transform, 1, strpos(transform, '{') - 1), ' ') || '%')
        AND lower(btrim(number, ' ')) LIKE lower('%' || btrim(substr(transform, strpos(transform, '}') + 1, length(transform) - strpos(transform, '}')), ' '))
        THEN substr(btrim(number, ' '), length(substr(transform, 1, strpos(transform, '{'))),
          length(btrim(number, ' ')) - length(substr(transform, 1, strpos(transform, '{'))) - length(substr(transform, strpos(transform, '}'), length(transform) - strpos(transform, '}') + 1)) + 2)
        ELSE NULL END AS number FROM p
    ) SELECT number, number IS NOT NULL AND number NOT SIMILAR TO '%[^0-9]%' AS valid FROM candidate`, [number, transform]);
  const parsed = result.rows[0];
  if (!parsed?.valid) return;
  // The source takes MAX of citext first, then casts; this can differ from numeric MAX.
  const max = await tx.query<{ value: string | null }>(`SELECT max(so_ct)::numeric(16,0)::text AS value FROM dbo.cthhd
    WHERE ma_qs LIKE $1::dbo.udt_para_ma_dm AND COALESCE(so_ct, '')::citext NOT LIKE ''`, [book]);
  // Direct casting is intentional: the copied routine assigns citext to numeric and fails in this branch.
  await tx.query(`UPDATE dbo.dmqs SET so_ct=CASE WHEN $2::numeric(16,0) <= $3::numeric(16,0)
      THEN $3::numeric(16,0) ELSE $2::numeric(16,0) END WHERE ma_qs=$1::dbo.udt_para_ma_dm`, [book, parsed.number, max.rows[0].value]);
}
