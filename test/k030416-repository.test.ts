import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { QueryResult, QueryResultRow } from 'pg';
import { DatabaseExecutor, DatabaseService } from '../src/database/database.service';
import { InvalidCatalogSearch } from '../src/catalog/shared/search-options';
import { K030416Repository } from '../src/accounting/k030416/k030416.repository';

type Call = { sql: string; values: unknown[] };
type Config = {
  doi_ma: string;
  table_name: string;
  value: string;
  doi_ma_table: string;
  xoa_table: string;
  store_gopsd: null;
};

class RecordingDatabase extends DatabaseService {
  readonly calls: Call[] = [];

  override async query<T extends QueryResultRow>(sql: string, values: unknown[]): Promise<QueryResult<T>> {
    this.calls.push({ sql, values });
    const rows = sql.includes('COUNT(*)') ? [{ total: '1' }] : [{ ma_ku: 'KU-001', ten_ku: 'Vay' }];
    return { command: 'SELECT', rowCount: rows.length, oid: 0, fields: [], rows } as unknown as QueryResult<T>;
  }
}

class WriteDatabase extends DatabaseService {
  readonly calls: Call[] = [];
  commits = 0;
  rollbacks = 0;
  failAudit = false;
  duplicate = false;
  exists = true;
  referenced = false;
  targetExists = true;
  missingMetadata = false;

  override async transaction<T>(work: (executor: DatabaseExecutor) => Promise<T>): Promise<T> {
    const executor: DatabaseExecutor = {
      query: <R extends QueryResultRow>(sql: string, values: unknown[]) => this.query<R>(sql, values),
    };
    try {
      const result = await work(executor);
      this.commits++;
      return result;
    } catch (cause) {
      this.rollbacks++;
      throw cause;
    }
  }

  override async query<T extends QueryResultRow>(sql: string, values: unknown[]): Promise<QueryResult<T>> {
    this.calls.push({ sql, values });
    if (this.failAudit && sql.startsWith('INSERT INTO dbo.userlog2')) throw new Error('audit failure');
    let rows: QueryResultRow[] = [];
    let rowCount = 0;
    const config: Config = {
      doi_ma: 'ma_ku;ma_ku_i',
      table_name: 'dmku',
      value: 'ma_ku',
      doi_ma_table: 'dmku;cdku',
      xoa_table: 'cdku;ph11',
      store_gopsd: null,
    };

    if (sql.includes('FROM dbo.dmdm WHERE ma_dm')) {
      if (!this.missingMetadata) { rows = [config]; rowCount = 1; }
    } else if (sql.includes('FROM pg_catalog.pg_class')) {
      rows = [
        { table_name: 'cdku', column_name: 'ma_ku' },
        { table_name: 'ph11', column_name: 'ma_ku_i' },
      ];
      rowCount = rows.length;
    } else if (sql.startsWith('SELECT (EXISTS')) {
      rows = [{ found: this.referenced }];
      rowCount = 1;
    } else if (sql.includes('SELECT 1 FROM dbo.dmku WHERE ma_ku')) {
      if (this.exists) { rows = [{}]; rowCount = 1; }
    } else if (sql.startsWith('INSERT INTO dbo.dmku')) {
      rowCount = this.duplicate ? 0 : 1;
      if (rowCount) rows = [{ ma_ku: values[0] }];
    } else if (sql.startsWith('UPDATE dbo.dmku')) {
      rows = [{ ma_ku: values[values.length - 1] }]; rowCount = 1;
    } else if (sql.startsWith('DELETE FROM dbo.dmku')) {
      rows = [{ ma_ku: values[0] }]; rowCount = 1;
    } else if (sql.includes('AS same')) {
      rows = [{ same: String(values[0]).toLowerCase() === String(values[1]).toLowerCase() }];
      rowCount = 1;
    } else if (sql.includes('FROM sys.objects')) {
      rows = [
        { object_id: 42, table_name: 'dmku', column_name: 'ma_ku' },
        { object_id: 43, table_name: 'cdku', column_name: 'ma_ku' },
        { object_id: 44, table_name: 'ph11', column_name: 'ma_ku_i' },
      ];
      rowCount = rows.length;
    } else if (sql.includes('to_regclass(quote_ident($1))::oid')) {
      rows = [{ oid: values[0] === 'dmku' ? 42 : values[0] === 'cdku' ? 43 : 44 }];
      rowCount = 1;
    } else if (sql.includes('pg_catalog.pg_attribute')) {
      rows = [{ ok: true }]; rowCount = 1;
    } else if (sql.startsWith('SELECT COUNT(*)')) {
      rows = [{ total: this.targetExists ? '1' : '0' }]; rowCount = 1;
    } else if (sql.includes('FROM pg_temp.awa_next_rename_search_fields')) {
      rows = [];
    } else if (sql.includes('FROM pg_temp.awa_next_rename_search_result')) {
      rows = [];
    } else if (sql.startsWith('INSERT INTO dbo.userlog2')) {
      rowCount = 1;
    }
    return { command: sql.startsWith('INSERT') ? 'INSERT' : 'SELECT', rowCount, oid: 0, fields: [], rows } as unknown as QueryResult<T>;
  }
}

