import { Inject, Injectable, ServiceUnavailableException } from '@nestjs/common';
import { DatabaseService } from '../../database/database.service';
import { QueryResult } from 'pg';

type Input = Record<string, unknown>;
type Config = { v_phdbf: string; v_ctdbf: string; v_ctgtdbf: string | null; order: string };

function normalize(result: QueryResult<Record<string, unknown>>): Record<string, unknown>[] {
  // shortcut: matching the old mssql number contract can lose decimal precision;
  // resolve the API's financial precision before production use.
  const numeric = result.fields.filter(field => field.dataTypeID === 1700).map(field => field.name);
  return result.rows.map(row => {
    for (const field of numeric) if (typeof row[field] === 'string') row[field] = Number(row[field]);
    return row;
  });
}

// These names come from configuration, not from the request. Reject SQL expressions
// and schema changes rather than execute configuration as SQL.
function viewName(value: unknown): string {
  if (typeof value !== 'string' || !/^(?:dbo\.)?[a-z_][a-z0-9_]*$/i.test(value.trim())) throw new ServiceUnavailableException('Unsupported voucher configuration');
  return `dbo."${value.trim().replace(/^dbo\./i, '').toLowerCase()}"`;
}
function ordering(value: unknown): string {
  if (typeof value !== 'string' || !value.trim()) throw new ServiceUnavailableException('Unsupported voucher ordering');
  return value.split(',').map(part => {
    const match = /^\s*(?:a\.)?([a-z_][a-z0-9_]*)(?:\s+(asc|desc))?\s*$/i.exec(part);
    if (!match) throw new ServiceUnavailableException('Unsupported voucher ordering');
    const direction = match[2]?.toUpperCase() || 'ASC';
    return `a."${match[1].toLowerCase()}" ${direction} NULLS ${direction === 'DESC' ? 'LAST' : 'FIRST'}`;
  }).join(', ');
}
function value(input: Input, key: string): string | undefined {
  const item = input[key];
  if (item === undefined || item === null || item === '') return undefined;
  if (typeof item !== 'string') throw new ServiceUnavailableException('Invalid voucher filter');
  return item;
}

@Injectable()
export class K020101ReadRepository {
  constructor(@Inject(DatabaseService) private readonly db: DatabaseService) {}
  private async config(): Promise<Config> {
    const config = (await this.db.query<Config>('SELECT v_phdbf, v_ctdbf, v_ctgtdbf, "order" FROM dbo.dmct WHERE ma_ct=$1', ['PK1'])).rows;
    if (config.length !== 1) throw new ServiceUnavailableException('Invalid voucher configuration');
    return config[0];
  }
  private query(input: Input, userId: number, config: Config, mode: 'master' | 'detail' | 'tax'): { sql: string; values: unknown[] } {
    const ph = viewName(config.v_phdbf), ct = viewName(config.v_ctdbf);
    const values: unknown[] = [];
    const bind = (item: unknown): string => { values.push(item); return `$${values.length}`; };
    const where = ['a.ngay_ct IS NOT NULL'];
    if (mode === 'master') {
      const from = value(input, 'ngay_ct_from'), to = value(input, 'ngay_ct_to');
      if (from && to) where.push(`a.ngay_ct >= ${bind(from)} AND a.ngay_ct <= ${bind(to)}`);
      for (const [field, pattern] of [['ma_dvcs','suffix'], ['so_ct','both'], ['ma_qs','exact'], ['tk','both'], ['status','exact']] as const) {
        const item = value(input, field); if (!item || (field === 'status' && item === '%')) continue;
        const actual = pattern === 'suffix' ? `${item}%` : pattern === 'both' ? `%${item}%` : item;
        where.push(`a."${field}" ${pattern === 'exact' ? '=' : 'LIKE'} ${bind(actual)}`);
      }
      if (String(input.m_loc_nsd) === '1') where.push(`a.user_id = ${bind(userId)}`);
    }
    const detail: string[] = [];
    for (const [field, column] of [['stt_rec','stt_rec'], ['tk_i','tk_i'], ['ma_kh','ma_kh_i']] as const) {
      const item = value(input, field); if (item) detail.push(`b."${column}" = ${bind(item)}`);
    }
    if (detail.length) where.push(`EXISTS (SELECT 1 FROM ${ct} b WHERE ${detail.join(' AND ')} AND a.stt_rec=b.stt_rec)`);
    const selected = `SELECT a.stt_rec FROM ${ph} a WHERE ${where.join(' AND ')}`;
    if (mode === 'master') return { sql: `WITH selected AS (${selected}) SELECT a.* FROM ${ph} a JOIN selected b ON a.stt_rec=b.stt_rec ORDER BY ${ordering(config.order)}`, values };
    if (mode === 'tax' && (!config.v_ctgtdbf || !config.v_ctgtdbf.trim())) return { sql: 'SELECT NULL WHERE FALSE', values: [] };
    const target = mode === 'detail' ? ct : viewName(config.v_ctgtdbf);
    return { sql: `WITH selected AS (${selected}) SELECT a.* FROM ${target} a JOIN selected b ON a.stt_rec=b.stt_rec${mode === 'detail' ? ' ORDER BY a.stt_rec, a.stt_rec0' : ''}`, values };
  }
  async master(input: Input, userId: number): Promise<Record<string, unknown>[]> {
    const query = this.query(input, userId, await this.config(), 'master');
    return normalize(await this.db.query(query.sql, query.values));
  }
  async details(input: Input, userId: number): Promise<{ detail: Record<string, unknown>[]; detailTax: Record<string, unknown>[] }> {
    const config = await this.config();
    const detail = this.query(input, userId, config, 'detail');
    const tax = this.query(input, userId, config, 'tax');
    return { detail: normalize(await this.db.query(detail.sql, detail.values)), detailTax: normalize(await this.db.query(tax.sql, tax.values)) };
  }
}
