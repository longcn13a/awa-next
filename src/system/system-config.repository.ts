import { Inject, Injectable } from '@nestjs/common';
import { DatabaseService } from '../database/database.service';

@Injectable()
export class SystemConfigRepository {
  constructor(@Inject(DatabaseService) private readonly database: DatabaseService) {}

  async parameters(): Promise<Record<string, unknown>> {
    const result: Record<string, unknown> = Object.create(null) as Record<string, unknown>;
    const options = await this.database.query<{ name: string; value: unknown }>('SELECT name, value FROM dbo.options', []);
    for (const row of options.rows) result[row.name] = row.value;
    const period = await this.database.query<Record<string, unknown>>('SELECT ngay_dn, ngay_ks, ngay_ky1, ngay_ks_ky, ngay_dong_so FROM dbo.dmstt LIMIT 1', []);
    if (period.rows[0]) Object.assign(result, period.rows[0]);
    return result;
  }
  async variable(name: string): Promise<Record<string, unknown> | false> {
    return (await this.database.query<Record<string, unknown>>('SELECT * FROM dbo.sysvar WHERE name = $1 LIMIT 1', [name])).rows[0] ?? false;
  }
  async controls(code: string | null): Promise<Record<string, unknown>> {
    const rows = await this.database.query<{ ma_dm: string; status: unknown }>('SELECT ma_dm, status FROM dbo.v_dmctct WHERE ma_ct = $1 ORDER BY stt', [code]);
    const result: Record<string, unknown> = Object.create(null) as Record<string, unknown>;
    for (const row of rows.rows) if (typeof row.ma_dm === 'string') result[row.ma_dm.trim()] = row.status;
    return result;
  }
  async template(code: string | null): Promise<Record<string, unknown> | false> {
    const row = (await this.database.query<Record<string, unknown>>('SELECT * FROM dbo.dmct WHERE ma_ct = $1 LIMIT 1', [code])).rows[0];
    if (!row) return false;
    for (const field of ['stt', 'check_valid_store', 'post_store', 'process_store', 'order', 'procedure', 'date', 'date1', 'time', 'time1', 'user_name', 'user_name0', 'search']) delete row[field];
    return row;
  }
}
