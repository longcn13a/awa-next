import 'reflect-metadata';
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, NestFastifyApplication } from '@nestjs/platform-fastify';
import { AppModule } from '../src/app.module';
import { DatabaseService } from '../src/database/database.service';
import { ServiceUnavailableException } from '@nestjs/common';

test('GET /health/live reports that the process is alive', async () => {
  const app = await NestFactory.create<NestFastifyApplication>(AppModule, new FastifyAdapter(), { logger: false });
  try {
    await app.init();
    await app.getHttpAdapter().getInstance().ready();
    const response = await app.getHttpAdapter().getInstance().inject({ method: 'GET', url: '/health/live' });
    assert.equal(response.statusCode, 200);
    assert.deepEqual(response.json(), { status: 'ok' });
  } finally {
    await app.close();
  }
});

test('readiness reports database failure without affecting liveness', async () => {
  const app = await NestFactory.create<NestFastifyApplication>(AppModule, new FastifyAdapter(), { logger: false });
  const database = app.get(DatabaseService);
  let available = true;
  database.query = (async (sql: string, values: unknown[]) => {
    assert.equal(sql, 'SELECT 1');
    assert.deepEqual(values, []);
    if (!available) throw new ServiceUnavailableException('Database unavailable');
    return { rows: [{ '?column?': 1 }] };
  }) as DatabaseService['query'];
  try {
    await app.init();
    const server = app.getHttpAdapter().getInstance();
    await server.ready();
    assert.deepEqual((await server.inject({ method: 'GET', url: '/health/ready' })).json(), { status: 'ok' });
    available = false;
    assert.equal((await server.inject({ method: 'GET', url: '/health/ready' })).statusCode, 503);
    assert.equal((await server.inject({ method: 'GET', url: '/health/live' })).statusCode, 200);
  } finally { await app.close(); }
});
