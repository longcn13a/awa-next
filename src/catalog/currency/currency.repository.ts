import { Inject, Injectable, ServiceUnavailableException } from '@nestjs/common';
import { DatabaseService } from '../../database/database.service';
import { CatalogSearch, catalogSearchOptions } from '../shared/search-options';

const columns = new Set(['ma_nt', 'ten_nt', 'date', 'time', 'user_id', 'date0', 'time0', 'user_id0', 'status', 'ten_nt2', 'tk_pscl_no', 'tk_pscl_co', 'tk_dgcl_no', 'tk_dgcl_co', 'ma_td1', 'ma_td2', 'ma_td3', 'ngay_td1', 'ngay_td2', 'ngay_td3', 'sl_td1', 'sl_td2', 'sl_td3', 'gc_td1', 'gc_td2', 'gc_td3', 'ma_tra_cuu', 'loai_tg', 'doc_vie', 'doc_eng', 'begin1', 'point1', 'endpoint1', 'end1', 'begin2', 'point2', 'endpoint2', 'end2', 'user_name', 'user_name0', 'only1', 'only2', 'search']);

export type Actor = { user_id: number; user_name: string };
export const editable = ['ten_nt', 'ten_nt2', 'loai_tg', 'begin1', 'point1', 'endpoint1', 'end1', 'only1', 'doc_vie', 'begin2', 'point2', 'endpoint2', 'end2', 'only2', 'doc_eng', 'status'];

@Injectable()
export class CurrencyRepository {
  constructor(@Inject(DatabaseService) private readonly database: DatabaseService) {}

  async detail(code: string): Promise<Record<string, unknown> | undefined> {
    return (await this.database.query<Record<string, unknown>>('SELECT * FROM dbo.dmnt WHERE ma_nt = $1 LIMIT 1', [code])).rows[0];
  }

  async create(input: Record<string, unknown>, actor: Actor): Promise<boolean> {
    return this.database.transaction(async tx => {
      // shortcut: duplicate checks are not serialized; resolve concurrency before production use.
      if ((await tx.query('SELECT ma_nt FROM dbo.dmnt WHERE ma_nt = $1', [input.ma_nt])).rows.length) return false;
      const fields = editable.filter(field => field !== 'status');
      const names = ['ma_nt', ...fields, 'user_id', 'user_id0', 'user_name', 'user_name0', 'status', 'date', 'date0', 'search'];
      const now = new Date();
      const values = [input.ma_nt, ...fields.map(field => input[field] === undefined ? '' : input[field]), actor.user_id, actor.user_id, actor.user_name, actor.user_name, '1', now, now, input.ma_nt];
      const inserted = await tx.query(`INSERT INTO dbo.dmnt (${names.join(', ')}) VALUES (${values.map((_, i) => `$${i + 1}`).join(', ')})`, values);
      if (inserted.rowCount !== 1) throw new ServiceUnavailableException('Database unavailable');
      const rate = await tx.query(`INSERT INTO dbo.dmtgnt (ma_nt, ty_gia, ty_giaf, user_id, user_id0, status, date, date0, search, ma_td1, ma_td2, ma_td3, sl_td1, sl_td2, sl_td3, gc_td1, gc_td2, gc_td3, user_name, user_name0, ngay_ct)
        VALUES ($1, 1, 0, $2, $2, '1', $3, $3, $5, '', '', '', 0, 0, 0, '', '', '', $4, $4, $3)`, [input.ma_nt, actor.user_id, now, actor.user_name, input.ma_nt]);
      if (rate.rowCount !== 1) throw new ServiceUnavailableException('Database unavailable');
      return true;
    });
  }

  async update(input: Record<string, unknown>, actor: Actor): Promise<boolean> {
    return this.database.transaction(async tx => {
      const fields = editable.filter(field => input[field] !== undefined);
      const values: unknown[] = fields.map(field => input[field]);
      const sets = fields.map((field, i) => `${field} = $${i + 1}`);
      values.push(new Date(), actor.user_id, actor.user_name, input.ma_nt);
      sets.push(`date = $${values.length - 3}`, `user_id = $${values.length - 2}`, `user_name = $${values.length - 1}`);
      const result = await tx.query(`UPDATE dbo.dmnt SET ${sets.join(', ')} WHERE ma_nt = $${values.length}`, values);
      if (result.rowCount === 0) return false;
      if (result.rowCount !== 1) throw new ServiceUnavailableException('Database unavailable');
      return true;
    });
  }

  async remove(code: string, actor: Actor): Promise<'missing' | 'blocked' | 'success'> {
    const blocked = new Error('Delete blocked');
    try {
      return await this.database.transaction(async tx => {
        if (!(await tx.query('SELECT ma_nt FROM dbo.dmnt WHERE ma_nt = $1', [code])).rows.length) return 'missing';
        const call = await tx.query<{ p_refcur: unknown }>('CALL dbo.checkdeletelistid($1, $2)', ['dmnt', code]);
        const cursor = call.rows[0]?.p_refcur;
        if (typeof cursor !== 'string' || !cursor || cursor.includes('\0')) throw new ServiceUnavailableException('Database unavailable');
        const check = await tx.query<{ status: unknown }>(`FETCH ALL FROM "${cursor.replace(/"/g, '""')}"`, []);
        const status = check.rows[0]?.status;
        if (status === null || status === undefined || !Number.isFinite(Number(status))) throw new ServiceUnavailableException('Database unavailable');
        if (Number(status) !== 0) throw blocked;
        const removed = await tx.query('DELETE FROM dbo.dmnt WHERE ma_nt = $1', [code]);
        if (removed.rowCount !== 1) throw new ServiceUnavailableException('Database unavailable');
        await tx.query('DELETE FROM dbo.dmtgnt WHERE ma_nt = $1', [code]);
        await tx.query('CALL dbo.updateuserlog2($1, $2, $3)', [actor.user_name, '01.20.50', 'delete']);
        return 'success';
      });
    } catch (cause) {
      if (cause === blocked) return 'blocked';
      throw cause;
    }
  }

  async getDropdown(): Promise<Array<{ ma_nt: string; ten_nt: string | null; loai_tg: string | null }>> {
    const result = await this.database.query<{ ma_nt: string; ten_nt: string | null; loai_tg: string | null }>(
      'SELECT ma_nt, ten_nt, loai_tg FROM dbo.v_dmnt', [],
    );
    return result.rows;
  }

  async getActive(): Promise<Array<{ ma_nt: string; ten_nt: string | null; ten_nt2: string | null }>> {
    const result = await this.database.query<{ ma_nt: string; ten_nt: string | null; ten_nt2: string | null }>(
      'SELECT ma_nt, ten_nt, ten_nt2 FROM dbo.dmnt WHERE status = $1', ['1'],
    );
    return result.rows;
  }

  async search(input: CatalogSearch): Promise<{ total: number; rows: Record<string, unknown>[] }> {
    const options = catalogSearchOptions(input, columns, 'ten_nt ASC');
    const values: unknown[] = [];
    let where = '1=1';
    if (options.pattern !== undefined) {
      values.push(options.pattern);
      where = '(ma_nt LIKE $1 OR ten_nt LIKE $1)';
    }
    const result = await this.database.query<Record<string, unknown>>(
      `SELECT ${options.selected} FROM dbo.dmnt WHERE ${where} ORDER BY ${options.ordering} LIMIT $${values.length + 1} OFFSET $${values.length + 2}`,
      [...values, options.limit, options.offset],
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
