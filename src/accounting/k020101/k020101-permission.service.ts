import { HttpException, Inject, Injectable } from '@nestjs/common';
import { DatabaseService } from '../../database/database.service';

export type K020101Action = 'read' | 'add' | 'edit' | 'delete';
export interface K020101Actor { user_id: number; user_name: string }

const denied = (): HttpException => new HttpException({ code: 'SYS030', message: 'There is not enough permission to access.', data: null }, 200);
const field = { read: 'r_read', add: 'r_add', edit: 'r_edit', delete: 'r_del' } as const;

/** Apply the legacy permission screen's menu-list semantics to the authenticated actor. */
@Injectable()
export class K020101PermissionService {
  constructor(@Inject(DatabaseService) private readonly db: DatabaseService) {}

  async require(actor: K020101Actor, action: K020101Action): Promise<void> {
    if (!Number.isSafeInteger(actor.user_id) || actor.user_id <= 0 || !actor.user_name || !Object.hasOwn(field, action)) throw denied();
    const column = field[action];
    // Identifiers come only from the fixed map; both identity values are bound.
    const users = await this.db.query<{ permissions: string | null; active: boolean }>(`SELECT ${column}::text AS permissions,
      user_name=$2::citext AND COALESCE(trang_thai,'1')='1' AS active FROM dbo.userinfo WHERE user_id=$1`, [actor.user_id, actor.user_name]);
    if (users.rows.length !== 1 || users.rows[0].active !== true || typeof users.rows[0].permissions !== 'string'
      || !users.rows[0].permissions.trim().split('/').includes('02.01.01')) throw denied();
  }
}
