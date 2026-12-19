import 'reflect-metadata';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, NestFastifyApplication } from '@nestjs/platform-fastify';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from '../src/app.module';

type RequestItem = { name?: string; item?: RequestItem[]; request?: { method: string; url: { raw: string; query?: Array<{ key: string; disabled?: boolean }> }; header?: Array<{ key: string; value: string }>; body?: { raw: string } }; event?: Array<{ script: { exec: string[] } }> };

test('generated OpenAPI and Postman cover the current routes and login workflow', async () => {
  const app = await NestFactory.create<NestFastifyApplication>(AppModule, new FastifyAdapter(), { logger: false });
  try {
    await app.init();
    const actual = SwaggerModule.createDocument(app, new DocumentBuilder().setTitle('test').setVersion('1').build());
    const saved = JSON.parse(readFileSync('docs/api/openapi.json', 'utf8')) as typeof actual;
    const routes = (document: typeof actual) => Object.entries(document.paths).flatMap(([url, methods]) => Object.keys(methods || {}).map(method => method.toUpperCase() + ' ' + url)).sort();
    assert.deepEqual(routes(saved), routes(actual));
    const dropdownPaths = Object.keys(actual.paths).filter(path => path.startsWith('/dropdown/') || path === '/k010600/currency');
    for (const path of dropdownPaths) {
      const parameters = actual.paths[path]?.get?.parameters ?? [];
      const queryNames = parameters.flatMap(parameter =>
        'in' in parameter && parameter.in === 'query' ? [parameter.name] : []);
      for (const name of ['limit', 'offset', 'search']) assert.equal(queryNames.filter(queryName => queryName === name).length, 1, `${path} ${name}`);
    }
    const k01Routes: Record<string, string[]> = {
      k010115: ['GET financial-year', 'PUT financial-year'], k010117: ['GET openning-period', 'PUT openning-period'],
      k012050: ['PUT currency-list', 'GET currency', 'POST currency', 'PUT currency', 'DELETE currency'],
      k010600: ['GET currency', 'PUT exchange-rate-list', 'GET exchange-rate', 'POST exchange-rate', 'PUT exchange-rate', 'DELETE exchange-rate'],
      k012051: ['PUT unit-list', 'GET unit', 'POST unit', 'PUT unit', 'DELETE unit', 'PUT replace-unit'],
      k010101: ['PUT voucher-list', 'GET voucher', 'PUT voucher', 'GET optional-information', 'PUT optional-information', 'GET transaction-implicitly', 'GET handling-implicitly'],
      k012010: ['PUT voucher-book-list', 'GET voucher-book', 'POST voucher-book', 'PUT voucher-book', 'DELETE voucher-book', 'PUT replace-voucher-book', 'GET user-all', 'GET ma-cts-all'],
      k010125: ['PUT transaction-code-list', 'GET transaction-code', 'PUT transaction-code'],
      k010129: ['PUT inventory-costing-methods-list', 'GET inventory-costing-methods', 'PUT inventory-costing-methods'],
      k010133: ['PUT foreign-currency-revaluation-list', 'GET foreign-currency-revaluation', 'PUT foreign-currency-revaluation'],
      k010149: ['PUT system-parameters-list', 'GET system-parameters', 'PUT system-parameters'],
      k010301: ['PUT data-closing-list', 'PUT data-closing'], k010430: ['GET working-history'],
    };
    const expectedK01 = Object.entries(k01Routes).flatMap(([group, entries]) => entries.map(entry => { const [method, path] = entry.split(' '); return `${method} /${group}/${path}`; })).sort();
    assert.equal(expectedK01.length, 51);
    assert.deepEqual(routes(actual).filter(route => / \/k01\d{4}\//.test(route)), expectedK01);
    const inventory = readFileSync('docs/DROPDOWN_INVENTORY.md', 'utf8');
    const dropdownRoutes = [...inventory.matchAll(/^\| GET (\/dropdown\/[^ ]+) \|/gm)].map(match => 'GET ' + match[1]);
    assert.equal(dropdownRoutes.length, 65);
    assert.ok(dropdownRoutes.every(route => routes(actual).includes(route)));
    for (const path of ['/dropdown/materials', '/dropdown/get-dmcc']) assert.equal(saved.paths[path]?.get?.responses?.['403'], undefined, path);
    assert.equal(saved.paths['/dropdown/get-dmnv']?.get?.responses?.['403'], undefined);
    const collection = JSON.parse(readFileSync('docs/api/awa-next.postman_collection.json', 'utf8')) as { item: RequestItem[]; variable: Array<{ key: string; value: string }> };
    for (const folder of collection.item) {
      assert.ok(folder.name && folder.item && !folder.request, 'collection contains only named folders');
      assert.ok(folder.item.length > 0, folder.name);
      for (const entry of folder.item) {
        if (entry.item) {
          assert.ok(entry.name && !entry.request);
          assert.match(entry.name, /^K\d{6}$/);
          assert.equal(entry.name.slice(0, 3), folder.name);
          assert.ok(entry.item.length > 0);
          for (const request of entry.item) {
            assert.ok(request.request && !request.item);
            assert.equal(request.request.url.raw.slice('{{baseUrl}}/'.length).split(/[/?]/)[0].toUpperCase(), entry.name);
          }
        } else {
          assert.ok(entry.request);
          assert.equal(entry.request.url.raw.slice('{{baseUrl}}/'.length).split(/[/?]/)[0], folder.name);
        }
      }
    }
    for (const name of ['dropdown', 'system', 'K01']) assert.ok(collection.item.some(folder => folder.name === name), name);
    const k01 = collection.item.find(folder => folder.name === 'K01');
    for (const name of ['K012050', 'K012051', 'K010600']) assert.ok(k01?.item?.some(folder => folder.name === name), name);
    const flatten = (items: RequestItem[]): RequestItem[] => items.flatMap(item => item.item ? flatten(item.item) : [item]);
    const items = flatten(collection.item);
    assert.equal(items.length, routes(actual).length);
    for (const route of routes(actual)) {
      const [method, url] = route.split(' ');
      assert.equal(items.filter(item => item.request?.method === method && item.request.url.raw.split('?')[0] === '{{baseUrl}}' + url).length, 1, route);
    }
    const replaceOperation = saved.paths['/k021901/replace']?.put;
    assert.ok(replaceOperation);
    assert.match(replaceOperation.description || '', /edit menu 02\.19\.01/);
    for (const code of ['SYS002', 'SYS030', 'VALIDATE001', 'VALIDATE002', 'VALIDATE004', 'ACTION009', 'ACTION010']) {
      assert.ok(replaceOperation.description?.includes(code), code);
    }
    assert.ok(replaceOperation.responses['200']);
    assert.ok(replaceOperation.responses['503']);
    const replaceRequestBody = replaceOperation.requestBody;
    assert.ok(replaceRequestBody && !('$ref' in replaceRequestBody));
    const replaceSchema = replaceRequestBody.content['application/json']?.schema as {
      required?: string[];
      properties?: Record<string, { maxLength?: number }>;
    };
    assert.deepEqual(replaceSchema.required, ['old_tk0', 'new_tk0', 'tk_me']);
    assert.equal(replaceSchema.properties?.old_tk0?.maxLength, 16);
    assert.equal(replaceSchema.properties?.new_tk0?.maxLength, 16);
    const replaceRequest = items.find(item => item.request?.url.raw === '{{baseUrl}}/k021901/replace')?.request;
    assert.ok(replaceRequest?.header?.some(header => header.key === 'token' && header.value === '{{token}}'));
    assert.deepEqual(JSON.parse(replaceRequest?.body?.raw || 'null'), { old_tk0: '111', new_tk0: '222', tk_me: '1' });
    for (const path of dropdownPaths) {
      const request = items.find(item => item.request?.method === 'GET' && item.request.url.raw.split('?')[0] === '{{baseUrl}}' + path)?.request;
      const queryNames = request?.url.query?.map(parameter => parameter.key) ?? [];
      for (const name of ['limit', 'offset', 'search']) assert.ok(queryNames.includes(name), `${path} ${name}`);
      assert.ok(request?.url.query?.filter(parameter => ['limit', 'offset', 'search'].includes(parameter.key)).every(parameter => parameter.disabled), path);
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
