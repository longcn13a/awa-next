import { Inject, Injectable, ServiceUnavailableException } from '@nestjs/common';
import { DatabaseService } from '../database/database.service';
import { CatalogSearch, catalogSearchOptions } from '../catalog/shared/search-options';

const columns = new Set('stt ma_phan_he ma_ct ten_ct ten_ct2 proc_post check_valid_store post_store process_store ma_ct_me so_ct ma_nt tieu_de_ct tieu_de2 so_lien so_lien_xac_minh ma_ct_in form stt_ct_nkc stt_ctntxt ct_nxt m_phdbf m_ctdbf m_ctgtdbf v_phdbf v_ctdbf v_ctgtdbf post_type m_sl_ct0 m_trung_so m_loc_nsd m_ong_ba m_ngay_lct date time dk_ctgs m_tk_thue ma_post ma_gd so_dong_in f11 dupdate m_bp_bh ngay_ks user_name user_name0 search m_dmqs user_id_date user_id date1 time1 user_name1 m_gc_hddt_td1 m_gc_hddt_td2 m_gc_hddt_td3 sd_hddt_yn'.split(' '));
const editable = ['ma_gd', 'ma_post', 'ten_ct', 'm_loc_nsd', 'm_sl_ct0', 'so_dong_in', 'stt_ct_nkc', 'ngay_ks'];
const detailFields = ['status', 'status2', 'status3', 'caption', 'caption2', 'order', 'order2', 'width', 'carry'];
type Actor = { user_id: number; user_name: string };
type Detail = Record<string, unknown>;
function numeric(row: Detail): Detail { for (const key of ['stt', 'stt0', 'order', 'order2', 'width', 'carry']) if (typeof row[key] === 'string') row[key] = Number(row[key]); return row; }
@Injectable()
export class VoucherSetupRepository {
  constructor(@Inject(DatabaseService) private readonly db: DatabaseService) {}
  async search(input: CatalogSearch, closing: boolean): Promise<object> {
    const options = catalogSearchOptions(input, columns, 'stt ASC'); const values: unknown[] = [];
    let where = '1=1';
    if (options.pattern !== undefined) { values.push(options.pattern); where = closing ? '(ma_ct LIKE $1)' : '(ma_ct LIKE $1 OR ten_ct LIKE $1 OR ten_ct2 LIKE $1)'; }
    const rows = await this.db.query<Detail>(`SELECT ${options.selected} FROM dbo.dmct WHERE ${where} ORDER BY ${options.ordering} LIMIT $${values.length + 1} OFFSET $${values.length + 2}`, [...values, options.limit, options.offset]);
    const count = await this.db.query<{ total: string }>(`SELECT COUNT(*) AS total FROM dbo.dmct WHERE ${where}`, values);
    return { total: Number(count.rows[0].total), rows: rows.rows.map(numeric) };
  }
  async detail(code: string): Promise<Detail | undefined> { const row = (await this.db.query<Detail>('SELECT * FROM dbo.dmct WHERE ma_ct = $1 LIMIT 1', [code])).rows[0]; return row && numeric(row); }
  async related(code: string, kind: 'optional' | 'transaction' | 'handling'): Promise<Detail[]> {
    const query = kind === 'optional' ? "SELECT * FROM dbo.v_dmctct WHERE ma_ct = $1 AND ma_dm NOT IN ('dmlot', 'dmlotxuat', 'm_han_sd_lot') ORDER BY stt" : kind === 'transaction' ? 'SELECT loai_ct, ten_gd, ten_gd2 FROM dbo.v_dmmagd WHERE ma_ct = $1 ORDER BY stt, ma_ct, ma_gd' : 'SELECT ma_post, ten_post, ten_post2 FROM dbo.dmpost WHERE ma_ct = $1';
    return (await this.db.query<Detail>(query, [code])).rows.map(numeric);
  }
  async update(input: Detail, actor: Actor): Promise<boolean> {
    return this.db.transaction(async tx => {
      const fields = editable.filter(field => input[field] !== undefined); const values = fields.map(field => input[field]);
      const sets = fields.map((field, i) => `${field} = $${i + 1}`); values.push(new Date(), actor.user_id, actor.user_name, input.ma_ct);
      sets.push(`date = $${values.length - 3}`, `user_id = $${values.length - 2}`, `user_name = $${values.length - 1}`);
      const result = await tx.query(`UPDATE dbo.dmct SET ${sets.join(', ')} WHERE ma_ct = $${values.length}`, values);
      if (result.rowCount === 0) return false;
      if (result.rowCount !== 1) throw new ServiceUnavailableException('Database unavailable');
      await tx.query('CALL dbo.updateuserlog2($1, $2, $3)', [actor.user_name, '01.01.01', 'edit']); return true;
    });
  }
  async updateOptional(code: string, rows: Detail[]): Promise<void> {
    await this.db.transaction(async tx => {
      for (const row of rows) {
        const maDm = row.ma_dm as string; const special = maDm.trim();
        if (special === 'm_ong_ba' || special === 'm_ngay_lct') {
          const updated = await tx.query(`UPDATE dbo.dmct SET "${special}" = $1 WHERE ma_ct = $2`, [row.status3 ? 1 : 0, code]);
          if (updated.rowCount !== 1) throw new ServiceUnavailableException('Database unavailable');
        }
        const fields = detailFields.filter(field => row[field] !== undefined); const values = fields.map(field => row[field]);
        const sets = fields.map((field, i) => `"${field}" = $${i + 1}`); values.push(code, maDm);
        const updated = await tx.query(`UPDATE dbo.dmctct SET ${sets.join(', ')} WHERE ma_ct = $${values.length - 1} AND ma_dm = $${values.length}`, values);
        if (updated.rowCount !== 1) throw new ServiceUnavailableException('Database unavailable');
      }
    });
  }
  async close(rows: Detail[], actor: Actor): Promise<boolean> {
    const missing = new Error('missing');
    try { return await this.db.transaction(async tx => {
      for (const row of rows) {
        const result = await tx.query('UPDATE dbo.dmct SET ngay_ks = $1, date = $2, user_id = $3, user_name = $4 WHERE ma_ct = $5', [row.ngay_ks, new Date(), actor.user_id, actor.user_name, row.ma_ct]);
        if (result.rowCount === 0) throw missing;
        if (result.rowCount !== 1) throw new ServiceUnavailableException('Database unavailable');
      }
      await tx.query('CALL dbo.updateuserlog2($1, $2, $3)', [actor.user_name, '01.01.01', 'edit']); return true;
    }); } catch (cause) { if (cause === missing) return false; throw cause; }
  }
}
