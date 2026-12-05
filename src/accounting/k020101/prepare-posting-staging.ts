import { DatabaseExecutor } from '../../database/database.service';
import { PostingFieldLists } from './posttable-fields';

const master = ['stt_rec','ma_ct','ngay_ct','so_ct','ngay_ct0','so_ct0','ma_qs','dien_giai','ma_dvcs','ma_gd','ngay_lct','ma_nt','ty_gia','ty_giaf','status','user_id','date0','time0','user_id0'];
const detail = ['stt_rec','stt_rec0','dien_giaii','tk_i','ngay_ct0','so_ct0','so_seri0','ma_thck','han_tt','ps_no_nt','ps_no','ps_co_nt','ps_co','nh_dk','ma_kh_i'];
const tax = ['stt_rec','stt_rec0','ma_ct','ngay_ct','so_ct','ngay_ct0','so_ct0','so_seri0','mau_bc','ma_kh','ten_kh','dia_chi','ma_so_thue','ma_nt','ty_gia','ma_kho','ten_vt','so_luong','gia_nt','gia','t_tien_nt','t_tien','thue_suat','t_thue_nt','t_thue','t_tt','t_tt_nt','tk_thue_no','ma_kh2','tk_du','ghi_chu','date','time','user_id','date0','time0','user_id0','status','ma_thue','loai_ct','ma_gd','ma_ms','kh_mau_hd'];

const quote = (name: string): string => {
  if (!/^[a-z_][a-z0-9_]*$/.test(name)) throw new Error('Unsupported PK1 staging field');
  return `"${name}"`;
};
function configured(fields: string[], standard: string[]): string[] {
  const names = fields.flatMap(value => value.split(',')).map(value => value.trim().toLowerCase());
  for (const name of names) quote(name);
  if (new Set([...standard, ...names]).size !== standard.length + names.length) throw new Error('Conflicting PK1 staging field');
  return names;
}

