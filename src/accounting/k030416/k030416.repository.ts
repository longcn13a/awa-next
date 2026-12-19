import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import { DatabaseService } from '../../database/database.service';
import { checkDeleteListId } from '../../catalog/shared/check-delete-list-id';
import { CatalogSearch, catalogSearchOptions } from '../../catalog/shared/search-options';
import { renameList } from '../../catalog/shared/rename-list';
import { updateRenameSearch } from '../../catalog/shared/rename-search';
import { updateUserLog } from '../../system/audit-log';

export type K030416Actor = { user_id: number; user_name: string };
type Input = Record<string, unknown>;
type Row = Record<string, unknown>;
type WriteResult = 'success' | 'duplicate' | 'missing' | 'used' | 'same';

const menu = '03.04.16';
const viewColumns = new Set([
  'ma_ku', 'so_ku', 'ten_ku', 'ten_ku2', 'ma_vv', 'ma_hd', 'ma_hdm', 'ma_nt', 'tien0', 'tien_nt0',
  'lai_suat1', 'ngay_ku2', 'lai_suat2', 'nh_ku1', 'nh_ku2', 'nh_ku3', 'date', 'ghi_chu', 'time',
  'user_id', 'date0', 'time0', 'user_id0', 'status', 'ma_td1', 'ma_td2', 'ma_td3', 'ngay_td1',
  'ngay_td2', 'ngay_td3', 'sl_td1', 'sl_td2', 'sl_td3', 'gc_td1', 'gc_td2', 'gc_td3', 'ma_tra_cuu',
  'ma_ku_me', 'tk', 'sn_vay', 'ma_kh', 'ten_vv', 'ten_vv2', 'ten_tk', 'ten_tk2', 'ten_kh', 'ten_kh2',
  'user_name0', 'user_name', 'nh_vv1', 'nh_vv2', 'nh_vv3', 'tinh_tra', 'search', 'ngay_ku1',
  'status1', 'ngay_ku', 'loai_ku',
]);
const writableFields = [
  'ma_tra_cuu', 'so_ku', 'ten_ku', 'ten_ku2', 'ma_vv', 'ma_hd', 'ma_hdm', 'ma_nt', 'tien_nt0',
  'lai_suat1', 'ngay_ku2', 'lai_suat2', 'nh_ku1', 'nh_ku2', 'nh_ku3', 'ghi_chu', 'ma_ku_me',
  'tk', 'sn_vay', 'ma_kh', 'tinh_tra', 'ngay_ku1', 'status1', 'ngay_ku',
] as const;
function stringValue(input: Input, field: string): string {
  const value = input[field];
  return typeof value === 'string' ? value : '';
}

function numericValue(input: Input, field: string): unknown {
  const value = input[field];
  return value === undefined || value === null || value === '' ? 0 : value;
}

function dateValue(input: Input, field: string): unknown {
  const value = input[field];
  return value === undefined || value === null || value === '' ? null : value;
}

function rateValues(input: Input, actor: K030416Actor): unknown[] {
  return [
    stringValue(input, 'ma_ku'),
    stringValue(input, 'so_ku'),
    stringValue(input, 'ten_ku'),
    stringValue(input, 'ten_ku2'),
    stringValue(input, 'ma_vv'),
    stringValue(input, 'ma_hd'),
    stringValue(input, 'ma_hdm'),
    stringValue(input, 'ma_nt'),
    numericValue(input, 'tien_nt0'),
    numericValue(input, 'lai_suat1'),
    dateValue(input, 'ngay_ku2'),
    numericValue(input, 'lai_suat2'),
    stringValue(input, 'nh_ku1'),
    stringValue(input, 'nh_ku2'),
    stringValue(input, 'nh_ku3'),
    stringValue(input, 'ghi_chu'),
    actor.user_id,
    stringValue(input, 'ma_ku_me'),
    stringValue(input, 'tk'),
    numericValue(input, 'sn_vay'),
    stringValue(input, 'ma_kh'),
    actor.user_name,
    numericValue(input, 'tinh_tra'),
    dateValue(input, 'ngay_ku1'),
    typeof input.status1 === 'number' ? String(input.status1) : stringValue(input, 'status1'),
    dateValue(input, 'ngay_ku'),
    stringValue(input, 'ma_tra_cuu'),
  ];
}

@Injectable()
export class K030416Repository {
  constructor(@Inject(DatabaseService) private readonly database: DatabaseService) {}

