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

test('K020125 calculates within one transaction with fixed routine inputs and cursor cleanup', async () => {
  const calls: { sql: string; values: unknown[] }[] = [];
  let transactionCount = 0;
  const db = {
    transaction: async (work: (executor: DatabaseExecutor) => Promise<void>) => {
      transactionCount++;
      return work({ query: async (sql: string, values: unknown[]) => { calls.push({ sql, values }); return { rows: [] }; } } as unknown as DatabaseExecutor);
    },
  } as unknown as DatabaseService;
  const repository = new K020125CalculationRepository(db);

  await repository.calculate({ year: 2025, tk1: '1000', tk2: '', userName: 'authenticated' });

  assert.equal(transactionCount, 1);
  assert.deepEqual(calls.map(call => call.sql), [
    'CLOSE ALL',
    'SELECT tsqlcompat.rs_reset()',
    'CALL dbo.glsdkc($1::dbo.udt_nam, $2::citext, $3::dbo.udt_para_ma_dm, $4::dbo.udt_para_ma_dm)',
    'CALL dbo.insdkc($1::dbo.udt_nam, $2::citext, NULL::refcursor)',
    'CALL dbo.updateuserlog2($1::citext, $2::citext, $3::citext)',
    'CLOSE ALL',
    'SELECT tsqlcompat.rs_reset()',
  ]);
  assert.deepEqual(calls[2].values, [2025, 'KH', '1000', '']);
  assert.deepEqual(calls[3].values, [2025, ' gia_ton <> 3 ']);
  assert.deepEqual(calls[4].values, ['authenticated', '02.01.25', 'calculate']);
});

test('K020125 stops before audit and cleanup after a failed procedure so the transaction can roll back', async () => {
  const calls: string[] = [];
  const failure = new Error('procedure failed');
  const db = {
    transaction: async (work: (executor: DatabaseExecutor) => Promise<void>) => work({
      query: async (sql: string) => {
        calls.push(sql);
        if (sql.includes('dbo.insdkc')) throw failure;
        return { rows: [] };
      },
    } as unknown as DatabaseExecutor),
  } as unknown as DatabaseService;

  await assert.rejects(
    new K020125CalculationRepository(db).calculate({ year: 2025, tk1: '1000', tk2: '', userName: 'authenticated' }),
    failure,
  );
  assert.equal(calls.some(sql => sql.includes('dbo.updateuserlog2')), false);
  assert.equal(calls.filter(sql => sql === 'CLOSE ALL').length, 1);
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
