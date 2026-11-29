import { Injectable, Logger, OnApplicationShutdown, ServiceUnavailableException } from '@nestjs/common';
import { Pool, QueryResult, QueryResultRow } from 'pg';

@Injectable()
export class DatabaseService implements OnApplicationShutdown {
  private readonly pool = new Pool({ max: 10, connectionTimeoutMillis: 5000, idleTimeoutMillis: 30000 });

  constructor() {
    this.pool.on('error', () => Logger.warn('PostgreSQL idle connection failed', DatabaseService.name));
  }

  async query<T extends QueryResultRow>(sql: string, values: unknown[]): Promise<QueryResult<T>> {
    if (!process.env.PGHOST || !process.env.PGDATABASE || !process.env.PGUSER) {
      throw new ServiceUnavailableException('Database is not configured');
    }
    try {
      return await this.pool.query<T>(sql, values);
    } catch {
      throw new ServiceUnavailableException('Database unavailable');
    }
  }

  async onApplicationShutdown(): Promise<void> {
    await this.pool.end();
  }
}
