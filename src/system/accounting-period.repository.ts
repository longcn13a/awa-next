import { Inject, Injectable, ServiceUnavailableException } from '@nestjs/common';
import { DatabaseService } from '../database/database.service';

export type PeriodInput = { stt_rec: number; ngay_dn?: string | null; ngay_ky1?: string | null; Nam?: number | null; Ky?: number | null };

@Injectable()
export class AccountingPeriodRepository {
  constructor(@Inject(DatabaseService) private readonly database: DatabaseService) {}

  async get(): Promise<Record<string, unknown> | []> {
    const result = await this.database.query<Record<string, unknown>>('SELECT stt_rec, ngay_dn, ngay_ks, ngay_ky1, ngay_ks_ky, ngay_dong_so, nam AS "Nam", ky AS "Ky" FROM dbo.dmstt LIMIT 1', []);
    const row = result.rows[0];
    if (!row) return [];
    if (typeof row.stt_rec === 'string') row.stt_rec = Number(row.stt_rec);
    return row;
  }

  async updateFinancialYear(input: PeriodInput): Promise<number> {
    return this.database.transaction(async tx => {
      const result = await tx.query('UPDATE dbo.dmstt SET ngay_dn = $1 WHERE stt_rec = $2', [input.ngay_dn, input.stt_rec]);
      if (result.rowCount === null || result.rowCount > 1) throw new ServiceUnavailableException('Database unavailable');
      return result.rowCount;
    });
  }

  async updateOpeningPeriod(input: PeriodInput): Promise<number> {
    return this.database.transaction(async tx => {
      const current = await tx.query<{ ngay_dn: Date | null }>('SELECT ngay_dn FROM dbo.dmstt LIMIT 1', []);
      const existing = current.rows[0]?.ngay_dn;
      if (!(existing instanceof Date) || !Number.isFinite(existing.getTime()) || !input.ngay_ky1) return 0;
      const target = new Date(input.ngay_ky1);
      const adjusted = new Date(existing);
      adjusted.setFullYear(target.getFullYear());
      const fields: Array<[string, unknown]> = [['ngay_dn', adjusted], ['ngay_ky1', input.ngay_ky1]];
      if (input.Nam !== undefined) fields.push(['nam', input.Nam]);
      if (input.Ky !== undefined) fields.push(['ky', input.Ky]);
      const values = fields.map(([, value]) => value);
      values.push(input.stt_rec);
      const result = await tx.query(`UPDATE dbo.dmstt SET ${fields.map(([field], i) => `${field} = $${i + 1}`).join(', ')} WHERE stt_rec = $${values.length}`, values);
      if (result.rowCount === null || result.rowCount > 1) throw new ServiceUnavailableException('Database unavailable');
      return result.rowCount;
    });
  }
}
