import 'reflect-metadata';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, NestFastifyApplication } from '@nestjs/platform-fastify';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from '../src/app.module';

type RequestItem = { item?: RequestItem[]; request?: { method: string; url: { raw: string; query?: Array<{ disabled?: boolean }> }; header?: Array<{ key: string; value: string }>; body?: { raw: string } }; event?: Array<{ script: { exec: string[] } }> };

test('generated OpenAPI and Postman cover the current routes and login workflow', async () => {
  const app = await NestFactory.create<NestFastifyApplication>(AppModule, new FastifyAdapter(), { logger: false });
  try {
    await app.init();
    const actual = SwaggerModule.createDocument(app, new DocumentBuilder().setTitle('test').setVersion('1').build());
    const saved = JSON.parse(readFileSync('docs/api/openapi.json', 'utf8')) as typeof actual;
    const routes = (document: typeof actual) => Object.entries(document.paths).flatMap(([url, methods]) => Object.keys(methods || {}).map(method => method.toUpperCase() + ' ' + url)).sort();
    assert.deepEqual(routes(saved), routes(actual));
    const inventory = readFileSync('docs/DROPDOWN_INVENTORY.md', 'utf8');
    const dropdownRoutes = [...inventory.matchAll(/^\| GET (\/dropdown\/[^ ]+) \|/gm)].map(match => 'GET ' + match[1]);
    assert.equal(dropdownRoutes.length, 65);
    assert.ok(dropdownRoutes.every(route => routes(actual).includes(route)));
    const collection = JSON.parse(readFileSync('docs/api/awa-next.postman_collection.json', 'utf8')) as { item: RequestItem[]; variable: Array<{ key: string; value: string }> };
    const flatten = (items: RequestItem[]): RequestItem[] => items.flatMap(item => item.item ? flatten(item.item) : [item]);
    const items = flatten(collection.item);
    assert.equal(items.length, routes(actual).length);
    for (const route of routes(actual)) {
      const [method, url] = route.split(' ');
      assert.equal(items.filter(item => item.request?.method === method && item.request.url.raw.split('?')[0] === '{{baseUrl}}' + url).length, 1, route);
    }
    const login = items.find(item => item.request?.url.raw === '{{baseUrl}}/user/login');
    assert.ok(login?.request?.body);
    assert.deepEqual(JSON.parse(login.request.body.raw), { username: '{{username}}', password: '{{password}}', division: '{{division}}' });
    assert.ok(login.request.header?.some(header => header.key === 'token' && header.value === '{{token}}'));
    assert.ok(login.request.url.query?.every(query => query.disabled));
    assert.ok(login.event?.[0].script.exec.join('\n').includes("pm.collectionVariables.set('token'"));
    const logout = items.find(item => item.request?.url.raw === '{{baseUrl}}/auth/logout');
    assert.ok(logout?.request?.header?.some(header => header.key === 'token' && header.value === '{{token}}'));
    const rates = items.find(item => item.request?.url.raw === '{{baseUrl}}/system/get-rates');
    assert.ok(rates?.request);
    assert.ok(rates.request.header?.some(header => header.key === 'token' && header.value === '{{token}}'));
    assert.deepEqual(JSON.parse(rates.request.body?.raw || 'null'), { ma_nt: 'USD' });
    const currency = items.find(item => item.request?.url.raw === '{{baseUrl}}/k012050/currency-list');
    assert.ok(currency?.request);
    assert.ok(currency.request.header?.some(header => header.key === 'token' && header.value === '{{token}}'));
    assert.deepEqual(JSON.parse(currency.request.body?.raw || 'null'), { select: 'ma_nt,ten_nt', search: '', limit: 10, skip: 0, sort: 'ten_nt ASC' });
    const dropdown = items.find(item => item.request?.url.raw === '{{baseUrl}}/k010600/currency');
    assert.ok(dropdown?.request?.header?.some(header => header.key === 'token' && header.value === '{{token}}'));
    const units = items.find(item => item.request?.url.raw === '{{baseUrl}}/k012051/unit-list');
    assert.ok(units?.request);
    assert.ok(units.request.header?.some(header => header.key === 'token' && header.value === '{{token}}'));
    assert.deepEqual(JSON.parse(units.request.body?.raw || 'null'), { select: 'ma_dvcs,ten_dvcs', search: '', limit: 10, skip: 0, sort: 'ten_dvcs ASC' });
    assert.ok(collection.variable.filter(variable => variable.key !== 'baseUrl').every(variable => variable.value === ''));
  } finally {
    await app.close();
  }
});
