import { ServiceUnavailableException } from '@nestjs/common';
import { DatabaseExecutor } from '../../database/database.service';
import { updateConfiguredRenameSearch } from '../../catalog/shared/rename-search';

export interface K021901ReplaceInput {
  old_tk0: string;
  new_tk0: string;
  tk_me: string;
}

export type K021901ReplaceResult = 'success' | 'same-code' | 'missing' | 'conflict' | 'confirmation-required';

type Column = {
  relname: string;
  column_name: string;
  type_name: string;
  base_type: string;
  type_category: string;
  identity: string;
  generated: string;
  ordinal: number;
};
type AccountConfig = {
  table_name: string | null;
  value: string | null;
  doi_ma: string | null;
  doi_ma_table: string | null;
  store_gopsd: string | null;
};
type BalanceConfig = { table: string; keys: string[]; sums: string[] };

const commonSums = 'du_no00 du_co00 du_no_nt00 du_co_nt00'.split(' ');
const sumsWithOpening = [...commonSums, 'du_no1', 'du_co1', 'du_no_nt1', 'du_co_nt1'];
const balanceConfigs: BalanceConfig[] = [
  { table: 'cdhd', keys: ['tk', 'ma_hd', 'nam', 'ma_dvcs'], sums: commonSums },
  { table: 'cdhd11', keys: ['ngay_ks', 'tk', 'ma_hd', 'nam', 'ma_dvcs'], sums: commonSums },
  { table: 'cdhdm', keys: ['tk', 'ma_hdm', 'nam', 'ma_dvcs'], sums: commonSums },
  { table: 'cdhdm11', keys: ['ngay_ks', 'tk', 'ma_hdm', 'nam', 'ma_dvcs'], sums: commonSums },
  { table: 'cdkh', keys: ['nam', 'tk', 'ma_kh', 'ma_dvcs'], sums: sumsWithOpening },
  { table: 'cdkh11', keys: ['ngay_ks', 'tk', 'ma_kh', 'ma_dvcs'], sums: commonSums },
  { table: 'cdku', keys: ['nam', 'tk', 'ma_ku', 'ma_dvcs'], sums: commonSums },
  { table: 'cdku11', keys: ['ngay_ks', 'tk', 'ma_ku', 'ma_dvcs'], sums: commonSums },
  { table: 'cdtd', keys: ['nam', 'tk', 'ma_td', 'ma_dvcs'], sums: commonSums },
  { table: 'cdtd11', keys: ['ngay_ks', 'nam', 'tk', 'ma_td', 'ma_dvcs'], sums: commonSums },
  { table: 'cdtd2', keys: ['nam', 'tk', 'ma_td', 'ma_dvcs'], sums: commonSums },
  { table: 'cdtd211', keys: ['ngay_ks', 'nam', 'tk', 'ma_td2', 'ma_dvcs'], sums: commonSums },
  { table: 'cdtd3', keys: ['nam', 'tk', 'ma_td', 'ma_dvcs'], sums: commonSums },
  { table: 'cdtd311', keys: ['ngay_ks', 'nam', 'tk', 'ma_td3', 'ma_dvcs'], sums: commonSums },
  { table: 'cdtk', keys: ['nam', 'tk', 'ma_dvcs'], sums: sumsWithOpening },
  { table: 'cdtk11', keys: ['ngay_ks', 'tk', 'ma_dvcs'], sums: commonSums },
  { table: 'cdtk13', keys: ['tk', 'ma_dvcs'], sums: ['du_no', 'du_co', 'du_no_nt', 'du_co_nt'] },
  { table: 'cdvv', keys: ['nam', 'tk', 'ma_vv', 'ma_dvcs'], sums: sumsWithOpening },
  { table: 'cdvv11', keys: ['ngay_ks', 'tk', 'ma_vv', 'ma_dvcs'], sums: commonSums },
];

const quote = (identifier: string): string => `"${identifier.replace(/"/g, '""')}"`;
const unsupported = (): never => { throw new ServiceUnavailableException('Unsupported account replacement configuration'); };
const splitConfig = (value: string | null): string[] =>
  value === null || !value.trim() ? [] : value.replace(/ +$/, '').split(';').map(item => item.trim()).filter(Boolean);

