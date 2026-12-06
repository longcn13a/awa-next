import { DatabaseExecutor } from '../../database/database.service';

type Catalog = 'dmnt' | 'dmdvcs' | 'dmqs' | 'dmbpht' | 'dmtk0';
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
  // The original routine produces an empty candidate set when the main table is NULL.
  if (!config || config.table_name === null) return 0;
  const fields = splitConfig(config.doi_ma);
  if (!fields.length) return 0;
  const allowedTables = splitConfig(config.xoa_table);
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
    ORDER BY c.oid`, [fields, excludedTables, allowedTables.length > 0, allowedTables, config.table_name]);

  for (const candidate of candidates.rows) {
    // Identifiers come exclusively from pg_catalog and are quoted; user values stay bound.
    const table = quoteIdentifier(candidate.table_name);
    const column = quoteIdentifier(candidate.column_name);
    const match = await tx.query<{ found: boolean }>(
      `SELECT EXISTS (SELECT 1 FROM dbo.${table} WHERE ${column} = $1::citext) AS found`, [value],
    );
    if (match.rows[0]?.found) return 1;
  }
  return 0;
}
