import { BadRequestException } from '@nestjs/common';

export type AllocationRow = Record<string, string | number | null>;
const requiredText = ['stt_rec_bt', 'ma_dvcs', 'tk_no', 'tk_co'];
const optionalText = ['ma_kh', 'ma_bp', 'ma_bpht', 'ma_vv', 'ma_hd', 'ma_hdm',
  'ma_ku', 'ma_phi', 'so_lsx', 'ma_sp', 'ma_td', 'ma_td2', 'ma_td3', 'ghi_chu'];
const amounts = ['tien', 'tien_nt', 'tien_pb', 'tien_pb_nt', 'tien_cl', 'tien_cl_nt', 'tien_ky', 'tien_ky_nt'];

export function invalidAllocation(field: string, required = false): never {
  throw new BadRequestException({ code: required ? 'VALIDATE001' : 'VALIDATE002',
    message: required ? 'The value is required.' : 'The value is invalid.', field, data: null });
}

function text(value: unknown, field: string, max: number): string {
  if (typeof value !== 'string' || value.includes('\0') || value.length > max) invalidAllocation(field);
  return value;
}

function integer(value: unknown, min: number, max: number, field: string): number {
  const raw = typeof value === 'string' || typeof value === 'number' ? String(value) : '';
  const parsed = Number(raw);
  if (!/^\d{1,4}$/.test(raw) || parsed < min || parsed > max) invalidAllocation(field);
  return parsed;
}

export function parseAllocation(input: Record<string, unknown>): { book: string; rows: AllocationRow[] } {
  for (const field of ['ma_qs', 'Detail']) {
    if (input[field] == null || input[field] === '') invalidAllocation(field, true);
  }
  const book = text(input.ma_qs, 'ma_qs', 64).trim();
  if (!book) invalidAllocation('ma_qs', true);
  let detail: unknown = input.Detail;
  if (typeof detail !== 'string') invalidAllocation('Detail');
  try { detail = JSON.parse(detail); } catch { invalidAllocation('Detail'); }
  if (!Array.isArray(detail) || detail.length === 0 || detail.length > 999) invalidAllocation('Detail');

  const keys = new Set<string>();
  let period: string | undefined;
  const rows = detail.map((value: unknown, index) => {
    const field = `Detail[${index}]`;
    if (!value || typeof value !== 'object' || Array.isArray(value)) invalidAllocation(field);
    const item = value as Record<string, unknown>;
    const nam = integer(item.nam, 1000, 9999, `${field}.nam`);
    const ky = integer(item.ky, 1, 12, `${field}.ky`);
    const row: AllocationRow = { nam, ky };
    const key = `${nam}/${ky}`;
    if (period !== undefined && key !== period) invalidAllocation(`${field}.ky`);
    period = key;
    for (const column of requiredText) {
      const raw = text(item[column], `${field}.${column}`, 64).trim();
      if (!raw) invalidAllocation(`${field}.${column}`, true);
      row[column] = raw;
    }
    const identity = String(row.stt_rec_bt).toLowerCase();
    if (keys.has(identity)) invalidAllocation(`${field}.stt_rec_bt`);
    keys.add(identity);
    for (const column of optionalText) {
      row[column] = text(item[column] ?? '', `${field}.${column}`, column === 'ghi_chu' ? 512 : 64);
    }
    for (const column of amounts) {
      const value = item[column] ?? 0;
      const decimal = typeof value === 'number' || typeof value === 'string' ? String(value) : '';
      if (!/^-?\d{1,14}(?:\.\d{1,2})?$/.test(decimal) ||
          (typeof value === 'number' && Math.abs(value) > Number.MAX_SAFE_INTEGER)) {
        invalidAllocation(`${field}.${column}`);
      }
      row[column] = decimal;
    }
    const date = item.ngay_ct;
    row.ngay_ct = null;
    if (date != null && date !== '') {
      if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z)?$/.test(date)) {
        invalidAllocation(`${field}.ngay_ct`);
      }
      const parsed = new Date(date);
      if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date.slice(0, 10)) {
        invalidAllocation(`${field}.ngay_ct`);
      }
      row.ngay_ct = date;
    }
    return row;
  });
  return { book, rows };
}
