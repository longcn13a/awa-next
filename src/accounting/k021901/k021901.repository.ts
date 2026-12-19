import { Inject, Injectable } from '@nestjs/common';
import { MenuPermissionActor } from '../../auth/menu-permission.service';
import { checkDeleteListId } from '../../catalog/shared/check-delete-list-id';
import { CatalogSearch, catalogSearchOptions } from '../../catalog/shared/search-options';
import { DatabaseExecutor, DatabaseService } from '../../database/database.service';
import { updateUserLog } from '../../system/audit-log';
import { K021901ReplaceInput, K021901ReplaceResult, replaceAccount } from './replace-account';

export type { K021901ReplaceInput, K021901ReplaceResult } from './replace-account';

const columns = new Set('tk0tmp tk0 ten_tk0 ma_nt tk_cn tk_sc tk_me bac_tk nh_tk0 ma_bpht ma_px ten_ngan date user_id date0 user_id0 ma_phi expr1 time0 time loai_tk ma_nt_temp ten_nt ten_phi ten_nh_tk0 tk_me_cn ten_tk_me loai_cl_no loai_cl_co ten_cl_no ten_cl_no2 ten_cl_co ten_cl_co2 user_name user_name0 ten_tk02 ten_ngan2 ten_nt2 ten_tk_me2 ten_nh_tk02 ten_phi2 ten_px ten_px2 ten_bpht ten_bpht2 search ma_vv_yn ma_phi_yn ma_bpht_yn ma_px_yn ghi_chu cac_ben_lq ma_ku_yn so_lsx_yn ma_sp_yn ma_hdm_yn ma_hd_yn ma_td_yn ma_td2_yn ma_td3_yn status'.split(' '));
export const accountTextFields = 'ten_tk0 ma_nt tk_me nh_tk0 ma_bpht ten_ngan ten_ngan2 ma_phi loai_cl_no loai_cl_co ten_tk02 ghi_chu'.split(' ');
export const accountFlags = 'bac_tk tk_cn tk_sc ma_vv_yn ma_phi_yn ma_bpht_yn ma_px_yn ma_ku_yn so_lsx_yn ma_sp_yn ma_hdm_yn ma_hd_yn ma_td_yn ma_td2_yn ma_td3_yn status'.split(' ');
const writable = [...accountTextFields, ...accountFlags, 'loai_tk'];
const menu = '02.19.01';
type Input = Record<string, unknown>;

async function prefixConflict(tx: DatabaseExecutor, code: string, parent: string): Promise<boolean> {
  const { rows } = await tx.query<{ found: boolean }>(`SELECT EXISTS (
    SELECT 1 FROM dbo.dmtk0
    WHERE btrim(tk0::text)::citext <> btrim($1::text)::citext
      AND btrim(coalesce(tk_me::text, ''))::citext = btrim($2::text)::citext
      AND (starts_with(lower(btrim(tk0::text)), lower(btrim($1::text)))
        OR starts_with(lower(btrim($1::text)), lower(btrim(tk0::text))))
  ) AS found`, [code, parent]);
  return rows[0].found;
}

@Injectable()
export class K021901Repository {
  constructor(@Inject(DatabaseService) private readonly db: DatabaseService) {}

  async replace(input: K021901ReplaceInput, actor: MenuPermissionActor): Promise<K021901ReplaceResult> {
    return this.db.transaction(async tx => {
      const result = await replaceAccount(tx, input);
      if (result === 'success') await updateUserLog(tx, actor.user_name, menu, 'edit');
      return result;
    });
  }

  async search(input: CatalogSearch): Promise<object> {
    const { selected, ordering, pattern, offset, limit } = catalogSearchOptions(input, columns, 'tk0 ASC');
    const where = 'WHERE $1::citext IS NULL OR tk0 LIKE $1::citext OR ten_tk0 LIKE $1::citext';
    const [rows, count] = await Promise.all([
      this.db.query(`SELECT ${selected} FROM dbo.v_dmtk0 ${where} ORDER BY ${ordering}, tk0 LIMIT $2 OFFSET $3`, [pattern, limit, offset]),
      this.db.query<{ total: number }>(`SELECT count(*)::integer AS total FROM dbo.v_dmtk0 ${where}`, [pattern]),
    ]);
    return { rows: rows.rows, total: count.rows[0].total };
  }

  async get(code: string) {
    return (await this.db.query('SELECT * FROM dbo.v_dmtk0 WHERE tk0 = $1::citext', [code])).rows[0];
  }

  create(code: string, input: Input, actor: MenuPermissionActor) {
    const defaults: Input = { status: '1', loai_tk: null };
    return this.db.transaction(async tx => {
      const found = await tx.query('SELECT 1 FROM dbo.dmtk0 WHERE tk0 = $1::citext', [code]);
      if (found.rows.length) return 'exists' as const;
      if (await prefixConflict(tx, code, String(input.tk_me ?? ''))) return 'conflict' as const;
      const values = writable.map(field => input[field] ?? (Object.hasOwn(defaults, field) ? defaults[field] : accountTextFields.includes(field) ? '' : 0));
      const user = writable.length + 2;
      await tx.query(`INSERT INTO dbo.dmtk0 (tk0, ${writable.join(', ')}, date, date0, user_id, user_id0, user_name, user_name0)
        VALUES ($1, ${writable.map((_, index) => '$' + (index + 2)).join(', ')}, localtimestamp, localtimestamp,
          $${user}, $${user}, $${user + 1}, $${user + 1})`, [code, ...values, actor.user_id, actor.user_name]);
      await updateUserLog(tx, actor.user_name, menu, 'add');
      return 'success' as const;
    });
  }

  update(code: string, input: Input, actor: MenuPermissionActor) {
    return this.db.transaction(async tx => {
      const found = await tx.query<{ parent: string | null }>('SELECT tk_me AS parent FROM dbo.dmtk0 WHERE tk0 = $1::citext', [code]);
      if (!found.rows.length) return 'missing' as const;
      const parent = Object.hasOwn(input, 'tk_me') ? input.tk_me : found.rows[0].parent;
      if (await prefixConflict(tx, code, String(parent ?? ''))) return 'conflict' as const;
      const fields = writable.filter(field => Object.hasOwn(input, field));
      const updates = ['date = localtimestamp', 'user_id = $2', 'user_name = $3', ...fields.map((field, i) => `${field} = $${i + 4}`)];
      const updated = await tx.query(`UPDATE dbo.dmtk0 SET ${updates.join(', ')} WHERE tk0 = $1::citext`,
        [code, actor.user_id, actor.user_name, ...fields.map(field => input[field])]);
      if (!updated.rowCount) return 'missing' as const;
      await updateUserLog(tx, actor.user_name, menu, 'edit');
      return 'success' as const;
    });
  }

  delete(code: string, actor: MenuPermissionActor) {
    return this.db.transaction(async tx => {
      if (await checkDeleteListId(tx, 'dmtk0', code)) return 'used' as const;
      const deleted = await tx.query('DELETE FROM dbo.dmtk0 WHERE tk0 = $1::citext', [code]);
      if (!deleted.rowCount) return 'missing' as const;
      await updateUserLog(tx, actor.user_name, menu, 'delete');
      return 'success' as const;
    });
  }
}
