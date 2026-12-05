import { HttpException, Inject, Injectable } from '@nestjs/common';
import { DatabaseService } from '../database/database.service';

export type MenuPermissionAction = 'read' | 'add' | 'edit' | 'delete';
export interface MenuPermissionActor { user_id: number; user_name: string }

const denied = (): HttpException => new HttpException({ code: 'SYS030', message: 'There is not enough permission to access.', data: null }, 200);
const field = { read: 'r_read', add: 'r_add', edit: 'r_edit', delete: 'r_del' } as const;

@Injectable()
export class MenuPermissionService {
  constructor(@Inject(DatabaseService) private readonly db: DatabaseService) {}

  async require(actor: MenuPermissionActor, menuId: string, action: MenuPermissionAction): Promise<void> {
    if (!Number.isSafeInteger(actor.user_id) || actor.user_id <= 0 || !actor.user_name ||
      typeof menuId !== 'string' || !menuId || menuId.length > 64 || !Object.hasOwn(field, action)) throw denied();
    const column = field[action];
    const users = await this.db.query<{ permissions: string | null; active: boolean }>(`SELECT ${column}::text AS permissions,
      user_name=$2::citext AND COALESCE(trang_thai,'1')='1' AS active FROM dbo.userinfo WHERE user_id=$1`, [actor.user_id, actor.user_name]);
    if (users.rows.length !== 1 || users.rows[0].active !== true || typeof users.rows[0].permissions !== 'string'
      || !users.rows[0].permissions.trim().split('/').includes(menuId)) throw denied();
  }
}
