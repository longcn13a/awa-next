import 'reflect-metadata';
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, NestFastifyApplication } from '@nestjs/platform-fastify';
import { AuthService } from '../src/auth/auth.service';
import { UserTokenGuard } from '../src/auth/user-token.guard';
import { K030419Controller } from '../src/accounting/k030419/k030419.controller';
import { K030419Repository } from '../src/accounting/k030419/k030419.repository';

test('K030419 HTTP routes enforce login, validation, and response contracts', async () => {
  const getCalls: string[] = [];
  const searches: Record<string, unknown>[] = [];
  const creates: { code: string; input: Record<string, unknown>; actor: { user_id: number; user_name: string } }[] = [];
  const updates: { oldCode: string; newCode: string; input: Record<string, unknown> }[] = [];
  const deletes: string[] = [];
  let deleteResult: 'missing' | 'success' | 'used' = 'success';
  const repository = {
    get: async (code: string) => {
      getCalls.push(code);
      return code === '100' ? { tk: '100', chktype: '1' } : undefined;
    },
    search: async (input: Record<string, unknown>) => {
      searches.push(input);
      return { rows: [], total: 0 };
    },
    create: async (code: string, input: Record<string, unknown>, actor: { user_id: number; user_name: string }) => {
      creates.push({ code, input, actor });
      return 'success';
    },
    update: async (oldCode: string, newCode: string, input: Record<string, unknown>) => {
      updates.push({ oldCode, newCode, input });
      return 'success';
    },
    delete: async (code: string) => {
      deletes.push(code);
      return deleteResult;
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
    controllers: [K030419Controller],
    providers: [
      UserTokenGuard,
      { provide: K030419Repository, useValue: repository },
      { provide: AuthService, useValue: auth },
    ],
  })(FixtureModule);
  const app = await NestFactory.create<NestFastifyApplication>(FixtureModule, new FastifyAdapter(), { logger: false });
  try {
    await app.init();
    const server = app.getHttpAdapter().getInstance();
    await server.ready();
    const get = (url: string, authenticated = true) => server.inject({
      method: 'GET', url, headers: authenticated ? { token: 'test-token' } : {},
    });
    const search = (payload: Record<string, unknown>, authenticated = true) => server.inject({
      method: 'PUT', url: '/k030419/search', payload, headers: authenticated ? { token: 'test-token' } : {},
    });
    const add = (payload: Record<string, unknown>, authenticated = true) => server.inject({
      method: 'POST', url: '/k030419/add', payload, headers: authenticated ? { token: 'test-token' } : {},
    });
    const update = (payload: Record<string, unknown>, authenticated = true) => server.inject({
      method: 'PUT', url: '/k030419/update', payload, headers: authenticated ? { token: 'test-token' } : {},
    });
    const remove = (payload: Record<string, unknown>, authenticated = true) => server.inject({
      method: 'DELETE', url: '/k030419/delete', payload, headers: authenticated ? { token: 'test-token' } : {},
    });

    assert.equal((await get('/k030419/get?tk=100', false)).json().code, 'SYS002');
    const missingCode = await get('/k030419/get');
    assert.equal(missingCode.statusCode, 400);
    assert.equal(missingCode.json().code, 'VALIDATE001');
    assert.equal((await get('/k030419/get?tk=100')).json().data.tk, '100');
    assert.equal((await get('/k030419/get?tk=missing')).json().code, 'VALIDATE004');
    assert.equal(getCalls.length, 2);

    assert.equal((await search({ search: '%' })).json().data.total, 0);
    assert.equal((await search({}, false)).json().code, 'SYS002');
    assert.deepEqual(searches, [{ search: '%' }]);

    const addInput = { tk: '101', chktype: '1', warning: 2, user_name: 'spoof' };
    const invalidType = await add({ tk: '101', chktype: '3' });
    assert.equal(invalidType.statusCode, 400);
    assert.equal(invalidType.json().code, 'VALIDATE002');
    assert.equal((await add({ tk: 'x'.repeat(17) })).json().code, 'VALIDATE002');
    assert.equal((await add(addInput, false)).json().code, 'SYS002');
    assert.deepEqual((await add(addInput)).json(), { code: 200, message: '', data: 'successful' });
    assert.deepEqual(creates[0], {
      code: '101', input: addInput, actor: { user_id: 7, user_name: 'authenticated' },
    });

    const updateInput = { old_tk: '100', new_tk: '102', tien_min: 0 };
    assert.equal((await update({ old_tk: '100' })).json().code, 'VALIDATE001');
    assert.equal((await update({ ...updateInput, warning: 4 })).json().code, 'VALIDATE002');
    assert.deepEqual((await update(updateInput)).json(), { code: 200, message: '', data: 'successful' });
    assert.deepEqual(updates[0], { oldCode: '100', newCode: '102', input: updateInput });

    assert.equal((await remove({}, false)).json().code, 'SYS002');
    assert.equal((await remove({})).json().code, 'VALIDATE001');
    assert.equal((await remove({ tk: 'x'.repeat(51) })).json().code, 'VALIDATE002');
    assert.deepEqual((await remove({ tk: 'x'.repeat(50) })).json(), {
      code: 200, message: '', data: 'successful',
    });
    assert.deepEqual(deletes, ['x'.repeat(50)]);
    deleteResult = 'used';
    assert.equal((await remove({ tk: '100' })).json().code, 'ACTION003');
    deleteResult = 'missing';
    assert.equal((await remove({ tk: 'missing' })).json().code, 'ACTION003');
  } finally {
    await app.close();
  }
});
