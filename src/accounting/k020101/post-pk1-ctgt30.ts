import { DatabaseExecutor } from '../../database/database.service';

export interface Pk1TaxPostingFields {
  /** Ordered field_gt names from posttable. */
  taxFields: string[];
  /** Ordered field_ct00 names from posttable. */
  ledgerFields: string[];
  baseCurrency: string | null;
}

function identifier(value: string): string {
  if (!/^[a-z_][a-z0-9_]*$/.test(value)) throw new Error('Unsupported PK1 tax posting field');
  return `"${value}"`;
}

/** Insert the tax projection of GLCTPK1-Post;4. The caller owns both staging
 * tables, their contents, and the encompassing transaction. The fields must be
 * resolved from posttable in its observed order. */
export async function insertPk1Ctgt30(tx: DatabaseExecutor, config: Pk1TaxPostingFields): Promise<number> {
  if (config.baseCurrency === null) throw new Error('Missing base currency for PK1 tax posting');
  const taxFields = config.taxFields.map(field => field.trim().toLowerCase());
  const ledgerFields = config.ledgerFields.map(field => field.trim().toLowerCase());
  for (const name of [...taxFields, ...ledgerFields]) identifier(name);
  if (new Set(taxFields).size !== taxFields.length) throw new Error('Duplicate PK1 tax posting field');

  const columns: Record<string, string> = {
    stt_rec: 'ph.stt_rec', stt_rec0: 'ctgt.stt_rec0', ma_dvcs: 'ph.ma_dvcs', mau_bc: 'ctgt.mau_bc',
    ma_ct: 'ph.ma_ct', ngay_lct: 'ph.ngay_lct', ngay_ct: 'ph.ngay_ct', ma_qs: 'ph.ma_qs', so_ct: 'ph.so_ct',
    ngay_ct0: 'ctgt.ngay_ct0', so_ct0: 'ctgt.so_ct0', so_seri0: 'ctgt.so_seri0', ma_kh: 'ctgt.ma_kh',
    ten_kh: 'ctgt.ten_kh', dia_chi: 'ctgt.dia_chi', ma_so_thue: 'ctgt.ma_so_thue', ma_nt: 'ph.ma_nt',
    ty_gia: 'ph.ty_gia', ty_giaf: 'ph.ty_giaf', ten_vt: 'ctgt.ten_vt', so_luong: 'ctgt.so_luong',
    gia_nt: 'CASE WHEN ph.ma_nt = $1::dbo.udt_ma_nt THEN 0 ELSE ctgt.gia_nt END', gia: 'ctgt.gia',
    t_tien_nt: 'CASE WHEN ph.ma_nt = $1::dbo.udt_ma_nt THEN 0 ELSE ctgt.t_tien_nt END', t_tien: 'ctgt.t_tien',
    thue_suat0: 'ctgt.thue_suat', thue_suat: 'ctgt.thue_suat',
    t_thue_nt: 'CASE WHEN ph.ma_nt = $1::dbo.udt_ma_nt THEN 0 ELSE ctgt.t_thue_nt END', t_thue: 'ctgt.t_thue',
    tk_thue_no: 'ctgt.tk_thue_no', ma_kh2: 'ctgt.ma_kh2', tk_du: 'ctgt.tk_du', ghi_chu: 'ctgt.ghi_chu',
    ma_kho: 'ctgt.ma_kho', ma_thue: 'ctgt.ma_thue', ma_gd: 'ph.ma_gd', ma_ms: 'ctgt.ma_ms', kh_mau_hd: 'ctgt.kh_mau_hd',
    date: 'clock_timestamp()::date', time: "to_char(clock_timestamp(), 'HH24:MI:SS')", user_id: 'ph.user_id',
    date0: 'ph.date0', time0: 'ph.time0', user_id0: 'ph.user_id0', status: 'ph.status',
  };
  for (const field of taxFields) {
    if (Object.hasOwn(columns, field)) throw new Error('Conflicting PK1 tax posting field');
    columns[field] = `ctgt.${identifier(field)}`;
  }
  for (const field of ledgerFields) {
    const source = taxFields.find(candidate => new RegExp(`^${candidate.replace(/_i/g, '').replace(/_/g, '.')}$`, 'i').test(field));
    // Sequential updates in the legacy helper can overwrite a later source.
    // Reject that configuration until its order-dependent behavior is verified.
    if (source && field !== source && taxFields.includes(field)) throw new Error('Unsupported overlapping PK1 tax field mapping');
    if (source) columns[field] = `ctgt.${identifier(source)}`;
    // changefreecodeintable creates absent fields as NULL; use the target
    // column type so a numeric target does not receive an explicit citext.
    else if (!Object.hasOwn(columns, field)) columns[field] = `(NULL::dbo.ctgt30).${identifier(field)}`;
  }
  const target = await tx.query<{ name: string }>(`SELECT attname AS name FROM pg_attribute
    WHERE attrelid='dbo.ctgt30'::regclass AND attnum > 0 AND NOT attisdropped AND attidentity=''`, []);
  const targetNames = new Set(target.rows.map(row => row.name.toLowerCase()));
  const inserted = Object.keys(columns).filter(name => targetNames.has(name));
  if (!inserted.length) throw new Error('Missing CTGT30 posting columns');
  const result = await tx.query(`INSERT INTO dbo.ctgt30 (${inserted.map(identifier).join(', ')})
    SELECT ${inserted.map(name => columns[name]).join(', ')}
    FROM pg_temp.awa_pk1_tax_master ph JOIN pg_temp.awa_pk1_tax_detail ctgt ON ph.stt_rec=ctgt.stt_rec`, [config.baseCurrency]);
  return result.rowCount ?? 0;
}
