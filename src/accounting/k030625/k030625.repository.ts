import { Inject, Injectable } from '@nestjs/common';
import { CatalogSearch, catalogSearchOptions } from '../../catalog/shared/search-options';
import { DatabaseService } from '../../database/database.service';
import { updateUserLog } from '../../system/audit-log';

export type K030625Actor = { user_id: number; user_name: string };
type Input = Record<string, unknown>;

const columns = new Set([
  'ma_nt', 'nam', 'ky', 'ty_gia', 'date', 'time', 'user_id', 'date0', 'time0', 'user_id0',
  'ty_giaf', 'ten_nt', 'ten_nt2', 'user_name', 'user_name0', 'search',
]);
const menu = '03.06.25';
const duplicateConstraint = 'uq_dmtgntcl_ma_nt_nam_ky';

function isRateKeyUniqueViolation(cause: unknown): boolean {
  const seen = new Set<object>();
  let current = cause;
  while (typeof current === 'object' && current !== null && !seen.has(current)) {
    seen.add(current);
    if ('code' in current && current.code === '23505' &&
        'constraint' in current && current.constraint === duplicateConstraint) {
      return true;
    }
    current = 'cause' in current ? current.cause : undefined;
  }
  return false;
}

@Injectable()
export class K030625Repository {
  constructor(@Inject(DatabaseService) private readonly database: DatabaseService) {}

  async get(sttRec: number): Promise<Record<string, unknown> | undefined> {
    const result = await this.database.query<Record<string, unknown>>(
      'SELECT * FROM dbo.dmtgntcl WHERE stt_rec = $1::integer LIMIT 1',
      [sttRec],
    );
    return result.rows[0];
  }

  async search(input: CatalogSearch): Promise<{ total: number; rows: Record<string, unknown>[] }> {
    const options = catalogSearchOptions(input, columns, 'nam ASC');
    const values: unknown[] = [];
    let where = '1=1';
    if (options.pattern !== undefined) {
      values.push(options.pattern);
      where = 'nam::text LIKE $1';
    }
    const [result, count] = await Promise.all([
      this.database.query<Record<string, unknown>>(
        `SELECT ${options.selected} FROM dbo.v_dmtgntcl WHERE ${where} ORDER BY ${options.ordering} LIMIT $${values.length + 1} OFFSET $${values.length + 2}`,
        [...values, options.limit, options.offset],
      ),
      this.database.query<{ total: string }>(
        `SELECT COUNT(*) AS total FROM dbo.v_dmtgntcl WHERE ${where}`,
        values,
      ),
    ]);
    return { rows: result.rows, total: Number(count.rows[0].total) };
  }

  async create(input: Input, actor: K030625Actor): Promise<'duplicate' | 'success'> {
    try {
      return await this.database.transaction<'success'>(async tx => {
        const inserted = await tx.query(
          `INSERT INTO dbo.dmtgntcl (
            stt_rec, ma_nt, nam, ky, ty_gia, date, user_id, date0, user_id0, user_name, user_name0
          ) VALUES (
            nextval(pg_get_serial_sequence('dbo.dmtgntcl', 'stt_rec')::regclass),
            $1, $2, $3, $4, localtimestamp, $5, localtimestamp, $5, $6, $6
          )
          RETURNING stt_rec`,
          [
            input.ma_nt,
            input.nam ?? 2000,
            input.ky ?? 1,
            input.ty_gia ?? '1',
            actor.user_id,
            actor.user_name,
          ],
        );
        if (inserted.rowCount !== 1) throw new Error('Exchange rate insert failed');
        await updateUserLog(tx, actor.user_name, menu, 'add');
        return 'success';
      });
    } catch (cause) {
      if (isRateKeyUniqueViolation(cause)) return 'duplicate';
      throw cause;
    }
  }

  async update(sttRec: number, input: Input, actor: K030625Actor): Promise<'duplicate' | 'missing' | 'success'> {
    try {
      return await this.database.transaction(async tx => {
        const source = await tx.query('SELECT 1 FROM dbo.dmtgntcl WHERE stt_rec = $1::integer LIMIT 1', [sttRec]);
        if (!source.rows.length) return 'missing';

        const fields = ['ma_nt', 'nam', 'ky', 'ty_gia'].filter(field => Object.hasOwn(input, field));
        const values: unknown[] = [];
        const updates: string[] = [];
        for (const field of fields) {
          values.push(input[field]);
          updates.push(`${field} = $${values.length}`);
        }
        values.push(actor.user_id);
        updates.push(`date = localtimestamp`, `user_id = $${values.length}`);
        values.push(actor.user_name);
        updates.push(`user_name = $${values.length}`);
        values.push(sttRec);

        const result = await tx.query(
          `UPDATE dbo.dmtgntcl SET ${updates.join(', ')} WHERE stt_rec = $${values.length}::integer
           RETURNING stt_rec`,
          values,
        );
        if (!result.rowCount) return 'missing';
        await updateUserLog(tx, actor.user_name, menu, 'edit');
        return 'success';
      });
    } catch (cause) {
      if (isRateKeyUniqueViolation(cause)) return 'duplicate';
      throw cause;
    }
  }

  async delete(sttRec: number, actor: K030625Actor): Promise<'missing' | 'success'> {
    return this.database.transaction(async tx => {
      const deleted = await tx.query(
        'DELETE FROM dbo.dmtgntcl WHERE stt_rec = $1::integer RETURNING stt_rec',
        [sttRec],
      );
      if (!deleted.rowCount) return 'missing';
      await updateUserLog(tx, actor.user_name, menu, 'delete');
      return 'success';
    });
  }
}
