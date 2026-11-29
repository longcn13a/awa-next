import { Inject, Injectable } from '@nestjs/common';
import { DatabaseExecutor, DatabaseService } from '../database/database.service';

export type Session = { id: number; createdAt: Date; updatedAt: Date; expiredAt: Date };
export type UserRow = { user_id: number; user_name: string; user_pre: string | null; comment: string | null; is_admin: string | number | null; admin_root: string | number | null; ma_dvcs: string | null; password: string | null; password_hash: string | null; legacy_fingerprint: string | null };
export type PasswordUpgrade = { userId: number; hash: string; fingerprint: string; previousPassword: string };
class LoginRejected extends Error {}

@Injectable()
export class AuthRepository {
  constructor(@Inject(DatabaseService) private readonly database: DatabaseService) {}

  async createSession(now: Date, expires: Date): Promise<Session> {
    const result = await this.database.query<Session>(
      'INSERT INTO dbo.awa_auth_sessions (created_at, updated_at, expired_at) VALUES ($1, $1, $2) RETURNING id, created_at AS "createdAt", updated_at AS "updatedAt", expired_at AS "expiredAt"',
      [now, expires],
    );
    return result.rows[0];
  }

  async findUser(username: string): Promise<UserRow | undefined> {
    const result = await this.database.query<UserRow>(
      "SELECT u.user_id, u.user_name, u.user_pre, u.comment, u.is_admin, u.admin_root, u.ma_dvcs, u.password, h.password_hash, h.legacy_fingerprint FROM dbo.userinfo u LEFT JOIN dbo.awa_password_hashes h ON h.user_id = u.user_id WHERE COALESCE(u.trang_thai, '1') = '1' AND (u.user_name = $1 OR u.e_mail = $1) LIMIT 1",
      [username],
    );
    return result.rows[0];
  }

  async findSessionExpiry(id: number): Promise<Date | undefined> {
    const result = await this.database.query<{ expired_at: Date }>(
      'SELECT expired_at FROM dbo.awa_auth_sessions WHERE id = $1', [id],
    );
    return result.rows[0]?.expired_at;
  }

  async isActiveUser(id: number, username: string): Promise<boolean> {
    const result = await this.database.query<{ user_id: number }>(
      "SELECT user_id FROM dbo.userinfo WHERE user_id = $1 AND user_name = $2 AND COALESCE(trang_thai, '1') = '1'", [id, username],
    );
    return result.rows.length === 1;
  }

  async findDivisionScope(id: number, username: string): Promise<{ is_admin: string | number | null; ma_dvcs: string | null } | undefined> {
    const result = await this.database.query<{ is_admin: string | number | null; ma_dvcs: string | null }>(
      "SELECT is_admin, ma_dvcs FROM dbo.userinfo WHERE user_id = $1 AND user_name = $2 AND COALESCE(trang_thai, '1') = '1'", [id, username],
    );
    return result.rows[0];
  }

  async deleteSession(id: number): Promise<boolean> {
    const result = await this.database.query<{ id: number }>(
      'DELETE FROM dbo.awa_auth_sessions WHERE id = $1 RETURNING id', [id],
    );
    return result.rows.length === 1;
  }

  private async updateSession(executor: DatabaseExecutor, id: number, now: Date, expires: Date): Promise<Session | undefined> {
    const result = await executor.query<Session>(
      'UPDATE dbo.awa_auth_sessions SET updated_at = $2, expired_at = $3 WHERE id = $1 AND expired_at > CURRENT_TIMESTAMP RETURNING id, created_at AS "createdAt", updated_at AS "updatedAt", expired_at AS "expiredAt"',
      [id, now, expires],
    );
    return result.rows[0];
  }

  private async savePasswordHash(executor: DatabaseExecutor, userId: number, hash: string, fingerprint: string, previousPassword: string): Promise<boolean> {
    const result = await executor.query<{ user_id: number }>(
      "INSERT INTO dbo.awa_password_hashes (user_id, password_hash, legacy_fingerprint) SELECT u.user_id, $2, $3 FROM dbo.userinfo u WHERE u.user_id = $1 AND convert_to(u.password::text, 'UTF8') = convert_to($4::text, 'UTF8') ON CONFLICT (user_id) DO UPDATE SET password_hash = EXCLUDED.password_hash, legacy_fingerprint = EXCLUDED.legacy_fingerprint, updated_at = now() RETURNING user_id",
      [userId, hash, fingerprint, previousPassword],
    );
    return Boolean(result.rows[0]);
  }

  async completeLogin(id: number, now: Date, expires: Date, upgrade?: PasswordUpgrade): Promise<Session | undefined> {
    try {
      return await this.database.transaction(async executor => {
        const session = await this.updateSession(executor, id, now, expires);
        if (!session) throw new LoginRejected();
        if (upgrade && !await this.savePasswordHash(executor, upgrade.userId, upgrade.hash, upgrade.fingerprint, upgrade.previousPassword)) {
          throw new LoginRejected();
        }
        return session;
      });
    } catch (cause) {
      if (cause instanceof LoginRejected) return undefined;
      throw cause;
    }
  }
}
