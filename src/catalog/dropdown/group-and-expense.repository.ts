import { Inject, Injectable } from '@nestjs/common';
import { DatabaseService } from '../../database/database.service';
import { DropdownPage, queryDropdownPage } from './dropdown-query';

@Injectable()
export class GroupAndExpenseRepository {
  constructor(@Inject(DatabaseService) private readonly database: DatabaseService) {}

  async customerGroups(type: number | undefined, input: Record<string, unknown>): Promise<DropdownPage<Record<string, unknown>>> {
    const result = await queryDropdownPage(
      this.database,
      `SELECT * FROM dbo.v_dmnhkh${type === undefined ? '' : ' WHERE loai_nh = $1'}`,
      type === undefined ? [] : [type],
      input,
      { columns: ['ma_nh', 'ten_nh', 'ten_nh2', 'loai_nh', 'sl_td1', 'sl_td2', 'sl_td3'], searchColumns: ['ma_nh', 'ten_nh', 'ten_nh2'], orderBy: ['ma_nh'] },
    );
    return { ...result, rows: result.rows.map(row => {
      const copy = { ...row };
      for (const field of ['loai_nh', 'sl_td1', 'sl_td2', 'sl_td3']) {
        if (typeof copy[field] === 'string') copy[field] = Number(copy[field]);
      }
      return copy;
    }) };
  }

  async expenses(code: string | undefined, input: Record<string, unknown>): Promise<DropdownPage<Record<string, unknown>>> {
    return queryDropdownPage(this.database,
      `SELECT * FROM dbo.v_dmphi${code === undefined ? '' : ' WHERE ma_phi = $1'}`,
      code === undefined ? [] : [code], input,
      { columns: ['ma_phi', 'ten_phi', 'ten_phi2'], searchColumns: ['ma_phi', 'ten_phi', 'ten_phi2'], orderBy: ['ma_phi'] });
  }

  async expenseGroups(type: number | undefined, input: Record<string, unknown>): Promise<DropdownPage<Record<string, unknown>>> {
    return queryDropdownPage(this.database,
      `SELECT * FROM dbo.v_dmnhphi${type === undefined ? '' : ' WHERE loai_nh = $1'}`,
      type === undefined ? [] : [type], input,
      { columns: ['loai_nh', 'ma_nh', 'ten_nh', 'ten_nh2'], searchColumns: ['ma_nh', 'ten_nh', 'ten_nh2'], orderBy: ['loai_nh', 'ma_nh'] });
  }

  async taxGroups(code: string | undefined, input: Record<string, unknown>): Promise<DropdownPage<Record<string, unknown>>> {
    const result = await queryDropdownPage(this.database,
      `SELECT * FROM dbo.v_dmnhthue${code === undefined ? '' : ' WHERE ma_nh = $1'}`,
      code === undefined ? [] : [code], input,
      { columns: ['ma_nh', 'ten_nh', 'ten_nh2', 'stt'], searchColumns: ['ma_nh', 'ten_nh', 'ten_nh2'], orderBy: ['ma_nh'] });
    return { ...result, rows: result.rows.map(row => ({ ...row, stt: typeof row.stt === 'string' ? Number(row.stt) : row.stt })) };
  }

  async toolGroups(input: Record<string, unknown>): Promise<DropdownPage<Record<string, unknown>>> {
    // shortcut: dbo.dmnhomcc has no loai_nh; ignore that filter per user instruction.
    return queryDropdownPage(this.database, 'SELECT * FROM dbo.dmnhomcc', [], input,
      { columns: ['ma_nh', 'ten_nh', 'ten_nh2'], searchColumns: ['ma_nh', 'ten_nh', 'ten_nh2'], orderBy: ['ma_nh'] });
  }

  async lotGroups(type: number, input: Record<string, unknown>): Promise<DropdownPage<Record<string, unknown>>> {
    const result = await queryDropdownPage(this.database,
      'SELECT loai_nh, ma_nh, ten_nh, ten_nh2, 1 AS stt FROM dbo.v_dmnhlot WHERE loai_nh = $1', [type], input,
      { columns: ['loai_nh', 'ma_nh', 'ten_nh', 'ten_nh2', 'stt'], searchColumns: ['ma_nh', 'ten_nh', 'ten_nh2'], orderBy: ['ma_nh'] });
    return { ...result, rows: result.rows.map(row => ({ ...row, loai_nh: row.loai_nh === null ? null : Number(row.loai_nh) })) };
  }

  async revaluationAccounts(formId: string, input: Record<string, unknown>): Promise<DropdownPage<Record<string, unknown>>> {
    const types = formId === 'k030605' ? [1, 4, 5] : [];
    const condition = types.length ? ' AND loai_cl IN ($1, $2, $3)' : '';
    const result = await queryDropdownPage(this.database,
      `SELECT * FROM dbo.dmtktggs WHERE status = 1${condition}`, types, input,
      { columns: ['loai_cl', 'ten_loai', 'ten_loai2', 'status'], searchColumns: ['loai_cl', 'ten_loai', 'ten_loai2'], orderBy: ['loai_cl'] });
    return { ...result, rows: result.rows.map(row => ({ ...row, status: typeof row.status === 'number' ? String(row.status) : row.status })) };
  }
}
