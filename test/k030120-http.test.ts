import 'reflect-metadata';
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, NestFastifyApplication } from '@nestjs/platform-fastify';
import { AuthService } from '../src/auth/auth.service';
import { UserTokenGuard } from '../src/auth/user-token.guard';
import { K030120Controller } from '../src/accounting/k030120/k030120.controller';
import { K030120Repository } from '../src/accounting/k030120/k030120.repository';

test('K030120 HTTP routes authenticate, validate, and return legacy-shaped responses', async () => {
  const getCalls: number[] = [];
  const searchCalls: Record<string, unknown>[] = [];
  const addCalls: { input: Record<string, unknown>; actor: { user_id: number; user_name: string } }[] = [];
  const updateCalls: { id: number; input: Record<string, unknown>; actor: { user_id: number; user_name: string } }[] = [];
  const deleteCalls: { id: number; actor: { user_id: number; user_name: string } }[] = [];
  let addResult = 'success';
  let updateResult = 'success';
  let deleteResult = 'success';
  const repository = {
    get: async (id: number) => {
      getCalls.push(id);
      return id === 1 ? { stt_rec: 1, tk: '100' } : undefined;
    },
    search: async (input: Record<string, unknown>) => {
      searchCalls.push(input);
      return { rows: [], total: 0 };
    },
    add: async (input: Record<string, unknown>, actor: { user_id: number; user_name: string }) => {
      addCalls.push({ input, actor });
      return addResult;
    },
    update: async (id: number, input: Record<string, unknown>, actor: { user_id: number; user_name: string }) => {
      updateCalls.push({ id, input, actor });
      return updateResult;
    },
    delete: async (id: number, actor: { user_id: number; user_name: string }) => {
      deleteCalls.push({ id, actor });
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
    controllers: [K030120Controller],
    providers: [
      UserTokenGuard,
      { provide: K030120Repository, useValue: repository },
      { provide: AuthService, useValue: auth },
    ],
  })(FixtureModule);
  const app = await NestFactory.create<NestFastifyApplication>(FixtureModule, new FastifyAdapter(), { logger: false });
  try {
    await app.init();
    const server = app.getHttpAdapter().getInstance();
    await server.ready();
    const headers = { token: 'test-token' };
    const get = (url: string, authenticated = true) => server.inject({
      method: 'GET', url, headers: authenticated ? headers : {},
    });
    const search = (payload: Record<string, unknown>, authenticated = true) => server.inject({
      method: 'PUT', url: '/k030120/search', payload, headers: authenticated ? headers : {},
    });
    const add = (payload: Record<string, unknown>, authenticated = true) => server.inject({
      method: 'POST', url: '/k030120/add', payload, headers: authenticated ? headers : {},
    });
    const update = (payload: Record<string, unknown>, authenticated = true) => server.inject({
      method: 'PUT', url: '/k030120/update', payload, headers: authenticated ? headers : {},
    });
    const remove = (payload: Record<string, unknown>, authenticated = true) => server.inject({
      method: 'DELETE', url: '/k030120/delete', payload, headers: authenticated ? headers : {},
    });

    assert.equal((await get('/k030120/get?stt_rec=1', false)).json().code, 'SYS002');
    assert.equal((await get('/k030120/get')).json().code, 'VALIDATE001');
    assert.equal((await get('/k030120/get?stt_rec=bad')).json().code, 'VALIDATE002');
    assert.equal(getCalls.length, 0);
    assert.equal((await get('/k030120/get?stt_rec=0')).json().code, 'VALIDATE004');
    assert.deepEqual(getCalls, [0]);
    assert.equal((await get('/k030120/get?stt_rec=99')).json().code, 'VALIDATE004');
    assert.deepEqual((await get('/k030120/get?stt_rec=1')).json(), {
      code: 200, message: '', data: { stt_rec: 1, tk: '100' },
    });

    assert.equal((await search({ ma_dvcs: 1 })).json().code, 'VALIDATE002');
    assert.equal((await search({ nam: '20260' })).json().code, 'VALIDATE002');
    assert.equal((await search({}, false)).json().code, 'SYS002');
    assert.deepEqual((await search({ search: '%', ma_dvcs: 'DV', nam: 2026 })).json(), {
      code: 200, message: '', data: { rows: [], total: 0 },
    });
    assert.deepEqual(searchCalls, [{ search: '%', ma_dvcs: 'DV', nam: 2026 }]);

    const addInput = { tk: 'TK', ma_ku: 'KU', ma_dvcs: 'DV', du_co00: '12.50', user_id: 999, user_name: 'spoof' };
    assert.equal((await add(addInput, false)).json().code, 'SYS002');
    assert.equal((await add({ ...addInput, du_co00: 'twelve' })).json().code, 'VALIDATE002');
    assert.equal((await add(addInput)).statusCode, 200);
    assert.deepEqual(addCalls[0], {
      input: { ...addInput, du_co00: 12.5 }, actor: { user_id: 7, user_name: 'authenticated' },
    });
    addResult = 'duplicate';
    assert.equal((await add({ tk: 'TK' })).json().code, 'VALIDATE003');
    addResult = 'period-missing';
    assert.equal((await add({})).json().field, 'ngay_ky1');

    assert.equal((await update({ du_co00: 1 })).json().code, 'VALIDATE001');
    assert.equal((await update({ stt_rec: 'bad' })).json().code, 'VALIDATE002');
    const updateInput = { stt_rec: '1', du_co_nt00: null, user_name: 'spoof' };
    assert.deepEqual((await update(updateInput)).json(), { code: 200, message: '', data: 'successful' });
    assert.deepEqual(updateCalls[0], {
      id: 1, input: updateInput, actor: { user_id: 7, user_name: 'authenticated' },
    });
    updateResult = 'duplicate';
    assert.equal((await update({ stt_rec: 1 })).json().code, 'ACTION009');
    updateResult = 'missing';
    assert.equal((await update({ stt_rec: 2 })).json().code, 'ACTION002');

    assert.equal((await remove({}, false)).json().code, 'SYS002');
    assert.equal((await remove({})).json().code, 'VALIDATE001');
    assert.deepEqual((await remove({ stt_rec: 1, user_name: 'spoof' })).json(), {
      code: 200, message: '', data: 'successful',
    });
    assert.deepEqual(deleteCalls[0], { id: 1, actor: { user_id: 7, user_name: 'authenticated' } });
    deleteResult = 'missing';
    assert.equal((await remove({ stt_rec: 99 })).json().code, 'VALIDATE003');
    deleteResult = 'failed';
    assert.equal((await remove({ stt_rec: 1 })).json().code, 'ACTION003');
  } finally {
    await app.close();
  }
});
