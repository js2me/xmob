import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import ts from 'typescript';

// Use the declarations that an editor sees in the installed consumer.
const file = resolve('model-completions.ts');
const source = `import { component, inject } from '@xmob/core';
class Cart {
  constructor(readonly id: string) {}
}
class AppModel {
  constructor() {
    inject.provide(Cart, 'current');
  }
  get cart() {
    return inject.get(Cart);
  }
}
const App = component(AppModel, () => 'ready', {});`;
const service = ts.createLanguageService({
  getCurrentDirectory: ts.sys.getCurrentDirectory,
  fileExists: ts.sys.fileExists,
  readFile: ts.sys.readFile,
  useCaseSensitiveFileNames: () => ts.sys.useCaseSensitiveFileNames,
  getCompilationSettings: () => ({
    strict: true,
    target: ts.ScriptTarget.ES2022,
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    types: [],
  }),
  getDefaultLibFileName: ts.getDefaultLibFilePath,
  getScriptFileNames: () => [file],
  getScriptVersion: () => '1',
  getScriptSnapshot(name) {
    const code = name === file ? source : ts.sys.readFile(name);
    return code === undefined ? undefined : ts.ScriptSnapshot.fromString(code);
  },
});

function checkCompletions(prefix, names) {
  const position = source.indexOf(prefix) + prefix.length;
  const list = service.getCompletionsAtPosition(file, position, {});
  for (const name of names) {
    assert.ok(
      list?.entries.some((entry) => entry.name === name),
      `Missing ${prefix}${name}`,
    );
    const item = service.getCompletionEntryDetails(file, position, name, {}, undefined, {});
    assert.ok(item?.documentation?.length, `Missing description for ${name}`);
  }
  return list.entries;
}

try {
  assert.deepEqual(
    service.getSemanticDiagnostics(file).map((d) => d.messageText),
    [],
  );
  const injection = checkCompletions('inject.', ['scoped', 'provide']);
  assert.ok(
    injection.some((entry) => entry.name === 'get'),
    'Missing inject.get',
  );
  assert.ok(
    !injection.some((entry) => entry.name === 'model'),
    'Removed decorator is suggested',
  );
  checkCompletions("component(AppModel, () => 'ready', {", [
    'injector',
    'providers',
    'fallback',
  ]);
  const info = service.getQuickInfoAtPosition(file, source.indexOf('component('));
  const example = info?.tags?.find((tag) => tag.name === 'example');
  assert.match(
    ts.displayPartsToString(example?.text),
    /component\(AppModel, view, \{ injector: root, providers: \[Cart\] \}\)/,
  );
  console.log('Scoped and lazy provider injection, component options and example passed');
} finally {
  service.dispose();
}
