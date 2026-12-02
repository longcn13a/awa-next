import { Inject, Injectable, ServiceUnavailableException } from '@nestjs/common';
import { DatabaseService } from '../database/database.service';
import { updateUserLog } from './audit-log';
import { CatalogSearch, catalogSearchOptions } from '../catalog/shared/search-options';

export type MethodKind = 'transaction' | 'costing' | 'revaluation';
type Actor = { user_id: number; user_name: string };
const common = ['loai_cl', 'ten_loai', 'ten_loai2', 'status', 'user_name', 'user_name0', 'search', 'date0', 'time0', 'user_id0', 'date', 'time', 'user_id'];
const definitions = {
  transaction: { source: 'v_dmmagd', table: 'dmmagd', keys: ['ma_ct', 'ma_gd'], fields: ['ten_gd', 'ten_gd2', 'status'], columns: ['ma_ct', 'ma_gd', 'date', 'time', 'user_id', 'status', 'ma_phan_he', 'ma_ct_ma_gd', 'stt', 'loai_ct', 'ten_gd', 'ten_gd2', 'user_name', 'user_name0', 'search'], search: ['ma_gd', 'ten_gd', 'ten_gd2'], sort: 'stt, ma_ct, ma_gd ASC', menu: '01.01.25' },
  costing: { source: 'dmvtgiatk', table: 'dmvtgiatk', keys: ['loai_cl'], fields: ['ten_loai', 'ten_loai2', 'status'], columns: common, search: ['ten_loai', 'ten_loai2'], sort: 'loai_cl ASC', menu: '01.01.29' },
  revaluation: { source: 'dmtktggs', table: 'dmtktggs', keys: ['loai_cl'], fields: ['ten_loai', 'ten_loai2', 'status'], columns: common, search: ['ten_loai', 'ten_loai2'], sort: 'loai_cl ASC', menu: '01.01.33' },
} as const;
function normalize(row: Record<string, unknown>): Record<string, unknown> {
  if (typeof row.status === 'number') row.status = String(row.status);
  if (typeof row.stt === 'string') row.stt = Number(row.stt);
  return row;
}
@Injectable()
export class MethodCatalogRepository {
  constructor(@Inject(DatabaseService) private readonly database: DatabaseService) {}
  async search(kind: MethodKind, input: CatalogSearch): Promise<object> {
    const def = definitions[kind];
    const options = catalogSearchOptions(input, new Set<string>(def.columns), def.sort);
    const values: unknown[] = [];
    let where = '1=1';
    if (options.pattern !== undefined) { values.push(options.pattern); where = `(${def.search.map(field => `${field} LIKE $1`).join(' OR ')})`; }
    const rows = await this.database.query<Record<string, unknown>>(`SELECT ${options.selected} FROM dbo.${def.source} WHERE ${where} ORDER BY ${options.ordering} LIMIT $${values.length + 1} OFFSET $${values.length + 2}`, [...values, options.limit, options.offset]);
    const count = await this.database.query<{ total: string }>(`SELECT COUNT(*) AS total FROM dbo.${def.source} WHERE ${where}`, values);
    return { total: Number(count.rows[0].total), rows: rows.rows.map(normalize) };
  }
  async detail(kind: MethodKind, input: Record<string, unknown>): Promise<Record<string, unknown> | undefined> {
    const def = definitions[kind];
    const where = def.keys.map((field, i) => `${field} = $${i + 1}`).join(' AND ');
    const order = kind === 'transaction' ? ' ORDER BY stt, ma_ct, ma_gd' : '';
    const row = (await this.database.query<Record<string, unknown>>(`SELECT * FROM dbo.${def.source} WHERE ${where}${order} LIMIT 1`, def.keys.map(field => input[field]))).rows[0];
    return row && normalize(row);
  }
  async update(kind: MethodKind, input: Record<string, unknown>, actor: Actor): Promise<boolean> {
    const def = definitions[kind];
    return this.database.transaction(async tx => {
      const fields: string[] = def.fields.filter(field => input[field] !== undefined);
      const values: unknown[] = fields.map(field => input[field]);
      const sets = fields.map((field, i) => `${field} = $${i + 1}`);
      values.push(new Date(), actor.user_id, actor.user_name);
      sets.push(`date = $${values.length - 2}`, `user_id = $${values.length - 1}`, `user_name = $${values.length}`);
      const where = def.keys.map(field => { values.push(input[field]); return `${field} = $${values.length}`; }).join(' AND ');
      const result = await tx.query(`UPDATE dbo.${def.table} SET ${sets.join(', ')} WHERE ${where}`, values);
      if (result.rowCount === 0) return false;
      if (result.rowCount !== 1) throw new ServiceUnavailableException('Database unavailable');
      await updateUserLog(tx, actor.user_name, def.menu, 'edit');
      return true;
    });
  }
}
