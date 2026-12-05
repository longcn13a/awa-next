import { DatabaseExecutor } from '../../database/database.service';
import { Pk1ReceivablePosting } from './post-pk1-cttt20';

const identifier = (name: string): string => {
  if (!/^[a-z_][a-z0-9_]*$/.test(name)) throw new Error('Unsupported PK1 payable field');
  return `"${name}"`;
};

/** The caller provides prepared header/detail temp tables and owns the transaction. */
export async function insertPk1Payables(tx: DatabaseExecutor, config: Pk1ReceivablePosting): Promise<number> {
  const detailFields = config.detailFields.map(field => field.trim().toLowerCase());
  const ledgerFields = config.ledgerFields.map(field => field.trim().toLowerCase());
  for (const field of [...detailFields, ...ledgerFields]) identifier(field);
  if (new Set(detailFields).size !== detailFields.length || new Set(ledgerFields).size !== ledgerFields.length) throw new Error('Duplicate PK1 payable field');
  const workstations = await tx.query<{ workstation: string | null }>(`SELECT substr(value, 1, 1) AS workstation FROM dbo.options WHERE lower(rtrim(name))=lower('M_WS_ID')`, []);
  const workstation = workstations.rows.at(-1)?.workstation ?? 'A';
  const max = await tx.query<{ n: number }>(`SELECT COALESCE(max(CAST(substr(stt_rec, 2, length(stt_rec)-4) AS integer)), 0)::integer AS n
    FROM dbo.cttt30 WHERE ma_ct='PK1'::citext AND ma_tt=0`, []);
  const sizes = await tx.query<{ size: number }>(`SELECT COALESCE((SELECT max_length FROM tsqlcompat.mssql_columns
    WHERE table_name='cttt30' AND column_name='so_ct0'), 0)::integer AS size`, []);
  const columns: Record<string, string> = {
    // Correct the migrated routine's repeated first ID: allocate one new value per row.
    stt_rec: `$3::text || lpad((last_id + rn)::text, 7, '0') || 'PK1'`,
    stt_rec_pn: 'ph_stt_rec', stt_rec_tt: "''", ma_ct: 'ph_ma_ct', ma_qs: 'ph_ma_qs', ngay_ct: 'ph_ngay_ct', so_ct: 'ph_so_ct',
    so_seri: "right(repeat(' ', $4::integer) || btrim(ct_so_seri0::text, ' '), $4::integer)", ngay_ct0: 'ct_ngay_ct0',
    so_ct0: "right(repeat(' ', $4::integer) || btrim(ct_so_ct0::text, ' '), $4::integer)",
    dien_giai: 'ph_dien_giai', ma_kh: 'ct_ma_kh_i', tk: 'ct_tk_i', ty_gia: 'ph_ty_gia', ty_giaf: 'ph_ty_giaf', ma_nt: 'tk_ma_nt',
    t_tien_nt: "CASE WHEN tk_ma_nt IS NULL OR tk_ma_nt='' OR tk_ma_nt=$1::citext THEN 0 ELSE ct_ps_co_nt END", t_tien: 'ct_ps_co',
    t_tien_nt0: "CASE WHEN tk_ma_nt IS NULL OR tk_ma_nt='' OR tk_ma_nt=$1::citext THEN 0 ELSE ct_ps_co_nt END", t_tien0: 'ct_ps_co',
    t_thue_nt: '0', t_thue: '0', t_tt_nt: "CASE WHEN tk_ma_nt IS NULL OR tk_ma_nt='' OR tk_ma_nt=$1::citext THEN 0 ELSE ct_ps_co_nt END", t_tt: 'ct_ps_co',
    t_tt_nt1: '0', t_tt1: '0', t_tt_nt0: "CASE WHEN tk_ma_nt IS NULL OR tk_ma_nt='' OR tk_ma_nt=$1::citext THEN 0 ELSE ct_ps_co_nt END", t_tt0: 'ct_ps_co',
    tien_hd: 'CASE WHEN tk_ma_nt=$1::citext THEN ct_ps_co ELSE ct_ps_co_nt END', ma_tt: '0', ma_thck: 'ct_ma_thck', tat_toan: '0', han_tt: 'ct_han_tt',
    ma_gd: 'ph_ma_gd', ma_dvcs: 'ph_ma_dvcs', date: 'current_date', time: "to_char(clock_timestamp(), 'HH24:MI:SS')",
    user_id: 'ph_user_id', date0: 'ph_date0', time0: 'ph_time0', user_id0: 'ph_user_id0', status: 'ph_status',
  };
  for (const field of detailFields) {
    if (Object.hasOwn(columns, field)) throw new Error('Conflicting PK1 payable detail field');
    columns[field] = `src.${identifier('ct_' + field)}`;
  }
  for (const field of ledgerFields) {
    const source = detailFields.find(detail => new RegExp(`^${detail.replace(/_i/g, '').replace(/_/g, '.')}$`, 'i').test(field));
    if (source) columns[field] = `src.${identifier('ct_' + source)}`;
    else if (!Object.hasOwn(columns, field)) columns[field] = 'NULL';
  }
  const target = await tx.query<{ name: string }>(`SELECT attname AS name FROM pg_attribute WHERE attrelid='dbo.cttt30'::regclass
    AND attnum>0 AND NOT attisdropped AND attidentity='' ORDER BY attnum`, []);
  const selected = target.rows.map(row => row.name).filter(name => Object.hasOwn(columns, name));
  if (!selected.length) throw new Error('Missing CTTT30 posting columns');
  // The legacy numbering follows physical temp-row order; concurrent calls remain unprotected.
  const sourceSql = `WITH src AS (
    SELECT ph.stt_rec AS ph_stt_rec, ph.ma_ct AS ph_ma_ct, ph.ma_qs AS ph_ma_qs, ph.ngay_ct AS ph_ngay_ct,
      ph.so_ct AS ph_so_ct, ph.dien_giai AS ph_dien_giai, ph.ty_gia AS ph_ty_gia, ph.ty_giaf AS ph_ty_giaf,
      ph.ma_gd AS ph_ma_gd, ph.ma_dvcs AS ph_ma_dvcs, ph.user_id AS ph_user_id, ph.date0 AS ph_date0,
      ph.time0 AS ph_time0, ph.user_id0 AS ph_user_id0, ph.status AS ph_status,
      ct.ngay_ct0 AS ct_ngay_ct0, ct.so_ct0 AS ct_so_ct0, ct.so_seri0 AS ct_so_seri0, ct.ma_kh_i AS ct_ma_kh_i,
      ct.tk_i AS ct_tk_i, ct.ps_co AS ct_ps_co, ct.ps_co_nt AS ct_ps_co_nt, ct.ma_thck AS ct_ma_thck, ct.han_tt AS ct_han_tt,
      tk.ma_nt AS tk_ma_nt, $5::integer AS last_id, row_number() OVER () AS rn
      ${detailFields.map(field => `, ct.${identifier(field)} AS ${identifier('ct_' + field)}`).join('')}
    FROM pg_temp.awa_pk1_payment_header ph JOIN pg_temp.awa_pk1_payment_detail ct ON ph.stt_rec=ct.stt_rec
    LEFT JOIN dbo.dmtk tk ON ct.tk_i=tk.tk
    WHERE ct.ngay_ct0 IS NOT NULL AND ct.ngay_ct0 <> timestamp '1900-01-01'
      AND ph.ngay_ct IS NOT NULL AND ph.ngay_ct <> timestamp '1900-01-01'
      AND rtrim(COALESCE(right(repeat(' ', $4::integer) || btrim(ct.so_ct0::text, ' '), $4::integer), '')) <> '' AND rtrim(ct.ma_kh_i::text) <> ''
      AND EXISTS (SELECT 1 FROM regexp_split_to_table(rtrim($2::text), ',') parts(item)
        WHERE $2::text IS NOT NULL AND rtrim($2::text) <> '' AND ct.tk_i::text ILIKE parts.item || '%')
      AND ct.tk_i IN (SELECT d.tk FROM dbo.dmtk d WHERE d.nh_tk0 IN (SELECT ma_nh FROM dbo.dmnhtk0 WHERE cong_no='2'))
      AND ct.ps_co > 0)`;
  const values = [config.baseCurrency, config.accountPrefixes, workstation, sizes.rows[0].size, max.rows[0].n];
  // The copied procedure emits duplicate IDs for multiple staged rows. The
  // corrected sequence below must fit the original 11-character identifier.
  const count = await tx.query<{ n: string }>(`${sourceSql} SELECT count(*)::text AS n FROM src WHERE $1::citext IS NOT DISTINCT FROM $1::citext AND $3::text IS NOT DISTINCT FROM $3::text`, values);
  const numberOfRows = Number(count.rows[0].n);
  if (!Number.isSafeInteger(numberOfRows) || numberOfRows < 0 || (numberOfRows > 0 && (workstation.length !== 1 || max.rows[0].n < 0 || max.rows[0].n + numberOfRows > 9999999))) throw new Error('PK1 payable numbering exceeds supported identifier');
  if (numberOfRows) {
    const collision = await tx.query<{ exists: boolean }>(`SELECT EXISTS (
      SELECT 1 FROM generate_series(1,$1::integer) AS seq(n)
      JOIN dbo.cttt30 existing ON existing.stt_rec = ($2::text || lpad(($3::bigint+seq.n)::text,7,'0') || 'PK1')::citext
    ) AS exists`, [numberOfRows, workstation, max.rows[0].n]);
    if (collision.rows[0].exists) throw new Error('PK1 payable identifier already exists');
  }
  const result = await tx.query(`${sourceSql} INSERT INTO dbo.cttt30 (${selected.map(identifier).join(', ')}) SELECT ${selected.map(name => columns[name]).join(', ')} FROM src`, values);
  return result.rowCount ?? 0;
}
