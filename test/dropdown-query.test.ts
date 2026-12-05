import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { BadRequestException, CallHandler, ExecutionContext } from '@nestjs/common';
import { lastValueFrom, of } from 'rxjs';
import { DatabaseExecutor } from '../src/database/database.service';
import { parseDropdownPage, queryDropdownPage } from '../src/catalog/dropdown/dropdown-query';
import { DropdownResponseCacheInterceptor } from '../src/catalog/dropdown/dropdown-response-cache.interceptor';

test('dropdown pagination defaults, validates limits, binds search, and projects response columns', async () => {
  assert.deepEqual(parseDropdownPage({}), { limit: 50, offset: 0 });
  assert.deepEqual(parseDropdownPage({ limit: '20', offset: '40', search: '  item ' }), {
    limit: 20,
    offset: 40,
    search: 'item',
  });
  assert.deepEqual(parseDropdownPage({ limit: '100', offset: '100000' }), { limit: 100, offset: 100000 });
  assert.throws(() => parseDropdownPage({ limit: '101' }), BadRequestException);
  assert.throws(() => parseDropdownPage({ offset: '-1' }), BadRequestException);
  assert.throws(() => parseDropdownPage({ offset: '100001' }), BadRequestException);
  assert.throws(() => parseDropdownPage({ search: 'x'.repeat(101) }), BadRequestException);

  let executedSql = '';
  let executedValues: unknown[] = [];
  const database = {
    query: async (sql: string, values: unknown[]) => {
      executedSql = sql;
      executedValues = values;
      return {
        rows: [
          { ma_vt: 'A', ten_vt: 'First item', dia_chi: 'private', secret: 'private' },
          { ma_vt: 'B', ten_vt: 'Second item', dia_chi: 'private', secret: 'private' },
          { ma_vt: 'C', ten_vt: 'Third item', dia_chi: 'private', secret: 'private' },
        ],
      };
    },
  } as DatabaseExecutor;

  const result = await queryDropdownPage(database, 'SELECT * FROM dbo.v_dmvt', [], {
    limit: '2',
    offset: '4',
    search: "x' OR true --",
  }, {
    columns: ['ma_vt', 'ten_vt'],
    searchColumns: ['ma_vt', 'ten_vt'],
    orderBy: ['ma_vt'],
  });

  assert.equal(executedSql.includes("x' OR true --"), false);
  assert.match(executedSql, /^SELECT dropdown_source\."ma_vt", dropdown_source\."ten_vt"/);
  assert.doesNotMatch(executedSql, /^SELECT \*/);
  assert.match(executedSql, /ILIKE \$1/);
  assert.match(executedSql, /LIMIT \$2 OFFSET \$3/);
  assert.deepEqual(executedValues, ["%x' OR true --%", 3, 4]);
  assert.deepEqual(result, {
    rows: [
      { ma_vt: 'A', ten_vt: 'First item' },
      { ma_vt: 'B', ten_vt: 'Second item' },
    ],
    pagination: { limit: 2, offset: 4, hasMore: true, nextOffset: 6 },
  });
});

test('dropdown response cache separates sessions and normalized filters and skips error responses', async () => {
  const cache = new DropdownResponseCacheInterceptor();
  let calls = 0;
  const invoke = async (url: string, token: string, code = 200) => {
    const context = {
      switchToHttp: () => ({ getRequest: () => ({ method: 'GET', url, headers: { token } }) }),
    } as ExecutionContext;
    const next = {
      handle: () => {
        calls++;
        return of({ code, data: { rows: [calls] } });
      },
    } as CallHandler;
    return lastValueFrom(cache.intercept(context, next));
  };

  assert.deepEqual(await invoke('/dropdown/get-dmkh?ma_dvcs=A&limit=50', 'session-a'), {
    code: 200, data: { rows: [1] },
  });
  assert.deepEqual(await invoke('/dropdown/get-dmkh?limit=50&ma_dvcs=A', 'session-a'), {
    code: 200, data: { rows: [1] },
  });
  await invoke('/dropdown/get-dmkh?limit=50&ma_dvcs=A', 'session-b');
  await invoke('/dropdown/get-dmkh?limit=50&ma_dvcs=B', 'session-a');
  cache.clear();
  await invoke('/dropdown/get-dmkh?limit=50&ma_dvcs=B', 'session-a', 400);
  await invoke('/dropdown/get-dmkh?limit=50&ma_dvcs=B', 'session-a', 400);
  assert.equal(calls, 5);
});
