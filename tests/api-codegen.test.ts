import { defineConfig, generateApi } from '@xmob/queries-api/cli';
import { execFileSync } from 'node:child_process';
import { once } from 'node:events';
import { copyFile, readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { resolve } from 'node:path';
import { expect, onTestFinished, test } from 'vitest';
import { project } from './api-project.js';

const json = (schema: object) => ({
  description: 'response',
  content: { 'application/json': { schema } },
});
const model = { $ref: '#/components/schemas/User' };
const binary = { type: 'string', format: 'binary' };
const input = {
  openapi: '3.1.0',
  info: { title: 'People', version: '1' },
  servers: [{ url: 'https://api.test/v1' }],
  paths: {
    '/users/{user-id}': {
      parameters: [
        { name: 'user-id', in: 'path', required: true, schema: { type: 'integer' } },
      ],
      get: {
        operationId: 'getUser',
        tags: ['Users', 'Accounts'],
        parameters: [
          { name: 'X-Org', in: 'header', required: true, schema: { type: 'string' } },
        ],
        responses: {
          200: json(model),
          404: json({
            type: 'object',
            required: ['message'],
            properties: { message: { type: 'string' } },
          }),
        },
      },
      patch: {
        operationId: 'saveUser',
        tags: ['Users'],
        requestBody: { required: true, ...json(model) },
        responses: { 200: json(model) },
      },
    },
    '/users': {
      get: {
        operationId: 'getUsers',
        tags: ['Users'],
        parameters: [{ name: 'offset', in: 'query', schema: { type: 'integer' } }],
        responses: { 200: json({ type: 'array', items: model }) },
      },
    },
    '/ignored': {
      get: { operationId: 'ignored', responses: { 204: { description: 'no data' } } },
    },
    '/avatar': {
      post: {
        operationId: 'upload',
        requestBody: {
          required: true,
          content: {
            'multipart/form-data': {
              schema: { type: 'object', required: ['file'], properties: { file: binary } },
            },
          },
        },
        responses: {
          200: {
            description: 'image',
            content: { 'application/octet-stream': { schema: binary } },
          },
        },
      },
    },
  },
  components: {
    schemas: {
      User: {
        type: 'object',
        required: ['id', 'profile'],
        properties: {
          id: { type: 'integer' },
          profile: { $ref: '#/components/schemas/Profile' },
        },
      },
      Profile: {
        type: 'object',
        required: ['name'],
        properties: {
          name: { type: 'string' },
          manager: { $ref: '#/components/schemas/Profile' },
        },
      },
    },
  },
};

test('generated API compiles, runs in a consumer and validates nested data and inputs', async () => {
  const output = await project();
  const config = defineConfig({
    input,
    output,
    namespace: 'api',
    groupBy: 'tag',
    zodContracts: true,
    filterEndpoints: ({ raw }) => raw.operationId !== 'ignored',
    formatEndpointName: (name) => (name === 'saveUser' ? 'updateUser' : name),
  });
  const file = await generateApi(config);
  const code = await readFile(file, 'utf8');
  expect(code).not.toContain('/ignored');
  expect(code).toContain('operationId: "saveUser"');
  expect(await readFile(await generateApi(config), 'utf8')).toBe(code);
  const consumer = resolve(output, 'consumer.mts');
  await copyFile('tests/fixtures/api-consumer.mts', consumer);
  execFileSync(
    process.execPath,
    [
      'node_modules/typescript/bin/tsc',
      '--strict',
      '--noEmit',
      '--target',
      'ES2022',
      '--module',
      'NodeNext',
      '--verbatimModuleSyntax',
      '--allowImportingTsExtensions',
      '--exactOptionalPropertyTypes',
      '--noUncheckedIndexedAccess',
      '--noPropertyAccessFromIndexSignature',
      '--noUnusedLocals',
      '--skipLibCheck',
      consumer,
    ],
    { stdio: 'inherit' },
  );
  execFileSync(process.execPath, [consumer]);
}, 30_000);

test('a Swagger URL works without Zod and preserves other files across regeneration and errors', async () => {
  const output = await project();
  const server = createServer((_, res) => {
    res.setHeader('Content-Type', 'application/json');
    res.end(
      JSON.stringify({
        swagger: '2.0',
        info: { title: 'Legacy', version: '1' },
        host: 'legacy.test',
        basePath: '/v1',
        schemes: ['https'],
        paths: {
          '/ping': {
            get: {
              tags: ['Health'],
              operationId: 'ping',
              responses: { 204: { description: 'empty' } },
            },
          },
          '/ping-again': {
            get: {
              tags: ['default'],
              operationId: 'pingAgain',
              responses: { 204: { description: 'empty' } },
            },
          },
        },
      }),
    );
  });
  server.listen(0, '127.0.0.1');
  onTestFinished(() => {
    server.close();
  });
  await once(server, 'listening');
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Missing server address');
  const file = await generateApi({
    input: `http://127.0.0.1:${address.port}/swagger.json`,
    output,
    groupBy: 'tag',
    filterEndpoints: /^ping/g,
  });
  const code = await readFile(file, 'utf8');
  expect(code).toContain('export const health = { ping }');
  expect(code).toContain('export const groupDefault = { pingAgain }');
  expect(code).toContain('tags: ["default"]');
  expect(code).toContain('baseUrl: "https://legacy.test/v1"');
  expect(code).toContain('PingParams, void, unknown');
  expect(code).not.toContain('zod');
  const custom = resolve(output, 'custom.ts');
  await writeFile(custom, 'keep');
  await expect(
    generateApi({ input, output, formatEndpointName: () => 'invalid name' }),
  ).rejects.toThrow('Invalid generated name');
  await expect(
    generateApi({ input, output, formatEndpointName: () => 'duplicate' }),
  ).rejects.toThrow('Duplicate generated name');
  await expect(generateApi({ input: 'missing.json', output })).rejects.toThrow('ENOENT');
  expect(await readFile(file, 'utf8')).toBe(code);
  expect(await readFile(custom, 'utf8')).toBe('keep');
}, 15_000);

test('operation ID filters, flat namespaces and model-only output need no runtime generator', async () => {
  const output = await project();
  const file = await generateApi({
    input,
    output,
    filterEndpoints: ['getUser', 'getUsers'],
    namespace: 'read',
  });
  const source = await readFile(file, 'utf8');
  expect(source).toContain('export const read = { getUser, getUsers }');
  expect(source).not.toContain('saveUser');
  const models = await generateApi({
    input,
    output,
    filterEndpoints: 'none',
    zodContracts: true,
  });
  const code = await readFile(models, 'utf8');
  expect(code).toContain('export interface User');
  expect(code).not.toContain('import ');
  const local = new URL('../examples/queries-api/openapi.yaml', import.meta.url);
  const fromFile = await generateApi({ input: local, output, filterEndpoints: 'getUser' });
  const client = await readFile(fromFile, 'utf8');
  expect(client).toContain('export const getUser ');
  expect(client).not.toContain('export const updateUser ');
});
