import { DatabaseExecutor } from '../../database/database.service';

/** Rebuild PK1's cthhd entry; the caller must provide a transaction. */
export async function postPk1InvoiceNumber(tx: DatabaseExecutor, voucherId: string | null): Promise<void> {
  const masters = await tx.query<{ ma_qs: string | null; so_ct: string | null }>(
    'SELECT ma_qs, so_ct FROM dbo.ph11 WHERE stt_rec=$1::dbo.udt_para_ma_dm', [voucherId],
  );
  await tx.query("DELETE FROM dbo.cthhd WHERE stt_rec=$1::dbo.udt_para_ma_dm AND ma_ct LIKE 'PK1'", [voucherId]);
  if (!masters.rows.length) return;
  const master = masters.rows[masters.rows.length - 1];
  const books = await tx.query<{ transform: string | null }>('SELECT transform FROM dbo.dmqs WHERE ma_qs=$1::dbo.udt_para_ma_dm', [master.ma_qs]);
  const format = books.rows.length ? books.rows[books.rows.length - 1].transform : null;
  const parsed = await tx.query<{ value: string | null; valid: boolean }>(`WITH p AS (
      SELECT $1::dbo.udt_para_ma_dm::text AS number, $2::citext::text AS transform
    ), candidate AS (
      SELECT CASE WHEN lower(btrim(number, ' ')) LIKE lower(btrim(substr(transform, 1, strpos(transform, '{') - 1), ' ') || '%')
        AND lower(btrim(number, ' ')) LIKE lower('%' || btrim(substr(transform, strpos(transform, '}') + 1, length(transform) - strpos(transform, '}')), ' '))
        THEN substr(btrim(number, ' '), length(substr(transform, 1, strpos(transform, '{'))),
          length(btrim(number, ' ')) - length(substr(transform, 1, strpos(transform, '{'))) - length(substr(transform, strpos(transform, '}'), length(transform) - strpos(transform, '}') + 1)) + 2)
        ELSE NULL END AS value FROM p
    ) SELECT value, value IS NOT NULL AND value NOT SIMILAR TO '%[^0-9]%' AS valid FROM candidate`, [master.so_ct, format]);
  if (!parsed.rows[0]?.valid) return;
  await tx.query(`INSERT INTO dbo.cthhd(stt_rec,ma_ct,ma_qs,ngay_ct,so_ct,tt_huy,so_ct1,so_ct2,so_luong)
    SELECT $1::dbo.udt_para_ma_dm, 'PK1', $2::dbo.udt_para_ma_dm, ngay_ct, $3::dbo.udt_para_ma_dm, 1, NULL, NULL, 1
    FROM dbo.ph11 WHERE stt_rec=$1::dbo.udt_para_ma_dm`, [voucherId, master.ma_qs, parsed.rows[0].value]);
}
