import 'reflect-metadata';
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { HttpException, Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, NestFastifyApplication } from '@nestjs/platform-fastify';
import { AuthService } from '../src/auth/auth.service';
import { UserTokenGuard } from '../src/auth/user-token.guard';
import { K020101WriteController, K020101WriteGateway } from '../src/accounting/k020101/k020101-write.controller';
import { Pk1WriteInput, Pk1WriteRejected } from '../src/accounting/k020101/voucher-write-workflow';
import { DeletePk1Request, DeletePk1Result } from '../src/accounting/k020101/delete-pk1-voucher';
import { MenuPermissionAction, MenuPermissionService } from '../src/auth/menu-permission.service';

test('PK1 write HTTP validates input, uses authenticated actor and maps legacy results', async () => {
  const saves: Pk1WriteInput[] = []; const deletes: DeletePk1Request[] = [];
  let failure: string | undefined; let deleteResult: DeletePk1Result = 'deleted'; let deniedAction: MenuPermissionAction | undefined;
  const gateway = {
    save: async (input: Pk1WriteInput) => { saves.push(input); if (failure) throw new Pk1WriteRejected(failure); },
    remove: async (input: DeletePk1Request) => { deletes.push(input); return deleteResult; },
  };
  const auth = {
    authorizeUser: async (token: unknown) => token === 'test-token' ? undefined : { code: 'SYS002', message: 'Login required', data: null },
    authenticatedActor: async () => ({ user_id: 7, user_name: 'authenticated' }),
  };
  const permission = { require: async (actor: { user_id: number; user_name: string }, menuId: string, action: MenuPermissionAction) => {
    assert.deepEqual(actor, { user_id: 7, user_name: 'authenticated' });
    assert.equal(menuId, '02.01.01');
    if (action === deniedAction) throw new HttpException({ code: 'SYS030', message: 'There is not enough permission to access.', data: null }, 200);
  } };
  class FixtureModule {}
  Module({ controllers: [K020101WriteController], providers: [UserTokenGuard, { provide: K020101WriteGateway, useValue: gateway }, { provide: AuthService, useValue: auth }, { provide: MenuPermissionService, useValue: permission }] })(FixtureModule);
  const app = await NestFactory.create<NestFastifyApplication>(FixtureModule, new FastifyAdapter(), { logger: false });
  try {
    await app.init(); const server = app.getHttpAdapter().getInstance(); await server.ready();
    const request = (method: 'POST' | 'PUT' | 'DELETE', path: string, payload: Input, authenticated = true) =>
      server.inject({ method, url: '/k020101/' + path, payload, headers: authenticated ? { token: 'test-token' } : {} });
    assert.equal((await request('POST', 'add', {}, false)).json().code, 'SYS002');
    assert.equal((await request('POST', 'add', {})).json().code, 'VALIDATE001');
    assert.equal(saves.length, 0);
    const payload = { so_ct: '001', ma_nt: 'VND', status: '0', ma_qs: 'BOOK', user_id: 999, user_name: 'spoof', Detail: '[{"tk_i":"111","ps_no":"1.25"}]' };
    deniedAction = 'add'; assert.equal((await request('POST', 'add', payload)).json().code, 'SYS030'); assert.equal(saves.length, 0);
    deniedAction = 'edit'; assert.equal((await request('PUT', 'update', { stt_rec: 'REC' })).json().code, 'SYS030'); assert.equal(saves.length, 0);
    deniedAction = 'delete'; assert.equal((await request('DELETE', 'delete', { stt_rec: 'REC' })).json().code, 'SYS030'); assert.equal(deletes.length, 0);
    deniedAction = undefined;
    assert.deepEqual((await request('POST', 'add', payload)).json(), { code: 200, message: '', data: 'successful' });
    assert.equal(saves[0].userId, 7); assert.equal(saves[0].userName, 'authenticated'); assert.equal(saves[0].detail[0].ps_no, '1.25');
    assert.equal((await request('PUT', 'update', { stt_rec: 'REC', dien_giai: 'edited' })).json().code, 200);
    assert.equal(saves[1].voucherId, 'REC'); assert.equal(saves[1].master.so_ct, undefined);
    failure = 'Input invoice already exists';
    assert.equal((await request('POST', 'add', payload)).json().code, 'ACTION007');
    assert.equal((await request('PUT', 'update', { stt_rec: 'REC' })).json().code, 'ACTION008');
    failure = undefined;
    assert.equal((await request('DELETE', 'delete', { stt_rec: 'REC', user_name: 'spoof', ngay_ct: '2024-01-01' })).json().data, 'successful');
    assert.deepEqual(deletes[0], { sttRec: 'REC', userName: 'authenticated', voucherDate: '2024-01-01' });
    deleteResult = 'closed'; assert.equal((await request('DELETE', 'delete', { stt_rec: 'REC' })).json().code, 'VALIDATE005');
    deleteResult = 'busy'; assert.equal((await request('DELETE', 'delete', { stt_rec: 'REC' })).json().code, 'VALIDATE006');
    assert.equal((await request('DELETE', 'delete', { stt_rec: 'REC', ngay_ct: '2024-02-31' })).json().code, 'VALIDATE002');
  } finally { await app.close(); }
});
type Input = Record<string, unknown>;