export async function replaceAccount(tx: DatabaseExecutor, input: K021901ReplaceInput): Promise<K021901ReplaceResult> {
  const compared = await tx.query<{ same: boolean }>(
    'SELECT $1::citext = $2::citext AS same', [input.old_tk0, input.new_tk0],
  );
  if (compared.rows[0]?.same === true) return 'same-code';
  if (compared.rows[0]?.same !== false) unsupported();

  const locked = await tx.query<{ tk0: string; is_old: boolean; is_new: boolean }>(`SELECT tk0::text AS tk0,
      tk0 = $1::citext AS is_old, tk0 = $2::citext AS is_new
    FROM dbo.dmtk0 WHERE tk0 = ANY($3::citext[]) ORDER BY tk0 FOR UPDATE`,
  [input.old_tk0, input.new_tk0, [input.old_tk0, input.new_tk0]]);
  const oldRows = locked.rows.filter(row => row.is_old);
  const newRows = locked.rows.filter(row => row.is_new);
  if (oldRows.length > 1 || newRows.length > 1) unsupported();
  if (!oldRows.length) return 'missing';

  const metadata = await tx.query<AccountConfig>(`SELECT table_name, value, doi_ma, doi_ma_table, store_gopsd
    FROM dbo.dmdm WHERE ma_dm = $1::citext`, ['dmtk0']);
  if (metadata.rows.length !== 1) unsupported();
  const config = metadata.rows[0];
  if (config.table_name?.toLowerCase() !== 'dmtk0' || config.value?.toLowerCase() !== 'tk0') unsupported();
  if (config.store_gopsd !== null && config.store_gopsd.trim() !== '') unsupported();
  const fields = splitConfig(config.doi_ma);
  const allowedTables = splitConfig(config.doi_ma_table);
  if (!fields.length || !allowedTables.length) unsupported();

  const referenceColumns = await loadReferenceColumns(tx, allowedTables, fields);
  const balanceColumns = await loadRelationColumns(tx, balanceConfigs.map(item => item.table));
  validateBalanceColumns(balanceColumns);
  const supportColumns = await loadRelationColumns(tx, ['dmtk0', 'dmtk', 'dmnx', 'ct00']);
  const accountColumns = requireColumns(supportColumns, 'dmtk0', ['tk0', 'tk_me']);
  const accountParent = findColumn(accountColumns, 'tk_me');
  const accountKey = findColumn(accountColumns, 'tk0');
  if (!accountParent || !accountKey) return unsupported();
  requireColumns(supportColumns, 'dmtk', ['tk']);
  requireColumns(supportColumns, 'dmnx', ['ma_nx']);
  requireColumns(supportColumns, 'ct00', ['tk', 'tk_du']);

  const targetExists = newRows.length === 1;
  if (targetExists && await hasChildAccounts(tx, input.new_tk0)) {
    if (await hasChildActivity(tx, input.new_tk0, input.old_tk0)
      || await hasChildBalanceReferences(tx, balanceColumns, fields, input.new_tk0, input.old_tk0)) {
      return 'conflict';
    }
    return 'confirmation-required';
  }

  if (targetExists) {
    const deleted = await tx.query('DELETE FROM dbo.dmtk0 WHERE tk0 = $1::citext', [input.old_tk0]);
    if (deleted.rowCount !== 1) unsupported();
  } else {
    const updated = await tx.query(`UPDATE dbo.dmtk0 SET ${quote(accountParent.column_name)} = $1::${assignmentType(accountParent)}
      WHERE ${quote(accountKey.column_name)} = $2::citext`,
      [input.tk_me, input.old_tk0]);
    if (updated.rowCount !== 1) unsupported();
  }
  await tx.query('DELETE FROM dbo.dmtk WHERE tk = $1::citext', [input.old_tk0]);
  await tx.query('DELETE FROM dbo.dmnx WHERE ma_nx = $1::citext', [input.old_tk0]);

  for (const balance of balanceConfigs) {
    await mergeBalance(tx, balance, balanceColumns, input.old_tk0, input.new_tk0);
  }
  await updateReferences(tx, referenceColumns, input.old_tk0, input.new_tk0);
  await updateConfiguredRenameSearch(tx, config.doi_ma, config.doi_ma_table, input.new_tk0);
  return 'success';
}

async function loadRelationColumns(tx: DatabaseExecutor, relations: string[]): Promise<Map<string, Column[]>> {
  const result = await tx.query<Column>(`SELECT c.relname, a.attname AS column_name, t.typname AS type_name,
      COALESCE(base.typname, t.typname) AS base_type,
      COALESCE(base.typcategory, t.typcategory) AS type_category,
      a.attidentity AS identity, a.attgenerated AS generated, a.attnum AS ordinal
    FROM pg_catalog.pg_namespace n
    JOIN pg_catalog.pg_class c ON c.relnamespace = n.oid
    JOIN pg_catalog.pg_attribute a ON a.attrelid = c.oid AND a.attnum > 0 AND NOT a.attisdropped
    JOIN pg_catalog.pg_type t ON t.oid = a.atttypid
    LEFT JOIN pg_catalog.pg_type base ON base.oid = NULLIF(t.typbasetype, 0)
    WHERE n.nspname = 'dbo' AND c.relkind IN ('r', 'p') AND c.relname::citext = ANY($1::citext[])
    ORDER BY c.oid, a.attnum`, [relations]);
  const resultMap = new Map<string, Column[]>();
  const relationNames = new Map<string, string>();
  for (const column of result.rows) {
    const key = column.relname.toLowerCase();
    const previous = relationNames.get(key);
    if (previous && previous !== column.relname) unsupported();
    relationNames.set(key, column.relname);
    const columns = resultMap.get(key) ?? [];
    columns.push(column);
    resultMap.set(key, columns);
  }
  return resultMap;
}