test('K030416 search binds values and rejects unapproved view identifiers', async () => {
  const database = new RecordingDatabase();
  const repository = new K030416Repository(database);
  try {
    assert.deepEqual(
      await repository.search({ search: '%', select: 'ma_ku,ten_ku', sort: 'ten_ku DESC', limit: 5, skip: 2 }),
      { rows: [{ ma_ku: 'KU-001', ten_ku: 'Vay' }], total: 1 },
    );
    assert.match(database.calls[0].sql, /ma_ku LIKE \$1::citext OR ten_ku LIKE \$1::citext/);
    assert.deepEqual(database.calls[0].values, ['%\\%%', 5, 2]);
    assert.deepEqual(database.calls[1].values, ['%\\%%']);
    await repository.search({});
    assert.match(database.calls[2].sql, /ORDER BY ma_ku ASC, ten_ku ASC LIMIT \$1 OFFSET \$2/);
    await assert.rejects(repository.search({ sort: 'ma_ku; DROP TABLE dmku' }), InvalidCatalogSearch);
    assert.equal(database.calls.length, 4);
  } finally {
    await database.onApplicationShutdown();
  }
});

test('K030416 writes bind values and keep audit in the same transaction', async () => {
  const database = new WriteDatabase();
  const repository = new K030416Repository(database);
  const actor = { user_id: 7, user_name: 'authenticated' };
  try {
    assert.equal(await repository.create('KU-001', {
      ma_tra_cuu: 'REF-1', ngay_ku: '2026-01-02', ngay_ku1: '', tien_nt0: '', tinh_tra: '',
    }, actor), 'success');
    const insert = database.calls.find(call => call.sql.startsWith('INSERT INTO dbo.dmku'));
    assert.ok(insert);
    assert.match(insert.sql, /ON CONFLICT \(ma_ku\) DO NOTHING RETURNING ma_ku/);
    assert.equal(insert.values[0], 'KU-001');
    assert.equal(insert.values[8], 0);
    assert.equal(insert.values[10], null);
    assert.equal(insert.values[22], 0);
    assert.equal(insert.values[23], null);
    assert.equal(insert.values[25], '2026-01-02');
    assert.equal(insert.values[26], 'REF-1');
    assert.equal(database.calls.some(call => call.sql.startsWith('INSERT INTO dbo.userlog2') && call.values[2] === 'add'), true);

    database.duplicate = true;
    const auditCount = database.calls.filter(call => call.sql.startsWith('INSERT INTO dbo.userlog2')).length;
    assert.equal(await repository.create('KU-001', { ma_tra_cuu: 'REF-1', ngay_ku: '2026-01-02' }, actor), 'duplicate');
    assert.equal(database.calls.filter(call => call.sql.startsWith('INSERT INTO dbo.userlog2')).length, auditCount);
    database.duplicate = false;

    assert.equal(await repository.update('KU-001', { ten_ku: 'Vay moi', status1: 0 }, actor), 'success');
    const update = database.calls.find(call => call.sql.startsWith('UPDATE dbo.dmku'));
    assert.ok(update);
    assert.match(update.sql, /ten_ku = \$3, status1 = \$4/);
    assert.deepEqual(update.values, [7, 'authenticated', 'Vay moi', '0', 'KU-001']);

    database.failAudit = true;
    await assert.rejects(repository.update('KU-001', { ten_ku: 'No commit' }, actor), /audit failure/);
    assert.equal(database.rollbacks, 1);
    database.failAudit = false;

    database.exists = false;
    assert.equal(await repository.update('missing', {}, actor), 'missing');
    assert.equal(await repository.delete('missing', actor), 'missing');
    database.exists = true;

    database.referenced = true;
    assert.equal(await repository.delete('KU-001', actor), 'used');
    database.referenced = false;
    assert.equal(await repository.delete('KU-001', actor), 'success');
    assert.equal(database.calls.some(call => call.sql.startsWith('INSERT INTO dbo.userlog2') && call.values[2] === 'delete'), true);

    const replacement = await repository.replace('KU-OLD', 'KU-NEW', actor);
    assert.equal(replacement, 'success');
    assert.equal(database.calls.some(call => call.sql.startsWith('DELETE FROM "dmku"') && call.values[0] === 'KU-OLD'), true);
    assert.equal(database.calls.some(call => call.sql.startsWith('UPDATE "cdku"') && call.values[0] === 'KU-NEW'), true);
    assert.equal(database.calls.some(call => call.sql.startsWith('INSERT INTO dbo.userlog2') && call.values[2] === 'replace'), true);

    const replacementWrites = database.calls.filter(call => call.sql.startsWith('DELETE FROM "dmku"') || call.sql.startsWith('UPDATE "'));
    assert.ok(replacementWrites.every(call => !call.sql.includes('KU-OLD') && !call.sql.includes('KU-NEW')));
    assert.equal(database.commits, 8);

    const beforeSameCode = database.calls.length;
    assert.equal(await repository.replace('KU-001', 'ku-001', actor), 'same');
    assert.equal(database.calls.length, beforeSameCode + 1);
    assert.equal(database.rollbacks, 2);
  } finally {
    await database.onApplicationShutdown();
  }
});
