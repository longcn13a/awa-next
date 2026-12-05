import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { Observable, of, tap } from 'rxjs';

type CacheEntry = { expiresAt: number; value: unknown };
type DropdownRequest = {
  method: string;
  url: string;
  headers: { token?: unknown };
};

@Injectable()
export class DropdownResponseCacheInterceptor implements NestInterceptor {
  private readonly cache = new Map<string, CacheEntry>();
  private readonly ttlMs = 30_000;
  private readonly maxEntries = 500;

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const request = context.switchToHttp().getRequest<DropdownRequest>();
    if (request.method !== 'GET' ||
        (!request.url.startsWith('/dropdown/') && !request.url.startsWith('/k010600/currency'))) return next.handle();
    if (typeof request.headers.token !== 'string') return next.handle();

    const key = this.key(request.headers.token, request.url);
    const now = Date.now();
    const entry = this.cache.get(key);
    if (entry && entry.expiresAt > now) {
      this.cache.delete(key);
      this.cache.set(key, entry);
      return of(entry.value);
    }
    if (entry) this.cache.delete(key);

    return next.handle().pipe(tap(value => {
      if (this.isSuccessfulResponse(value)) this.store(key, value);
    }));
  }

  clear(): void {
    this.cache.clear();
  }

  private key(token: string, url: string): string {
    const parsed = new URL(url, 'http://localhost');
    const entries = Array.from(parsed.searchParams.entries()).sort(([leftKey, leftValue], [rightKey, rightValue]) =>
      leftKey.localeCompare(rightKey) || leftValue.localeCompare(rightValue));
    const query = new URLSearchParams(entries).toString();
    const tokenHash = createHash('sha256').update(token).digest('hex');
    return `${tokenHash}:${parsed.pathname}?${query}`;
  }

  private isSuccessfulResponse(value: unknown): boolean {
    if (!value || typeof value !== 'object' || !('code' in value)) return false;
    return value.code === 200;
  }

  private store(key: string, value: unknown): void {
    if (this.cache.size >= this.maxEntries) {
      const oldest = this.cache.keys().next().value;
      if (oldest !== undefined) this.cache.delete(oldest);
    }
    this.cache.set(key, { value, expiresAt: Date.now() + this.ttlMs });
  }
}
