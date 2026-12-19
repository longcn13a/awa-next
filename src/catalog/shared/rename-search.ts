import { ServiceUnavailableException } from '@nestjs/common';
import { DatabaseExecutor } from '../../database/database.service';

type Relation = { relname: string; column_name: string; type_category: string; base_type: string };
type SearchConfig = { table_name: string; table_view: string | null; key: string | null; key_doi_ma: string };
const unsupported = (): never => { throw new ServiceUnavailableException('Unsupported search configuration'); };
const sqlIdentifier = (name: string): string => `"${name.replace(/"/g, '""')}"`;
const trim = (value: string): string => value.replace(/^ +| +$/g, '');

/** Update configured search fields after a list identifier changes, in the caller's transaction. */
export async function updateRenameSearch(tx: DatabaseExecutor, category: 'dmqs' | 'dmdvcs' | 'dmku', newCode: string): Promise<void> {
  const configs = await tx.query<{ doi_ma: string | null; doi_ma_table: string | null }>(
    'SELECT doi_ma, doi_ma_table FROM dbo.dmdm WHERE ma_dm = $1::citext', [category]);
  if (!configs.rows.length) return;
  const config = configs.rows[configs.rows.length - 1];
  await updateConfiguredRenameSearch(tx, config.doi_ma, config.doi_ma_table, newCode);
}

export async function updateConfiguredRenameSearch(
  tx: DatabaseExecutor,
  fields: string | null,
  allowed: string | null,
  newCode: string,
): Promise<void> {
  const candidates = await getRenameSearchCandidates(tx, fields, allowed);
  for (const candidate of candidates) {
    const table = trim(candidate.table_name);
    const tableMeta = await relation(tx, table);
    if (!tableMeta.some(column => column.column_name.toLowerCase() === 'search')) continue;
    const tableView = candidate.table_view;
    const listKey = candidate.key;
    if (!tableView || !listKey) throw new ServiceUnavailableException('Unsupported search configuration');
    const viewMeta = await relation(tx, trim(tableView));
    const fieldConfigs = await tx.query<{ field_search: string | null }>(
      'SELECT field_search FROM dbo.dmdm WHERE table_name = $1::citext', [table]);
    if (fieldConfigs.rows.some(row => row.field_search === null)) unsupported();
    const rawSearch = fieldConfigs.rows.map(row => row.field_search + ';').join('');
    if (!rawSearch.replace(/ +$/, '')) continue;
    // The old routine's unordered DISTINCT can yield a different order than JS Set or unnest.
    // Keep the existing split function until the search ordering contract is defined.
    const searchFields = (await tx.query<{ fields: string }>(`SELECT DISTINCT RTRIM(LTRIM(items)) AS fields
      FROM dbo.split($1::citext, ';'::citext) WHERE LOWER(COALESCE(items, '')) <> LOWER('')`, [rawSearch])).rows.map(row => row.fields);
    const keys = (await tx.query<{ fields: string }>(`SELECT DISTINCT RTRIM(LTRIM(items)) AS fields
      FROM dbo.split($1::citext, ';'::citext) WHERE LOWER(COALESCE(items, '')) <> LOWER('')`, [listKey])).rows.map(row => row.fields);
    if (!searchFields.length || !keys.length) unsupported();
    const searchColumns = searchFields.map(name => column(viewMeta, name));
    // Only the non-string types checked against the T-SQL translator are allowed.
    if (searchColumns.some(item => item.type_category !== 'S' && !['timestamp', 'int4'].includes(item.base_type))) unsupported();
    const where = keys.map(name => `a.${sqlIdentifier(column(tableMeta, name).column_name)} = b.${sqlIdentifier(column(viewMeta, name).column_name)}`);
    const changed = column(tableMeta, candidate.key_doi_ma);
    const params: unknown[] = [trim(newCode)];
    let expr = searchColumns.map(item => `rtrim(COALESCE(left(b.${sqlIdentifier(item.column_name)}::text, 500), ''))`).join(" || ' ' || ");
    expr = await normalizeExpression(tx, expr, params);
    const tableName = tableMeta[0].relname; const viewName = viewMeta[0].relname;
    await tx.query(`UPDATE dbo.${sqlIdentifier(tableName)} AS a SET search = ${expr}
      FROM dbo.${sqlIdentifier(viewName)} AS b WHERE ${where.join(' AND ')} AND a.${sqlIdentifier(changed.column_name)} = $1`, params);
  }
}

