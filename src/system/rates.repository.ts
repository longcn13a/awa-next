import { Inject, Injectable } from '@nestjs/common';
import { DatabaseService } from '../database/database.service';
import { getRates } from './get-rates';

@Injectable()
export class RatesRepository {
  constructor(@Inject(DatabaseService) private readonly database: DatabaseService) {}

  get(currency: string): Promise<{ rate: number | null } | false> {
    return getRates({ query: (sql, values) => this.database.query(sql, [...values]) }, currency);
  }
}
