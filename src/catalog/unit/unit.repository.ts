import { Inject, Injectable } from '@nestjs/common';
import { DatabaseService } from '../../database/database.service';
import { CatalogSearch, catalogSearchOptions } from '../shared/search-options';

const columns = new Set(['ma_dvcs', 'ten_dvcs', 'ten_dvcs2', 'date', 'time', 'user_id', 'date0', 'time0', 'user_id0', 'status', 'ma_td1', 'ma_td2', 'ma_td3', 'ngay_td1', 'ngay_td2', 'ngay_td3', 'sl_td1', 'sl_td2', 'sl_td3', 'gc_td1', 'gc_td2', 'gc_td3', 'ma_tra_cuu', 'user_name', 'user_name0', 'search', 'ho_ten_gd', 'ho_ten_gd2', 'ho_ten_ktt', 'ho_ten_ktt2', 'dia_chi', 'dia_chi2', 'ma_so_thue', 'dien_thoai', 'fax', 'email', 'di_dong']);

@Injectable()
export class UnitRepository {
  constructor(@Inject(DatabaseService) private readonly database: DatabaseService) {}

  async getDropdown(): Promise<Array<{ ma_dvcs: string; ten_dvcs: string | null; ten_dvcs2: string | null }>> {
    const result = await this.database.query<{ ma_dvcs: string; ten_dvcs: string | null; ten_dvcs2: string | null }>(
      'SELECT ma_dvcs, ten_dvcs, ten_dvcs2 FROM dbo.dmdvcs', [],
    );
    return result.rows;
  }

  async search(input: CatalogSearch): Promise<{ total: number; rows: Record<string, unknown>[] }> {
    const options = catalogSearchOptions(input, columns, 'ten_dvcs ASC');
    const values: unknown[] = [];
    // shortcut: người đăng nhập xem mọi đơn vị theo quyết định tạm thời; rà lại khi chốt phân quyền.
    let where = '1=1';
    if (options.pattern !== undefined) {
      values.push(options.pattern);
      where = '(ma_dvcs LIKE $1 OR ten_dvcs LIKE $1 OR ten_dvcs2 LIKE $1 OR search LIKE $1)';
    }
    const result = await this.database.query<Record<string, unknown>>(
      `SELECT ${options.selected} FROM dbo.dmdvcs WHERE ${where} ORDER BY ${options.ordering} LIMIT $${values.length + 1} OFFSET $${values.length + 2}`,
      [...values, options.limit, options.offset],
    );
    const count = await this.database.query<{ total: string }>(`SELECT COUNT(*) AS total FROM dbo.dmdvcs WHERE ${where}`, values);
    const rows = result.rows.map(row => {
      const copy = { ...row };
      for (const field of ['sl_td1', 'sl_td2', 'sl_td3']) if (typeof copy[field] === 'string') copy[field] = Number(copy[field]);
      return copy;
    });
    return { total: Number(count.rows[0].total), rows };
  }
}
