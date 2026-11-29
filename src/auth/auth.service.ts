import { Inject, Injectable, ServiceUnavailableException } from '@nestjs/common';
import { timingSafeEqual } from 'node:crypto';
import * as jwt from 'jsonwebtoken';
import { DatabaseService } from '../database/database.service';
import { hashPassword, legacyFingerprint, verifyPassword } from './password';

type Session = { id: number; createdAt: Date; updatedAt: Date; expiredAt: Date };
type UserRow = { user_id: number; user_name: string; user_pre: string | null; comment: string | null; is_admin: string | number | null; admin_root: string | number | null; ma_dvcs: string | null; password: string | null; password_hash: string | null; legacy_fingerprint: string | null };
type LegacyError = { code: string; message: string; data: null };
const error = (code: string, message: string): LegacyError => ({ code, message, data: null });
const badToken = () => error('SYS003', 'Authentication token are not matching');

@Injectable()
export class AuthService {
  constructor(@Inject(DatabaseService) private readonly database: DatabaseService) {}

  private secret(): string {
    const secret = process.env.LEGACY_AUTH_SECRET;
    if (!secret) throw new ServiceUnavailableException('Authentication is not configured');
    return secret;
  }

  private sign(data: object): string {
    return jwt.sign(data, this.secret() + '@!5#', { algorithm: 'HS256', expiresIn: '30d' });
  }

  private verify(token: unknown): jwt.JwtPayload | undefined {
    if (typeof token !== 'string' || token.length < 30 || token.length > 8192) return undefined;
    try {
      const decoded = jwt.verify(token, this.secret() + '@!5#', { algorithms: ['HS256'] });
      return typeof decoded === 'object' && Number.isSafeInteger(decoded.id) && decoded.id > 0 ? decoded : undefined;
    } catch (cause) {
      if (cause instanceof ServiceUnavailableException) throw cause;
      return undefined;
    }
  }

  private matchesSecret(provided: unknown): boolean {
    const expected = Buffer.from(this.secret());
    if (typeof provided !== 'string') return false;
    const actual = Buffer.from(provided);
    return actual.length === expected.length && timingSafeEqual(actual, expected);
  }

  async getToken(secret: unknown): Promise<object> {
    if (!this.matchesSecret(secret)) return error('SYS008', 'Authentication secret is required');
    const now = new Date();
    const expires = new Date(now.getTime() + 10 * 86400000);
    const result = await this.database.query<Session>(
      'INSERT INTO public.awa_auth_sessions (created_at, updated_at, expired_at) VALUES ($1, $1, $2) RETURNING id, created_at AS "createdAt", updated_at AS "updatedAt", expired_at AS "expiredAt"',
      [now, expires],
    );
    const session = result.rows[0];
    return { code: 200, message: '', data: session, token: this.sign(session) };
  }

  async checkToken(secret: unknown, token: unknown): Promise<object> {
    if (!this.matchesSecret(secret)) return error('SYS008', 'Authentication secret is required');
    if (typeof token !== 'string' || token.length < 30) return error('AUTH001', 'The token is required');
    const data = this.verify(token);
    if (!data) return badToken();
    delete data.iat;
    delete data.exp;
    data.expiredAt = new Date(Date.now() + 10 * 86400000);
    return { code: 200, message: '', data: { token: this.sign(data) } };
  }

  async login(token: unknown, params: Record<string, unknown>): Promise<object> {
    if (typeof token !== 'string' || token.length < 30) return error('SYS002', 'Authentication token is required');
    const auth = this.verify(token);
    if (!auth) return badToken();
    const { username, password, division } = params;
    if (typeof username !== 'string' || !username || username.length > 1024) return error('USER001', 'Username is required');
    if (typeof password !== 'string' || !password || password.length > 4096) return error('USER002', 'Password is required');
    const result = await this.database.query<UserRow>(
      "SELECT u.user_id, u.user_name, u.user_pre, u.comment, u.is_admin, u.admin_root, u.ma_dvcs, u.password, h.password_hash, h.legacy_fingerprint FROM dbo.userinfo u LEFT JOIN public.awa_password_hashes h ON h.user_id = u.user_id WHERE COALESCE(u.trang_thai, '1') = '1' AND (u.user_name = $1 OR u.e_mail = $1) LIMIT 1",
      [username],
    );
    const user = result.rows[0];
    if (!user?.password) return error('VALIDATE004', 'Not found.');
    const verified = await verifyPassword(password, user.password, user.password_hash, user.legacy_fingerprint, this.secret());
    if (!verified.valid) return error('VALIDATE004', 'Not found.');
    if (Number.parseInt(String(user.is_admin), 10) !== 1 &&
        (typeof division !== 'string' || !user.ma_dvcs?.split(',').some(item => item.trim() === division.trim()))) {
      return error('USER003', 'User has no authority in this division');
    }
    const now = new Date();
    const expires = new Date(now.getTime() + 10 * 86400000);
    const updated = await this.database.query<Session>(
      'UPDATE public.awa_auth_sessions SET updated_at = $2, expired_at = $3 WHERE id = $1 RETURNING id, created_at AS "createdAt", updated_at AS "updatedAt", expired_at AS "expiredAt"',
      [auth.id, now, expires],
    );
    if (!updated.rows[0]) return error('VALIDATE004', 'Not found.');
    if (verified.upgrade) {
      const hash = await hashPassword(password);
      const stored = await this.database.query<{ user_id: number }>(
        "INSERT INTO public.awa_password_hashes (user_id, password_hash, legacy_fingerprint) SELECT u.user_id, $2, $3 FROM dbo.userinfo u WHERE u.user_id = $1 AND convert_to(u.password::text, 'UTF8') = convert_to($4::text, 'UTF8') ON CONFLICT (user_id) DO UPDATE SET password_hash = EXCLUDED.password_hash, legacy_fingerprint = EXCLUDED.legacy_fingerprint, updated_at = now() RETURNING user_id",
        [user.user_id, hash, legacyFingerprint(user.password, this.secret()), user.password],
      );
      if (!stored.rows[0]) return error('VALIDATE004', 'Not found.');
    }
    const { password: _password, password_hash: _hash, legacy_fingerprint: _fingerprint, ...publicUser } = user;
    const userData = { ...publicUser, is_admin: user.is_admin === null ? null : Number(user.is_admin), admin_root: user.admin_root === null ? null : Number(user.admin_root) };
    const signed = this.sign({ ...updated.rows[0], user: { user_id: user.user_id, user_name: user.user_name } });
    return { code: 200, message: '', data: { user: userData, token: signed } };
  }
}
