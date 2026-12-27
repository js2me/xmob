import { commands, runCli, type CommandRegistry } from '@xmob/core/cli';
import { execFileSync, spawnSync } from 'node:child_process';
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { expect, onTestFinished, test, vi } from 'vitest';
import { project } from './api-project.js';

const bin = resolve('packages/core/bin/xmob.js');

test('help lists registered generators without resolving their packages', async () => {
  const output = vi.spyOn(console, 'log').mockImplementation(() => {});
  onTestFinished(() => output.mockRestore());
  const registry = {
    generate: { model: { description: 'Create a model', entry: '@example/models/cli' } },
    check: { types: { description: 'Check types', entry: 'example-types' } },
  };
  await runCli(['--help'], registry);
  expect(output).toHaveBeenCalledTimes(2);
  output.mockClear();
  await runCli(['generate', '-h'], registry);
  expect(output.mock.calls).toEqual([['xmob generate model  Create a model']]);
  await expect(runCli(['generate', 'model'], registry)).rejects.toThrow(
    'Install @example/models',
  );
  await expect(runCli(['check', 'types'], registry)).rejects.toThrow('Install example-types');
  await expect(runCli(['constructor'], registry)).rejects.toThrow('Unknown command');
  await expect(runCli(['generate', '__proto__'], registry)).rejects.toThrow('Unknown command');
});

test('another generator runs from project dependencies with its own flags and cwd', async () => {
  const cwd = await project();
  const pkg = resolve(cwd, 'node_modules', 'model-generator');
  await mkdir(pkg, { recursive: true });
  await writeFile(
    resolve(pkg, 'package.json'),
    JSON.stringify({ type: 'module', exports: { './cli': './cli.js' } }),
  );
  await writeFile(
    resolve(pkg, 'cli.js'),
    `
    import { writeFile } from 'node:fs/promises';
    export async function run({ cwd, args }) {
      await writeFile(cwd + '/result.json', JSON.stringify({ cwd, args }));
    }
  `,
  );
  const registry: CommandRegistry = {
    generate: {
      ...commands.generate,
      model: { description: 'Generate a model', entry: 'model-generator/cli' },
    },
  };
  const args = ['Project', '--name', 'My Model'];
  await runCli(['generate', 'model', ...args], registry, cwd);
  expect(JSON.parse(await readFile(resolve(cwd, 'result.json'), 'utf8'))).toEqual({
    cwd,
    args,
  });
});

test('the xmob binary dispatches help and reports actionable errors with nonzero status', async () => {
  const cwd = await project();
  for (const args of [[], ['generate'], ['generate', 'api']]) {
    const help = execFileSync(process.execPath, [bin, ...args, '--help'], {
      cwd,
      encoding: 'utf8',
    });
    expect(help).toContain('xmob generate api');
    if (args.length === 2) expect(help).toContain('--config');
  }
  for (const [args, message] of [
    [['generate', 'missing'], 'Unknown command'],
    [['generate', 'api'], 'api-codegen.config'],
    [['generate', 'api', '-c', 'unknown.json'], 'unknown.json'],
    [['generate', 'api', '--unknown'], 'Unknown option'],
  ] as const) {
    const result = spawnSync(process.execPath, [bin, ...args], { cwd, encoding: 'utf8' });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain(message);
  }
});

test('CLI loads TypeScript and JSON configs and resolves paths from the config file', async () => {
  const cwd = await project();
  await copyFile('examples/queries-api/openapi.yaml', resolve(cwd, 'openapi.yaml'));
  await copyFile(
    'examples/queries-api/api-codegen.config.ts',
    resolve(cwd, 'api-codegen.config.ts'),
  );
  const run = (...args: string[]) =>
    execFileSync(process.execPath, [bin, 'generate', 'api', ...args], {
      cwd,
      encoding: 'utf8',
    });
  const file = resolve(cwd, 'dist/index.ts');
  expect(run()).toContain(file);
  const first = await readFile(file, 'utf8');
  expect(first).toContain('xmobZod');
  expect(first).toContain('export const api');
  await writeFile(
    resolve(cwd, 'dist/custom.json'),
    JSON.stringify({ input: '../openapi.yaml', output: '.' }),
  );
  expect(run('--config', 'dist/custom.json')).toContain(file);
  const second = await readFile(file, 'utf8');
  expect(second).not.toContain('xmobZod');
  expect(second).toContain('export const getUser ');
}, 20_000);
