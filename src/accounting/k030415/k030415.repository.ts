import { Inject, Injectable } from '@nestjs/common';
import { DatabaseService } from '../../database/database.service';
import { CatalogSearch, catalogSearchOptions } from '../../catalog/shared/search-options';
import { checkDeleteListId } from '../../catalog/shared/check-delete-list-id';
import { updateUserLog } from '../../system/audit-log';

export type K030415Actor = { user_id: number; user_name: string };
type Input = Record<string, unknown>;

const columns = new Set([
  'tk', 'tk_nh', 'tinh_thanh', 'dien_thoai', 'fax', 'e_mail', 'home_page', 'doi_tac', 'ma_so_thue', 'ghi_chu',
  'date', 'time', 'user_id', 'date0', 'time0', 'user_id0', 'ten_tk', 'ten_tk2', 'ten_nh', 'ten_nh2',
  'user_name', 'user_name0', 'search', 'id_unc', 'caption_unc', 'id_unc_e', 'caption_unc_e', 'id_unc_b',
  'caption_unc_b', 'mau', 'mau_e', 'mau_b',
]);
const writableFields = [
  'tk_nh', 'tinh_thanh', 'dien_thoai', 'fax', 'e_mail', 'home_page', 'doi_tac', 'ma_so_thue',
  'ghi_chu', 'ten_nh', 'ten_nh2',
];
const menu = '03.04.15';

@Injectable()
export class K030415Repository {
  constructor(@Inject(DatabaseService) private readonly database: DatabaseService) {}

  async get(code: string): Promise<Record<string, unknown> | undefined> {
    return (await this.database.query<Record<string, unknown>>(
      'SELECT * FROM dbo.v_dmtknh WHERE tk = $1::citext LIMIT 1', [code],
    )).rows[0];
  }

  async search(input: CatalogSearch): Promise<{ total: number; rows: Record<string, unknown>[] }> {
    const options = catalogSearchOptions(input, columns, 'tk ASC, ten_nh ASC');
    const values: unknown[] = [];
    let where = '1=1';
    if (options.pattern !== undefined) {
      values.push(options.pattern);
      where = '(tk LIKE $1::citext OR ten_nh LIKE $1::citext)';
    }
    const [result, count] = await Promise.all([
      this.database.query<Record<string, unknown>>(
        `SELECT ${options.selected} FROM dbo.v_dmtknh WHERE ${where} ORDER BY ${options.ordering} LIMIT $${values.length + 1} OFFSET $${values.length + 2}`,
        [...values, options.limit, options.offset],
      ),
      this.database.query<{ total: string }>(`SELECT COUNT(*) AS total FROM dbo.v_dmtknh WHERE ${where}`, values),
    ]);
    return { rows: result.rows, total: Number(count.rows[0].total) };
  }

  async create(code: string, input: Input, actor: K030415Actor): Promise<'exists' | 'success'> {
    const userIdParameter = writableFields.length + 2;
    const userNameParameter = userIdParameter + 1;
    const values: unknown[] = [
      code, ...writableFields.map(field => input[field] ?? ''), actor.user_id, actor.user_name,
    ];
    const columns = ['tk', ...writableFields, 'status', 'date', 'user_id', 'date0', 'user_id0', 'user_name', 'user_name0'];
    const valueExpressions = [
      '$1',
      ...writableFields.map((_, index) => '$' + (index + 2)),
      "'1'", 'localtimestamp', `$${userIdParameter}`, 'localtimestamp', `$${userIdParameter}`,
      `$${userNameParameter}`, `$${userNameParameter}`,
    ];
    return this.database.transaction(async tx => {
      const inserted = await tx.query(
        `INSERT INTO dbo.dmtknh (${columns.join(', ')}) VALUES (${valueExpressions.join(', ')})
         ON CONFLICT (tk) DO NOTHING RETURNING tk`,
        values,
      );
      if (inserted.rowCount !== 1) return 'exists';
      await updateUserLog(tx, actor.user_name, menu, 'add');
      return 'success';
    });
  }

  async update(oldCode: string, newCode: string, input: Input, actor: K030415Actor): Promise<'missing' | 'exists' | 'success'> {
    return this.database.transaction(async tx => {
      const source = await tx.query('SELECT 1 FROM dbo.dmtknh WHERE tk = $1::citext LIMIT 1', [oldCode]);
      if (!source.rows.length) return 'missing';
      const duplicate = await tx.query(
        'SELECT 1 FROM dbo.dmtknh WHERE tk = $1::citext AND tk <> $2::citext LIMIT 1',
        [newCode, oldCode],
      );
      if (duplicate.rows.length) return 'exists';

      const fields = writableFields.filter(field => Object.hasOwn(input, field));
      const values: unknown[] = [newCode];
      const updates = ['tk = $1'];
      for (const field of fields) {
        values.push(input[field]);
        updates.push(`${field} = $${values.length}`);
      }
      values.push(actor.user_id);
      updates.push(`date = localtimestamp`, `user_id = $${values.length}`);
      values.push(actor.user_name);
      updates.push(`user_name = $${values.length}`);
      values.push(oldCode);
      const result = await tx.query(
        `UPDATE dbo.dmtknh SET ${updates.join(', ')} WHERE tk = $${values.length}::citext RETURNING tk`,
        values,
      );
      if (result.rowCount !== 1) return 'missing';
      await updateUserLog(tx, actor.user_name, menu, 'edit');
      return 'success';
    });
  }

  async delete(code: string, actor: K030415Actor): Promise<'used' | 'missing' | 'success'> {
    return this.database.transaction(async tx => {
      if (await checkDeleteListId(tx, 'dmtknh', code) !== 0) return 'used';
      const deleted = await tx.query(
        'DELETE FROM dbo.dmtknh WHERE tk = $1::citext RETURNING tk', [code],
      );
      if (!deleted.rowCount) return 'missing';
      await updateUserLog(tx, actor.user_name, menu, 'delete');
      return 'success';
    });
  }
}
