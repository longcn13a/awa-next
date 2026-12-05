import type { Pk1WriteInput } from './voucher-write-workflow';

type Input = Record<string, unknown>;
export type VoucherInputResult = { ok: true; value: Pk1WriteInput } | { ok: false; code: 'VALIDATE001' | 'VALIDATE002' | 'SYS030'; field?: string };

const masterText = ['ma_dvcs','ma_gd','so_ct','ma_nt','status','dien_giai','ma_qs'] as const;
const masterNumeric = ['ty_gia','t_tien_nt','t_tien'] as const;
const detailText = ['ma_kh_i','ma_vv_i','tk_i','ma_td_i','ma_td2_i','ma_td3_i','gc_td1_i','gc_td2_i','gc_td3_i','ma_sp','ma_phi_i','so_lsx_i','ma_bpht_i','ma_ku_i','ma_hdm_i','ma_td4_i','dien_giaii','ma_thck','nh_dk'] as const;
const detailNumeric = ['ps_no_nt','ps_co_nt','ps_no','ps_co','sl_td1_i','sl_td2_i','sl_td3_i','han_tt'] as const;
const taxText = ['so_ct0','so_seri0','ma_kh','ten_kh','dia_chi','ma_so_thue','ma_vv','ten_vt','ma_thue','tk_thue_no','ma_td','ma_td2','ma_td3','ma_phi','ma_bpht','ma_ms','ghi_chu','kh_mau_hd'] as const;
const taxNumeric = ['t_tien_nt','t_tien','thue_suat','t_thue_nt','t_thue','t_tt_nt','t_tt'] as const;

function plain(value: unknown): value is Input { return typeof value === 'object' && value !== null && !Array.isArray(value); }
function numberValue(value: unknown): number | string | undefined {
  if (typeof value === 'number') return Number.isFinite(value) ? value : undefined;
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim(); return /^-?\d+(\.\d+)?$/.test(trimmed) ? trimmed : undefined;
}
function validDate(value: unknown): value is string {
  if (typeof value !== 'string' || value === '' || !Number.isFinite(Date.parse(value))) return false;
  const iso = /^(\d{4})-(\d{2})-(\d{2})(?:$|[T ])/.exec(value);
  if (!iso) return true;
  const year = Number(iso[1]), month = Number(iso[2]), day = Number(iso[3]);
  if (month < 1 || month > 12 || day < 1) return false;
  const last = new Date(0); last.setUTCFullYear(year, month, 0);
  return day <= last.getUTCDate();
}
function parseRows(value: unknown): unknown {
  if (value === undefined || value === null || value === '') return [];
  if (typeof value !== 'string') return value;
  try { return JSON.parse(value) as unknown; } catch { return undefined; }
}

/** Converts legacy Detail/DetailTax into a validated internal request; never trusts client user identity. */
export function normalizeVoucherWrite(action: 'add' | 'edit', input: Input, actor: { user_id: number; user_name: string }): VoucherInputResult {
  const required = (field: string): boolean => input[field] === undefined || input[field] === null || (typeof input[field] === 'string' && !(input[field] as string).trim());
  const invalid = (field: string): VoucherInputResult => ({ ok: false, code: 'VALIDATE002', field });
  if (!actor.user_name || !Number.isInteger(actor.user_id)) return { ok: false, code: 'SYS030' };
  for (const field of action === 'add' ? ['so_ct','ma_nt','status','ma_qs'] : ['stt_rec']) if (required(field)) return { ok: false, code: 'VALIDATE001', field };
  if (action === 'edit' && typeof input.stt_rec !== 'string') return invalid('stt_rec');
  const master: Input = {};
  for (const field of masterText) {
    const value = input[field]; if (value === undefined) continue;
    // Status was historically accepted as a numeric enum as well as a string.
    if (field === 'status' && typeof value === 'number' && Number.isFinite(value)) { master[field] = String(value); continue; }
    if (value !== null && typeof value !== 'string') return invalid(field);
    if (value === null && (field === 'so_ct' || field === 'ma_qs')) return invalid(field);
    if (field === 'dien_giai' && value === null) continue;
    master[field] = value;
  }
  for (const field of masterNumeric) {
    const value = input[field]; if (value === undefined || value === null) continue;
    const parsed = numberValue(value); if (parsed === undefined) return invalid(field); master[field] = parsed;
  }
  for (const field of ['ngay_ct','ngay_lct'] as const) {
    const value = input[field]; if (value === undefined) continue;
    if (value === null || value === '') { master[field] = null; continue; }
    if (!validDate(value)) return invalid(field); master[field] = value;
  }
  const detail = parseRows(input.Detail); if (!Array.isArray(detail) || detail.length > 9999) return invalid('Detail');
  const detailTax = parseRows(input.DetailTax); if (!Array.isArray(detailTax) || detailTax.length > 9999) return invalid('DetailTax');
  const normalizeRows = (rows: unknown[], textFields: readonly string[], numericFields: readonly string[], field: string, tax: boolean): Input[] | VoucherInputResult => {
    const result: Input[] = [];
    for (const row of rows) {
      if (!plain(row)) return invalid(field);
      const entry: Input = {};
      for (const key of textFields) { if (typeof row[key] === 'string') entry[key] = row[key]; }
      for (const key of numericFields) {
        if (row[key] === undefined || row[key] === null) continue;
        const parsed = numberValue(row[key]); if (parsed === undefined) return invalid(`${field}.${key}`); entry[key] = parsed;
      }
      if (tax && row.ngay_ct0 !== undefined && row.ngay_ct0 !== null && row.ngay_ct0 !== '') {
        if (!validDate(row.ngay_ct0)) return invalid(`${field}.ngay_ct0`); entry.ngay_ct0 = row.ngay_ct0;
      }
      result.push(entry);
    }
    return result;
  };
  const cleanDetail = normalizeRows(detail, detailText, detailNumeric, 'Detail', false); if (!Array.isArray(cleanDetail)) return cleanDetail;
  const cleanTax = normalizeRows(detailTax, taxText, taxNumeric, 'DetailTax', true); if (!Array.isArray(cleanTax)) return cleanTax;
  return { ok: true, value: { action, ...(action === 'edit' ? { voucherId: input.stt_rec as string } : {}), userId: actor.user_id, userName: actor.user_name, master, detail: cleanDetail, detailTax: cleanTax } };
}
