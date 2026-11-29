import { Inject, Injectable } from '@nestjs/common';
import { DatabaseService } from '../../database/database.service';
import { CatalogSearch, catalogSearchOptions } from '../shared/search-options';

const columns = new Set(['ma_nt', 'ten_nt', 'date', 'time', 'user_id', 'date0', 'time0', 'user_id0', 'status', 'ten_nt2', 'tk_pscl_no', 'tk_pscl_co', 'tk_dgcl_no', 'tk_dgcl_co', 'ma_td1', 'ma_td2', 'ma_td3', 'ngay_td1', 'ngay_td2', 'ngay_td3', 'sl_td1', 'sl_td2', 'sl_td3', 'gc_td1', 'gc_td2', 'gc_td3', 'ma_tra_cuu', 'loai_tg', 'doc_vie', 'doc_eng', 'begin1', 'point1', 'endpoint1', 'end1', 'begin2', 'point2', 'endpoint2', 'end2', 'user_name', 'user_name0', 'only1', 'only2', 'search']);

@Injectable()
export class CurrencyRepository {
  constructor(@Inject(DatabaseService) private readonly database: DatabaseService) {}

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
