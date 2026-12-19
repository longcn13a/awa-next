import { BadRequestException, ServiceUnavailableException } from '@nestjs/common';
import { DatabaseExecutor } from '../../database/database.service';

type Category = 'dmqs' | 'dmdvcs' | 'dmku';
type Config = { doi_ma: string | null; table_name: string | null; value: string | null; doi_ma_table: string | null; store_gopsd: string | null };
type Target = { object_id: number; table_name: string; column_name: string };

const identifier = (name: string): string => `"${name.replace(/"/g, '""')}"`;

async function checkedTable(tx: DatabaseExecutor, name: string, column: string): Promise<string> {
  // Metadata supplies identifiers; values are always bound and the resolved relation must have the requested column.
  const result = await tx.query<{ ok: boolean }>(`SELECT EXISTS (
    SELECT 1 FROM pg_catalog.pg_attribute
    WHERE attrelid = to_regclass(quote_ident($1)) AND attname = $2 AND attnum > 0 AND NOT attisdropped
  ) AS ok`, [name, column]);
  if (!result.rows[0]?.ok) throw new ServiceUnavailableException('Database unavailable');
  return identifier(name);
}

export async function renameList(tx: DatabaseExecutor, category: Category, oldCode: string, newCode: string,
  updateRenameSearch: (executor: DatabaseExecutor, category: Category, code: string) => Promise<void>): Promise<void> {
  // A same-code rename would delete the existing row before updating references.
  const comparison = await tx.query<{ same: boolean }>('SELECT $1::citext = $2::citext AS same', [oldCode, newCode]);
  if (comparison.rows[0]?.same !== false) {
    if (comparison.rows[0]?.same === true) throw new BadRequestException('Old and new codes must be different');
    throw new ServiceUnavailableException('Database unavailable');
  }
  if (category === 'dmqs') await tx.query('SELECT $1::dbo.udt_para_ma_dm, $2::dbo.udt_para_ma_dm', [oldCode, newCode]);
  const row = (await tx.query<Config>('SELECT doi_ma, table_name, value, doi_ma_table, store_gopsd FROM dbo.dmdm WHERE ma_dm = $1 LIMIT 1', [category])).rows[0];
  if (!row?.doi_ma || !row.table_name || !row.value || (row.store_gopsd !== null && row.store_gopsd !== '')
    || (category === 'dmku' && (row.table_name.toLowerCase() !== 'dmku' || row.value.toLowerCase() !== 'ma_ku' || !row.doi_ma_table))) {
    throw new ServiceUnavailableException('Unsupported rename configuration');
  }
  const fields = row.doi_ma.replace(/ +$/, '').split(';').filter(Boolean);
  if (!fields.length) throw new ServiceUnavailableException('Unsupported rename configuration');
  let targets: Target[];
  if (category === 'dmdvcs') {
    // Preserve the original DISTINCT projection and database ordering; adding OID changes tie order.
    const pairs = await tx.query<{ table_name: string; column_name: string }>(`SELECT DISTINCT c.name AS column_name, o.name AS table_name
      FROM sys.objects AS o JOIN sys.columns AS c ON c.object_id = o.object_id
      WHERE o.type = 'U' AND c.name = ANY($1::citext[]) ORDER BY o.name NULLS FIRST`, [fields]);
    targets = [];
    for (const pair of pairs.rows) {
      const matches = await tx.query<{ object_id: number }>(`SELECT o.object_id FROM sys.objects AS o
        JOIN sys.columns AS c ON c.object_id = o.object_id
        WHERE o.type = 'U' AND o.name = $1::citext AND c.name = $2::citext`, [pair.table_name, pair.column_name]);
      if (matches.rows.length !== 1) throw new ServiceUnavailableException('Ambiguous rename table');
      targets.push({ ...pair, object_id: matches.rows[0].object_id });
    }
  } else {
    targets = (await tx.query<Target>(`SELECT o.object_id, o.name AS table_name, c.name AS column_name
      FROM sys.objects AS o JOIN sys.columns AS c ON c.object_id = o.object_id
      WHERE o.type = 'U' AND c.name = ANY($1::citext[]) ORDER BY o.object_id`, [fields])).rows;
  }
  const allowedTables = row.doi_ma_table !== null && row.doi_ma_table !== '' ? row.doi_ma_table.replace(/ +$/, '').split(';').map(name => name.toLowerCase()) : null;
  const applicable = (category === 'dmqs' || category === 'dmku') && allowedTables
    ? targets.filter(item => allowedTables.includes(item.table_name.toLowerCase()))
    : targets;
  if (!applicable.length) throw new ServiceUnavailableException('Unsupported rename configuration');

  // Ensure unqualified names resolve to the same table that produced the metadata before writing.
  for (const target of applicable) {
    const resolved = await tx.query<{ oid: number | null }>('SELECT to_regclass(quote_ident($1))::oid::integer AS oid', [target.table_name]);
    if (resolved.rows[0]?.oid !== target.object_id) throw new ServiceUnavailableException('Ambiguous rename table');
  }
  const mainTable = await checkedTable(tx, row.table_name, row.value);
  if (category === 'dmqs') {
    await tx.query(`DELETE FROM dbo.dmuserqs AS a WHERE EXISTS (
      SELECT 1 FROM dbo.dmuserqs AS b WHERE a.user_id = b.user_id AND a.ma_qs = $1
        AND b.ma_qs = replace($2::text, '_', '[_]')::citext)`, [oldCode, newCode]);
  }
  const exists = await tx.query<{ total: string }>(`SELECT COUNT(*) AS total FROM ${mainTable} WHERE ${identifier(row.value)} = $1`, [newCode]);
  if (Number(exists.rows[0]?.total) === 1) {
    await tx.query(`DELETE FROM ${mainTable} WHERE ${identifier(row.value)} = $1`, [oldCode]);
  }
  for (const target of applicable) {
    await tx.query(`UPDATE ${identifier(target.table_name)} SET ${identifier(target.column_name)} = $1 WHERE ${identifier(target.column_name)} = $2`, [newCode, oldCode]);
  }
  await updateRenameSearch(tx, category, newCode);
}