async function loadReferenceColumns(tx: DatabaseExecutor, tables: string[], fields: string[]): Promise<Map<string, Column[]>> {
  const columns = await loadRelationColumns(tx, tables);
  const candidates = new Map<string, Column[]>();
  const fieldNames = new Set(fields.map(field => field.toLowerCase()));
  for (const [table, relationColumns] of columns) {
    const matches = relationColumns.filter(column => fieldNames.has(column.column_name.toLowerCase()));
    for (const column of matches) {
      if (column.type_category !== 'S' || column.base_type !== 'citext'
        || !['citext', 'udt_tk', 'udt_tk_list'].includes(column.type_name)) unsupported();
    }
    if (matches.length) candidates.set(table, matches);
  }
  if (!candidates.size) unsupported();
  return candidates;
}

function findColumn(columns: Column[], name: string): Column | undefined {
  const matches = columns.filter(column => column.column_name.toLowerCase() === name.toLowerCase());
  if (matches.length > 1) unsupported();
  return matches[0];
}

function requireColumns(relations: Map<string, Column[]>, table: string, names: string[]): Column[] {
  const columns = relations.get(table);
  if (!columns) return unsupported();
  for (const name of names) if (!findColumn(columns, name)) return unsupported();
  return columns;
}

function validateBalanceColumns(relations: Map<string, Column[]>): void {
  for (const balance of balanceConfigs) {
    const columns = relations.get(balance.table);
    if (!columns) return unsupported();
    for (const name of [...balance.keys, ...balance.sums]) {
      const column = findColumn(columns, name);
      if (!column) return unsupported();
      if (balance.sums.includes(name) && column.type_category !== 'N') unsupported();
    }
    const accountCode = findColumn(columns, 'tk');
    if (!accountCode || accountCode.base_type !== 'citext'
      || !['udt_tk', 'udt_tk_list', 'citext'].includes(accountCode.type_name)) return unsupported();
    for (const column of columns) {
      if (column.identity || column.generated) {
        const supportedIdentity = ['cdkh', 'cdku'].includes(balance.table)
          && column.column_name === 'stt_rec' && column.identity === 'd' && !column.generated;
        if (!supportedIdentity) unsupported();
      }
    }
  }
}

async function hasChildAccounts(tx: DatabaseExecutor, code: string): Promise<boolean> {
  const result = await tx.query<{ found: boolean }>(`SELECT EXISTS (
    SELECT 1 FROM dbo.dmtk0
    WHERE starts_with(lower(tk0::text), lower($1::text)) AND tk0 <> $1::citext
  ) AS found`, [code]);
  return result.rows[0]?.found === true;
}

async function hasChildActivity(tx: DatabaseExecutor, newCode: string, oldCode: string): Promise<boolean> {
  const result = await tx.query<{ found: boolean }>(`SELECT EXISTS (
    SELECT 1 FROM dbo.ct00 WHERE (
      (starts_with(lower(tk::text), lower($1::text)) AND tk <> $1::citext AND tk <> $2::citext)
      OR (starts_with(lower(tk_du::text), lower($1::text)) AND tk_du <> $1::citext AND tk_du <> $2::citext)
    )
  ) AS found`, [newCode, oldCode]);
  return result.rows[0]?.found === true;
}

async function hasChildBalanceReferences(
  tx: DatabaseExecutor,
  relations: Map<string, Column[]>,
  fields: string[],
  newCode: string,
  oldCode: string,
): Promise<boolean> {
  const fieldNames = new Set(fields.map(field => field.toLowerCase()));
  for (const balance of balanceConfigs) {
    const columns = relations.get(balance.table);
    if (!columns) return unsupported();
    const references = columns.filter(column => fieldNames.has(column.column_name.toLowerCase()));
    if (!references.length) continue;
    const predicates = references.map(column => {
      if (column.type_category !== 'S' || column.base_type !== 'citext'
        || !['citext', 'udt_tk', 'udt_tk_list'].includes(column.type_name)) unsupported();
      const identifier = quote(column.column_name);
      return `(starts_with(lower(${identifier}::text), lower($1::text))
        AND ${identifier} <> $1::citext AND ${identifier} <> $2::citext)`;
    });
    const result = await tx.query<{ found: boolean }>(
      `SELECT EXISTS (SELECT 1 FROM dbo.${quote(balance.table)} WHERE ${predicates.join(' OR ')}) AS found`,
      [newCode, oldCode],
    );
    if (result.rows[0]?.found) return true;
  }
  return false;
}

