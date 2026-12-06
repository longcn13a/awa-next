import { Inject, Injectable } from '@nestjs/common';
import { MenuPermissionActor } from '../../auth/menu-permission.service';
import { checkDeleteListId } from '../../catalog/shared/check-delete-list-id';
import { CatalogSearch, catalogSearchOptions } from '../../catalog/shared/search-options';
import { DatabaseService } from '../../database/database.service';
import { updateUserLog } from '../../system/audit-log';

const columns = new Set('ma_bpht ten_bpht tk621 tk622 tk623 tk627 tk154 kieu_thnvl tk_t_nvltt tk_t_hs date time user_id date0 time0 user_id0 ma_td1 ma_td2 ma_td3 ngay_td1 ngay_td2 ngay_td3 sl_td1 sl_td2 sl_td3 gc_td1 gc_td2 gc_td3 ma_tra_cuu user_name user_name0 ten_bpht2 search status ma_dvcs ten_dvcs ten_dvcs2 status2 tk_dd'.split(' '));
export const departmentFields = ['ten_bpht', 'ten_bpht2', 'ma_tra_cuu', 'ma_dvcs', 'tk_dd', 'status', 'status2'] as const;
const defaults = ['', '', '', '', '', '1', '0'];
const menu = '02.70.00';
const scope = (unit: string, user: string): string => `EXISTS (
  SELECT 1 FROM dbo.userinfo AS u WHERE u.user_id = ${user}
    AND (u.is_admin::text = '1' OR btrim(coalesce(${unit}::text, '')) = ''
      OR btrim(${unit}::text)::citext IN (
        SELECT btrim(item)::citext FROM unnest(string_to_array(u.ma_dvcs::text, ',')) AS assigned(item)
      )))`;

@Injectable()
export class K027000Repository {
  constructor(@Inject(DatabaseService) private readonly db: DatabaseService) {}

  async search(input: CatalogSearch, actor: MenuPermissionActor): Promise<object> {
    const { selected, ordering, pattern, offset, limit } = catalogSearchOptions(input, columns, 'ten_bpht ASC');
    const where = `WHERE ${scope('ma_dvcs', '$2')} AND
      ($1::citext IS NULL OR ma_bpht LIKE $1::citext OR ten_bpht LIKE $1::citext OR ten_bpht2 LIKE $1::citext)`;
    const params = [pattern, actor.user_id];
    const [rows, count] = await Promise.all([
      this.db.query(`SELECT ${selected} FROM dbo.v_dmbpht ${where} ORDER BY ${ordering}, ma_bpht LIMIT $3 OFFSET $4`,
        [...params, limit, offset]),
      this.db.query<{ total: number }>(`SELECT count(*)::integer AS total FROM dbo.v_dmbpht ${where}`, params),
    ]);
    return { rows: rows.rows, total: count.rows[0].total };
  }

  get(code: string, actor: MenuPermissionActor): Promise<object | undefined> {
    return this.db.transaction(async tx => {
      const { rows } = await tx.query(`SELECT * FROM dbo.v_dmbpht WHERE ma_bpht = $1::citext AND ${scope('ma_dvcs', '$2')}`,
        [code, actor.user_id]);
      if (rows[0]) return { ...rows[0], isReadOnly: await checkDeleteListId(tx, 'dmbpht', code) !== 0 };
    });
  }

  create(code: string, input: Record<string, unknown>, actor: MenuPermissionActor) {
    return this.db.transaction(async tx => {
      const permission = await tx.query<{ ok: boolean }>(`SELECT ${scope('$1::text', '$2')} AS ok`, [input.ma_dvcs, actor.user_id]);
      if (!permission.rows[0]?.ok) return 'forbidden' as const;
      const found = await tx.query('SELECT 1 FROM dbo.dmbpht WHERE ma_bpht = $1::citext', [code]);
      if (found.rows.length) return 'exists' as const;
      await tx.query(`INSERT INTO dbo.dmbpht (ma_bpht, ${departmentFields.join(', ')}, date, date0, user_id, user_id0, user_name, user_name0)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,localtimestamp,localtimestamp,$9,$9,$10,$10)`,
      [code, ...departmentFields.map((field, index) => input[field] ?? defaults[index]), actor.user_id, actor.user_name]);
      await updateUserLog(tx, actor.user_name, menu, 'add');
      return 'success' as const;
    });
  }

  update(old: string, code: string, input: Record<string, unknown>, actor: MenuPermissionActor) {
    return this.db.transaction(async tx => {
      const found = await tx.query(`SELECT 1 FROM dbo.dmbpht WHERE ma_bpht = $1::citext AND ${scope('ma_dvcs', '$2')}`, [old, actor.user_id]);
      if (!found.rows.length) return 'missing' as const;
      if (input.ma_dvcs != null) {
        const permission = await tx.query<{ ok: boolean }>(`SELECT ${scope('$1::text', '$2')} AS ok`, [input.ma_dvcs, actor.user_id]);
        if (!permission.rows[0]?.ok) return 'forbidden' as const;
      }
      if (await checkDeleteListId(tx, 'dmbpht', old)) return 'used' as const;
      const duplicate = await tx.query('SELECT 1 FROM dbo.dmbpht WHERE ma_bpht = $1::citext AND ma_bpht <> $2::citext', [code, old]);
      if (duplicate.rows.length) return 'exists' as const;
      const fields = departmentFields.filter(field => Object.hasOwn(input, field));
      const updates = fields.map((field, index) => `${field} = $${index + 5}`);
      const changed = await tx.query(`UPDATE dbo.dmbpht SET ${[...updates, 'ma_bpht = $2', 'date = localtimestamp', 'user_id = $3', 'user_name = $4'].join(', ')}
        WHERE ma_bpht = $1::citext`, [old, code, actor.user_id, actor.user_name, ...fields.map(field => input[field])]);
      if (changed.rowCount === 0) return 'missing' as const;
      await updateUserLog(tx, actor.user_name, menu, 'edit');
      return 'success' as const;
    });
  }

  delete(code: string, actor: MenuPermissionActor) {
    return this.db.transaction(async tx => {
      const found = await tx.query(`SELECT 1 FROM dbo.dmbpht WHERE ma_bpht = $1::citext AND ${scope('ma_dvcs', '$2')}`, [code, actor.user_id]);
      if (!found.rows.length) return 'missing' as const;
      if (await checkDeleteListId(tx, 'dmbpht', code)) return 'used' as const;
      const deleted = await tx.query(`DELETE FROM dbo.dmbpht WHERE ma_bpht = $1::citext AND ${scope('ma_dvcs', '$2')}`, [code, actor.user_id]);
      return deleted.rowCount === 0 ? 'missing' as const : 'success' as const;
    });
  }
}
