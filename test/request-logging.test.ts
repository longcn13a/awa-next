import 'reflect-metadata';
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, NestFastifyApplication } from '@nestjs/platform-fastify';
import { AppModule } from '../src/app.module';
import { registerRequestLogging } from '../src/request-logging';

test('logs method, route and status without query or secret headers', async () => {
  const app = await NestFactory.create<NestFastifyApplication>(AppModule, new FastifyAdapter(), { logger: false });
  const lines: string[] = [];
  registerRequestLogging(app, { log: (message: unknown) => { lines.push(String(message)); } });
  try {
    await app.init();
    const server = app.getHttpAdapter().getInstance();
    await server.ready();
    await server.inject({ method: 'GET', url: '/health/live?password=sensitive-query', headers: { token: 'sensitive-token' } });
    await server.inject({ method: 'GET', url: '/unknown/sensitive-path?token=sensitive-query' });
    assert.match(lines[0], /^GET \/health\/live 200 \d+\.\d ms$/);
    assert.match(lines[1], /^GET \[unmatched\] 404 \d+\.\d ms$/);
    assert.ok(lines.every(line => !line.includes('sensitive')));
  } finally { await app.close(); }
});
