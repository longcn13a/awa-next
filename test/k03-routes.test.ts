import 'reflect-metadata';
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, NestFastifyApplication } from '@nestjs/platform-fastify';
import { AppModule } from '../src/app.module';

test('K030120, K030124, K030416, K030419, and K030625 routes are registered and require login', async () => {
  const app = await NestFactory.create<NestFastifyApplication>(AppModule, new FastifyAdapter(), { logger: false });
  try {
    await app.init();
    const server = app.getHttpAdapter().getInstance();
    await server.ready();
    const routes: Array<{ method: 'GET' | 'PUT' | 'POST' | 'DELETE'; url: string }> = [
      { method: 'POST', url: '/k030120/add' },
      { method: 'GET', url: '/k030120/get' },
      { method: 'PUT', url: '/k030120/search' },
      { method: 'PUT', url: '/k030120/update' },
      { method: 'DELETE', url: '/k030120/delete' },
      { method: 'PUT', url: '/k030124/update' },
      { method: 'POST', url: '/k030416/add' },
      { method: 'GET', url: '/k030416/get' },
      { method: 'PUT', url: '/k030416/search' },
      { method: 'PUT', url: '/k030416/update' },
      { method: 'DELETE', url: '/k030416/delete' },
      { method: 'PUT', url: '/k030416/replace' },
      { method: 'POST', url: '/k030419/add' },
      { method: 'GET', url: '/k030419/get' },
      { method: 'PUT', url: '/k030419/search' },
      { method: 'PUT', url: '/k030419/update' },
      { method: 'DELETE', url: '/k030419/delete' },
      { method: 'POST', url: '/k030625/add' },
      { method: 'GET', url: '/k030625/get' },
      { method: 'PUT', url: '/k030625/search' },
      { method: 'PUT', url: '/k030625/update' },
      { method: 'DELETE', url: '/k030625/delete' },
    ];
    for (const route of routes) {
      const response = await server.inject(route);
      assert.equal(response.json().code, 'SYS002', `${route.method} ${route.url} must require a token`);
    }
  } finally {
    await app.close();
  }
});
