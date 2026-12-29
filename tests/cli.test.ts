import { commands, runCli, type CommandRegistry } from '@xmob/core/cli';
import { execFileSync, spawnSync } from 'node:child_process';
import fs, { copyFile, mkdir, readdir, readFile, symlink, writeFile } from 'node:fs/promises';
import { syncBuiltinESMExports } from 'node:module';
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
    else {
      expect(help).toContain('xmob generate component');
      expect(help).toContain('xmob generate model');
    }
  }
  for (const command of ['model', 'component']) {
    const help = execFileSync(process.execPath, [bin, 'generate', command, '-h'], {
      cwd,
      encoding: 'utf8',
    });
    expect(help).toContain(`xmob generate ${command} <name>`);
    expect(help).toContain(command === 'model' ? 'session/model.ts' : 'user-card/model/vm.ts');
  }
  for (const [args, message] of [
    [['generate', 'missing'], 'Unknown command'],
    [['generate', 'component'], 'component <name>'],
    [['generate', 'model', 'One', 'Two'], 'model <name>'],
    [['generate', 'component', 'UserCard', '--force'], 'Unknown option'],
    [['generate', 'api'], 'api-codegen.config'],
    [['generate', 'api', '-c', 'unknown.json'], 'unknown.json'],
    [['generate', 'api', '--unknown'], 'Unknown option'],
  ] as const) {
    const result = spawnSync(process.execPath, [bin, ...args], { cwd, encoding: 'utf8' });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain(message);
  }
  expect(await readdir(cwd)).toEqual([]);
});

test.each(['UserCard', 'user-card'])(
  'component %s generates a view and its VM',
  async (name) => {
    const cwd = await project();
    const log = execFileSync(process.execPath, [bin, 'generate', 'component', name], {
      cwd,
      encoding: 'utf8',
    });
    const view = resolve(cwd, 'user-card/index.tsx');
    const model = resolve(cwd, 'user-card/model/vm.ts');
    expect(log).toContain(view);
    expect(log).toContain(model);
    expect(await readFile(view, 'utf8')).toBe(`import { component } from '@xmob/core';
import { UserCardVM } from './model/vm';

export const UserCard = component(UserCardVM, () => <></>);
`);
    expect(await readFile(model, 'utf8')).toBe(`import { makeAutoObservable } from '@xmob/core';

export type UserCardProps = {};

export class UserCardVM {
  constructor(readonly props: UserCardProps) {
    makeAutoObservable(this, { props: false });
  }
}
`);
    await writeFile(view, 'my view');
    await expect(runCli(['generate', 'component', name], commands, cwd)).rejects.toThrow(
      'index.tsx',
    );
    expect(await readFile(view, 'utf8')).toBe('my view');
  },
);

test.each([
  ['Session', 'session', 'Session'],
  ['user-session', 'user-session', 'UserSession'],
  ['HTTPClient', 'http-client', 'HTTPClient'],
])('model %s generates only a standalone injectable class', async (input, directory, name) => {
  const cwd = await project();
  const file = resolve(cwd, directory, 'model.ts');
  const log = execFileSync(process.execPath, [bin, 'generate', 'model', input], {
    cwd,
    encoding: 'utf8',
  });
  expect(log).toContain(file);
  expect(await readdir(resolve(cwd, directory))).toEqual(['model.ts']);
  expect(await readFile(file, 'utf8')).toBe(`import { inject } from '@xmob/core';

@inject.model()
export class ${name} {}
`);
  await writeFile(file, 'my model');
  await expect(runCli(['generate', 'model', input], commands, cwd)).rejects.toThrow(
    `Refusing to overwrite ${file}`,
  );
  expect(await readFile(file, 'utf8')).toBe('my model');
});

test('an existing VM prevents partial generation and preserves other files', async () => {
  const cwd = await project();
  const card = resolve(cwd, 'user-card');
  const vm = resolve(card, 'model/vm.ts');
  await mkdir(resolve(card, 'model'), { recursive: true });
  await writeFile(vm, 'my VM');
  await writeFile(resolve(card, 'style.css'), 'body {}');
  await expect(runCli(['generate', 'component', 'UserCard'], commands, cwd)).rejects.toThrow(
    'vm.ts',
  );
  expect((await readdir(card)).sort()).toEqual(['model', 'style.css']);
  expect(await readFile(vm, 'utf8')).toBe('my VM');
  expect(await readFile(resolve(card, 'style.css'), 'utf8')).toBe('body {}');
});

test('rollback preserves a view replaced by an editor before a VM conflict', async () => {
  const cwd = await project();
  const view = resolve(cwd, 'user-card/index.tsx');
  const vm = resolve(cwd, 'user-card/model/vm.ts');
  const saved = resolve(cwd, 'saved.tsx');
  await mkdir(resolve(cwd, 'user-card/model'), { recursive: true });
  await writeFile(vm, 'existing VM');
  await writeFile(saved, 'editor version');

  // Simulate an atomic save between the two exclusive opens without relying on timing.
  const open = fs.open;
  const spy = vi.spyOn(fs, 'open').mockImplementation(async (path, ...args) => {
    if (path === vm) await fs.rename(saved, view);
    return open(path, ...args);
  });
  syncBuiltinESMExports();
  try {
    await expect(runCli(['generate', 'component', 'UserCard'], commands, cwd)).rejects.toThrow(
      'vm.ts',
    );
  } finally {
    spy.mockRestore();
    syncBuiltinESMExports();
  }
  expect(await readFile(view, 'utf8')).toBe('editor version');
  expect(await readFile(vm, 'utf8')).toBe('existing VM');
});

test('scaffolds reject invalid identifiers, paths and directory symlinks', async () => {
  const cwd = await project();
  for (const name of ['', '123', 'a--b', 'a b', 'my/class', '..', '../test', 'a\\b', 'A.ts']) {
    await expect(runCli(['generate', 'model', name], commands, cwd)).rejects.toThrow(
      'Invalid name',
    );
  }
  expect(await readdir(cwd)).toEqual([]);
  const target = resolve(cwd, 'target');
  await mkdir(target);
  await mkdir(resolve(cwd, 'user-card'));
  await symlink(target, resolve(cwd, 'user-card/model'), 'junction');
  await expect(runCli(['generate', 'component', 'UserCard'], commands, cwd)).rejects.toThrow(
    'Expected a directory',
  );
  expect(await readdir(target)).toEqual([]);
  expect(await readdir(resolve(cwd, 'user-card'))).toEqual(['model']);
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
