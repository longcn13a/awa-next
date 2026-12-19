import 'reflect-metadata';
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, NestFastifyApplication } from '@nestjs/platform-fastify';
import { AppModule } from '../src/app.module';

test('K02 routes are registered and guarded at the application entry point', async () => {
  const app = await NestFactory.create<NestFastifyApplication>(AppModule, new FastifyAdapter(), { logger: false });
  try {
    await app.init();
    const server = app.getHttpAdapter().getInstance();
    await server.ready();
    const voucher = 'POST:add GET:get PUT:update DELETE:delete PUT:master PUT:detail';
    const definition = 'POST:add GET:get PUT:update DELETE:delete PUT:search';
    const allocation = 'PUT:master PUT:detail PUT:check-allocation PUT:calculate-allocation PUT:delete-allocation';
    const routes: Record<string, string> = {
      k020101: voucher, k020110: 'GET:get PUT:grid PUT:check-allocation PUT:calculate-allocation PUT:delete-allocation',
      k020112: definition, k020120: 'PUT:update PUT:search GET:get', k020125: 'PUT:calculate',
      k020140: voucher + ' PUT:check-allocation PUT:calculate-allocation PUT:delete-allocation',
      k020420: 'POST:add GET:get PUT:grid PUT:update DELETE:delete', k020425: allocation,
      k021901: definition + ' PUT:replace', k021904: 'PUT:update PUT:search',
      k022101: 'POST:add GET:get PUT:update DELETE:delete PUT:grid',
      k022105: 'PUT:master PUT:detail PUT:check-allocation PUT:delete-allocation', k027000: definition,
    };
    for (const [module, entries] of Object.entries(routes)) {
      for (const endpoint of entries.split(' ')) {
        const [method, path] = endpoint.split(':') as ['GET' | 'PUT' | 'POST' | 'DELETE', string];
        const url = `/${module}/${path}`;
        const response = await server.inject({ method, url });
        assert.equal(response.json().code, 'SYS002', `${method} ${url} must require a token`);
      }
    }
  } finally {
    await app.close();
  }
});
