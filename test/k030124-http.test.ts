import 'reflect-metadata';
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { Module, ServiceUnavailableException } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, NestFastifyApplication } from '@nestjs/platform-fastify';
import { AuthService } from '../src/auth/auth.service';
import { UserTokenGuard } from '../src/auth/user-token.guard';
import { K030124Controller } from '../src/accounting/k030124/k030124.controller';
import { K030124Repository } from '../src/accounting/k030124/k030124.repository';

test('K030124 update authenticates, validates input, and keeps the legacy response shape', async () => {
  const updates: Array<{
    input: { year2: number; tk: string; ma_dvcs: string };
    actor: { user_id: number; user_name: string };
  }> = [];
  let updateFailure: Error | undefined;
  const repository = {
    update: async (
      input: { year2: number; tk: string; ma_dvcs: string },
      actor: { user_id: number; user_name: string },
    ) => {
      updates.push({ input, actor });
      if (updateFailure) throw updateFailure;
    },
  };
  const auth = {
    authorizeUser: async (token: unknown) => token === 'test-token'
      ? undefined
      : { code: 'SYS002', message: 'Authentication token is required', data: null },
    authenticatedActor: async () => ({ user_id: 7, user_name: 'authenticated' }),
  };
  class FixtureModule {}
  Module({
    controllers: [K030124Controller],
    providers: [
      UserTokenGuard,
      { provide: K030124Repository, useValue: repository },
      { provide: AuthService, useValue: auth },
    ],
  })(FixtureModule);
  const app = await NestFactory.create<NestFastifyApplication>(FixtureModule, new FastifyAdapter(), { logger: false });
  try {
    await app.init();
    const server = app.getHttpAdapter().getInstance();
    await server.ready();
    const update = (payload: Record<string, unknown>, authenticated = true) => server.inject({
      method: 'PUT',
      url: '/k030124/update',
      payload,
      headers: authenticated ? { token: 'test-token' } : {},
    });

    assert.equal((await update({ year2: 2026, tk: '13', ma_dvcs: 'DV001' }, false)).json().code, 'SYS002');
    assert.equal((await update({ year2: 2026, tk: '13' })).json().field, 'ma_dvcs');
    assert.equal((await update({ year2: 'bad', tk: '13', ma_dvcs: 'DV001' })).json().code, 'VALIDATE002');
    assert.equal((await update({ year2: true, tk: '13', ma_dvcs: 'DV001' })).json().code, 'VALIDATE002');
    assert.equal((await update({ year2: 2026, tk: 13, ma_dvcs: 'DV001' })).json().code, 'VALIDATE002');
    assert.equal((await update({ year2: 2026, tk: '13', ma_dvcs: '' })).json().code, 'VALIDATE001');
    assert.equal(updates.length, 0);

    assert.deepEqual((await update({ year2: '2026.5', tk: '13', ma_dvcs: 'DV001', user_id: 999 })).json(), {
      code: 200, message: '', data: 'successful',
    });
    assert.deepEqual(updates[0], {
      input: { year2: 2027, tk: '13', ma_dvcs: 'DV001' },
      actor: { user_id: 7, user_name: 'authenticated' },
    });

    updateFailure = new ServiceUnavailableException('Database unavailable');
    const failed = await update({ year2: 2026, tk: '13', ma_dvcs: 'DV001' });
    assert.equal(failed.statusCode, 503);
  } finally {
    await app.close();
  }
});