async function mergeBalance(
  tx: DatabaseExecutor,
  balance: BalanceConfig,
  relations: Map<string, Column[]>,
  oldCode: string,
  newCode: string,
): Promise<void> {
  const columns = relations.get(balance.table);
  if (!columns) return unsupported();
  const table = `dbo.${quote(balance.table)}`;
  const keys = balance.keys.filter(key => key !== 'tk');
  const keySelect = keys.map(key => quote(key)).join(', ');
  const keyJoin = keys.map(key => `a.${quote(key)} IS NOT DISTINCT FROM b.${quote(key)}`).join(' AND ');
  const sourceJoin = keys.map(key => `s.${quote(key)} IS NOT DISTINCT FROM b.${quote(key)}`).join(' AND ');
  const destinationMatch = keys.map(key => `d.${quote(key)} IS NOT DISTINCT FROM s.${quote(key)}`).join(' AND ');
  const totals = balance.sums.map(name =>
    `SUM(COALESCE(${quote(name)}, 0)) AS ${quote(name)}`).join(', ');
  const update = balance.sums.map(name => `${quote(name)} = b.${quote(name)}`).join(', ');
  const totalCte = `WITH totals AS (
    SELECT ${keySelect}, ${totals}
    FROM ${table} WHERE tk = $1::citext OR tk = $2::citext
    GROUP BY ${keySelect}
  )`;
  await tx.query(`${totalCte}
    UPDATE ${table} AS a SET ${update} FROM totals AS b
    WHERE a.tk = $2::citext AND ${keyJoin}`, [oldCode, newCode]);

  const insertColumns = balance.table === 'cdkh'
    ? 'nam tk ma_nt ma_kh du_no00 du_co00 du_no_nt00 du_co_nt00 du_co1 du_no1 du_no_nt1 du_co_nt1 date time user_id date0 time0 user_id0 status ma_dvcs user_name user_name0 search ty_gia'.split(' ')
    : balance.table === 'cdku'
      ? 'nam tk ma_ku ma_hd ma_vv ma_bpht du_no00 du_no_nt00 du_co00 du_co_nt00 date time user_id date0 time0 user_id0 status ma_dvcs user_name user_name0'.split(' ')
      : columns.map(column => column.column_name);
  for (const name of insertColumns) if (!findColumn(columns, name)) unsupported();
  const accountCode = findColumn(columns, 'tk');
  if (!accountCode) return unsupported();
  const selectColumns = insertColumns.map(name => name === 'tk'
    ? `$2::${assignmentType(accountCode)} AS tk`
    : balance.sums.includes(name) ? `b.${quote(name)}` : `s.${quote(name)}`).join(', ');
  await tx.query(`${totalCte}
    INSERT INTO ${table} (${insertColumns.map(quote).join(', ')})
    SELECT ${selectColumns}
    FROM ${table} AS s JOIN totals AS b ON ${sourceJoin}
    WHERE s.tk = $1::citext
      AND NOT EXISTS (SELECT 1 FROM ${table} AS d
        WHERE d.tk = $2::citext AND ${destinationMatch})`, [oldCode, newCode]);
  await tx.query(`DELETE FROM ${table} WHERE tk = $1::citext`, [oldCode]);
}

async function updateReferences(
  tx: DatabaseExecutor,
  references: Map<string, Column[]>,
  oldCode: string,
  newCode: string,
): Promise<void> {
  for (const columns of references.values()) {
    const sets = columns.map(column => {
      const identifier = quote(column.column_name);
      return `${identifier} = CASE WHEN ${identifier} = $2::citext THEN $1::${assignmentType(column)} ELSE ${identifier} END`;
    });
    const where = columns.map(column => `${quote(column.column_name)} = $2::citext`).join(' OR ');
    await tx.query(`UPDATE dbo.${quote(columns[0].relname)} SET ${sets.join(', ')} WHERE ${where}`, [newCode, oldCode]);
  }
}

function assignmentType(column: Column): string {
  if (column.base_type !== 'citext') return unsupported();
  if (column.type_name === 'citext') return 'citext';
  if (['udt_tk', 'udt_tk_list'].includes(column.type_name)) return `dbo.${quote(column.type_name)}`;
  return unsupported();
}
