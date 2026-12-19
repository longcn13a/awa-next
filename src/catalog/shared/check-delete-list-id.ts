import { DatabaseExecutor } from '../../database/database.service';

type Catalog = 'dmnt' | 'dmdvcs' | 'dmqs' | 'dmbpht' | 'dmtk0' | 'dmtknh' | 'dmtkchk' | 'dmku';
type Metadata = { doi_ma: string | null; table_name: string | null; xoa_table: string | null };
type Candidate = { table_name: string; column_name: string };

const excludedTables = 'dmuserqs;dmtgnt;dmgia;dmgia2;dmmaubcct;dmthue30;dmthue;dmtkchk;cdvt13;cdvtvv13;cdkh13;cdtk13;cdtk;cdtk11;cdkh11;cdvt11;ctthue1a;lsxct'.split(';');
const splitConfig = (value: string | null): string[] => value === null || !value.replace(/ +$/, '') ? [] : value.replace(/ +$/, '').split(';');
const quoteIdentifier = (value: string): string => `"${value.replace(/"/g, '""')}"`;

/** Reproduces the configured reference checks used by the migrated catalog flows. */
export async function checkDeleteListId(tx: DatabaseExecutor, category: Catalog, value: string): Promise<number> {
  const metadata = await tx.query<Metadata>(
    'SELECT doi_ma, table_name, xoa_table FROM dbo.dmdm WHERE ma_dm = $1::citext LIMIT 1', [category],
  );
  const config = metadata.rows[0];
  const fields = splitConfig(config?.doi_ma ?? null);
  const allowedTables = splitConfig(config?.xoa_table ?? null);
  if (category === 'dmtknh' && (
    !config
    || config.table_name?.toLowerCase() !== 'dmtknh'
    || !fields.some(field => field.toLowerCase() === 'tk')
    || !allowedTables.some(table => table.toLowerCase() === 'cdtk')
  )) {
    throw new Error('K030415 delete-reference metadata is incomplete.');
  }
  if (category === 'dmtkchk' && (
    !config
    || config.table_name?.toLowerCase() !== 'dmtkchk'
    || !fields.some(field => field.toLowerCase() === 'tk')
    || !allowedTables.length
  )) {
    throw new Error('K030419 delete-reference metadata is incomplete.');
  }
  if (category === 'dmku' && (
    !config
    || config.table_name?.toLowerCase() !== 'dmku'
    || !fields.some(field => field.toLowerCase() === 'ma_ku')
    || !fields.some(field => field.toLowerCase() === 'ma_ku_i')
    || !allowedTables.length
  )) {
    throw new Error('K030416 delete-reference metadata is incomplete.');
  }
  // The original routine produces an empty candidate set when the main table is NULL.
  if (!config || config.table_name === null) return 0;
  if (!fields.length) return 0;
  // cdtk is excluded globally, but K030415 explicitly requires checking it.
  const excludedForCategory = category === 'dmtknh'
    ? excludedTables.filter(table => table !== 'cdtk')
    : excludedTables;
  const candidates = await tx.query<Candidate>(`SELECT c.relname AS table_name, a.attname AS column_name
    FROM pg_catalog.pg_class AS c
    JOIN pg_catalog.pg_namespace AS n ON n.oid = c.relnamespace
    JOIN pg_catalog.pg_attribute AS a ON a.attrelid = c.oid
    WHERE n.nspname = 'dbo' AND c.relkind IN ('r', 'p') AND a.attnum > 0 AND NOT a.attisdropped
      AND a.attname::citext = ANY($1::citext[])
      AND c.relname::citext NOT LIKE 'X_%'
      AND NOT (c.relname::citext = ANY($2::citext[]))
      AND (NOT $3::boolean OR c.relname::citext = ANY($4::citext[]))
      AND c.relname::citext <> $5::citext
    ORDER BY c.oid`, [fields, excludedForCategory, allowedTables.length > 0, allowedTables, config.table_name]);

  if (category === 'dmtkchk') {
    const excluded = new Set(excludedForCategory.map(table => table.toLowerCase()));
    const mainTable = config?.table_name?.toLowerCase();
    const expected = new Set(allowedTables
      .filter(table => table.toLowerCase() !== mainTable)
      .filter(table => !excluded.has(table.toLowerCase()))
      .filter(table => !/^x./i.test(table))
      .flatMap(table => fields.map(field => `${table.toLowerCase()}.${field.toLowerCase()}`)));
    const actual = new Set(candidates.rows.map(candidate =>
      `${candidate.table_name.toLowerCase()}.${candidate.column_name.toLowerCase()}`));
    if (!expected.size || expected.size !== actual.size || [...expected].some(item => !actual.has(item))) {
      throw new Error('K030419 delete-reference schema is incomplete.');
    }
  }
  if (category === 'dmku') {
    const excluded = new Set(excludedForCategory.map(table => table.toLowerCase()));
    const mainTable = config?.table_name?.toLowerCase();
    const expected = new Set(allowedTables
      .filter(table => table.toLowerCase() !== mainTable)
      .filter(table => !excluded.has(table.toLowerCase()))
      .filter(table => !/^x./i.test(table))
      .map(table => table.toLowerCase()));
    const actual = new Set(candidates.rows.map(candidate => candidate.table_name.toLowerCase()));
    if (!expected.size || expected.size !== actual.size || [...expected].some(item => !actual.has(item))) {
      throw new Error('K030416 delete-reference schema is incomplete.');
    }
  }

  const checks = candidates.rows.map(candidate =>
    `EXISTS (SELECT 1 FROM dbo.${quoteIdentifier(candidate.table_name)} WHERE ${quoteIdentifier(candidate.column_name)} = $1::citext)`);
  if (!checks.length) return 0;
  const result = await tx.query<{ found: boolean }>(`SELECT (${checks.join(' OR ')}) AS found`, [value]);
  if (typeof result.rows[0]?.found !== 'boolean') throw new Error('Delete-reference check returned an invalid result.');
  return result.rows[0].found ? 1 : 0;
}
