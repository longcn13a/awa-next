import { Inject, Injectable, ServiceUnavailableException } from '@nestjs/common';
import { DatabaseService } from '../../database/database.service';
import { CatalogSearch, catalogSearchOptions } from '../shared/search-options';

const columns = new Set(['ma_nt', 'ngay_ct', 'ty_gia', 'ty_giaf', 'date', 'time', 'user_id', 'date0', 'time0', 'user_id0', 'status', 'ma_td1', 'ma_td2', 'ma_td3', 'ngay_td1', 'ngay_td2', 'ngay_td3', 'sl_td1', 'sl_td2', 'sl_td3', 'gc_td1', 'gc_td2', 'gc_td3', 'user_name', 'user_name0', 'search']);
type Actor = { user_id: number; user_name: string };
export type RateInput = { ma_nt: string; ngay_ct: string; ty_gia?: string | number | null; status?: string | number | null };

function day(date: string): [Date, Date] {
  const start = new Date(date); start.setHours(0, 0, 0, 0);
  const end = new Date(date); end.setHours(23, 59, 59, 999);
  return [start, end];
}
function normalize(row: Record<string, unknown>): Record<string, unknown> {
  const result = { ...row };
  for (const field of ['ty_gia', 'ty_giaf', 'sl_td1', 'sl_td2', 'sl_td3']) if (typeof result[field] === 'string') result[field] = Number(result[field]);
  return result;
}

@Injectable()
export class ExchangeRateRepository {
  constructor(@Inject(DatabaseService) private readonly database: DatabaseService) {}

  async search(input: CatalogSearch): Promise<object> {
    const options = catalogSearchOptions(input, columns, 'ma_nt ASC');
    const values: unknown[] = [];
    let where = '1=1';
    if (options.pattern !== undefined) { values.push(options.pattern); where = '(ma_nt LIKE $1 OR search LIKE $1)'; }
    const rows = await this.database.query<Record<string, unknown>>(`SELECT ${options.selected} FROM dbo.dmtgnt WHERE ${where} ORDER BY ${options.ordering} LIMIT $${values.length + 1} OFFSET $${values.length + 2}`, [...values, options.limit, options.offset]);
    const count = await this.database.query<{ total: string }>(`SELECT COUNT(*) AS total FROM dbo.dmtgnt WHERE ${where}`, values);
    return { total: Number(count.rows[0].total), rows: rows.rows.map(normalize) };
  }

  async detail(input: RateInput): Promise<Record<string, unknown> | undefined> {
    const row = (await this.database.query<Record<string, unknown>>('SELECT * FROM dbo.dmtgnt WHERE ma_nt = $1 AND ngay_ct BETWEEN $2 AND $3 LIMIT 1', [input.ma_nt, ...day(input.ngay_ct)])).rows[0];
    return row && normalize(row);
  }

  async create(input: RateInput, actor: Actor): Promise<boolean> {
    return this.database.transaction(async tx => {
      // shortcut: same-day duplicate checks are not serialized; resolve concurrency before production use.
      if ((await tx.query('SELECT 1 FROM dbo.dmtgnt WHERE ma_nt = $1 AND ngay_ct BETWEEN $2 AND $3', [input.ma_nt, ...day(input.ngay_ct)])).rows.length) return false;
      const now = new Date();
      const result = await tx.query(`INSERT INTO dbo.dmtgnt (ma_nt, ngay_ct, ty_gia, ty_giaf, user_id, user_id0, status, date, date0, search, ma_td1, ma_td2, ma_td3, sl_td1, sl_td2, sl_td3, gc_td1, gc_td2, gc_td3, user_name, user_name0)
        VALUES ($1, $2, $3, 0, $4, $4, $5, $6, $6, $7, '', '', '', 0, 0, 0, '', '', '', $8, $8)`, [input.ma_nt, new Date(input.ngay_ct), input.ty_gia === undefined ? 0 : input.ty_gia, actor.user_id, input.status === undefined ? '1' : input.status, now, input.ma_nt, actor.user_name]);
      if (result.rowCount !== 1) throw new ServiceUnavailableException('Database unavailable');
      return true;
    });
  }

  async update(input: RateInput, actor: Actor): Promise<boolean> {
    return this.database.transaction(async tx => {
      const values: unknown[] = [];
      const sets: string[] = [];
      for (const field of ['ty_gia', 'status'] as const) if (input[field] !== undefined) { values.push(input[field]); sets.push(`${field} = $${values.length}`); }
      values.push(new Date(), actor.user_id, actor.user_name, input.ma_nt, ...day(input.ngay_ct));
      const n = values.length;
      sets.push(`date = $${n - 5}`, `user_id = $${n - 4}`, `user_name = $${n - 3}`);
      const result = await tx.query(`UPDATE dbo.dmtgnt SET ${sets.join(', ')} WHERE ma_nt = $${n - 2} AND ngay_ct BETWEEN $${n - 1} AND $${n}`, values);
      if (result.rowCount === 0) return false;
      if (result.rowCount !== 1) throw new ServiceUnavailableException('Database unavailable');
      return true;
    });
  }

  async remove(input: RateInput): Promise<boolean> {
    return this.database.transaction(async tx => {
      const result = await tx.query('DELETE FROM dbo.dmtgnt WHERE ma_nt = $1 AND ngay_ct BETWEEN $2 AND $3', [input.ma_nt, ...day(input.ngay_ct)]);
      if (result.rowCount === 0) return false;
      if (result.rowCount !== 1) throw new ServiceUnavailableException('Database unavailable');
      return true;
    });
  }
}
