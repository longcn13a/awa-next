import { DatabaseExecutor } from '../../database/database.service';

type Row = Record<string, unknown>;
export interface VoucherChanges {
  sttRec: string;
  userId: number;
  now: Date;
  master: Row;
  detail: Row[];
  detailTax: Row[];
  created?: { workstation: string };
}

const masterFields = ['ma_dvcs', 'ma_ct', 'ma_gd', 'ngay_ct', 'ngay_lct', 'so_ct', 'ma_nt', 'ty_gia', 't_tien_nt', 't_tien', 'status', 'dien_giai', 'ma_qs'] as const;
const detailText = ['ma_kh_i', 'ma_vv_i', 'tk_i', 'ma_td_i', 'ma_td2_i', 'ma_td3_i', 'gc_td1_i', 'gc_td2_i', 'gc_td3_i', 'ma_sp', 'ma_phi_i', 'so_lsx_i', 'ma_bpht_i', 'ma_ku_i', 'ma_hdm_i', 'ma_td4_i', 'dien_giaii', 'ma_thck', 'nh_dk'] as const;
const detailNumber = ['ps_no_nt', 'ps_co_nt', 'ps_no', 'ps_co', 'sl_td1_i', 'sl_td2_i', 'sl_td3_i', 'han_tt'] as const;
const taxText = ['so_ct0', 'so_seri0', 'ma_kh', 'ten_kh', 'dia_chi', 'ma_so_thue', 'ma_vv', 'ten_vt', 'ma_thue', 'tk_thue_no', 'ma_td', 'ma_td2', 'ma_td3', 'ma_phi', 'ma_bpht', 'ma_ms', 'ghi_chu', 'kh_mau_hd'] as const;
const taxNumber = ['t_tien_nt', 't_tien', 'thue_suat', 't_thue_nt', 't_thue', 't_tt_nt', 't_tt'] as const;
const batchSize = 100;

// Batch only when all INSERT triggers have the exact, verified row-local body
// used by the migrated schema. Unknown/statement/constraint triggers, RLS,
// rules and partitioned tables retain the original one-statement-per-row path.
async function canBatchInsert(tx: DatabaseExecutor, table: 'ct11' | 'ct11gt'): Promise<boolean> {
  const result = await tx.query<{ safe: boolean }>(`SELECT c.relkind = 'r' AND NOT c.relrowsecurity
      AND NOT EXISTS (SELECT 1 FROM pg_rewrite r WHERE r.ev_class=c.oid AND r.rulename <> '_RETURN')
      AND NOT EXISTS (SELECT 1 FROM pg_trigger t JOIN pg_proc p ON p.oid=t.tgfoid
        JOIN pg_namespace n ON n.oid=p.pronamespace
        WHERE t.tgrelid=c.oid AND t.tgenabled <> 'D' AND (t.tgtype & 4) <> 0
          AND NOT (NOT t.tgisinternal AND t.tgconstraint = 0 AND t.tgtype = 23 AND t.tgqual IS NULL
            AND n.nspname='tsqlcompat' AND p.proname='round_smalldatetime'
            AND md5(p.prosrc)='3f9d3fe45f96b71482ea50adf7154626'
            AND md5(t.tgargs) = CASE c.relname
              WHEN 'ct11' THEN 'e76aa6bd10b6dc3e202d479394f96e07'
              WHEN 'ct11gt' THEN '6e4ef98bbbe10e155a84f4a33cef6cc9' END)) AS safe
    FROM pg_class c WHERE c.oid=to_regclass($1)`, [`dbo.${table}`]);
  return result.rows[0]?.safe === true;
}

// The caller must validate and normalize legacy input types before calling this helper.
// Call only inside the transaction that also performs posting, numbering and audit.
// An empty detail array intentionally leaves existing rows untouched, as in the legacy service.
export async function persistVoucherRows(tx: DatabaseExecutor, input: VoucherChanges): Promise<void> {
  const fields: string[] = ['date', 'user_id', 'sysflag'];
  const values: unknown[] = [input.now, input.userId, 'T'];
  if (input.created) { fields.push('date0', 'user_id0', 'ws_id'); values.push(input.now, input.userId, input.created.workstation); }
  for (const field of masterFields) {
    const item = input.master[field];
    if (item !== undefined) { fields.push(field); values.push((field === 'ngay_ct' || field === 'ngay_lct') && item === '' ? null : item); }
    if (field === 'ty_gia' && item !== undefined) { fields.push('ty_giaf'); values.push(item); }
  }
  values.push(input.sttRec);
  const result = await tx.query(`UPDATE dbo.ph11 SET ${fields.map((field, i) => `"${field}"=$${i + 1}`).join(', ')} WHERE stt_rec=$${values.length}`, values);
  if (result.rowCount !== 1) throw new Error('Voucher master must affect exactly one row');
  const common = (index: number): Row => ({ stt_rec: input.sttRec, stt_rec0: String(index + 1).padStart(4, '0').slice(-4), ma_ct: input.master.ma_ct ?? '', ngay_ct: input.master.ngay_ct || null, so_ct: input.master.so_ct ?? '' });
  const insert = async (table: 'ct11' | 'ct11gt', count: number, makeRow: (index: number) => Row): Promise<void> => {
    const size = count > 1 && await canBatchInsert(tx, table) ? batchSize : 1;
    for (let start = 0; start < count; start += size) {
      const rows = Array.from({ length: Math.min(size, count - start) }, (_, i) => makeRow(start + i));
      const columns = Object.keys(rows[0]);
      const parameters: unknown[] = [];
      const tuples = rows.map(row => `(${columns.map(column => { parameters.push(row[column]); return `$${parameters.length}`; }).join(', ')})`);
      await tx.query(`INSERT INTO dbo.${table} (${columns.map(column => `"${column}"`).join(', ')}) VALUES ${tuples.join(', ')}`, parameters);
    }
  };
  if (input.detail.length) {
    await tx.query('DELETE FROM dbo.ct11 WHERE stt_rec=$1', [input.sttRec]);
    await insert('ct11', input.detail.length, i => {
      const item = input.detail[i]; const row = common(i);
      for (const field of detailText) row[field] = item[field] ?? '';
      for (const field of detailNumber) row[field] = item[field] ?? 0;
      return row;
    });
  }
  if (input.detailTax.length) {
    await tx.query('DELETE FROM dbo.ct11gt WHERE stt_rec=$1', [input.sttRec]);
    await insert('ct11gt', input.detailTax.length, i => {
      const item = input.detailTax[i]; const row: Row = { ...common(i), ngay_ct0: item.ngay_ct0 || null, ma_nt: input.master.ma_nt ?? '', ty_gia: input.master.ty_gia ?? 0, ty_giaf: input.master.ty_gia ?? 0, date: input.now, user_id: input.userId, date0: input.now, user_id0: input.userId };
      for (const field of taxText) row[field] = item[field] ?? '';
      for (const field of taxNumber) row[field] = item[field] ?? 0;
      return row;
    });
  }
}
