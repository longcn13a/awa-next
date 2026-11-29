export class InvalidCatalogSearch extends Error {}
export type CatalogSearch = { select?: unknown; sort?: unknown; search?: unknown; limit?: unknown; skip?: unknown };
export type SearchOptions = { selected: string; ordering: string; limit: number; offset: number; pattern?: string };

function pageValue(value: unknown, fallback: number, maximum: number): number {
  if (value === undefined || value === null || value === '' || value === 0) return fallback;
  if (typeof value !== 'string' && typeof value !== 'number') throw new InvalidCatalogSearch();
  const parsed = Number.parseInt(String(value), 10);
  if (!Number.isSafeInteger(parsed) || parsed < 0 || parsed > maximum) throw new InvalidCatalogSearch();
  return parsed;
}

export function catalogSearchOptions(input: CatalogSearch, allowed: ReadonlySet<string>, defaultSort: string): SearchOptions {
  if (input.select && typeof input.select !== 'string') throw new InvalidCatalogSearch();
  if (input.sort && typeof input.sort !== 'string') throw new InvalidCatalogSearch();
  if (input.search && (typeof input.search !== 'string' || input.search.length > 256)) throw new InvalidCatalogSearch();
  const selected = typeof input.select === 'string' && input.select ? input.select.split(',').map(value => value.trim().toLowerCase()) : ['*'];
  if (selected.some(value => value !== '*' && !allowed.has(value)) || (selected.includes('*') && selected.length !== 1)) throw new InvalidCatalogSearch();
  const sort = typeof input.sort === 'string' && input.sort ? input.sort : defaultSort;
  const ordering = sort.split(',').map(value => {
    const match = /^\s*([a-z_][a-z0-9_]*)(?:\s+(asc|desc))?\s*$/i.exec(value);
    if (!match || !allowed.has(match[1].toLowerCase())) throw new InvalidCatalogSearch();
    return match[1].toLowerCase() + (match[2] ? ' ' + match[2].toUpperCase() : '');
  }).join(', ');
  const pattern = typeof input.search === 'string' && input.search.length > 0
    ? '%' + input.search.replace(/\\/g, '\\\\').replace(/%/g, '\\%') + '%'
    : undefined;
  return { selected: selected.join(', '), ordering, limit: pageValue(input.limit, 10, 1000), offset: pageValue(input.skip, 0, 1000000), pattern };
}