  async get(code: string): Promise<Row | undefined> {
    const result = await this.database.query<Row>(
      'SELECT * FROM dbo.v_dmku WHERE ma_ku = $1::citext LIMIT 1', [code],
    );
    return result.rows[0];
  }

  async search(input: CatalogSearch): Promise<{ total: number; rows: Row[] }> {
    const options = catalogSearchOptions(input, viewColumns, 'ma_ku ASC, ten_ku ASC');
    const values: unknown[] = [];
    let where = '1=1';
    if (options.pattern !== undefined) {
      values.push(options.pattern);
      where = '(ma_ku LIKE $1::citext OR ten_ku LIKE $1::citext)';
    }
    const [result, count] = await Promise.all([
      this.database.query<Row>(
        `SELECT ${options.selected} FROM dbo.v_dmku WHERE ${where}
         ORDER BY ${options.ordering} LIMIT $${values.length + 1} OFFSET $${values.length + 2}`,
        [...values, options.limit, options.offset],
      ),
      this.database.query<{ total: string | number }>(
        `SELECT COUNT(*) AS total FROM dbo.v_dmku WHERE ${where}`, values,
      ),
    ]);
    return { rows: result.rows, total: Number(count.rows[0]?.total ?? 0) };
  }

  async create(code: string, input: Input, actor: K030416Actor): Promise<WriteResult> {
    return this.database.transaction(async tx => {
      const inserted = await tx.query(`INSERT INTO dbo.dmku
        (ma_ku, so_ku, ten_ku, ten_ku2, ma_vv, ma_hd, ma_hdm, ma_nt, tien_nt0, lai_suat1,
         ngay_ku2, lai_suat2, nh_ku1, nh_ku2, nh_ku3, date, ghi_chu, user_id, date0, user_id0,
         ma_ku_me, tk, sn_vay, ma_kh, user_name0, user_name, tinh_tra, ngay_ku1, status1, ngay_ku, ma_tra_cuu)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15,
          localtimestamp, $16, $17, localtimestamp, $17, $18, $19, $20, $21, $22, $22, $23, $24, $25, $26, $27)
        ON CONFLICT (ma_ku) DO NOTHING RETURNING ma_ku`, rateValues({ ...input, ma_ku: code }, actor));
      if (inserted.rowCount !== 1) return 'duplicate';
      await updateUserLog(tx, actor.user_name, menu, 'add');
      return 'success';
    });
  }

  async update(code: string, input: Input, actor: K030416Actor): Promise<WriteResult> {
    return this.database.transaction(async tx => {
      const source = await tx.query('SELECT 1 FROM dbo.dmku WHERE ma_ku = $1::citext LIMIT 1', [code]);
      if (!source.rows.length) return 'missing';

      const values: unknown[] = [actor.user_id, actor.user_name];
      const updates = ['date = localtimestamp', 'user_id = $1', 'user_name = $2'];
      for (const field of writableFields) {
        if (!Object.hasOwn(input, field)) continue;
        const value = field === 'status1' && typeof input[field] === 'number' ? String(input[field]) : input[field];
        values.push(value);
        updates.push(`${field} = $${values.length}`);
      }
      values.push(code);
      const result = await tx.query(
        `UPDATE dbo.dmku SET ${updates.join(', ')} WHERE ma_ku = $${values.length}::citext RETURNING ma_ku`,
        values,
      );
      if (result.rowCount !== 1) return 'missing';
      await updateUserLog(tx, actor.user_name, menu, 'edit');
      return 'success';
    });
  }

  async delete(code: string, actor: K030416Actor): Promise<WriteResult> {
    return this.database.transaction(async tx => {
      const source = await tx.query('SELECT 1 FROM dbo.dmku WHERE ma_ku = $1::citext LIMIT 1', [code]);
      if (!source.rows.length) return 'missing';
      if (await checkDeleteListId(tx, 'dmku', code) !== 0) return 'used';

      const result = await tx.query('DELETE FROM dbo.dmku WHERE ma_ku = $1::citext RETURNING ma_ku', [code]);
      if (result.rowCount !== 1) return 'missing';
      await updateUserLog(tx, actor.user_name, menu, 'delete');
      return 'success';
    });
  }

  async replace(oldCode: string, newCode: string, actor: K030416Actor): Promise<'success' | 'same'> {
    try {
      return await this.database.transaction(async tx => {
        await renameList(tx, 'dmku', oldCode, newCode, updateRenameSearch);
        await updateUserLog(tx, actor.user_name, menu, 'replace');
        return 'success' as const;
      });
    } catch (cause) {
      if (cause instanceof BadRequestException) return 'same';
      throw cause;
    }
  }
}
