import { ConflictException, Inject, Injectable } from '@nestjs/common';
import { MenuPermissionActor } from '../../auth/menu-permission.service';
import { DatabaseExecutor, DatabaseService } from '../../database/database.service';
import { updateUserLog } from '../../system/audit-log';

export const flags = 'kc_ma_bpht kc_ma_hd kc_ma_phi kc_ma_hdm kc_ma_sp kc_so_lsx kc_ma_td kc_ma_td2 kc_ma_td3 kc_ma_vv'.split(' ');
export const textFields = ['ten_bt', 'ten_bt2', 'tk_no', 'tk_co'];
const inputFields = ['nam', 'stt', 'loai_kc', ...textFields, ...flags, 'th_kc', 'status'];
const monthlyReferences = Array.from({ length: 12 }, (_, i) => `stt_rec${String(i + 1).padStart(2, '0')}`);
const posted = (alias: string) => monthlyReferences.map(column => `btrim(coalesce(${alias}.${column}::text, '')) <> ''`).join(' OR ');
type Input = Record<string, unknown>;
const menu = '02.21.01';

async function loadGrid(tx: DatabaseExecutor, year: number) {
  const { rows } = await tx.query(`SELECT 0 AS chon_vv_yn, ''::varchar(64) AS ten_loai,
    CASE WHEN th_kc = '1' THEN '1 - Chỉ k/c các ps có mã' ELSE '2 - K/c tất cả các ps' END AS ten_th_kc,
    CASE WHEN th_kc = '1' THEN '1 - Input code only' ELSE '2 - All' END AS ten_th_kc2,
    CASE WHEN a.status = '1' THEN '1 - Còn sử dụng' ELSE ' 0 - Không còn sử dụng' END AS ten_status,
    CASE WHEN a.status = '1' THEN '1 - Using' ELSE '0 - None' END AS ten_status2,
    a.*, b.user_name, c.user_name AS user_name0
    FROM dbo.dmkc a LEFT JOIN dbo.userinfo b ON a.user_id = b.user_id
    LEFT JOIN dbo.userinfo c ON a.user_id = c.user_id
    WHERE nam = $1 ORDER BY a.stt NULLS FIRST, a.stt_rec`, [year]);
  return rows;
}

@Injectable()
export class K022101Repository {
  constructor(@Inject(DatabaseService) private readonly db: DatabaseService) {}

  grid(year: number, copy: boolean, actor: MenuPermissionActor) {
    if (!copy) return loadGrid(this.db, year);
    return this.db.transaction(async tx => {
      const used = await tx.query(`SELECT 1 FROM dbo.dmkc target
        WHERE target.nam = $1::integer AND (${posted('target')})
        AND EXISTS (SELECT 1 FROM dbo.dmkc previous WHERE previous.nam = $1::integer - 1
          AND previous.tk_no = target.tk_no AND previous.tk_co = target.tk_co) LIMIT 1`, [year]);
      if (used.rows.length) throw new ConflictException('Previously posted closing definitions cannot be replaced.');
      const sequence = await tx.query<{ previous: string; count: number }>(`SELECT
        coalesce(max(substring(stt_kc::text, 3, 9)::integer)
          FILTER (WHERE stt_kc::text ~ '^KC[0-9]{9}$'), 0)::text AS previous,
        count(*) FILTER (WHERE nam = $1::integer - 1)::integer AS count
        FROM dbo.dmkc`, [year]);
      if (Number(sequence.rows[0].previous) + sequence.rows[0].count > 999999999) {
        throw new ConflictException('Closing definition identifier sequence exhausted.');
      }
      await tx.query(`DELETE FROM dbo.dmkc target WHERE target.nam = $1::integer
        AND EXISTS (SELECT 1 FROM dbo.dmkc previous WHERE previous.nam = $1::integer - 1
          AND previous.tk_no = target.tk_no AND previous.tk_co = target.tk_co)`, [year]);

      const copiedColumns = 'stt ten_bt tk_no tk_co loai_kc kc_vv_yn kc_ma_bpht kc_ma_hd kc_td_yn status kc_gt_vv date0 time0 user_id0 date time user_id kc_ma_phi kc_ma_hdm kc_ma_sp kc_so_lsx kc_ma_td kc_ma_td2 kc_ma_td3 th_kc kc_ma_vv'.split(' ');
      const inserted = await tx.query(`INSERT INTO dbo.dmkc (nam, stt_kc, ${copiedColumns.join(', ')})
        SELECT $1::integer, 'KC' || lpad(($2::integer + row_number() OVER (ORDER BY stt_rec))::text, 9, '0'),
          ${copiedColumns.join(', ')} FROM dbo.dmkc WHERE nam = $1::integer - 1`, [year, sequence.rows[0].previous]);
      if (inserted.rowCount) await updateUserLog(tx, actor.user_name, menu, 'copy');
      return loadGrid(tx, year);
    });
  }

  async get(id: number) {
    return (await this.db.query('SELECT * FROM dbo.dmkc WHERE stt_rec = $1', [id])).rows[0];
  }

  add(input: Input, actor: MenuPermissionActor) {
    const defaults: Input = { nam: new Date().getFullYear(), loai_kc: 1, th_kc: '2', status: '1' };
    const values = inputFields.map(field => input[field] ?? defaults[field] ?? (textFields.includes(field) ? '' : 0));
    return this.db.transaction(async tx => {
      await tx.query(`INSERT INTO dbo.dmkc (${inputFields.join(', ')}, date, date0, user_id, user_id0)
        VALUES (${inputFields.map((_, i) => '$' + (i + 1)).join(', ')}, localtimestamp, localtimestamp,
          $${inputFields.length + 1}, $${inputFields.length + 1})`, [...values, actor.user_id]);
      await updateUserLog(tx, actor.user_name, menu, 'add');
    });
  }

  update(id: number, input: Input, actor: MenuPermissionActor) {
    const fields = inputFields.filter(field => input[field] !== undefined);
    return this.db.transaction(async tx => {
      const updates = ['date = localtimestamp', 'user_id = $2', ...fields.map((field, i) => `${field} = $${i + 3}`)];
      const result = await tx.query(`UPDATE dbo.dmkc SET ${updates.join(', ')} WHERE stt_rec = $1`,
        [id, actor.user_id, ...fields.map(field => input[field])]);
      if (!result.rowCount) return false;
      await updateUserLog(tx, actor.user_name, menu, 'edit');
      return true;
    });
  }

  delete(id: number, actor: MenuPermissionActor) {
    return this.db.transaction(async tx => {
      const deleted = await tx.query(`DELETE FROM dbo.dmkc AS d WHERE stt_rec = $1 AND NOT (${posted('d')})`, [id]);
      if (!deleted.rowCount) {
        const used = await tx.query<{ january: boolean; december: boolean; posted: boolean }>(`SELECT
          btrim(coalesce(stt_rec01::text, '')) <> '' AS january, btrim(coalesce(stt_rec12::text, '')) <> '' AS december,
          (${posted('d')}) AS posted FROM dbo.dmkc d WHERE stt_rec = $1`, [id]);
        return used.rows[0]?.january ? 'january' : used.rows[0]?.december ? 'december' : used.rows[0]?.posted ? 'used' : 'missing';
      }
      await updateUserLog(tx, actor.user_name, menu, 'delete');
      return 'success';
    });
  }
}
