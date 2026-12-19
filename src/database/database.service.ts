import { Injectable, Logger, OnApplicationShutdown, ServiceUnavailableException } from '@nestjs/common';
import { Pool, QueryResult, QueryResultRow } from 'pg';

export interface DatabaseExecutor {
  query<T extends QueryResultRow>(sql: string, values: unknown[]): Promise<QueryResult<T>>;
}

@Injectable()
export class DatabaseService implements OnApplicationShutdown {
  private readonly pool = new Pool({ max: 10, connectionTimeoutMillis: 5000, idleTimeoutMillis: 30000 });

  constructor() {
    this.pool.on('error', () => Logger.warn('PostgreSQL idle connection failed', DatabaseService.name));
  }

  async query<T extends QueryResultRow>(sql: string, values: unknown[]): Promise<QueryResult<T>> {
    this.requireConfiguration();
    try {
      return await this.pool.query<T>(sql, values);
    } catch {
      throw new ServiceUnavailableException('Database unavailable');
    }
  }

  async transaction<T>(work: (executor: DatabaseExecutor) => Promise<T>): Promise<T> {
    this.requireConfiguration();
    let client;
    try { client = await this.pool.connect(); }
    catch { throw new ServiceUnavailableException('Database unavailable'); }
    let begun = false;
    let discard = false;
    const executor: DatabaseExecutor = {
      query: async <R extends QueryResultRow>(sql: string, values: unknown[]): Promise<QueryResult<R>> => {
        try { return await client.query<R>(sql, values); }
        catch (cause) { throw new ServiceUnavailableException('Database unavailable', { cause }); }
      },
    };
    try {
      try { await client.query('BEGIN'); begun = true; }
      catch { discard = true; throw new ServiceUnavailableException('Database unavailable'); }
      const result = await work(executor);
      let command: string;
      try { command = (await client.query('COMMIT')).command; begun = false; }
      catch { throw new ServiceUnavailableException('Database unavailable'); }
      if (command !== 'COMMIT') throw new ServiceUnavailableException('Database unavailable');
      return result;
    } catch (cause) {
      if (begun) {
        try { await client.query('ROLLBACK'); }
        catch { discard = true; throw new ServiceUnavailableException('Database unavailable'); }
      }
      throw cause;
    } finally { client.release(discard); }
  }

  private requireConfiguration(): void {
    if (!process.env.PGHOST || !process.env.PGDATABASE || !process.env.PGUSER) {
      throw new ServiceUnavailableException('Database is not configured');
    }
  }

  async onApplicationShutdown(): Promise<void> {
    await this.pool.end();
  }
}
