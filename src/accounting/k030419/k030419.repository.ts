import { Inject, Injectable } from '@nestjs/common';
import { DatabaseService } from '../../database/database.service';
import { CatalogSearch, catalogSearchOptions } from '../../catalog/shared/search-options';
import { checkDeleteListId } from '../../catalog/shared/check-delete-list-id';
import { updateUserLog } from '../../system/audit-log';

export type K030419Actor = { user_id: number; user_name: string };
type Input = Record<string, unknown>;

const viewColumns = new Set([
  'stt', 'tk', 'chktype', 'chkma_bpht', 'chkma_phi', 'warning', 'date', 'time', 'user_id',
  'date0', 'time0', 'user_id0', 'user_name', 'user_name0', 'status', 'ten_tk', 'ten_tk2',
  'loai_tk', 'tk_me', 'search', 'tien_min', 'ma_nt', 'chktype1', 'chktype2', 'warning1', 'warning2',
]);
const writableFields = ['chktype', 'warning', 'tien_min', 'ma_nt'] as const;
const menu = '03.04.19';

@Injectable()
export class K030419Repository {
  constructor(@Inject(DatabaseService) private readonly database: DatabaseService) {}

  async get(code: string): Promise<Record<string, unknown> | undefined> {
    return (await this.database.query<Record<string, unknown>>(
      'SELECT * FROM dbo.v_dmtkchk WHERE tk = $1::citext LIMIT 1', [code],
    )).rows[0];
  }

  async search(input: CatalogSearch): Promise<{ total: number; rows: Record<string, unknown>[] }> {
    const options = catalogSearchOptions(input, viewColumns, 'tk ASC');
    const values: unknown[] = [];
    let where = '1=1';
    if (options.pattern !== undefined) {
      values.push(options.pattern);
      where = 'tk LIKE $1::citext';
    }
    const [result, count] = await Promise.all([
      this.database.query<Record<string, unknown>>(
        `SELECT ${options.selected} FROM dbo.v_dmtkchk WHERE ${where} ORDER BY ${options.ordering} LIMIT $${values.length + 1} OFFSET $${values.length + 2}`,
        [...values, options.limit, options.offset],
      ),
      this.database.query<{ total: string }>(`SELECT COUNT(*) AS total FROM dbo.v_dmtkchk WHERE ${where}`, values),
    ]);
    return { rows: result.rows, total: Number(count.rows[0].total) };
  }

  async create(code: string, input: Input, actor: K030419Actor): Promise<'exists' | 'success'> {
    const values: unknown[] = [
      code,
      input.chktype ?? '',
      input.warning ?? '',
      input.tien_min ?? 0,
      input.ma_nt ?? '',
      actor.user_id,
      actor.user_name,
    ];
    const columns = [
      'tk', 'chktype', 'warning', 'tien_min', 'ma_nt', 'date', 'user_id',
      'date0', 'user_id0', 'user_name', 'user_name0',
    ];
    return this.database.transaction(async tx => {
      const inserted = await tx.query(
        `INSERT INTO dbo.dmtkchk (${columns.join(', ')})
         VALUES ($1, $2, $3, $4, $5, localtimestamp, $6, localtimestamp, $6, $7, $7)
         ON CONFLICT DO NOTHING RETURNING tk`,
        values,
      );
      if (inserted.rowCount !== 1) return 'exists';
      await updateUserLog(tx, actor.user_name, menu, 'add');
      return 'success';
    });
  }

  async update(oldCode: string, newCode: string, input: Input, actor: K030419Actor): Promise<'missing' | 'exists' | 'success'> {
    return this.database.transaction(async tx => {
      const source = await tx.query(
        'SELECT 1 FROM dbo.dmtkchk WHERE tk = $1::citext LIMIT 1', [oldCode],
      );
      if (!source.rows.length) return 'missing';
      if (oldCode !== newCode) {
        const duplicate = await tx.query(
          'SELECT 1 FROM dbo.dmtkchk WHERE tk = $1::citext AND tk <> $2::citext LIMIT 1',
          [newCode, oldCode],
        );
        if (duplicate.rows.length) return 'exists';
      }

      const values: unknown[] = [newCode];
      const updates = ['tk = $1'];
      for (const field of writableFields) {
        if (!Object.hasOwn(input, field)) continue;
        values.push(input[field]);
        updates.push(`${field} = $${values.length}`);
      }
      values.push(actor.user_id);
      updates.push(`date = localtimestamp`, `user_id = $${values.length}`);
      values.push(actor.user_name);
      updates.push(`user_name = $${values.length}`);
      values.push(oldCode);
      const result = await tx.query(
        `UPDATE dbo.dmtkchk SET ${updates.join(', ')} WHERE tk = $${values.length}::citext RETURNING tk`,
        values,
      );
      if (result.rowCount !== 1) return 'missing';
      await updateUserLog(tx, actor.user_name, menu, 'edit');
      return 'success';
    });
  }

  async delete(code: string, actor: K030419Actor): Promise<'missing' | 'success' | 'used'> {
    return this.database.transaction(async tx => {
      const source = await tx.query(
        'SELECT 1 FROM dbo.dmtkchk WHERE tk = $1::citext LIMIT 1', [code],
      );
      if (!source.rows.length) return 'missing';
      if (await checkDeleteListId(tx, 'dmtkchk', code) !== 0) return 'used';

      const result = await tx.query(
        'DELETE FROM dbo.dmtkchk WHERE tk = $1::citext RETURNING tk', [code],
      );
      if (result.rowCount !== 1) return 'missing';
      await updateUserLog(tx, actor.user_name, menu, 'delete');
      return 'success';
    });
  }
}
