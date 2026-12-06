import { BadRequestException } from '@nestjs/common';

export type DefinitionInput = Record<string, unknown>;
export const textFields = ['ma_dvcs', 'ma_bt', 'ten_bt', 'ten_bt2', 'tk_no', 'tk_co', 'ma_nt',
  'ma_kh', 'ma_vv', 'ma_phi', 'ma_bpht', 'ma_hd', 'ma_hdm', 'ma_sp', 'so_lsx', 'ma_td', 'ma_td2', 'ma_td3'];
export const amountFields = ['tien', 'tien_nt', 'tien_pb', 'tien_pb_nt', 'tien_cl', 'tien_cl_nt', 'tien_ky', 'tien_ky_nt'];
export const integerFields = { so_ky_pb: [0, 999999], ky_bd: [0, 12], ky_kt: [0, 12], nam_bd: [1, 9999], nam_kt: [1, 9999] } as const;
export const dateFields = ['ngay_bd', 'ngay_kt'];
export type Fields = Record<string, string | number | null>;

export function reject(code: string, message: string, field?: string): never {
  throw new BadRequestException({ code, message, ...(field ? { field } : {}), data: null });
}
export const invalid = (field: string) => reject('VALIDATE002', 'The value is invalid.', field);
const required = (field: string) => reject('VALIDATE001', 'The value is required.', field);
export const missing = (value: unknown) => value === undefined || value === null || value === '';

export function text(value: unknown, field: string, max = 256): string {
  if (typeof value !== 'string' || value.length > max || value.includes('\0')) return invalid(field);
  return value;
}

export function requiredText(input: DefinitionInput, field: string): string {
  if (missing(input[field])) return required(field);
  return text(input[field], field).trim() || required(field);
}

export function int(value: unknown, field: string, min: number, max: number): number {
  const raw = typeof value === 'number' || typeof value === 'string' ? String(value) : '';
  const number = Number(raw);
  return /^\d{1,10}$/.test(raw) && number >= min && number <= max ? number : invalid(field);
}

function amount(value: unknown, field: string): string {
  const raw = typeof value === 'number' || typeof value === 'string' ? String(value) : '';
  return /^[+-]?\d{1,14}(?:\.\d{1,2})?$/.test(raw) ? raw : invalid(field);
}

function date(value: unknown, field: string): string {
  const raw = text(value, field, 30);
  if (!/^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z)?$/.test(raw)) return invalid(field);
  const parsed = new Date(raw);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === raw.slice(0, 10) ? raw : invalid(field);
}

export function parseDefinition(input: DefinitionInput, adding: boolean, now = new Date()): Fields {
  const result: Fields = {};
  for (const field of textFields) {
    if (adding && (field === 'ma_bt' || field === 'ten_bt')) result[field] = requiredText(input, field);
    else if (input[field] !== undefined) result[field] = input[field] === null && !adding ? null : text(input[field] ?? '', field);
    else if (adding) result[field] = '';
  }
  for (const field of amountFields) {
    if (input[field] !== undefined) result[field] = input[field] === null && !adding ? null : amount(input[field] ?? 0, field);
    else if (adding) result[field] = '0';
  }
  for (const [field, [min, max]] of Object.entries(integerFields)) {
    if (input[field] !== undefined && (!adding || input[field] !== null)) {
      result[field] = input[field] === null ? null : int(input[field], field, min, max);
    } else if (adding) {
      result[field] = field.startsWith('nam_') ? now.getFullYear() : field.startsWith('ky_') ? now.getMonth() + 1 : 0;
    }
  }
  if (adding) {
    result.loai_pb = input.loai_pb == null ? '2' : text(input.loai_pb, 'loai_pb', 16);
    const startYear = Number(result.nam_bd);
    const startMonth = Number(result.ky_bd);
    const endYear = Number(result.nam_kt);
    const endMonth = Number(result.ky_kt);
    if (!startMonth) return invalid('ky_bd');
    if (!endMonth || startYear * 12 + startMonth > endYear * 12 + endMonth) return invalid('ky_kt');
    const end = new Date(0);
    end.setUTCFullYear(endYear, endMonth, 0);
    result.ngay_bd = `${String(startYear).padStart(4, '0')}-${String(startMonth).padStart(2, '0')}-01`;
    result.ngay_kt = end.toISOString().slice(0, 10);
  } else {
    for (const field of dateFields) {
      if (input[field] !== undefined) result[field] = input[field] === null ? null : date(input[field], field);
    }
  }
  return result;
}

export function nextDefinitionId(workstation: string, previous: string | null): string | null {
  const body = previous === null ? null : /^.(\d{7}).{3}$/.exec(previous.trim());
  if (previous !== null && !body) return null;
  const next = Number(body?.[1] ?? 0) + 1;
  return next <= 9999999 ? `${workstation || 'A'}${String(next).padStart(7, '0')}PK2` : null;
}