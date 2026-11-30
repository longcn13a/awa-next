import { Inject, Injectable, ServiceUnavailableException } from '@nestjs/common';
import { DatabaseService, DatabaseExecutor } from '../database/database.service';

type Actor = { user_id: number; user_name: string };
async function fetchCursor(tx: DatabaseExecutor, call: string, values: unknown[], field: string): Promise<Record<string, unknown>[]> {
  const result = await tx.query<Record<string, unknown>>(call, values); const cursor = result.rows[0]?.[field];
  if (typeof cursor !== 'string' || !cursor || cursor.includes('\0')) throw new ServiceUnavailableException('Database unavailable');
  return (await tx.query<Record<string, unknown>>(`FETCH ALL FROM "${cursor.replace(/"/g, '""')}"`, [])).rows;
}
@Injectable()
export class AdministrationRepository {
  constructor(@Inject(DatabaseService) private readonly db: DatabaseService) {}
  async options(actor: Actor, unit: string): Promise<Record<string, unknown>[]> {
    return this.db.transaction(tx => fetchCursor(tx, 'CALL dbo.getoptions($1, $2)', [actor.user_id, unit], 'p_refcur_2'));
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
      await tx.query('CALL dbo.updateoption($1, $2, $3, $4)', [name, value, String(actor.user_id), unit]);
      await tx.query('CALL dbo.updateuserlog2($1, $2, $3)', [actor.user_name, '01.01.49', 'edit']);
    });
  }
  async history(user: string): Promise<Record<string, unknown>[]> {
    const now = new Date();
    return this.db.transaction(tx => fetchCursor(tx, 'CALL dbo.smusernk($1, $2, $3, $4)', [now, now, user, '3'], 'p_refcur'));
  }
}
