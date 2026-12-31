import { build } from 'esbuild';
import { createContext, runInContext } from 'node:vm';
import { getAtom, isObservable, observable } from '@xmob/core';
import { expect, test } from 'vitest';

test('new graph retains the inspector entry with distinct tracking slots', () => {
  const graph = Reflect.get(globalThis, Symbol.for('@xmob/4'));
  expect(graph.v).toBe(5);
  expect(graph.q).toBeInstanceOf(Array);
  expect(Object.hasOwn(graph, 'r')).toBe(false);
  expect(Object.hasOwn(graph, 't')).toBe(false);
  expect(isObservable(observable.box(1))).toBe(true);
  const oldAtom = { [Symbol.for('@xmob/4/a')]: 2 };
  const oldRecord = { [Symbol.for('@xmob/4/m')]: new Map() };
  for (const value of [oldAtom, oldRecord]) {
    expect(isObservable(value)).toBe(false);
    expect(() => getAtom(value)).toThrow(/No observable/);
  }
});

test('a core refuses to initialize on an incompatible embedded graph', async () => {
  const result = await build({
    stdin: {
      contents: `import { observable } from '@xmob/core'; observable.box(1);`,
      resolveDir: process.cwd(),
    },
    bundle: true,
    format: 'iife',
    platform: 'browser',
    target: 'es2022',
    define: { 'process.env.NODE_ENV': '"production"' },
    write: false,
  });
  const context = createContext({});
  runInContext(`globalThis[Symbol.for('@xmob/4')] = { n: 0, q: [] };`, context);
  expect(() => runInContext(result.outputFiles[0].text, context)).toThrow(
    'Incompatible xmob graph revision',
  );
});
