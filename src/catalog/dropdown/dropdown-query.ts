import { BadRequestException } from '@nestjs/common';
import { QueryResultRow } from 'pg';
import { DatabaseExecutor } from '../../database/database.service';

export type DropdownPageInput = {
  limit: number;
  offset: number;
  search?: string;
};

export type DropdownPage<T> = {
  rows: T[];
  pagination: {
    limit: number;
    offset: number;
    hasMore: boolean;
    nextOffset: number | null;
  };
};

export type DropdownPageSpec = {
  columns: readonly string[];
  searchColumns: readonly string[];
  orderBy: readonly string[];
};

const DEFAULT_LIMIT = 50;
const MAX_LIMIT = 100;
const MAX_OFFSET = 100000;
const MAX_SEARCH_LENGTH = 100;

export function parseDropdownPage(input: Record<string, unknown>): DropdownPageInput {
  const parseInteger = (name: 'limit' | 'offset', fallback: number): number => {
    const raw = input[name];
    if (raw === undefined || raw === '') return fallback;
    if (typeof raw !== 'string' || !/^\d{1,9}$/.test(raw)) {
      throw new BadRequestException(`Invalid ${name}`);
    }

    const value = Number(raw);
    if (!Number.isSafeInteger(value)) throw new BadRequestException(`Invalid ${name}`);
    return value;
  };

  const limit = parseInteger('limit', DEFAULT_LIMIT);
  const offset = parseInteger('offset', 0);
  if (limit < 1 || limit > MAX_LIMIT) throw new BadRequestException(`limit must be between 1 and ${MAX_LIMIT}`);
  if (offset > MAX_OFFSET) throw new BadRequestException(`offset must not exceed ${MAX_OFFSET}`);

  const rawSearch = input.search;
  if (rawSearch !== undefined && (typeof rawSearch !== 'string' || rawSearch.length > MAX_SEARCH_LENGTH)) {
    throw new BadRequestException('Invalid search');
  }
  const search = typeof rawSearch === 'string' ? rawSearch.trim() : '';

  return { limit, offset, ...(search ? { search } : {}) };
}

export function emptyDropdownPage(input: Record<string, unknown>): DropdownPage<Record<string, unknown>> {
  const page = parseDropdownPage(input);
  return {
    rows: [],
    pagination: { limit: page.limit, offset: page.offset, hasMore: false, nextOffset: null },
  };
}

function key(value: string): string {
  if (!/^[a-z_][a-z0-9_]*$/i.test(value)) throw new Error('Invalid static dropdown column');
  return `'${value}'`;
}

function identifier(value: string): string {
  if (!/^[a-z_][a-z0-9_]*$/i.test(value)) throw new Error('Invalid static dropdown column');
  return `"${value}"`;
}

export async function queryDropdownPage(
  database: DatabaseExecutor,
  sql: string,
  values: unknown[],
  input: Record<string, unknown>,
  spec: DropdownPageSpec,
): Promise<DropdownPage<Record<string, unknown>>> {
  const page = parseDropdownPage(input);
  if (!spec.columns.length || !spec.orderBy.length) throw new Error('Dropdown projection and ordering are required');

  const params = [...values];
  const predicates: string[] = [];
  if (page.search && spec.searchColumns.length) {
    params.push(`%${page.search}%`);
    const searchParameter = `$${params.length}`;
    predicates.push(`(${spec.searchColumns.map(column => `COALESCE(to_jsonb(dropdown_source) ->> ${key(column)}, '') ILIKE ${searchParameter}`).join(' OR ')})`);
  }

  params.push(page.limit + 1, page.offset);
  const limitParameter = `$${params.length - 1}`;
  const offsetParameter = `$${params.length}`;
  const ordering = spec.orderBy.map(column => `lower(COALESCE(to_jsonb(dropdown_source) ->> ${key(column)}, ''))`).join(', ');
  const projection = spec.columns.map(column => `dropdown_source.${identifier(column)}`).join(', ');
  const where = predicates.length ? ` WHERE ${predicates.join(' AND ')}` : '';
  const result = await database.query<QueryResultRow>(
    `SELECT ${projection} FROM (${sql}) AS dropdown_source${where} ORDER BY ${ordering} LIMIT ${limitParameter} OFFSET ${offsetParameter}`,
    params,
  );
  const hasMore = result.rows.length > page.limit;
  const rows = result.rows.slice(0, page.limit).map(row => Object.fromEntries(
    spec.columns.filter(column => Object.prototype.hasOwnProperty.call(row, column)).map(column => [column, row[column]]),
  ));

  return {
    rows,
    pagination: {
      limit: page.limit,
      offset: page.offset,
      hasMore,
      nextOffset: hasMore ? page.offset + page.limit : null,
    },
  };
}
