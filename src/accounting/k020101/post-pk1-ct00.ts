import { DatabaseExecutor } from '../../database/database.service';
import { postingClassificationSql } from './classify-posting-lines';

export interface Pk1PostingFields {
  detailFields: string[];
  ledgerFields: string[];
  postDetailType: boolean;
  baseCurrency: string | null;
}

const ident = (name: string): string => {
  if (!/^[a-z_][a-z0-9_]*$/.test(name)) throw new Error('Unsupported PK1 posting field');
  return `"${name}"`;
};
const matchesLegacyField = (ledger: string, detail: string): boolean => {
  const pattern = detail.replace(/_i/g, '').replace(/_/g, '.');
  return new RegExp(`^${pattern}$`, 'i').test(ledger);
};

/**
 * Write the two CT00 projections from GLCTPK1-Post;2. The caller creates
 * pg_temp.awa_pk1_post_source from the joined PK1 header and detail, including
 * a unique line_id and all columns required by the original procedure. Field
 * lists must be derived from posttable metadata, in its observed order.
 * The caller owns the transaction and all surrounding posting steps.
 */
export async function insertPk1Ct00(tx: DatabaseExecutor, config: Pk1PostingFields): Promise<number> {
  const detailFields = config.detailFields.map(field => field.trim().toLowerCase());
  const ledgerFields = config.ledgerFields.map(field => field.trim().toLowerCase());
  for (const field of [...detailFields, ...ledgerFields]) ident(field);
  if (new Set(detailFields).size !== detailFields.length || new Set(ledgerFields).size !== ledgerFields.length) throw new Error('Duplicate PK1 posting field');

  const header: Record<string, string> = {
    stt_rec: 'ct.stt_rec', stt_rec0: 'CASE WHEN ph.sgb > 1 THEN ph.stt_rec0 ELSE ct.stt_rec0 END',
    ma_dvcs: 'ct.ma_dvcs', ma_gd: 'ct.ma_gd', ma_bpht: 'ct.ma_bpht', ma_qs: 'ct.ma_qs', ma_ct: 'ct.ma_ct',
    ngay_ct: 'ct.ngay_ct', so_ct: 'ct.so_ct', ngay_lct: 'ct.ngay_lct',
    ngay_ct0: 'CASE WHEN ph.ngay_hd IS NULL THEN CASE WHEN ph.sgb > 1 THEN ph.ngay_hd ELSE ct.ngay_hd END ELSE ph.ngay_hd END',
    so_ct0: "CASE WHEN rtrim(ph.so_hd::text) = '' THEN CASE WHEN ph.sgb > 1 THEN ph.so_hd ELSE ct.so_hd END ELSE ph.so_hd END",
    so_seri0: "CASE WHEN rtrim(ph.so_seri_hd::text) = '' THEN CASE WHEN ph.sgb > 1 THEN ph.so_seri_hd ELSE ct.so_seri_hd END ELSE ph.so_seri_hd END",
    tk: 'ph.tk', tk_du: 'ct.tk_du',
    ma_kh: "CASE WHEN rtrim(ph.ma_kh_i::text) = '' THEN CASE WHEN ph.sgb > 1 THEN ph.ma_kh_i ELSE ct.ma_kh_i END ELSE ph.ma_kh_i END",
    dien_giai: "CASE WHEN ph.countps > 1 THEN CASE WHEN rtrim(ph.dien_giaii::text) = '' THEN ct.dien_giaii ELSE ph.dien_giaii END ELSE CASE WHEN ct.countps > 1 THEN CASE WHEN rtrim(ct.dien_giaii::text) = '' THEN ph.dien_giaii ELSE ct.dien_giaii END ELSE ph.dien_giaii END END",
    dien_giai0: 'ct.dien_giai0', nh_dk: 'ct.nh_dk', nh_dkc: 'ct.nh_dk', ma_nt: 'ct.ma_nt',
    ps_no: 'CASE WHEN ph.sgb > 1 THEN ph.ps_no ELSE ct.ps_co END', ps_co: 'CASE WHEN ph.sgb > 1 THEN ph.ps_co ELSE ct.ps_no END',
    ps_no_nt: 'CASE WHEN ph.sgb > 1 THEN ph.post_ps_no_nt ELSE ct.post_ps_co_nt END', ps_co_nt: 'CASE WHEN ph.sgb > 1 THEN ph.post_ps_co_nt ELSE ct.post_ps_no_nt END',
    ty_gia: 'ct.ty_gia', ty_giaf: 'ct.ty_giaf', ct_nxt: '0', date: 'current_date', time: "to_char(clock_timestamp(), 'HH24:MI:SS')",
    user_id: 'ct.user_id', date0: 'ct.date0', time0: 'ct.time0', user_id0: 'ct.user_id0', status: 'ct.status',
  };
  const detail: Record<string, string> = { ...header,
    ngay_ct0: 'CASE WHEN ct.ngay_hd IS NULL THEN CASE WHEN ph.sgb > 1 THEN ph.ngay_hd ELSE ct.ngay_hd END ELSE ct.ngay_hd END',
    so_ct0: "CASE WHEN rtrim(ct.so_hd::text) = '' THEN CASE WHEN ph.sgb > 1 THEN ph.so_hd ELSE ct.so_hd END ELSE ct.so_hd END",
    so_seri0: "CASE WHEN rtrim(ct.so_seri_hd::text) = '' THEN CASE WHEN ph.sgb > 1 THEN ph.so_seri_hd ELSE ct.so_seri_hd END ELSE ct.so_seri_hd END",
    tk: 'ct.tk', tk_du: 'ph.tk_du',
    ma_kh: config.postDetailType
      ? "CASE WHEN rtrim(ct.ma_kh_i::text) = '' THEN CASE WHEN ph.sgb > 1 THEN ph.ma_kh_i ELSE CASE WHEN coalesce(ct.ma_kh_i::text,'') = '' THEN ph.ma_kh_i ELSE ct.ma_kh_i END END ELSE ct.ma_kh_i END"
      : "CASE WHEN rtrim(ct.ma_kh_i::text) = '' THEN CASE WHEN ph.sgb > 1 THEN ph.ma_kh_i ELSE ct.ma_kh_i END ELSE ct.ma_kh_i END",
    dien_giai: "CASE WHEN ct.countps > 1 THEN CASE WHEN rtrim(ct.dien_giaii::text) = '' THEN ph.dien_giaii ELSE ct.dien_giaii END ELSE CASE WHEN ph.countps > 1 THEN CASE WHEN rtrim(ph.dien_giaii::text) = '' THEN ct.dien_giaii ELSE ph.dien_giaii END ELSE ct.dien_giaii END END",
    ps_no: 'CASE WHEN ph.sgb > 1 THEN ph.ps_co ELSE ct.ps_no END', ps_co: 'CASE WHEN ph.sgb > 1 THEN ph.ps_no ELSE ct.ps_co END',
    ps_no_nt: 'CASE WHEN ph.sgb > 1 THEN ph.post_ps_co_nt ELSE ct.post_ps_no_nt END', ps_co_nt: 'CASE WHEN ph.sgb > 1 THEN ph.post_ps_no_nt ELSE ct.post_ps_co_nt END',
  };
  for (const source of detailFields) {
    if (Object.hasOwn(header, source)) throw new Error('Conflicting PK1 detail field');
    const col = ident(source);
    header[source] = config.postDetailType ? `CASE WHEN rtrim(ph.${col}::text) = '' THEN ct.${col} ELSE ph.${col} END` : `ph.${col}`;
    detail[source] = config.postDetailType ? `CASE WHEN rtrim(ct.${col}::text) = '' THEN ph.${col} ELSE ct.${col} END` : `ct.${col}`;
  }
  for (const target of ledgerFields) {
    const source = detailFields.find(field => matchesLegacyField(target, field));
    if (!source) { if (!(target in header)) { header[target] = 'NULL'; detail[target] = 'NULL'; } continue; }
    const col = ident(source);
    header[target] = config.postDetailType ? `CASE WHEN rtrim(ph.${col}::text) = '' THEN ct.${col} ELSE ph.${col} END` : `ph.${col}`;
    detail[target] = config.postDetailType ? `CASE WHEN rtrim(ct.${col}::text) = '' THEN ph.${col} ELSE ct.${col} END` : `ct.${col}`;
  }
  const target = await tx.query<{ name: string }>(`SELECT attname AS name FROM pg_attribute
    WHERE attrelid='dbo.ct00'::regclass AND attnum>0 AND NOT attisdropped AND attidentity='' ORDER BY attnum`, []);
  const columns = target.rows.map(row => row.name).filter(name => Object.hasOwn(header, name));
  if (!columns.length) throw new Error('Missing CT00 posting columns');
  // Untyped NULL in both UNION branches resolves to text; take the field from
  // a NULL CT00 composite so PostgreSQL retains each destination column type.
  const projection = (values: Record<string, string>): string => columns.map(column => values[column] === 'NULL'
    ? `(NULL::dbo.ct00).${ident(column)}` : values[column]).join(', ');
  const result = await tx.query(`WITH classification AS (${postingClassificationSql}), lines AS (
      SELECT s.*, c.isdebit, c.isheader, c.grcount, c.sgb, c.countps,
        c.ps_no_nt AS post_ps_no_nt, c.ps_co_nt AS post_ps_co_nt
      FROM pg_temp.awa_pk1_post_source s JOIN classification c USING (line_id)
    ), master AS (SELECT * FROM lines WHERE isheader=1), detail AS (SELECT * FROM lines WHERE isheader=0)
    INSERT INTO dbo.ct00 (${columns.map(ident).join(', ')})
    SELECT ${projection(header)} FROM detail ct LEFT JOIN master ph ON ct.nh_dk=ph.nh_dk
    UNION ALL SELECT ${projection(detail)} FROM detail ct LEFT JOIN master ph ON ct.nh_dk=ph.nh_dk`, [config.baseCurrency]);
  return result.rowCount ?? 0;
}
