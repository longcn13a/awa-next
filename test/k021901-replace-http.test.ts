import 'reflect-metadata';
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { HttpException, Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, NestFastifyApplication } from '@nestjs/platform-fastify';
import { AuthService } from '../src/auth/auth.service';
import { K021901Controller } from '../src/accounting/k021901/k021901.controller';
import { K021901ReplaceInput, K021901Repository, K021901ReplaceResult } from '../src/accounting/k021901/k021901.repository';
import { MenuPermissionAction, MenuPermissionService } from '../src/auth/menu-permission.service';
import { UserTokenGuard } from '../src/auth/user-token.guard';

test('K021901 replace requires edit permission, validates the legacy request and maps outcomes', async () => {
  const calls: { input: K021901ReplaceInput; actor: { user_id: number; user_name: string } }[] = [];
  let denied = false;
  let result: K021901ReplaceResult = 'success';
  const repository = { replace: async (input: K021901ReplaceInput, actor: { user_id: number; user_name: string }) => {
    calls.push({ input, actor });
    return result;
  } };
  const auth = {
    authorizeUser: async (token: unknown) => token === 'test-token'
      ? undefined
      : { code: 'SYS002', message: 'Authentication token is required', data: null },
    authenticatedActor: async () => ({ user_id: 7, user_name: 'authenticated' }),
  };
  const permissions = {
    require: async (actor: { user_id: number; user_name: string }, menuId: string, action: MenuPermissionAction) => {
      assert.deepEqual(actor, { user_id: 7, user_name: 'authenticated' });
      assert.equal(menuId, '02.19.01');
      assert.equal(action, 'edit');
      if (denied) throw new HttpException({ code: 'SYS030', message: 'There is not enough permission to access.', data: null }, 200);
    },
  };
  class FixtureModule {}
  Module({
    controllers: [K021901Controller],
    providers: [
      UserTokenGuard,
      { provide: K021901Repository, useValue: repository },
      { provide: AuthService, useValue: auth },
      { provide: MenuPermissionService, useValue: permissions },
    ],
  })(FixtureModule);
  const app = await NestFactory.create<NestFastifyApplication>(FixtureModule, new FastifyAdapter(), { logger: false });
  try {
    await app.init();
    const server = app.getHttpAdapter().getInstance();
    await server.ready();
    const request = (payload: Record<string, unknown>, authenticated = true) => server.inject({
      method: 'PUT',
      url: '/k021901/replace',
      payload,
      headers: authenticated ? { token: 'test-token' } : {},
    });
    const valid = { old_tk0: '111', new_tk0: '222', tk_me: '1' };

    assert.equal((await request(valid, false)).json().code, 'SYS002');
    assert.equal((await request({ new_tk0: '222', tk_me: '1' })).json().code, 'VALIDATE001');
    assert.equal((await request({ ...valid, old_tk0: 'x'.repeat(17) })).json().code, 'VALIDATE002');
    assert.equal((await request({ ...valid, new_tk0: 'x'.repeat(17) })).json().code, 'VALIDATE002');
    assert.equal(calls.length, 0);

    denied = true;
    assert.equal((await request(valid)).json().code, 'SYS030');
    assert.equal(calls.length, 0);
    denied = false;
    assert.deepEqual((await request({ ...valid, user_name: 'spoof' })).json(), { code: 200, message: '', data: 'successful' });
    assert.deepEqual(calls[0], { input: valid, actor: { user_id: 7, user_name: 'authenticated' } });

    result = 'same-code';
    assert.equal((await request({ ...valid, old_tk0: '222' })).json().code, 'VALIDATE002');
    result = 'missing';
    assert.equal((await request(valid)).json().code, 'VALIDATE004');
    result = 'conflict';
    assert.equal((await request(valid)).json().code, 'ACTION009');
    result = 'confirmation-required';
    assert.equal((await request(valid)).json().code, 'ACTION010');
  } finally {
    await app.close();
  }
});