// The original routine materializes each step: the order can change which view
// supplies the final search value when several mappings target the same row.
export async function getRenameSearchCandidates(tx: DatabaseExecutor, fields: string | null, allowed: string | null): Promise<SearchConfig[]> {
  // Explicit pg_temp qualification makes cleanup safe even if a regular table has this name.
  await tx.query('DROP TABLE IF EXISTS pg_temp.awa_next_rename_search_fields, pg_temp.awa_next_rename_search_list, pg_temp.awa_next_rename_search_result', []);
  await tx.query(`CREATE TEMP TABLE awa_next_rename_search_fields ON COMMIT DROP AS
    SELECT DISTINCT rtrim(ltrim(items)) AS fields, row_number() OVER (ORDER BY (SELECT NULL))::bigint AS id
    FROM dbo.split($1::citext, ';'::citext) WHERE rtrim(COALESCE(items, '')) <> ''`, [fields]);
  await tx.query(`CREATE TEMP TABLE awa_next_rename_search_list ON COMMIT DROP AS
    SELECT table_name, column_name AS key_doi_ma FROM tsqlcompat.information_schema_columns WHERE 1=0`, []);
  const rows = await tx.query<{ fields: string }>('SELECT fields FROM pg_temp.awa_next_rename_search_fields ORDER BY id', []);
  for (const row of rows.rows) {
    await tx.query(`INSERT INTO pg_temp.awa_next_rename_search_list (table_name, key_doi_ma)
      SELECT table_name, $1::citext FROM tsqlcompat.information_schema_columns WHERE column_name = rtrim(ltrim($1::citext))`, [row.fields]);
  }
  if (allowed !== null && allowed !== '') {
    await tx.query(`DELETE FROM pg_temp.awa_next_rename_search_list
      WHERE table_name NOT IN (SELECT items FROM dbo.split($1::citext, ';'::citext))`, [allowed]);
  }
  await tx.query(`CREATE TEMP TABLE awa_next_rename_search_result ON COMMIT DROP AS
    SELECT DISTINCT a.table_name, a.table_view, a."key", b.key_doi_ma,
      row_number() OVER (ORDER BY (SELECT NULL))::bigint AS id
    FROM dbo.dmdm a, pg_temp.awa_next_rename_search_list b WHERE a.table_name = b.table_name`, []);
  const result = await tx.query<SearchConfig>(`SELECT table_name, table_view, "key", key_doi_ma
    FROM pg_temp.awa_next_rename_search_result ORDER BY id`, []);
  await tx.query('DROP TABLE pg_temp.awa_next_rename_search_fields, pg_temp.awa_next_rename_search_list, pg_temp.awa_next_rename_search_result', []);
  return result.rows;
}

function column(meta: Relation[], name: string): Relation {
  const matches = meta.filter(item => item.column_name.toLowerCase() === name.toLowerCase());
  return matches.length === 1 ? matches[0] : unsupported();
}
async function relation(tx: DatabaseExecutor, name: string): Promise<Relation[]> {
  const result = await tx.query<Relation>(`SELECT c.relname, a.attname AS column_name,
      COALESCE(base.typcategory, t.typcategory) AS type_category, COALESCE(base.typname, t.typname) AS base_type
    FROM pg_catalog.pg_namespace n JOIN pg_catalog.pg_class c ON c.relnamespace=n.oid
    JOIN pg_catalog.pg_attribute a ON a.attrelid=c.oid AND a.attnum>0 AND NOT a.attisdropped
    JOIN pg_catalog.pg_type t ON t.oid=a.atttypid LEFT JOIN pg_catalog.pg_type base ON base.oid=NULLIF(t.typbasetype,0)
    WHERE n.nspname='dbo' AND c.relkind IN ('r','p','v','m') AND c.relname::citext=$1::citext`, [name]);
  const names = new Set(result.rows.map(row => row.relname));
  return names.size === 1 ? result.rows : unsupported();
}
async function normalizeExpression(tx: DatabaseExecutor, source: string, values: unknown[]): Promise<string> {
  const mapping = await tx.query<{ stt: number; key: string | null }>('SELECT stt, key FROM dbo.vietnamchar', []);
  const byIndex = new Map<number, string | null>();
  for (const row of mapping.rows) { if (byIndex.has(Number(row.stt))) unsupported(); byIndex.set(Number(row.stt), row.key); }
  const base = Array.from(byIndex.get(1) || '');
  let expr = source;
  for (let i = 2; i <= mapping.rows.length; i++) {
    const group = byIndex.get(i);
    if (group === undefined) return unsupported();
    if (group === null) continue;
    const replacement = base[i - 2];
    if (replacement === undefined && group.length) unsupported();
    for (const character of Array.from(group)) {
      values.push(character, replacement); expr = `regexp_replace(${expr}, $${values.length - 1}, $${values.length}, 'gi')`;
    }
  }
  const setting = await tx.query<{ value: string | null }>("SELECT value FROM dbo.sysvar WHERE name = 'M_SEARCH'", []);
  if (setting.rows.length > 1) unsupported();
  for (const character of Array.from((setting.rows[0]?.value || '').replace(/ +$/, ''))) {
    const escaped = character.replace(/([^a-zA-Z_0-9])/g, '\\$1');
    values.push(escaped); expr = `regexp_replace(${expr}, $${values.length}, ' ', 'gi')`;
  }
  return `btrim(regexp_replace(btrim(${expr}, ' '), ' {2,}', ' ', 'g'), ' ')`;
}
