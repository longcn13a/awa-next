import 'reflect-metadata';
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, NestFastifyApplication } from '@nestjs/platform-fastify';
import { AuthService } from '../src/auth/auth.service';
import { UserTokenGuard } from '../src/auth/user-token.guard';
import { K030415Controller } from '../src/accounting/k030415/k030415.controller';
import { K030415Repository } from '../src/accounting/k030415/k030415.repository';
import { CatalogSearch, SearchOptions, catalogSearchOptions } from '../src/catalog/shared/search-options';

test('K030415 read routes require login, validate input, and keep search results empty-success', async () => {
  const getCalls: string[] = [];
  const searchCalls: CatalogSearch[] = [];
  const parsedSearchOptions: SearchOptions[] = [];
  const createCalls: { code: string; input: Record<string, unknown>; actor: { user_id: number; user_name: string } }[] = [];
  const updateCalls: { oldCode: string; newCode: string; input: Record<string, unknown>; actor: { user_id: number; user_name: string } }[] = [];
  const deleteCalls: { code: string; actor: { user_id: number; user_name: string } }[] = [];
  let createResult: 'exists' | 'success' = 'success';
  let updateResult: 'missing' | 'exists' | 'success' = 'success';
  let deleteResult: 'used' | 'missing' | 'success' = 'success';
  const repository = {
    get: async (code: string) => {
      getCalls.push(code);
      return code === '001' ? { tk: '001', ten_nh: 'Test bank' } : undefined;
    },
    search: async (input: CatalogSearch) => {
      parsedSearchOptions.push(catalogSearchOptions(input, new Set(['tk', 'ten_nh']), 'tk ASC, ten_nh ASC'));
      searchCalls.push(input);
      return { rows: [], total: 0 };
    },
    create: async (code: string, input: Record<string, unknown>, actor: { user_id: number; user_name: string }) => {
      createCalls.push({ code, input, actor });
      return createResult;
    },
    update: async (
      oldCode: string, newCode: string, input: Record<string, unknown>,
      actor: { user_id: number; user_name: string },
    ) => {
      updateCalls.push({ oldCode, newCode, input, actor });
      return updateResult;
    },
    delete: async (code: string, actor: { user_id: number; user_name: string }) => {
      deleteCalls.push({ code, actor });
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
    controllers: [K030415Controller],
    providers: [
      UserTokenGuard,
      { provide: K030415Repository, useValue: repository },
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
      method: 'PUT', url: '/k030415/search', payload, headers: authenticated ? { token: 'test-token' } : {},
    });
    const add = (payload: Record<string, unknown>, authenticated = true) => server.inject({
      method: 'POST', url: '/k030415/add', payload, headers: authenticated ? { token: 'test-token' } : {},
    });
    const update = (payload: Record<string, unknown>, authenticated = true) => server.inject({
      method: 'PUT', url: '/k030415/update', payload, headers: authenticated ? { token: 'test-token' } : {},
    });
    const remove = (payload: Record<string, unknown>, authenticated = true) => server.inject({
      method: 'DELETE', url: '/k030415/delete', payload, headers: authenticated ? { token: 'test-token' } : {},
    });

    assert.equal((await get('/k030415/get?tk=001', false)).json().code, 'SYS002');
    assert.equal((await get('/k030415/get')).json().code, 'VALIDATE001');
    assert.equal((await get('/k030415/get?tk=' + 'x'.repeat(17))).json().code, 'VALIDATE002');
    assert.equal(getCalls.length, 0);
    assert.equal((await get('/k030415/get?tk=missing')).json().code, 'VALIDATE004');
    assert.deepEqual((await get('/k030415/get?tk=001')).json(), {
      code: 200, message: '', data: { tk: '001', ten_nh: 'Test bank' },
    });

    assert.equal((await search({ search: 'bank', limit: 1001 })).json().code, 'VALIDATE002');
    assert.equal((await search({ skip: 1000001 })).json().code, 'VALIDATE002');
    assert.equal((await search({ search: 'x'.repeat(257) })).json().code, 'VALIDATE002');
    assert.equal((await search({ select: 'tk; DROP TABLE dmtknh' })).json().code, 'VALIDATE002');
    assert.equal((await search({ sort: 'tk; DROP TABLE dmtknh' })).json().code, 'VALIDATE002');
    assert.equal((await search({ search: 'bank' }, false)).json().code, 'SYS002');
    assert.deepEqual((await search({ search: 'bank', limit: 10 })).json(), {
      code: 200, message: '', data: { rows: [], total: 0 },
    });
    await search({});
    await search({ search: '%' });
    assert.deepEqual(searchCalls, [{ search: 'bank', limit: 10 }, {}, { search: '%' }]);
    assert.deepEqual(parsedSearchOptions[1], {
      selected: '*', ordering: 'tk ASC, ten_nh ASC', limit: 10, offset: 0, pattern: undefined,
    });
    assert.equal(parsedSearchOptions[2].pattern, '%\\%%');

    const addInput = { tk: '002', tk_nh: 'BNK', ten_nh: 'Bank', user_name: 'spoof', user_id: 999 };
    assert.equal((await add(addInput, false)).json().code, 'SYS002');
    assert.equal((await add({ tk: '002', ten_nh: 'Bank' })).json().code, 'VALIDATE001');
    assert.equal((await add({ ...addInput, tk: 'x'.repeat(17) })).json().code, 'VALIDATE002');
    assert.equal((await add({ ...addInput, tk_nh: 'x'.repeat(25) })).json().code, 'VALIDATE002');
    assert.deepEqual((await add(addInput)).json(), { code: 200, message: '', data: 'successful' });
    assert.deepEqual(createCalls[0], {
      code: '002', input: addInput, actor: { user_id: 7, user_name: 'authenticated' },
    });
    createResult = 'exists';
    assert.equal((await add({ ...addInput, tk: '003' })).json().code, 'VALIDATE003');

    const updateInput = { old_tk: '002', new_tk: '004', ten_nh: 'Updated', user_name: 'spoof' };
    assert.equal((await update({ new_tk: '004' })).json().code, 'VALIDATE001');
    assert.equal((await update({ ...updateInput, new_tk: 'x'.repeat(17) })).json().code, 'VALIDATE002');
    assert.equal((await update({ ...updateInput, ghi_chu: 'x'.repeat(4001) })).json().code, 'VALIDATE002');
    assert.deepEqual((await update(updateInput)).json(), { code: 200, message: '', data: 'successful' });
    assert.deepEqual(updateCalls[0], {
      oldCode: '002', newCode: '004', input: updateInput, actor: { user_id: 7, user_name: 'authenticated' },
    });
    updateResult = 'exists';
    assert.equal((await update({ ...updateInput, new_tk: '005' })).json().code, 'VALIDATE003');
    updateResult = 'missing';
    assert.equal((await update({ ...updateInput, old_tk: 'missing' })).json().code, 'VALIDATE003');

    assert.equal((await remove({ tk: '001' }, false)).json().code, 'SYS002');
    assert.equal((await remove({})).json().code, 'VALIDATE001');
    assert.equal((await remove({ tk: 'x'.repeat(17) })).json().code, 'VALIDATE002');
    assert.deepEqual((await remove({ tk: '001', user_name: 'spoof' })).json(), {
      code: 200, message: '', data: 'successful',
    });
    assert.deepEqual(deleteCalls[0], {
      code: '001', actor: { user_id: 7, user_name: 'authenticated' },
    });
    deleteResult = 'used';
    assert.equal((await remove({ tk: '001' })).json().code, 'ACTION003');
    deleteResult = 'missing';
    assert.equal((await remove({ tk: 'missing' })).json().code, 'ACTION003');
  } finally {
    await app.close();
  }
});
