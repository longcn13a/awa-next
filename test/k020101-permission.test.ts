import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { HttpException, ServiceUnavailableException } from '@nestjs/common';
import { DatabaseService } from '../src/database/database.service';
import { MenuPermissionAction, MenuPermissionService } from '../src/auth/menu-permission.service';

const actor = { user_id: 7, user_name: 'fixture' };
function service(rows: { permissions: string | null; active?: boolean }[]) {
  const calls: { sql: string; values: unknown[] }[] = [];
  const db = { query: async (sql: string, values: unknown[]) => { calls.push({ sql, values }); return { rows: rows.map(row => ({ active: true, ...row })) }; } } as unknown as DatabaseService;
  return { permission: new MenuPermissionService(db), calls };
}

test('PK1 permission maps each action and uses the authenticated identity', async () => {
  for (const [action, column] of [['read','r_read'], ['add','r_add'], ['edit','r_edit'], ['delete','r_del']] as const) {
    const { permission, calls } = service([{ permissions: ' 01.00.00/02.01.01/03.00.00 ' }]);
    await permission.require(actor, '02.01.01', action);
    assert.match(calls[0].sql, new RegExp(`SELECT ${column}::text`));
    assert.deepEqual(calls[0].values, [7, 'fixture']);
  }
});

test('menu permission checks the requested menu grant', async () => {
  const { permission, calls } = service([{ permissions: '01.00.00/02.01.25/03.00.00' }]);
  await permission.require(actor, '02.01.25', 'edit');
  assert.match(calls[0].sql, /SELECT r_edit::text/);
  assert.deepEqual(calls[0].values, [7, 'fixture']);
  await assert.rejects(
    service([{ permissions: '02.01.01' }]).permission.require(actor, '02.01.25', 'edit'),
    HttpException,
  );
});

test('PK1 permission denies absent, ambiguous, partial and incorrectly spaced menu grants', async () => {
  for (const rows of [[], [{ permissions: null }], [{ permissions: '' }], [{ permissions: '02.01.010' }], [{ permissions: '01.00.00/ 02.01.01' }], [{ permissions: '02.01.01', active: false }], [{ permissions: '02.01.01' }, { permissions: '02.01.01', active: false }]]) {
    await assert.rejects(service(rows).permission.require(actor, '02.01.01', 'read'), (error: unknown) => error instanceof HttpException && error.getStatus() === 200 && (error.getResponse() as { code: string }).code === 'SYS030');
  }
  await assert.rejects(service([{ permissions: '02.01.01' }]).permission.require({ ...actor, user_id: 0 }, '02.01.01', 'read'), HttpException);
  await assert.rejects(service([{ permissions: '02.01.01' }]).permission.require(actor, '02.01.01', 'read;drop' as MenuPermissionAction), HttpException);
});

test('PK1 permission does not disguise database failures as absent rights', async () => {
  const db = { query: async () => { throw new ServiceUnavailableException('Database unavailable'); } } as unknown as DatabaseService;
  await assert.rejects(new MenuPermissionService(db).require(actor, '02.01.01', 'read'), ServiceUnavailableException);
});
