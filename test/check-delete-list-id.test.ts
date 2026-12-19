import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { QueryResult, QueryResultRow } from 'pg';
import { DatabaseExecutor } from '../src/database/database.service';
import { checkDeleteListId } from '../src/catalog/shared/check-delete-list-id';

type Metadata = { doi_ma: string; table_name: string; xoa_table: string };

class ReferenceExecutor implements DatabaseExecutor {
  readonly calls: { sql: string; values: unknown[] }[] = [];

  constructor(
    private readonly metadata: Metadata | undefined,
    private readonly referenced: boolean,
    private readonly candidateRows?: { table_name: string; column_name: string }[],
  ) {}

  async query<T extends QueryResultRow>(sql: string, values: unknown[]): Promise<QueryResult<T>> {
    this.calls.push({ sql, values });
    let rows: QueryResultRow[] = [];
    if (sql.includes('FROM dbo.dmdm WHERE ma_dm')) {
      if (this.metadata) rows = [this.metadata];
    } else if (sql.includes('FROM pg_catalog.pg_class')) {
      const excluded = values[1] as string[];
      const allowed = values[3] as string[];
      if (this.candidateRows !== undefined) {
        rows = this.candidateRows;
      } else if (!excluded.includes('cdtk') && allowed.includes('cdtk')) {
        rows = [{ table_name: 'cdtk', column_name: 'tk' }];
      }
    } else if (sql.startsWith('SELECT (EXISTS')) {
      rows = [{ found: this.referenced }];
    }
    return {
      command: 'SELECT', rowCount: rows.length, oid: 0, fields: [], rows,
    } as unknown as QueryResult<T>;
  }
}

test('K030415 reference check includes cdtk and blocks an existing reference', async () => {
  const executor = new ReferenceExecutor(
    { doi_ma: 'tk', table_name: 'dmtknh', xoa_table: 'cdtk;cdhd' },
    true,
  );

  assert.equal(await checkDeleteListId(executor, 'dmtknh', '001'), 1);
  const candidateQuery = executor.calls.find(call => call.sql.includes('FROM pg_catalog.pg_class'));
  assert.ok(candidateQuery);
  assert.equal((candidateQuery.values[1] as string[]).includes('cdtk'), false);
});

test('other catalogs keep the global cdtk exclusion', async () => {
  const executor = new ReferenceExecutor(
    { doi_ma: 'tk', table_name: 'dmqs', xoa_table: 'cdtk' },
    true,
  );

  assert.equal(await checkDeleteListId(executor, 'dmqs', '001'), 0);
  const candidateQuery = executor.calls.find(call => call.sql.includes('FROM pg_catalog.pg_class'));
  assert.ok(candidateQuery);
  assert.equal((candidateQuery.values[1] as string[]).includes('cdtk'), true);
});

test('K030415 reference checking fails closed when required metadata is missing', async () => {
  const executor = new ReferenceExecutor(undefined, false);

  await assert.rejects(checkDeleteListId(executor, 'dmtknh', '001'), /metadata is incomplete/);
});

test('K030419 reference checking requires complete configured schema and excludes legacy tables', async () => {
  const metadata = { doi_ma: 'tk', table_name: 'dmtkchk', xoa_table: 'cdhd;cdtk' };
  const executor = new ReferenceExecutor(metadata, true, [{ table_name: 'cdhd', column_name: 'tk' }]);

  assert.equal(await checkDeleteListId(executor, 'dmtkchk', '100'), 1);
  const referenceQuery = executor.calls.find(call => call.sql.startsWith('SELECT (EXISTS'));
  assert.ok(referenceQuery);
  assert.match(referenceQuery.sql, /dbo\."cdhd"/);
  assert.doesNotMatch(referenceQuery.sql, /dbo\."cdtk"/);
  assert.equal(executor.calls.filter(call => call.sql.startsWith('SELECT (EXISTS')).length, 1);

  const missingMetadata = new ReferenceExecutor(undefined, false);
  await assert.rejects(checkDeleteListId(missingMetadata, 'dmtkchk', '100'), /K030419 delete-reference metadata is incomplete/);

  const missingSchema = new ReferenceExecutor(metadata, false, []);
  await assert.rejects(checkDeleteListId(missingSchema, 'dmtkchk', '100'), /K030419 delete-reference schema is incomplete/);
});

test('K030416 reference checking validates its configured table set and fails closed', async () => {
  const metadata = { doi_ma: 'ma_ku;ma_ku_i', table_name: 'dmku', xoa_table: 'cdku;ph11' };
  const candidates = [
    { table_name: 'cdku', column_name: 'ma_ku' },
    { table_name: 'ph11', column_name: 'ma_ku_i' },
  ];
  const executor = new ReferenceExecutor(metadata, true, candidates);

  assert.equal(await checkDeleteListId(executor, 'dmku', 'KU-001'), 1);
  const candidateQuery = executor.calls.find(call => call.sql.includes('FROM pg_catalog.pg_class'));
  assert.ok(candidateQuery);
  assert.deepEqual(candidateQuery.values[0], ['ma_ku', 'ma_ku_i']);
  assert.deepEqual(candidateQuery.values[3], ['cdku', 'ph11']);
  const referenceQuery = executor.calls.find(call => call.sql.startsWith('SELECT (EXISTS'));
  assert.ok(referenceQuery);
  assert.match(referenceQuery.sql, /dbo\."cdku"/);
  assert.match(referenceQuery.sql, /dbo\."ph11"/);

  const missingMetadata = new ReferenceExecutor(undefined, false);
  await assert.rejects(checkDeleteListId(missingMetadata, 'dmku', 'KU-001'), /K030416 delete-reference metadata is incomplete/);
  const missingSchema = new ReferenceExecutor(metadata, false, candidates.slice(0, 1));
  await assert.rejects(checkDeleteListId(missingSchema, 'dmku', 'KU-001'), /K030416 delete-reference schema is incomplete/);
});
