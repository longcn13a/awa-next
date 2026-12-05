import { DatabaseExecutor } from '../../database/database.service';

export interface Pk1ReceivablePosting {
  baseCurrency: string | null;
  accountPrefixes: string | null;
  detailFields: string[];
  ledgerFields: string[];
}

const identifier = (name: string): string => {
  if (!/^[a-z_][a-z0-9_]*$/.test(name)) throw new Error('Unsupported PK1 receivable field');
  return `"${name}"`;
};

/**
 * Post GLCTPK1-Post;20 from the already prepared PK1 header and detail tables.
 * The caller owns both pg_temp.awa_pk1_payment_header and
 * pg_temp.awa_pk1_payment_detail, the surrounding transaction, and the removal
 * of previous rows. Field lists must come from the posttable metadata.
 */
export async function insertPk1Receivables(tx: DatabaseExecutor, config: Pk1ReceivablePosting): Promise<number> {
  const detailFields = config.detailFields.map(field => field.trim().toLowerCase());
  const ledgerFields = config.ledgerFields.map(field => field.trim().toLowerCase());
  for (const field of [...detailFields, ...ledgerFields]) identifier(field);
  if (new Set(detailFields).size !== detailFields.length || new Set(ledgerFields).size !== ledgerFields.length) throw new Error('Duplicate PK1 receivable field');

  const columns: Record<string, string> = {
    stt_rec: 'ph.stt_rec', stt_rec_tt: "''", ma_ct: 'ph.ma_ct', ma_qs: 'ph.ma_qs',
    ngay_ct0: 'ph.ngay_ct', ngay_lct: 'ph.ngay_lct', so_ct0: 'ph.so_ct', ngay_ct: 'ct.ngay_ct0',
    so_ct: "right(repeat(' ', 12) || btrim(ct.so_ct0::text, ' '), 12)", so_seri0: 'ct.so_seri0', so_seri: 'ct.so_seri0',
    dien_giai: 'ph.dien_giai', ma_kh: 'ct.ma_kh_i', tk: 'ct.tk_i', ty_gia: 'ph.ty_gia', ma_nt: 'tk.ma_nt', ty_giaf: 'ph.ty_giaf',
    t_ck_nt: '0', t_ck: '0', t_tien_nt2: 'CASE WHEN tk.ma_nt = $1::citext THEN 0 ELSE ct.ps_no_nt END',
    t_tien2: 'ct.ps_no', t_thue_nt: '0', t_thue: '0',
    t_tt_nt: 'CASE WHEN tk.ma_nt = $1::citext THEN 0 ELSE ct.ps_no_nt END', t_tt: 'ct.ps_no',
    t_tt_nt1: '0', t_tt1: '0', t_tt_nt0: 'CASE WHEN tk.ma_nt = $1::citext THEN 0 ELSE ct.ps_no_nt END', t_tt0: 'ct.ps_no',
    tien_hd: 'CASE WHEN tk.ma_nt = $1::citext THEN ct.ps_no ELSE ct.ps_no_nt END', ma_tt: '0', ma_thck: 'ct.ma_thck', tat_toan: '0',
    han_tt: 'ct.han_tt', ma_gd: 'ph.ma_gd', ma_dvcs: 'ph.ma_dvcs', date: 'current_date', time: "to_char(clock_timestamp(), 'HH24:MI:SS')",
    user_id: 'ph.user_id', date0: 'ph.date0', time0: 'ph.time0', user_id0: 'ph.user_id0', status: 'ph.status',
  };
  for (const field of detailFields) {
    if (Object.hasOwn(columns, field)) throw new Error('Conflicting PK1 receivable detail field');
    columns[field] = `ct.${identifier(field)}`;
  }
  // ILIKE in changefreecodeintable treats underscore as a wildcard.
  for (const field of ledgerFields) {
    const source = detailFields.find(detail => new RegExp(`^${detail.replace(/_i/g, '').replace(/_/g, '.')}$`, 'i').test(field));
    if (source) columns[field] = `ct.${identifier(source)}`;
    else if (!Object.hasOwn(columns, field)) columns[field] = 'NULL';
  }
  const target = await tx.query<{ name: string }>(`SELECT attname AS name FROM pg_attribute
    WHERE attrelid='dbo.cttt20'::regclass AND attnum>0 AND NOT attisdropped AND attidentity='' ORDER BY attnum`, []);
  const selected = target.rows.map(row => row.name).filter(name => Object.hasOwn(columns, name));
  if (!selected.length) throw new Error('Missing CTTT20 posting columns');
  const result = await tx.query(`INSERT INTO dbo.cttt20 (${selected.map(identifier).join(', ')})
    SELECT ${selected.map(name => columns[name]).join(', ')}
    FROM pg_temp.awa_pk1_payment_header ph JOIN pg_temp.awa_pk1_payment_detail ct ON ph.stt_rec=ct.stt_rec
    LEFT JOIN dbo.dmtk tk ON ct.tk_i=tk.tk
    WHERE ct.ngay_ct0 IS NOT NULL AND ct.ngay_ct0 <> timestamp '1900-01-01'
      AND rtrim(COALESCE(ct.so_ct0::text, '')) <> '' AND rtrim(ct.ma_kh_i::text) <> ''
      AND EXISTS (SELECT 1 FROM regexp_split_to_table(rtrim($2::text), ',') parts(item)
        WHERE $2::text IS NOT NULL AND rtrim($2::text) <> '' AND btrim(ct.tk_i::text, ' ') ILIKE btrim(parts.item, ' ') || '%')
      AND ct.tk_i IN (SELECT d.tk FROM dbo.dmtk d WHERE d.nh_tk0 IN (SELECT ma_nh FROM dbo.dmnhtk0 WHERE cong_no='1'))
      AND ct.ps_no > 0`, [config.baseCurrency, config.accountPrefixes]);
  return result.rowCount ?? 0;
}
