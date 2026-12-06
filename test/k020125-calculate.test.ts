import 'reflect-metadata';
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { HttpException, Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, NestFastifyApplication } from '@nestjs/platform-fastify';
import { AuthService } from '../src/auth/auth.service';
import { MenuPermissionAction, MenuPermissionService } from '../src/auth/menu-permission.service';
import { UserTokenGuard } from '../src/auth/user-token.guard';
import { DatabaseExecutor, DatabaseService } from '../src/database/database.service';
import { K020125CalculateController } from '../src/accounting/k020125/k020125-calculate.controller';
import { K020125CalculationInput, K020125CalculationRepository } from '../src/accounting/k020125/k020125-calculation.repository';

const dates = { cutoff: '2024-12-31', previousStart: '2024-01-01', currentStart: '2025-01-01', currentFinish: '2025-12-31' };

test('K020125 carries customer and inventory balances and writes audit in one transaction', async () => {
  const calls: { sql: string; values: unknown[] }[] = [];
  let transactionCount = 0;
  const db = {
    transaction: async (work: (executor: DatabaseExecutor) => Promise<void>) => {
      transactionCount++;
      return work({ query: async (sql: string, values: unknown[]) => {
        calls.push({ sql, values });
        return { rows: calls.length === 1 ? [dates] : [] };
      } } as unknown as DatabaseExecutor);
    },
  } as unknown as DatabaseService;

  await new K020125CalculationRepository(db).calculate({ year: 2025, tk1: '1000', tk2: '', userName: 'authenticated' });

  assert.equal(transactionCount, 1);
  const relevant = calls.filter(({ sql }) => /INSERT INTO dbo\.(cdkh|cdvtvv|cdvtvv13|userlog2)\s/.test(sql));
  assert.deepEqual(relevant.map(({ values }) => values), [[2025], [2025], [], ['authenticated', '02.01.25', 'calculate']]);
  assert.ok(calls.every(({ sql }) => !/\bCALL\b/.test(sql)));
});

test('K020125 skips closing-stock and audit writes if inventory fails', async () => {
  const calls: string[] = [];
  const failure = new Error('stock write failed');
  const db = {
    transaction: async (work: (executor: DatabaseExecutor) => Promise<void>) => work({
      query: async (sql: string) => {
        calls.push(sql);
        if (sql.includes('DELETE FROM dbo.cdvtvv opening')) throw failure;
        return { rows: calls.length === 1 ? [dates] : [] };
      },
    } as unknown as DatabaseExecutor),
  } as unknown as DatabaseService;
  await assert.rejects(
    new K020125CalculationRepository(db).calculate({ year: 2025, tk1: '1000', tk2: '', userName: 'authenticated' }),
    failure,
  );
  assert.ok(calls.every(sql => !sql.includes('dbo.cdvtvv13') && !sql.includes('dbo.userlog2')));
});
test('K020125 HTTP requires the menu edit right and validates legacy request fields', async () => {
  const inputs: K020125CalculationInput[] = [];
  let denied = false;
  let permissionCall: { actor: unknown; menuId: string; action: MenuPermissionAction } | undefined;
  const calculation = { calculate: async (input: K020125CalculationInput) => { inputs.push(input); } };
  const auth = {
    authorizeUser: async (token: unknown) => token === 'test-token' ? undefined : { code: 'SYS002', message: 'Authentication token is required', data: null },
    authenticatedActor: async () => ({ user_id: 7, user_name: 'authenticated' }),
  };
  const permissions = {
    require: async (actor: unknown, menuId: string, action: MenuPermissionAction) => {
      permissionCall = { actor, menuId, action };
      if (denied) throw new HttpException({ code: 'SYS030', message: 'There is not enough permission to access.', data: null }, 200);
    },
  };
  class FixtureModule {}
  Module({
    controllers: [K020125CalculateController],
    providers: [
      UserTokenGuard,
      { provide: K020125CalculationRepository, useValue: calculation },
      { provide: AuthService, useValue: auth },
      { provide: MenuPermissionService, useValue: permissions },
    ],
  })(FixtureModule);
  const app = await NestFactory.create<NestFastifyApplication>(FixtureModule, new FastifyAdapter(), { logger: false });
  try {
    await app.init();
    const server = app.getHttpAdapter().getInstance();
    await server.ready();
    const request = async (payload: Record<string, unknown>, authenticated = true, query = '') => await server.inject({
      method: 'PUT',
      url: '/k020125/calculate' + query,
      payload,
      headers: authenticated ? { token: 'test-token' } : {},
    });

    assert.equal((await request({ nam2: 2025, tk1: '1000' }, false)).json().code, 'SYS002');
    assert.equal((await request({ tk1: '1000' })).json().code, 'VALIDATE001');
    assert.equal((await request({ nam2: 2025 })).json().code, 'VALIDATE001');
    assert.equal((await request({ nam2: 'bad', tk1: '1000' })).json().code, 'VALIDATE002');
    assert.equal((await request({ nam2: '20250', tk1: '1000' })).json().actual, 5);
    assert.equal(inputs.length, 0);

    denied = true;
    assert.equal((await request({ nam2: 2025, tk1: '1000' })).json().code, 'SYS030');
    assert.equal(inputs.length, 0);
    denied = false;
    const queryResponse = await request({}, true, '?nam2=2025&tk1=1000');
    assert.equal(queryResponse.json().data, 'successful');
    const response = await request({ nam2: '2025', tk1: '1000', user_name: 'spoof', type: 'TK', tk2: '2000' });
    assert.equal(response.statusCode, 200);
    assert.deepEqual(response.json(), { code: 200, message: '', data: 'successful' });
    assert.deepEqual(permissionCall, { actor: { user_id: 7, user_name: 'authenticated' }, menuId: '02.01.25', action: 'edit' });
    assert.deepEqual(inputs, [
      { year: 2025, tk1: '1000', tk2: '', userName: 'authenticated' },
      { year: 2025, tk1: '1000', tk2: '2000', userName: 'authenticated' },
    ]);
  } finally {
    await app.close();
  }
});