/** Build PK1-only temp tables from normalized source tables; caller owns the transaction. */
export async function preparePk1PostingStaging(tx: DatabaseExecutor, voucherId: string, fields: PostingFieldLists): Promise<void> {
  const config = (await tx.query<{ m_phdbf: string | null; m_ctdbf: string | null; m_ctgtdbf: string | null }>(
    'SELECT m_phdbf,m_ctdbf,m_ctgtdbf FROM dbo.dmct WHERE ma_ct=$1', ['PK1'])).rows;
  const norm = (value: string | null): string => (value ?? '').trim().toLowerCase();
  if (config.length !== 1 || norm(config[0].m_phdbf) !== 'ph11' || norm(config[0].m_ctdbf) !== 'ct11' || norm(config[0].m_ctgtdbf) !== 'ct11gt') throw new Error('Unsupported PK1 source configuration');
  const detailFields = configured(fields.detail, detail), taxFields = configured(fields.tax, tax);
  await tx.query(`DROP TABLE IF EXISTS pg_temp.awa_pk1_stage_master,pg_temp.awa_pk1_stage_detail,pg_temp.awa_pk1_stage_tax,
    pg_temp.awa_pk1_post_source,pg_temp.awa_pk1_tax_master,pg_temp.awa_pk1_tax_detail,
    pg_temp.awa_pk1_payment_header,pg_temp.awa_pk1_payment_detail`, []);
  await tx.query(`CREATE TEMP TABLE awa_pk1_stage_master ON COMMIT DROP AS SELECT *,ngay_ct AS ngay_ct0,so_ct AS so_ct0,so_ct AS so_seri0 FROM dbo.ph11 WHERE false`, []);
  await tx.query('CREATE TEMP TABLE awa_pk1_stage_detail ON COMMIT DROP AS SELECT * FROM dbo.ct11 WHERE false', []);
  await tx.query('CREATE TEMP TABLE awa_pk1_stage_tax ON COMMIT DROP AS SELECT * FROM dbo.ct11gt WHERE false', []);
  await tx.query(`INSERT INTO pg_temp.awa_pk1_stage_master (${master.map(quote).join(', ')})
    SELECT stt_rec,ma_ct,ngay_ct,so_ct,timestamp '1900-01-01','',ma_qs,dien_giai,ma_dvcs,ma_gd,ngay_lct,ma_nt,ty_gia,ty_giaf,status,user_id,date0,time0,user_id0
    FROM dbo.ph11 WHERE stt_rec=$1::dbo.udt_para_ma_dm`, [voucherId]);
  const detailColumns = [...detail, ...detailFields];
  await tx.query(`INSERT INTO pg_temp.awa_pk1_stage_detail (${detailColumns.map(quote).join(', ')})
    SELECT ${detailColumns.map(quote).join(', ')} FROM dbo.ct11 WHERE stt_rec=$1::dbo.udt_para_ma_dm`, [voucherId]);
  const taxColumns = [...tax, ...taxFields];
  await tx.query(`INSERT INTO pg_temp.awa_pk1_stage_tax (${taxColumns.map(quote).join(', ')})
    SELECT ${taxColumns.map(quote).join(', ')} FROM dbo.ct11gt WHERE stt_rec=$1::dbo.udt_para_ma_dm AND rtrim(so_ct0::text) <> ''`, [voucherId]);
  for (const [name, excluded] of [['awa_pk1_stage_master',['id','row_id']], ['awa_pk1_stage_detail',['id','ngay_ct0']], ['awa_pk1_stage_tax',['id']]] as const) {
    const attrs = await tx.query<{ name: string; category: string; type: string }>(`SELECT a.attname AS name,b.typcategory AS category,b.typname AS type
      FROM pg_attribute a JOIN pg_type t ON t.oid=a.atttypid JOIN pg_type b ON b.oid=CASE WHEN t.typtype='d' THEN t.typbasetype ELSE t.oid END
      WHERE a.attrelid=to_regclass($1) AND a.attnum>0 AND NOT a.attisdropped AND a.attidentity='' AND a.attgenerated=''
        AND (b.typcategory IN ('N','B') OR b.typname IN ('citext','text','varchar','bpchar','date')) ORDER BY a.attnum`, [`pg_temp.${name}`]);
    const updates = attrs.rows.filter(a => !(excluded as readonly string[]).includes(a.name.toLowerCase())).map(a => {
      const column = quote(a.name); const fallback = a.category === 'N' ? '0' : a.category === 'B' ? 'false' : a.type === 'date' ? "'1900-01-01'" : "''";
      return `${column}=COALESCE(${column},${fallback})`;
    });
    if (updates.length) await tx.query(`UPDATE pg_temp.${quote(name)} SET ${updates.join(', ')}`, []);
  }
  await tx.query('CREATE TEMP TABLE awa_pk1_tax_master ON COMMIT DROP AS SELECT * FROM pg_temp.awa_pk1_stage_master', []);
  await tx.query('CREATE TEMP TABLE awa_pk1_tax_detail ON COMMIT DROP AS SELECT * FROM pg_temp.awa_pk1_stage_tax', []);
  await tx.query('CREATE TEMP TABLE awa_pk1_payment_header ON COMMIT DROP AS SELECT * FROM pg_temp.awa_pk1_stage_master', []);
  await tx.query('CREATE TEMP TABLE awa_pk1_payment_detail ON COMMIT DROP AS SELECT * FROM pg_temp.awa_pk1_stage_detail', []);
  await tx.query(`CREATE TEMP TABLE awa_pk1_post_source ON COMMIT DROP AS SELECT row_number() OVER () AS line_id,ph.*,
    ct.stt_rec0,ct.ps_no_nt,ct.ps_no,ct.ps_co_nt,ct.ps_co,ct.tk_i AS tk,ct.tk_i AS tk_du,ct.ma_kh_i,ct.dien_giaii,
    ph.dien_giai AS dien_giai0,ct.nh_dk,ct.ngay_ct0 AS ngay_hd,ct.so_ct0 AS so_hd,ct.so_seri0 AS so_seri_hd
    ${detailFields.map(field => `,ct.${quote(field)}`).join('')}
    FROM pg_temp.awa_pk1_stage_master ph JOIN pg_temp.awa_pk1_stage_detail ct ON ph.stt_rec=ct.stt_rec`, []);
}
