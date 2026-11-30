import { Inject, Injectable, ServiceUnavailableException } from '@nestjs/common';
import { DatabaseService, DatabaseExecutor } from '../../database/database.service';
import { CatalogSearch, catalogSearchOptions } from '../shared/search-options';

const columns = new Set('ma_qs ten_qs ten_qs2 mau_hd loai_hd so_seri so_ct ngay_ct so_ct1 so_ct2 sl_huy ma_cts expr1 expr2 transform ngay_qs1 ngay_qs2 date status time user_id date0 time0 user_id0 ma_td1 ma_td2 ma_td3 ngay_td1 ngay_td2 ngay_td3 sl_td1 sl_td2 sl_td3 gc_td1 gc_td2 gc_td3 ma_tra_cuu kh_hd so_lien_hd ten_dn_in mst_dn_in ten_lien1 ten_lien2 ten_lien3 ten_lien4 ten_lien5 ten_lien6 ten_lien7 ten_lien8 ten_lien9 stt user_name user_name0 chkso_ct append_zero search kh_mau_hd is_hddt ma_dvcs from_dmqs loai_hd_thue ma_qs_hddt ds_user_id'.split(' '));
const textFields = ['ten_qs', 'ten_qs2', 'so_seri', 'ma_cts', 'ds_user_id', 'transform', 'mau_hd', 'loai_hd', 'expr1', 'expr2'];
const numericFields = ['so_ct', 'so_ct1', 'so_ct2', 'chkso_ct', 'append_zero'];
export const editableBookFields = [...textFields, ...numericFields, 'ngay_qs1', 'status', 'search'];
type Actor = { user_id: number; user_name: string };
function normalize(row: Record<string, unknown>): Record<string, unknown> {
  for (const field of ['so_ct', 'so_ct1', 'so_ct2', 'sl_huy', 'sl_td1', 'sl_td2', 'sl_td3', 'stt', 'from_dmqs']) if (typeof row[field] === 'string') row[field] = Number(row[field]);
  return row;
}
async function cursor(tx: DatabaseExecutor, sql: string, values: unknown[]): Promise<Record<string, unknown>[]> {
  const call = await tx.query<{ p_refcur: unknown }>(sql, values);
  const name = call.rows[0]?.p_refcur;
  if (typeof name !== 'string' || !name || name.includes('\0')) throw new ServiceUnavailableException('Database unavailable');
  return (await tx.query<Record<string, unknown>>(`FETCH ALL FROM "${name.replace(/"/g, '""')}"`, [])).rows;
}
@Injectable()
export class VoucherBookRepository {
  constructor(@Inject(DatabaseService) private readonly db: DatabaseService) {}
  async search(input: CatalogSearch): Promise<object> {
    const options = catalogSearchOptions(input, columns, 'ten_qs ASC'); const values: unknown[] = [];
    let where = '1=1';
    if (options.pattern !== undefined) { values.push(options.pattern); where = '(ma_qs LIKE $1 OR ten_qs LIKE $1 OR ten_qs2 LIKE $1 OR search LIKE $1)'; }
    const rows = await this.db.query<Record<string, unknown>>(`SELECT ${options.selected} FROM dbo.dmqs WHERE ${where} ORDER BY ${options.ordering} LIMIT $${values.length + 1} OFFSET $${values.length + 2}`, [...values, options.limit, options.offset]);
    const count = await this.db.query<{ total: string }>(`SELECT COUNT(*) AS total FROM dbo.dmqs WHERE ${where}`, values);
    return { total: Number(count.rows[0].total), rows: rows.rows.map(normalize) };
  }
  async detail(code: string): Promise<Record<string, unknown> | undefined> {
    const row = (await this.db.query<Record<string, unknown>>('SELECT * FROM dbo.dmqs WHERE ma_qs = $1 LIMIT 1', [code])).rows[0];
    return row && normalize(row);
  }
  async users(): Promise<Record<string, unknown>[]> { return (await this.db.query('SELECT user_id, user_name, user_pre FROM dbo.userinfo', [])).rows; }
  async voucherTypes(): Promise<Record<string, unknown>[]> {
    return this.db.transaction(async tx => (await cursor(tx, 'CALL dbo.getdmct($1)', [0])).map(row => {
      if (typeof row.sd_hddt_yn === 'string') row.sd_hddt_yn = Number(row.sd_hddt_yn); return row;
    }));
  }
  async create(input: Record<string, unknown>, actor: Actor): Promise<boolean> {
    return this.db.transaction(async tx => {
      // shortcut: duplicate checks are not serialized; resolve concurrency before production use.
      if ((await tx.query('SELECT ma_qs FROM dbo.dmqs WHERE ma_qs = $1', [input.ma_qs])).rows.length) return false;
      const now = new Date();
      const fields = ['ma_qs', ...textFields, ...numericFields, 'ngay_qs1', 'date', 'date0', 'user_id', 'user_id0', 'user_name', 'user_name0', 'status', 'search'];
      const values = [input.ma_qs, ...textFields.map(key => input[key] === undefined ? '' : input[key]), ...numericFields.map(key => input[key] === undefined || input[key] === '' ? 0 : input[key]), input.ngay_qs1 || null, now, now, actor.user_id, actor.user_id, actor.user_name, actor.user_name, '1', input.ma_qs];
      const result = await tx.query(`INSERT INTO dbo.dmqs (${fields.join(', ')}) VALUES (${values.map((_, i) => `$${i + 1}`).join(', ')})`, values);
      if (result.rowCount !== 1) throw new ServiceUnavailableException('Database unavailable');
      await tx.query('CALL dbo.updateuserlog2($1, $2, $3)', [actor.user_name, '01.20.10', 'add']); return true;
    });
  }
  async update(input: Record<string, unknown>, actor: Actor): Promise<boolean> {
    return this.db.transaction(async tx => {
      const fields = editableBookFields.filter(field => input[field] !== undefined);
      const values = fields.map(field => input[field]); const sets = fields.map((field, i) => `${field} = $${i + 1}`);
      values.push(new Date(), actor.user_id, actor.user_name, input.ma_qs);
      sets.push(`date = $${values.length - 3}`, `user_id = $${values.length - 2}`, `user_name = $${values.length - 1}`);
      const result = await tx.query(`UPDATE dbo.dmqs SET ${sets.join(', ')} WHERE ma_qs = $${values.length}`, values);
      if (result.rowCount === 0) return false;
      if (result.rowCount !== 1) throw new ServiceUnavailableException('Database unavailable');
      await tx.query('CALL dbo.updateuserlog2($1, $2, $3)', [actor.user_name, '01.20.10', 'edit']); return true;
    });
  }
  async remove(code: string, actor: Actor): Promise<'missing' | 'blocked' | 'success'> {
    const blocked = new Error('blocked');
    try { return await this.db.transaction(async tx => {
      if (!(await tx.query('SELECT ma_qs FROM dbo.dmqs WHERE ma_qs = $1', [code])).rows.length) return 'missing';
      const row = (await cursor(tx, 'CALL dbo.checkdeletelistid($1, $2)', ['dmqs', code]))[0];
      if (!row || row.status === null || row.status === undefined || !Number.isFinite(Number(row.status))) throw new ServiceUnavailableException('Database unavailable');
      if (Number(row.status) !== 0) throw blocked;
      const deleted = await tx.query('DELETE FROM dbo.dmqs WHERE ma_qs = $1', [code]);
      if (deleted.rowCount !== 1) throw new ServiceUnavailableException('Database unavailable');
      await tx.query('CALL dbo.updateuserlog2($1, $2, $3)', [actor.user_name, '01.20.10', 'delete']); return 'success';
    }); } catch (cause) { if (cause === blocked) return 'blocked'; throw cause; }
  }
  async replace(oldCode: string, newCode: string, actor: Actor): Promise<void> {
    await this.db.transaction(async tx => {
      await tx.query('CALL dbo.changelistid($1, $2, $3)', ['dmqs', oldCode, newCode]);
      await tx.query('CALL dbo.updateuserlog2($1, $2, $3)', [actor.user_name, '01.20.10', 'replace']);
    });
  }
}
