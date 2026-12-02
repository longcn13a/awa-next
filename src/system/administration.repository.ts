import { Inject, Injectable, ServiceUnavailableException } from '@nestjs/common';
import { DatabaseService } from '../database/database.service';
import { updateUserLog } from './audit-log';
import { updateOptionValue } from './option-update';

type Actor = { user_id: number; user_name: string };
@Injectable()
export class AdministrationRepository {
  constructor(@Inject(DatabaseService) private readonly db: DatabaseService) {}
  async options(actor: Actor, unit: string): Promise<Record<string, unknown>[]> {
    const result = await this.db.query<Record<string, unknown>>(`SELECT a.ma_phan_he, a.stt, a.attribute, a.name, a.type,
      a.descript, a.descript2, COALESCE(u.value, d.value, a.value) AS value,
      a."default", a.formattype, a.inputmask, a.dupdate, a.onetimes, a.user_option, a.dvcs_option
      FROM dbo.options AS a
      LEFT JOIN dbo.dmdvcspro AS d ON a.name = d.name AND d.ma_dvcs = $2::dbo.udt_ma_dvcs
      LEFT JOIN LATERAL (SELECT value FROM dbo.userpro WHERE user_id = $1::dbo.udt_user_id AND name = a.name LIMIT 1) AS u ON true
      ORDER BY a.ma_phan_he NULLS FIRST, a.stt NULLS FIRST`, [actor.user_id, unit]);
    return result.rows;
  }
  async option(name: string): Promise<Record<string, unknown> | undefined> {
    const row = (await this.db.query<Record<string, unknown>>('SELECT * FROM dbo.options WHERE name = $1 LIMIT 1', [name.trim()])).rows[0];
    if (!row) return undefined;
    if (typeof row.formattype === 'string' && row.formattype.trim() === 'M') {
      row.dataSource = typeof row.inputmask === 'string' ? row.inputmask.split(',').filter(item => item.trim()).map(item => ({ ID: item })) : [];
    } else if (typeof row.formattype === 'string' && row.formattype.trim() === 'DM') {
      // shortcut: SQL stored in inputmask is not executed; migrate each allowed data source before enabling DM options.
      throw new ServiceUnavailableException('Option data source is not supported');
    }
    return row;
  }
  async updateOption(name: string, value: string, unit: string, actor: Actor): Promise<void> {
    await this.db.transaction(async tx => {
      await updateOptionValue(tx, name, value, actor.user_id, unit);
      await updateUserLog(tx, actor.user_name, '01.01.49', 'edit');
    });
  }
  async history(user: string): Promise<Record<string, unknown>[]> {
    const result = await this.db.query<Record<string, unknown>>(`SELECT a.user_name, b.comment, a.date0 AS ngay1, a.date AS ngay2,
      a.menu_id, a.action, a.action AS action2, a.count AS sl
      FROM dbo.userlog2 AS a LEFT JOIN dbo.userinfo AS b ON a.user_name = b.user_name
      WHERE LOWER($1::citext) = LOWER('') OR a.user_name = $1::citext
      ORDER BY a.user_name NULLS FIRST, a.date DESC NULLS LAST, a.action NULLS FIRST`, [user]);
    return result.rows;
  }
}
