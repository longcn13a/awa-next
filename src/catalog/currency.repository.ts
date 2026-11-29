import { Inject, Injectable } from '@nestjs/common';
import { DatabaseService } from '../database/database.service';

const columns = new Set(['ma_nt', 'ten_nt', 'date', 'time', 'user_id', 'date0', 'time0', 'user_id0', 'status', 'ten_nt2', 'tk_pscl_no', 'tk_pscl_co', 'tk_dgcl_no', 'tk_dgcl_co', 'ma_td1', 'ma_td2', 'ma_td3', 'ngay_td1', 'ngay_td2', 'ngay_td3', 'sl_td1', 'sl_td2', 'sl_td3', 'gc_td1', 'gc_td2', 'gc_td3', 'ma_tra_cuu', 'loai_tg', 'doc_vie', 'doc_eng', 'begin1', 'point1', 'endpoint1', 'end1', 'begin2', 'point2', 'endpoint2', 'end2', 'user_name', 'user_name0', 'only1', 'only2', 'search']);

export class InvalidCurrencySearch extends Error {}
export type CurrencySearch = { select?: unknown; sort?: unknown; search?: unknown; limit?: unknown; skip?: unknown };

function pageValue(value: unknown, fallback: number, maximum: number): number {
  if (value === undefined || value === null || value === '' || value === 0) return fallback;
  if (typeof value !== 'string' && typeof value !== 'number') throw new InvalidCurrencySearch();
  const parsed = Number.parseInt(String(value), 10);
  if (!Number.isSafeInteger(parsed) || parsed < 0 || parsed > maximum) throw new InvalidCurrencySearch();
  return parsed;
}

@Injectable()
export class CurrencyRepository {
  constructor(@Inject(DatabaseService) private readonly database: DatabaseService) {}

  async search(input: CurrencySearch): Promise<{ total: number; rows: Record<string, unknown>[] }> {
    if (input.select && typeof input.select !== 'string') throw new InvalidCurrencySearch();
    if (input.sort && typeof input.sort !== 'string') throw new InvalidCurrencySearch();
    if (input.search && (typeof input.search !== 'string' || input.search.length > 256)) throw new InvalidCurrencySearch();
    const selected = typeof input.select === 'string' && input.select ? input.select.split(',').map(value => value.trim().toLowerCase()) : ['*'];
    if (selected.some(value => value !== '*' && !columns.has(value)) || (selected.includes('*') && selected.length !== 1)) throw new InvalidCurrencySearch();
    const sort = typeof input.sort === 'string' && input.sort ? input.sort : 'ten_nt ASC';
    const ordering = sort.split(',').map(value => {
      const match = /^\s*([a-z_][a-z0-9_]*)(?:\s+(asc|desc))?\s*$/i.exec(value);
      if (!match || !columns.has(match[1].toLowerCase())) throw new InvalidCurrencySearch();
      return match[1].toLowerCase() + (match[2] ? ' ' + match[2].toUpperCase() : '');
    }).join(', ');
    const limit = pageValue(input.limit, 10, 1000);
    const offset = pageValue(input.skip, 0, 1000000);
    const values: unknown[] = [];
    let where = '1=1';
    if (typeof input.search === 'string' && input.search.length > 0) {
      values.push('%' + input.search.replace(/\\/g, '\\\\').replace(/%/g, '\\%') + '%');
      where = '(ma_nt LIKE $1 OR ten_nt LIKE $1)';
    }
    const result = await this.database.query<Record<string, unknown>>(
      `SELECT ${selected.join(', ')} FROM dbo.dmnt WHERE ${where} ORDER BY ${ordering} LIMIT $${values.length + 1} OFFSET $${values.length + 2}`,
      [...values, limit, offset],
    );
    const count = await this.database.query<{ total: string }>(`SELECT COUNT(*) AS total FROM dbo.dmnt WHERE ${where}`, values);
    const rows = result.rows.map(row => {
      const copy = { ...row };
      for (const field of ['sl_td1', 'sl_td2', 'sl_td3']) if (typeof copy[field] === 'string') copy[field] = Number(copy[field]);
      return copy;
    });
    return { total: Number(count.rows[0].total), rows };
  }
}
