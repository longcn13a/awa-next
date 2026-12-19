import 'reflect-metadata';
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, NestFastifyApplication } from '@nestjs/platform-fastify';
import { AuthService } from '../src/auth/auth.service';
import { UserTokenGuard } from '../src/auth/user-token.guard';
import { CatalogSearch } from '../src/catalog/shared/search-options';
import { K030625Controller } from '../src/accounting/k030625/k030625.controller';
import { K030625Repository } from '../src/accounting/k030625/k030625.repository';

test('K030625 routes require login, validate input, and preserve CRUD contracts', async () => {
  const getCalls: number[] = [];
  const searchCalls: CatalogSearch[] = [];
  const createCalls: Record<string, unknown>[] = [];
  const updateCalls: { id: number; input: Record<string, unknown> }[] = [];
  const deleteCalls: number[] = [];
  let createResult: 'duplicate' | 'success' = 'success';
  let updateResult: 'duplicate' | 'missing' | 'success' = 'success';
  let deleteResult: 'missing' | 'success' = 'success';
  const repository = {
    get: async (id: number) => {
      getCalls.push(id);
      return id === 1 ? { stt_rec: 1, ma_nt: 'USD', nam: 2000, ky: 1, ty_gia: '1' } : undefined;
    },
    search: async (input: CatalogSearch) => {
      searchCalls.push(input);
      return { rows: [], total: 0 };
    },
    create: async (input: Record<string, unknown>) => {
      createCalls.push(input);
      return createResult;
    },
    update: async (id: number, input: Record<string, unknown>) => {
      updateCalls.push({ id, input });
      return updateResult;
    },
    delete: async (id: number) => {
      deleteCalls.push(id);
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
    controllers: [K030625Controller],
    providers: [
      UserTokenGuard,
      { provide: K030625Repository, useValue: repository },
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
    const call = (method: 'PUT' | 'POST' | 'DELETE', url: string, payload: Record<string, unknown>, authenticated = true) =>
      server.inject({ method, url, payload, headers: authenticated ? { token: 'test-token' } : {} });

    assert.equal((await get('/k030625/get?stt_rec=1', false)).json().code, 'SYS002');
    assert.equal((await get('/k030625/get')).json().code, 'VALIDATE001');
    assert.equal((await get('/k030625/get?stt_rec=abc')).json().code, 'VALIDATE002');
    assert.equal((await get('/k030625/get?stt_rec=0')).json().code, 'VALIDATE002');
    assert.equal((await get('/k030625/get?stt_rec=2147483648')).json().code, 'VALIDATE002');
    assert.equal((await get('/k030625/get?stt_rec=999')).json().code, 'VALIDATE004');
    assert.deepEqual((await get('/k030625/get?stt_rec=1')).json(), {
      code: 200, message: '', data: { stt_rec: 1, ma_nt: 'USD', nam: 2000, ky: 1, ty_gia: '1' },
    });

    assert.equal((await call('PUT', '/k030625/search', { search: '2000' }, false)).json().code, 'SYS002');
    assert.deepEqual((await call('PUT', '/k030625/search', { search: '2000' })).json(), {
      code: 200, message: '', data: { rows: [], total: 0 },
    });
    assert.deepEqual(searchCalls, [{ search: '2000' }]);

    assert.equal((await call('POST', '/k030625/add', {}, false)).json().code, 'SYS002');
    const missingFields = await call('POST', '/k030625/add', {});
    assert.equal(missingFields.statusCode, 400);
    assert.equal(missingFields.json().code, 'VALIDATE001');
    assert.equal((await call('POST', '/k030625/add', { ma_nt: 'USD', ky: 1 })).json().code, 'VALIDATE001');
    assert.equal((await call('POST', '/k030625/add', { ma_nt: 'USD', nam: 2026 })).json().code, 'VALIDATE001');
    assert.equal((await call('POST', '/k030625/add', { ma_nt: 'USD', nam: 2026, ky: 13 })).json().code, 'VALIDATE002');
    assert.deepEqual((await call('POST', '/k030625/add', { ma_nt: 'USD', nam: 2000, ky: 1 })).json(), {
      code: 200, message: '', data: 'successful',
    });
    assert.deepEqual(createCalls[0], { ma_nt: 'USD', nam: 2000, ky: 1, ty_gia: '1' });
    createResult = 'duplicate';
    const duplicateAdd = await call('POST', '/k030625/add', { ma_nt: 'USD', nam: 2000, ky: 1 });
    assert.equal(duplicateAdd.statusCode, 400);
    assert.equal(duplicateAdd.json().code, 'VALIDATE003');
    createResult = 'success';

    assert.equal((await call('PUT', '/k030625/update', { stt_rec: 'abc' })).json().code, 'VALIDATE002');
    assert.equal((await call('PUT', '/k030625/update', { stt_rec: 1, ky: 13 })).json().code, 'VALIDATE002');
    assert.deepEqual((await call('PUT', '/k030625/update', { stt_rec: 1, ma_nt: 'EUR', nam: 2026, ky: 6, ty_gia: '25.5' })).json(), {
      code: 200, message: '', data: 'successful',
    });
    assert.deepEqual(updateCalls[0], {
      id: 1,
      input: { ma_nt: 'EUR', nam: 2026, ky: 6, ty_gia: '25.5' },
    });
    updateResult = 'duplicate';
    const duplicateUpdate = await call('PUT', '/k030625/update', { stt_rec: 1, ma_nt: 'USD', nam: 2026, ky: 1 });
    assert.equal(duplicateUpdate.statusCode, 400);
    assert.equal(duplicateUpdate.json().code, 'ACTION009');
    updateResult = 'missing';
    assert.equal((await call('PUT', '/k030625/update', { stt_rec: 999 })).json().code, 'VALIDATE004');

    assert.equal((await call('DELETE', '/k030625/delete', {}, false)).json().code, 'SYS002');
    assert.equal((await call('DELETE', '/k030625/delete', {})).json().code, 'VALIDATE001');
    assert.deepEqual((await call('DELETE', '/k030625/delete', { stt_rec: 1 })).json(), {
      code: 200, message: '', data: 'successful',
    });
    assert.deepEqual(deleteCalls, [1]);
    deleteResult = 'missing';
    assert.equal((await call('DELETE', '/k030625/delete', { stt_rec: 999 })).json().code, 'ACTION003');
  } finally {
    await app.close();
  }
});
