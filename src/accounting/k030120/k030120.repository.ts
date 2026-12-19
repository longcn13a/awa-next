import { Inject, Injectable } from '@nestjs/common';
import { DatabaseExecutor, DatabaseService } from '../../database/database.service';
import { CatalogSearch, catalogSearchOptions } from '../../catalog/shared/search-options';
import { updateUserLog } from '../../system/audit-log';

export type K030120Actor = { user_id: number; user_name: string };
export type K030120Search = CatalogSearch & { ma_dvcs?: string; nam?: number };
type Input = Record<string, unknown>;
type Row = Record<string, unknown>;
type WriteResult = 'success' | 'duplicate' | 'missing' | 'failed' | 'period-missing';

const menu = '03.01.20';
const searchableColumns = new Set([
  'nam', 'tk', 'ma_ku', 'ma_hd', 'ma_vv', 'ma_bpht', 'du_no00', 'du_no_nt00', 'du_co00', 'du_co_nt00',
  'date', 'time', 'user_id', 'date0', 'time0', 'user_id0', 'status', 'ma_dvcs', 'ten_ku', 'ten_ku2',
  'ten_tk', 'ten_tk2', 'user_name', 'user_name0', 'nh_vv1', 'nh_vv2', 'nh_vv3', 'ma_nt', 'stt_rec',
]);
const keyFields = ['ma_dvcs', 'ma_ku', 'tk'] as const;
const writableFields = ['tk', 'ma_ku', 'ma_dvcs', 'du_co00', 'du_co_nt00'] as const;

async function currentYear(tx: DatabaseExecutor): Promise<number | undefined> {
  const result = await tx.query<{ year: number | null }>(
    'SELECT extract(year FROM ngay_ky1)::integer AS year FROM dbo.dmstt LIMIT 1', [],
  );
  const year = result.rows[0]?.year;
  return Number.isInteger(year) && year! >= 1 && year! <= 9999 ? year! : undefined;
}

async function hasDuplicate(
  tx: DatabaseExecutor, key: unknown[], year: number, excludingId?: number,
): Promise<boolean> {
  const result = await tx.query(`SELECT 1 FROM dbo.cdku
    WHERE ma_dvcs = $1::citext AND ma_ku = $2::citext AND tk = $3::citext AND nam = $4
      AND ($5::integer IS NULL OR stt_rec <> $5) LIMIT 1`, [...key, year, excludingId ?? null]);
  return result.rows.length > 0;
}

@Injectable()
export class K030120Repository {
  constructor(@Inject(DatabaseService) private readonly database: DatabaseService) {}

  async get(sttRec: number): Promise<Row | undefined> {
    const result = await this.database.query<Row>(
      'SELECT * FROM dbo.cdku WHERE stt_rec = $1 LIMIT 1', [sttRec],
    );
    return result.rows[0];
  }

  async search(input: K030120Search): Promise<{ total: number; rows: Row[] }> {
    const options = catalogSearchOptions(input, searchableColumns, 'ma_dvcs ASC, tk ASC, ma_ku ASC');
    const values: unknown[] = [];
    const conditions = ['1=1'];
    if (options.pattern !== undefined) {
      values.push(options.pattern);
      conditions.push(`(tk LIKE $${values.length}::citext OR ma_ku LIKE $${values.length}::citext)`);
    }
    if (input.ma_dvcs !== undefined) {
      values.push(input.ma_dvcs);
      conditions.push(`ma_dvcs LIKE $${values.length}::citext`);
    }
    if (input.nam !== undefined) {
      values.push(input.nam);
      conditions.push(`nam = $${values.length}`);
    }
    const where = conditions.join(' AND ');
    const [rows, count] = await Promise.all([
      this.database.query<Row>(
        `SELECT ${options.selected} FROM dbo.v_cdku WHERE ${where}
         ORDER BY ${options.ordering} LIMIT $${values.length + 1} OFFSET $${values.length + 2}`,
        [...values, options.limit, options.offset],
      ),
      this.database.query<{ total: string | number }>(
        `SELECT COUNT(*) AS total FROM dbo.v_cdku WHERE ${where}`, values,
      ),
    ]);
    return { rows: rows.rows, total: Number(count.rows[0]?.total ?? 0) };
  }

  async add(input: Input, actor: K030120Actor): Promise<WriteResult> {
    return this.database.transaction(async tx => {
      const year = await currentYear(tx);
      if (year === undefined) return 'period-missing';
      const key = keyFields.map(field => input[field] ?? '');
      if (await hasDuplicate(tx, key, year)) return 'duplicate';

      const inserted = await tx.query(`INSERT INTO dbo.cdku
        (stt_rec, nam, ma_dvcs, tk, ma_ku, du_co00, du_co_nt00, date, user_id, user_name, date0, user_id0, user_name0)
        VALUES (nextval(pg_get_serial_sequence('dbo.cdku', 'stt_rec')::regclass), $1, $2, $3, $4, $5, $6,
          localtimestamp, $7, $8, localtimestamp, $7, $8)
        RETURNING stt_rec`, [
        year, key[0], key[2], key[1], input.du_co00 ?? 0, input.du_co_nt00 ?? 0, actor.user_id, actor.user_name,
      ]);
      if (inserted.rowCount !== 1) return 'failed';
      await updateUserLog(tx, actor.user_name, menu, 'add');
      return 'success';
    });
  }

  async update(sttRec: number, input: Input, actor: K030120Actor): Promise<WriteResult> {
    return this.database.transaction(async tx => {
      const year = await currentYear(tx);
      if (year === undefined) return 'period-missing';
      const current = await tx.query<Row>(
        'SELECT ma_dvcs, ma_ku, tk FROM dbo.cdku WHERE stt_rec = $1 LIMIT 1', [sttRec],
      );
      if (!current.rows[0]) return 'missing';
      const key = keyFields.map(field => Object.hasOwn(input, field) ? input[field] : current.rows[0][field]);
      if (await hasDuplicate(tx, key, year, sttRec)) return 'duplicate';

      const values: unknown[] = [sttRec, year, actor.user_id, actor.user_name];
      const setters = ['nam = $2', 'date = localtimestamp', 'user_id = $3', 'user_name = $4'];
      for (const field of writableFields) {
        if (!Object.hasOwn(input, field)) continue;
        values.push(input[field]);
        setters.push(`${field} = $${values.length}`);
      }
      const updated = await tx.query(
        `UPDATE dbo.cdku SET ${setters.join(', ')} WHERE stt_rec = $1 RETURNING stt_rec`, values,
      );
      if (updated.rowCount !== 1) return 'failed';
      await updateUserLog(tx, actor.user_name, menu, 'edit');
      return 'success';
    });
  }

  async delete(sttRec: number, actor: K030120Actor): Promise<WriteResult> {
    return this.database.transaction(async tx => {
      const existing = await tx.query(
        'SELECT 1 FROM dbo.cdku WHERE stt_rec = $1 FOR UPDATE', [sttRec],
      );
      if (!existing.rows.length) return 'missing';
      const deleted = await tx.query(
        'DELETE FROM dbo.cdku WHERE stt_rec = $1 RETURNING stt_rec', [sttRec],
      );
      if (deleted.rowCount !== 1) return 'failed';
      await updateUserLog(tx, actor.user_name, menu, 'delete');
      return 'success';
    });
  }
}
