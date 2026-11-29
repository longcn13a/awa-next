import { Inject, Injectable } from '@nestjs/common';
import { DatabaseService } from '../../database/database.service';

@Injectable()
export class GroupAndExpenseRepository {
  constructor(@Inject(DatabaseService) private readonly database: DatabaseService) {}

  async customerGroups(type?: number): Promise<Record<string, unknown>[]> {
    const result = await this.database.query<Record<string, unknown>>(
      `SELECT * FROM dbo.v_dmnhkh${type === undefined ? '' : ' WHERE loai_nh = $1'}`,
      type === undefined ? [] : [type],
    );
    return result.rows.map(row => {
      const copy = { ...row };
      for (const field of ['loai_nh', 'sl_td1', 'sl_td2', 'sl_td3']) {
        if (typeof copy[field] === 'string') copy[field] = Number(copy[field]);
      }
      return copy;
    });
  }

  async expenses(code?: string): Promise<Record<string, unknown>[]> {
    const result = await this.database.query<Record<string, unknown>>(
      `SELECT * FROM dbo.v_dmphi${code === undefined ? '' : ' WHERE ma_phi = $1'}`,
      code === undefined ? [] : [code],
    );
    return result.rows;
  }

  async expenseGroups(type?: number): Promise<Record<string, unknown>[]> {
    const result = await this.database.query<Record<string, unknown>>(
      `SELECT * FROM dbo.v_dmnhphi${type === undefined ? '' : ' WHERE loai_nh = $1'}`,
      type === undefined ? [] : [type],
    );
    return result.rows;
  }

  async taxGroups(code?: string): Promise<Record<string, unknown>[]> {
    const result = await this.database.query<Record<string, unknown>>(
      `SELECT * FROM dbo.v_dmnhthue${code === undefined ? '' : ' WHERE ma_nh = $1'}`,
      code === undefined ? [] : [code],
    );
    return result.rows.map(row => ({ ...row, stt: typeof row.stt === 'string' ? Number(row.stt) : row.stt }));
  }

  async toolGroups(): Promise<Record<string, unknown>[]> {
    // shortcut: dbo.dmnhomcc has no loai_nh; ignore that filter per user instruction.
    return (await this.database.query<Record<string, unknown>>('SELECT * FROM dbo.dmnhomcc', [])).rows;
  }

  async lotGroups(type: number): Promise<Record<string, unknown>[]> {
    const result = await this.database.query<Record<string, unknown>>(
      'SELECT loai_nh, ma_nh, ten_nh, ten_nh2, 1 AS stt FROM dbo.v_dmnhlot WHERE loai_nh = $1 ORDER BY stt', [type],
    );
    return result.rows.map(row => ({ ...row, loai_nh: row.loai_nh === null ? null : Number(row.loai_nh) }));
  }

  async revaluationAccounts(formId: string): Promise<Record<string, unknown>[]> {
    const types = formId === 'k030605' ? [1, 4, 5] : [];
    const condition = types.length ? ' AND loai_cl IN ($1, $2, $3)' : '';
    const result = await this.database.query<Record<string, unknown>>(
      `SELECT * FROM dbo.dmtktggs WHERE status = 1${condition}`, types,
    );
    return result.rows.map(row => ({ ...row, status: typeof row.status === 'number' ? String(row.status) : row.status }));
  }
}
