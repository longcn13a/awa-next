import 'reflect-metadata';
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, NestFastifyApplication } from '@nestjs/platform-fastify';
import { AuthService } from '../src/auth/auth.service';
import { UserTokenGuard } from '../src/auth/user-token.guard';
import { InvalidCatalogSearch } from '../src/catalog/shared/search-options';
import { K030416Controller } from '../src/accounting/k030416/k030416.controller';
import { K030416Repository } from '../src/accounting/k030416/k030416.repository';

test('K030416 HTTP routes validate requests and preserve the response contract', async () => {
  const getCalls: string[] = [];
  const searches: Record<string, unknown>[] = [];
  const creates: { code: string; input: Record<string, unknown>; actor: { user_id: number; user_name: string } }[] = [];
  const updates: { code: string; input: Record<string, unknown> }[] = [];
  const deletes: string[] = [];
  const replacements: { oldCode: string; newCode: string }[] = [];
  let replacementResult: 'success' | 'same' = 'success';
  const repository = {
    get: async (code: string) => {
      getCalls.push(code);
      return code === 'KU-001' ? { ma_ku: 'KU-001', ten_ku: 'Vay' } : undefined;
    },
    search: async (input: Record<string, unknown>) => {
      if (typeof input.sort === 'string' && input.sort.includes(';')) throw new InvalidCatalogSearch();
      searches.push(input);
      return { rows: [], total: 0 };
    },
    create: async (code: string, input: Record<string, unknown>, actor: { user_id: number; user_name: string }) => {
      creates.push({ code, input, actor });
      return 'success';
    },
    update: async (code: string, input: Record<string, unknown>) => {
      updates.push({ code, input });
      return code === 'missing' ? 'missing' : 'success';
    },
    delete: async (code: string) => {
      deletes.push(code);
      return 'success';
    },
    replace: async (oldCode: string, newCode: string) => {
      replacements.push({ oldCode, newCode });
      return replacementResult;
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
    controllers: [K030416Controller],
    providers: [
      UserTokenGuard,
      { provide: K030416Repository, useValue: repository },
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
      method: 'PUT', url: '/k030416/search', payload, headers: authenticated ? { token: 'test-token' } : {},
    });
    const add = (payload: Record<string, unknown>, authenticated = true) => server.inject({
      method: 'POST', url: '/k030416/add', payload, headers: authenticated ? { token: 'test-token' } : {},
    });
    const update = (payload: Record<string, unknown>, authenticated = true) => server.inject({
      method: 'PUT', url: '/k030416/update', payload, headers: authenticated ? { token: 'test-token' } : {},
    });
    const remove = (payload: Record<string, unknown>, authenticated = true) => server.inject({
      method: 'DELETE', url: '/k030416/delete', payload, headers: authenticated ? { token: 'test-token' } : {},
    });
    const replace = (payload: Record<string, unknown>, authenticated = true) => server.inject({
      method: 'PUT', url: '/k030416/replace', payload, headers: authenticated ? { token: 'test-token' } : {},
    });

    assert.equal((await get('/k030416/get?ma_ku=KU-001', false)).json().code, 'SYS002');
    assert.equal((await get('/k030416/get')).json().code, 'VALIDATE001');
    assert.equal((await get('/k030416/get?ma_ku=KU-001')).json().data.ma_ku, 'KU-001');
    assert.equal((await get('/k030416/get?ma_ku=missing')).json().code, 'VALIDATE004');
    assert.equal(getCalls.length, 2);

    assert.equal((await search({ search: '%' })).json().data.total, 0);
    assert.equal((await search({ sort: 'ma_ku;DROP TABLE dmku' })).json().code, 'VALIDATE002');
    assert.equal((await search({}, false)).json().code, 'SYS002');
    assert.deepEqual(searches, [{ search: '%' }]);

    assert.equal((await add({ ma_ku: 'KU-001', ma_tra_cuu: 'REF' })).json().code, 'VALIDATE001');
    assert.equal((await add({ ma_ku: 'KU-001', ngay_ku: '2026-01-01' })).json().code, 'VALIDATE001');
    assert.equal((await add({ ma_ku: 'KU-001', ma_tra_cuu: 'REF', ngay_ku: 'invalid' })).json().code, 'VALIDATE002');
    assert.equal((await add({ ma_ku: 'KU-001', ma_tra_cuu: 'REF', ngay_ku: '2026-01-01', status1: '2' })).json().code, 'VALIDATE002');
    const addInput = {
      ma_ku: 'KU-002', ma_tra_cuu: 'REF-2', ngay_ku: '2026-01-02',
      ngay_ku1: '', tien_nt0: '', tinh_tra: '', user_name: 'spoof',
    };
    assert.equal((await add(addInput, false)).json().code, 'SYS002');
    assert.deepEqual((await add(addInput)).json(), { code: 200, message: '', data: 'successful' });
    assert.deepEqual(creates[0], {
      code: 'KU-002', input: addInput, actor: { user_id: 7, user_name: 'authenticated' },
    });

    assert.equal((await update({ ten_ku: 'missing' })).json().code, 'VALIDATE001');
    assert.equal((await update({ ma_ku: 'KU-001', ngay_ku1: 'not-a-date' })).json().code, 'VALIDATE002');
    assert.equal((await update({ ma_ku: 'KU-001', ngay_ku1: '' })).json().code, 'VALIDATE002');
    assert.equal((await update({ ma_ku: 'KU-001', tien_nt0: '' })).json().code, 'VALIDATE002');
    assert.equal((await update({ ma_ku: 'KU-001', tinh_tra: '' })).json().code, 'VALIDATE002');
    assert.equal((await update({ ma_ku: 'missing' })).json().code, 'VALIDATE003');
    assert.deepEqual((await update({ ma_ku: 'KU-001', ten_ku: 'Updated' })).json(), {
      code: 200, message: '', data: 'successful',
    });
    assert.deepEqual(updates[1], { code: 'KU-001', input: { ma_ku: 'KU-001', ten_ku: 'Updated' } });

    assert.equal((await remove({}, false)).json().code, 'SYS002');
    assert.equal((await remove({})).json().code, 'VALIDATE001');
    assert.equal((await remove({ ma_ku: 'x'.repeat(17) })).json().code, 'VALIDATE002');
    assert.equal((await remove({ ma_ku: 'KU-001' })).json().data, 'successful');
    assert.deepEqual(deletes, ['KU-001']);

    assert.equal((await replace({ old_ma_ku: 'KU-001' })).json().code, 'VALIDATE001');
    assert.equal((await replace({ old_ma_ku: 'KU-001', new_ma_ku: 'x'.repeat(17) })).json().code, 'VALIDATE002');
    replacementResult = 'same';
    assert.equal((await replace({ old_ma_ku: 'KU-001', new_ma_ku: 'ku-001' })).json().code, 'VALIDATE002');
    replacementResult = 'success';
    assert.deepEqual((await replace({ old_ma_ku: 'KU-001', new_ma_ku: 'KU-002' })).json(), {
      code: 200, message: '', data: 'successful',
    });
    assert.deepEqual(replacements, [
      { oldCode: 'KU-001', newCode: 'ku-001' },
      { oldCode: 'KU-001', newCode: 'KU-002' },
    ]);
  } finally {
    await app.close();
  }
});
