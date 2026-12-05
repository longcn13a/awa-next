import { HttpException, Inject, Injectable, ServiceUnavailableException } from '@nestjs/common';
import { timingSafeEqual } from 'node:crypto';
import * as jwt from 'jsonwebtoken';
import { AuthRepository } from './auth.repository';
import { hashPassword, legacyFingerprint, verifyPassword } from './password';

type LegacyError = { code: string; message: string; data: null };
const error = (code: string, message: string): LegacyError => ({ code, message, data: null });
const badToken = () => error('SYS003', 'Authentication token are not matching');

@Injectable()
export class AuthService {
  constructor(@Inject(AuthRepository) private readonly repository: AuthRepository) {}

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

  private async activeUser(user: unknown): Promise<boolean> {
    if (!user || typeof user !== 'object' || !('user_id' in user) || !('user_name' in user) ||
        !Number.isSafeInteger(user.user_id) || (user.user_id as number) < 1 ||
        typeof user.user_name !== 'string' || !user.user_name) return false;
    return this.repository.isActiveUser(user.user_id as number, user.user_name);
  }

  async authorizeUser(token: unknown): Promise<LegacyError | undefined> {
    if (typeof token !== 'string' || token.length < 30) return error('SYS002', 'Authentication token is required');
    const data = this.verify(token);
    if (!data) return badToken();
    const expiry = typeof data.expiredAt === 'string' ? Date.parse(data.expiredAt) : NaN;
    if (!Number.isFinite(expiry)) return badToken();
    if (expiry <= Date.now()) return error('SYS004', 'Authentication token is expired');
    const user: unknown = data.user;
    if (!user || typeof user !== 'object' || !('user_name' in user) || typeof user.user_name !== 'string' || !user.user_name) {
      return error('SYS030', 'There is not enough permission to access. Please login.');
    }
    const session = await this.repository.findSession(data.id);
    if (!session) return badToken();
    if (session.user_id !== null &&
        (!user || typeof user !== 'object' || !('user_id' in user) || user.user_id !== session.user_id)) return badToken();
    if (!(session.expired_at instanceof Date) || !Number.isFinite(session.expired_at.getTime())) return badToken();
    if (session.expired_at.getTime() <= Date.now()) return error('SYS004', 'Authentication token is expired');
    if (!await this.activeUser(user)) return error('SYS030', 'There is not enough permission to access. Please login.');
    return undefined;
  }

  async authenticatedActor(token: unknown): Promise<{ user_id: number; user_name: string }> {
    const failure = await this.authorizeUser(token);
    if (failure) throw new HttpException(failure, 200);
    const user = this.verify(token)?.user as { user_id: number; user_name: string };
    return { user_id: user.user_id, user_name: user.user_name };
  }

  async getToken(secret: unknown): Promise<object> {
    if (!this.matchesSecret(secret)) return error('SYS008', 'Authentication secret is required');
    const now = new Date();
    const expires = new Date(now.getTime() + 10 * 86400000);
    const session = await this.repository.createSession(now, expires);
    return { code: 200, message: '', data: session, token: this.sign(session) };
  }

  async checkToken(secret: unknown, token: unknown): Promise<object> {
    if (!this.matchesSecret(secret)) return error('SYS008', 'Authentication secret is required');
    if (typeof token !== 'string' || token.length < 30) return error('AUTH001', 'The token is required');
    const data = this.verify(token);
    if (!data) return badToken();
    const expiry = typeof data.expiredAt === 'string' ? Date.parse(data.expiredAt) : NaN;
    if (!Number.isFinite(expiry)) return badToken();
    if (expiry <= Date.now()) return error('SYS004', 'Authentication token is expired');
    const session = await this.repository.findSession(data.id);
    if (!session || !(session.expired_at instanceof Date) || !Number.isFinite(session.expired_at.getTime())) return badToken();
    if (session.expired_at.getTime() <= Date.now()) return error('SYS004', 'Authentication token is expired');
    if (session.user_id !== null &&
        (!data.user || typeof data.user !== 'object' || !('user_id' in data.user) || data.user.user_id !== session.user_id)) {
      return error('SYS030', 'There is not enough permission to access. Please login.');
    }
    if (data.user !== undefined && !await this.activeUser(data.user)) return error('SYS030', 'There is not enough permission to access. Please login.');
    delete data.iat;
    delete data.exp;
    data.expiredAt = session.expired_at;
    return { code: 200, message: '', data: { token: this.sign(data) } };
  }

  async logout(token: unknown): Promise<object> {
    if (typeof token !== 'string' || token.length < 30) return error('SYS002', 'Authentication token is required');
    const data = this.verify(token);
    if (!data) return badToken();
    if (!await this.repository.deleteSession(data.id)) return badToken();
    return { code: 200, message: '', data: null };
  }

  async revokeSessionsForUser(userId: number): Promise<number> {
    if (!Number.isSafeInteger(userId) || userId < 1) throw new TypeError('A valid user ID is required');
    return this.repository.deleteSessionsForUser(userId);
  }

  async login(token: unknown, params: Record<string, unknown>): Promise<object> {
    if (typeof token !== 'string' || token.length < 30) return error('SYS002', 'Authentication token is required');
    const auth = this.verify(token);
    if (!auth) return badToken();
    const expiry = typeof auth.expiredAt === 'string' ? Date.parse(auth.expiredAt) : NaN;
    if (!Number.isFinite(expiry)) return badToken();
    if (expiry <= Date.now()) return error('SYS004', 'Authentication token is expired');
    const { username, password, division } = params;
    if (typeof username !== 'string' || !username || username.length > 1024) return error('USER001', 'Username is required');
    if (typeof password !== 'string' || !password || password.length > 4096) return error('USER002', 'Password is required');
    const user = await this.repository.findUser(username);
    if (!user?.password) return error('VALIDATE004', 'Not found.');
    const verified = await verifyPassword(password, user.password, user.password_hash, user.legacy_fingerprint, this.secret());
    if (!verified.valid) return error('VALIDATE004', 'Not found.');
    if (Number.parseInt(String(user.is_admin), 10) !== 1 &&
        (typeof division !== 'string' || !user.ma_dvcs?.split(',').some(item => item.trim() === division.trim()))) {
      return error('USER003', 'User has no authority in this division');
    }
    const now = new Date();
    const expires = new Date(now.getTime() + 10 * 86400000);
    const upgrade = verified.upgrade ? { userId: user.user_id, hash: await hashPassword(password), fingerprint: legacyFingerprint(user.password, this.secret()), previousPassword: user.password } : undefined;
    const updated = await this.repository.completeLogin(auth.id, user.user_id, now, expires, upgrade);
    if (!updated) return error('VALIDATE004', 'Not found.');
    const { password: _password, password_hash: _hash, legacy_fingerprint: _fingerprint, ...publicUser } = user;
    const userData = { ...publicUser, is_admin: user.is_admin === null ? null : Number(user.is_admin), admin_root: user.admin_root === null ? null : Number(user.admin_root) };
    const signed = this.sign({ ...updated, user: { user_id: user.user_id, user_name: user.user_name } });
    return { code: 200, message: '', data: { user: userData, token: signed } };
  }
}
