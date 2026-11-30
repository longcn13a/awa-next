'use strict';

require('reflect-metadata');
const fs = require('node:fs');
const path = require('node:path');
const { NestFactory } = require('@nestjs/core');
const { FastifyAdapter } = require('@nestjs/platform-fastify');
const { SwaggerModule, DocumentBuilder } = require('@nestjs/swagger');
const { AppModule } = require('../dist/app.module');

function example(schema, document, seen = new Set()) {
  if (!schema) return '';
  if (schema.$ref) {
    if (!schema.$ref.startsWith('#/components/schemas/') || seen.has(schema.$ref)) return {};
    const key = schema.$ref.slice('#/components/schemas/'.length);
    return example(document.components?.schemas?.[key], document, new Set([...seen, schema.$ref]));
  }
  if (schema.example !== undefined) return schema.example;
  if (schema.default !== undefined) return schema.default;
  if (schema.enum?.length) return schema.enum[0];
  if (schema.type === 'object' || schema.properties) {
    return Object.fromEntries(Object.entries(schema.properties || {}).map(([key, value]) => [key, example(value, document, seen)]));
  }
  if (schema.type === 'array') return [];
  if (schema.type === 'boolean') return false;
  if (schema.type === 'integer' || schema.type === 'number') return 0;
  return '';
}

function makeCollection(document) {
  const folders = new Map();
  for (const [url, methods] of Object.entries(document.paths)) {
    for (const [method, operation] of Object.entries(methods)) {
      const headers = [];
      const query = [];
      for (const parameter of operation.parameters || []) {
        if (parameter.in === 'header') {
          headers.push({ key: parameter.name, value: '{{' + parameter.name + '}}', type: 'text', description: parameter.description || '' });
        } else if (parameter.in === 'query') {
          query.push({ key: parameter.name, value: String(example(parameter.schema, document)), disabled: !parameter.required, description: parameter.description || '' });
        }
      }
      const enabled = query.filter(p => !p.disabled).map(p => encodeURIComponent(p.key) + '=' + encodeURIComponent(p.value)).join('&');
      const request = {
        method: method.toUpperCase(), header: headers,
        url: { raw: '{{baseUrl}}' + url + (enabled ? '?' + enabled : ''), host: ['{{baseUrl}}'], path: url.slice(1).split('/'), query },
        description: operation.description || ''
      };
      const jsonBody = operation.requestBody?.content?.['application/json'];
      if (jsonBody) {
        headers.push({ key: 'Content-Type', value: 'application/json', type: 'text' });
        request.body = { mode: 'raw', raw: JSON.stringify(example(jsonBody.schema, document), null, 2), options: { raw: { language: 'json' } } };
      }
      const item = { name: method.toUpperCase() + ' ' + url, request, response: [] };
      if (url === '/auth/get-token' || url === '/auth/check-token' || url === '/user/login') {
        item.event = [{ listen: 'test', script: { type: 'text/javascript', exec: [
          'try {',
          '  const response = pm.response.json();',
          '  const token = response.code === 200 && (response.token || (response.data && response.data.token));',
          "  if (typeof token === 'string' && token) pm.collectionVariables.set('token', token);",
          '} catch (_) { /* Leave token unchanged for non-JSON responses. */ }'
        ] } }];
      }
      const group = url.split('/').filter(Boolean)[0] || 'other';
      const feature = /^k\d{6}$/i.test(group) ? group.toUpperCase() : null;
      const parent = feature ? feature.slice(0, 3) : group;
      if (!folders.has(parent)) folders.set(parent, new Map());
      const children = folders.get(parent);
      if (!children.has(feature)) children.set(feature, []);
      children.get(feature).push(item);
    }
  }
  return {
    info: { name: 'AWA Next API', description: 'Generated from the NestJS OpenAPI document. Review examples before sending requests.', schema: 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json' },
    variable: ['baseUrl', 'secret', 'username', 'password', 'division', 'token'].map(key => ({ key, value: key === 'baseUrl' ? 'http://localhost:3000' : '', type: 'string' })),
    item: [...folders.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([name, children]) => ({
      name,
      item: [...children.entries()].sort(([a], [b]) => String(a).localeCompare(String(b))).flatMap(([feature, requests]) => feature ? [{ name: feature, item: requests }] : requests)
    }))
  };
}

async function main() {
  const app = await NestFactory.create(AppModule, new FastifyAdapter(), { logger: false });
  try {
    await app.init();
    const config = new DocumentBuilder().setTitle('AWA Next API').setDescription('API đã triển khai trong AWA Next; cần cấu hình môi trường thử phù hợp.').setVersion('0.1.0').addServer('http://localhost:3000').build();
    const document = SwaggerModule.createDocument(app, config);
    const out = path.join(__dirname, '..', 'docs', 'api');
    fs.mkdirSync(out, { recursive: true });
    fs.writeFileSync(path.join(out, 'openapi.json'), JSON.stringify(document, null, 2) + '\n');
    fs.writeFileSync(path.join(out, 'awa-next.postman_collection.json'), JSON.stringify(makeCollection(document), null, 2) + '\n');
    console.log('OpenAPI and Postman collection generated.');
  } finally { await app.close(); }
}
main().catch(() => { console.error('OpenAPI or Postman generation failed.'); process.exitCode = 1; });
