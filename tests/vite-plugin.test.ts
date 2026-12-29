import { isAbsolute, resolve } from 'node:path';
import { transform as compile } from 'esbuild';
import { build, createServer, mergeConfig, resolveConfig } from 'vite';
import type { Plugin } from 'vite';
import { expect, test, vi } from 'vitest';
import xmob, { xmob as namedXmob } from '@xmob/vite-plugin';

function hook<K extends 'transform' | 'resolveId' | 'load'>(plugin: Plugin, name: K) {
  const entry = plugin[name]!;
  return (typeof entry === 'function' ? entry : entry.handler) as OmitThisParameter<
    Extract<NonNullable<Plugin[K]>, (...args: never[]) => unknown>
  >;
}

async function transform(code: string, id = '/src/App.tsx', plugin = xmob()) {
  return (await hook(plugin, 'transform')(code, id)) as
    | { code: string; map: { sources: string[]; sourcesContent: string[]; mappings: string } }
    | undefined;
}

test('observes JSX function declarations and arrows without replacing their exports', async () => {
  const source = `'use client';
import { useState } from 'react';
export function Counter(props: { initial: number }) {
  'use strict';
  const [count, setCount] = useState(props.initial);
  return <button onClick={() => setCount(count + 1)}>{count}</button>;
}
export const Badge = <T,>({ value }: { value: T }) => (
  value && <span>{String(value)}</span>
);
export default function () {
  const badge = <Badge value={0} />;
  return badge;
}`;
  const result = (await transform(source))!;
  expect(result.code).toMatch(/^'use client';/);
  expect(result.code).toContain('export function Counter(props: { initial: number }) {');
  expect(result.code).toMatch(/'use strict';\s+return useXmobObserver\(\(\) => \{/);
  expect(result.code).toContain('const [count, setCount] = useState(props.initial);');
  expect(result.code).toContain(
    'export const Badge = <T,>({ value }: { value: T }) => useXmobObserver(() => (',
  );
  expect(result.code).toMatch(/export default function \(\) \{\s+return useXmobObserver/);
  expect(result.code.match(/from '@xmob\/react'/g)).toHaveLength(1);
  expect(result.map.sources).toEqual(['/src/App.tsx']);
  expect(result.map.sourcesContent).toEqual([source]);
  expect(result.map.mappings).not.toBe('');
  expect(await transform(result.code)).toBeUndefined();

  const compiled = await compile(result.code, {
    loader: 'tsx',
    jsx: 'automatic',
    format: 'esm',
  });
  expect(compiled.code).toContain('react/jsx-runtime');
});

test('isolated JSX has the same output with and without local binding analysis', async () => {
  // Importing a hook requires resolving aliases but shouldn't change these declarations.
  const prefix = "import { useObserver as external } from '@xmob/react';\n";
  for (const code of [
    `export const Badge = ({text}: Props) => (<b>{text}</b>);
     export function Header() { 'use strict'; return <header/>; }`,
    `export const Page = () => { const Title = () => <>Hi</>; return <main />; };`,
    `const widget = <div />; export const Empty = observer(() => <b/>);`,
    `export const Card = ({value}) => <p>{value}</p>;
     const Heading = data => <h1>{data.title}</h1>;
     const title = Heading(store);`,
  ]) {
    const fast = await transform(code);
    const scoped = await transform(prefix + code);
    expect(scoped?.code).toBe(fast && prefix + fast.code);
    if (fast) {
      expect(fast.map.sourcesContent).toEqual([code]);
      expect(await transform(fast.code)).toBeUndefined();
    }
  }
});

test('uses decoded identifiers for hook collisions and late component references', async () => {
  const source = String.raw`const useXmobObserv\u0065r = 1;
    export const Header = () => <h1 />;
    const Label = data => <i>{data.text}</i>;
    export const label = L\u0061bel(data);`;
  const result = (await transform(source))!;
  expect(result.code.match(/useXmobObserver1\(/g)).toHaveLength(1);
  expect(result.code).toContain('Header = () => useXmobObserver1(');
  expect(result.code).toContain('Label = data => <i>');
  expect(await transform(result.code)).toBeUndefined();
});

test('parses standard decorators and auto-accessors in the same TSX file as a component', async () => {
  const source = `import { observable, computed, actionBound } from '@xmob/core';
    class Counter {
      @observable accessor count = 0;
      @computed get doubled() { return this.count * 2; }
      @actionBound increment() { this.count++ }
    }
    const state = new Counter();
    export function View() { return <button onClick={state.increment}>{state.doubled}</button>; }`;
  for (const framework of ['react', 'solid'] as const) {
    const result = (await transform(source, 'View.tsx', xmob({ framework })))!;
    expect(result.code).not.toContain('@observable accessor count');
    expect(result.map.sourcesContent[0]).toBe(source);
    expect(result.code).toContain(
      framework === 'react' ? 'useXmobObserver' : 'virtual:xmob/solid-tracking',
    );
    await compile(result.code, { loader: 'tsx', jsx: 'automatic', target: 'es2022' });
  }
});

test('lowers decorators in stores before shipping source to the dev browser', async () => {
  const model =
    "import { observable } from '@xmob/core'; export class Store { @observable accessor value = 0 }";
  const result = await transform(model, '/src/model.ts');
  expect(result?.code).not.toContain('@observable accessor');
  expect(result?.code).toContain('class Store');
  expect(
    await transform('/** @param a */ export const id = <T>(a:T) => a;', '/src/helper.ts'),
  ).toBeUndefined();
});

test('tracks text-only components referenced from JSX and React factory calls', async () => {
  const source = `import { createElement, memo } from 'react';
  const Text = () => store.title;
  const Label = memo(() => store.label);
  function Item() { return createElement('li', {}, store.name); }
  export const Page = () => <><Text /><Label /><Item /></>;`;
  const result = (await transform(source))!;
  expect(result.code.match(/useXmobObserver\(\(\) =>/g)).toHaveLength(4);
  expect(await transform(result.code)).toBeUndefined();
});

test('leaves exported JSX helpers with non-props signatures callable outside React', async () => {
  const source = `export const Heading = (text: string) => <h1>{text}</h1>;
    export function Amount(value: number | bigint | null) { return <span>{value}</span>; }
    export const Status = (state: 'open' | 'closed' = 'open') => <i>{state}</i>;
    export const Row: (id: number) => JSX.Element = id => <tr>{id}</tr>;
    export const Range = (start, end) => <div>{start}–{end}</div>;
    export const List = (items: readonly string[]) => <ul>{items}</ul>;
    export const Pair = ([key, value]) => <>{key}{value}</>;
    export const Labels = (...labels) => <>{labels}</>;
    export const Link = (url: string & Brand) => <a href={url} />;
    export default (enabled: boolean) => enabled && <b />;`;
  expect(await transform(source)).toBeUndefined();
});

test('keeps plain JavaScript helpers free of hooks in callbacks and indirect calls', async () => {
  const source = `export const Title = (label = '') => <h1>{label}</h1>;
    const Icon = name => <i>{name}</i>;
    const Note = message => <p>{message}</p>;
    const Cell = item => <td>{item}</td>;
    export const content = [Icon.call(null, 'a'), Note.apply(null, ['b']), items?.flatMap(Cell)];`;
  expect(await transform(source, '/src/helpers.jsx')).toBeUndefined();
});

test('recognizes primitive aliases and constrained parameters without guessing imported props', async () => {
  const source = `import type { Props } from './types';
    export const Heading = (text: Title) => <h1>{text}</h1>;
    export type Title = Label | null;
    type Label = string;
    export const Field = <T extends string,>(value: T) => <b>{value}</b>;
    export function List(items: ReadonlyArray<Label>) { return <p>{items.length}</p>; }
    export const Card = (props: Props) => <article>{props.name}</article>;
    export const Table = <Title extends Props,>(props: Title) => <div>{props.name}</div>;
    export const Badge = (props: Title | Props) => <i>{String(props)}</i>;`;
  const result = (await transform(source))!;
  for (const name of ['Card', 'Table', 'Badge']) {
    expect(result.code).toMatch(new RegExp(name + ' = .*?=> useXmobObserver'));
  }
  expect(result.code.match(/useXmobObserver\(/g)).toHaveLength(3);
  expect(await transform(result.code)).toBeUndefined();
});

test('tracks the component returning a local helper call, keeping hooks out of the helper', async () => {
  const source = `export const Page = () => Title({ label: store.name });
    function Title({ label }) { return <h1>{label}</h1>; }
    export function Rows() { return store.items.map(Item); }
    const Item = item => <li>{item.name}</li>;
    const Maybe = value => <i>{value}</i>;
    export const icon = (Maybe as any)?.('optional');`;
  const result = (await transform(source))!;
  expect(result.code).toContain('Page = () => useXmobObserver(() => Title(');
  expect(result.code).toContain('function Rows() {\nreturn useXmobObserver');
  expect(result.code.match(/useXmobObserver\(/g)).toHaveLength(2);
  expect(await transform(result.code)).toBeUndefined();
});

test('keeps React component evidence and ignores calls to shadowed names', async () => {
  const source = `import { createElement as h, forwardRef as withRef } from 'react';
    const Text = () => store.text;
    const Input = (props, ref) => <input {...props} ref={ref} />;
    export const Field = withRef(Input);
    export function Box(this: void, props: Props | null) { return <div>{props?.name}</div>; }
    export const Tag = ({ text } = defaults) => <span>{text}</span>;
    export const Page = () => <>{h(Text)}<Tag /></>;
    function other(Box) { return Box(); }`;
  const result = (await transform(source))!;
  expect(result.code.match(/useXmobObserver\(/g)).toHaveLength(5);
  expect(await transform(result.code)).toBeUndefined();
});

test('does not inject React context in helpers or change Solid injection', async () => {
  const source = `import { inject } from '@xmob/core';
    export const Format = (id: number) => <b>{inject.get(Store).get(id)}</b>;
    const Badge = data => <span>{inject.get(Store).label(data)}</span>;
    export const label = Badge(data);`;
  expect(await transform(source)).toBeUndefined();
  const solid = await transform(source, 'View.tsx', xmob({ framework: 'solid' }));
  expect(solid?.code.match(/useXmobInjection\(/g)).toHaveLength(2);
});

test('keeps forwardRef evidence through casts on both the wrapper and its argument', async () => {
  const source = `import { forwardRef } from 'react';
    export const Input = forwardRef((props, ref) => <input {...props} ref={ref} />) as unknown as Field;
    function Render(props, ref) { return <div ref={ref} />; }
    export const Field = (forwardRef(Render as Renderer) satisfies FieldType);`;
  const result = (await transform(source))!;
  expect(result.code.match(/useXmobObserver\(/g)).toHaveLength(2);
  expect(await transform(result.code)).toBeUndefined();
});

test('recognizes React render types even when another module calls forwardRef', async () => {
  const source = `import type { ForwardRefRenderFunction as Render } from 'react';
    import type * as R from 'react';
    import type { ForwardRefRenderFunction } from 'other';
    export const Input: Render<HTMLInputElement, Props> = (props, ref) => <input ref={ref} />;
    export const Label: R.ForwardRefRenderFunction<HTMLElement, Props> =
      (props, ref) => <label ref={ref}>{store.name}</label>;
    export const Button = ((props, ref) => <button ref={ref} />) satisfies React.ForwardRefRenderFunction<HTMLButtonElement>;
    export const Helper: ForwardRefRenderFunction = (a, b) => <div>{a}{b}</div>;`;
  const result = (await transform(source))!;
  expect(result.code.match(/useXmobObserver\(/g)).toHaveLength(3);
  expect(result.code).toContain('(a, b) => <div>');
  expect(await transform(result.code)).toBeUndefined();
});

test('follows JSX through list operations and typed callbacks without tracking scalar results', async () => {
  const source = `export const Page = () => rows.map(Item).filter(Boolean).slice(0, 3);
    const Item = item => <li>{item.name}</li>;
    export const Inline = () => rows?.map(((row) => <li>{row.name}</li>) as Renderer)?.filter(Boolean);
    export const Names = () => rows.map(Item).map(el => el.props.name);
    export const Count = () => rows.map(Item).filter(Boolean).length;`;
  const result = (await transform(source))!;
  expect(result.code).toContain('Page = () => useXmobObserver(');
  expect(result.code).toContain('Inline = () => useXmobObserver(');
  expect(result.code.match(/useXmobObserver\(/g)).toHaveLength(2);
  expect(await transform(result.code)).toBeUndefined();
});

test('follows lowercase JSX helpers but never treats them as components', async () => {
  const source = `export const Row = () => renderRow(store);
    const renderRow = data => <li>{data.name}</li>;
    const renderCell = data => <td>{data.value}</td>;
    export function Cells() { return rows.map(renderCell); }
    const link = () => <span />;
    export const element = <link />;`;
  const result = (await transform(source))!;
  expect(result.code).toContain('Row = () => useXmobObserver(');
  expect(result.code).toContain('function Cells() {\nreturn useXmobObserver');
  expect(result.code.match(/useXmobObserver\(/g)).toHaveLength(2);
});

test('follows stable local aliases to calls, mapped children and observers', async () => {
  const source = `import { observer } from 'mobx-react-lite';
    const Heading = data => <h1>{data.name}</h1>;
    const render = Heading as Renderer, title = render;
    export const Page = () => title(store);
    const Item = data => <li>{data.name}</li>;
    const row = Item;
    export const Rows = () => rows.map(row);
    const Label = () => <b>{store.name}</b>;
    const Base = Label;
    export const Observed = observer(Base);
    function elsewhere(title) { return title(); }`;
  const result = (await transform(source))!;
  expect(result.code).toContain('Page = () => useXmobObserver(');
  expect(result.code).toContain('Rows = () => useXmobObserver(');
  expect(result.code.match(/useXmobObserver\(/g)).toHaveLength(2);
  expect(await transform(result.code)).toBeUndefined();
});

test('a helper annotation applies only to the marked declaration and preserves caller tracking', async () => {
  const source = `/** @xmob-helper */
    export const Heading = ({text}) => <h1>{text}</h1>;
    const marker = '@xmob-helper';
    export const Title = ({text}) => <span>{text}</span>;
    // @xmob-helper
    export function Render(data) { return <b>{data.name}</b>; }
    export const Panel = () => Render(store);
    /** @xmob-helper */
    export default ({text}) => <p>{text}</p>;`;
  const result = (await transform(source))!;
  expect(result.code).toContain('Title = ({text}) => useXmobObserver(');
  expect(result.code).toContain('Panel = () => useXmobObserver(');
  expect(result.code.match(/useXmobObserver\(/g)).toHaveLength(2);
  expect(await transform(result.code)).toBeUndefined();
});

test('tracks the caller of Array.from and React.Children.map without adding callback hooks', async () => {
  const source = `import { Children as Kids } from 'react';
    const Item = row => <li>{row.text}</li>;
    const Child = node => <b>{node}</b>;
    export const Rows = () => Array.from(rows, Item);
    export const Children = () => Kids.map(children, Child);
    export const Inline = () => React.Children.map(children, x => <i>{x}</i>);
    const Actual = () => <hr />;
    function other(Array) { return Array.from(rows, Actual); }`;
  const result = (await transform(source))!;
  for (const name of ['Rows', 'Children', 'Inline', 'Actual']) {
    expect(result.code).toContain(name + ' = () => useXmobObserver(');
  }
  expect(result.code.match(/useXmobObserver\(/g)).toHaveLength(4);
  expect(await transform(result.code)).toBeUndefined();
});

test('keeps factory and wrapper components without JSX tags and preserves annotations', async () => {
  const code = `import { createElement as h, memo as cached, forwardRef as ref } from 'react';
    export const Article = /* @__PURE__ */ cached(() => store.title);
    export const Label = ref((props, target) => store.label);
    export function Item() { return h('div', null, store.name); }`;
  const result = (await transform(code, '/src/factory.jsx?import'))!;
  expect(result.code.match(/useXmobObserver\(\(\) =>/g)).toHaveLength(3);
  expect(result.code).toContain('/* @__PURE__ */ cached(');
  expect(result.map.sourcesContent).toEqual([code]);
  expect(await transform(result.code, '/src/factory.jsx')).toBeUndefined();
  for (const expression of [
    'React.cre\\u0061teElement("div")',
    'React["createElement"]("div")',
  ]) {
    const view = await transform('export default () => ' + expression);
    expect(view?.code).toContain('useXmobObserver');
  }
});

test('follows mapped results declared later without capturing calls in callbacks', async () => {
  const source = `import { inject } from '@xmob/core';
    export function Rows() { return children; }
    const children = rows.flatMap(row => {
      if (row.hidden) return [];
      return row.items.map(item => { return <span>{inject.get(Label).text(item)}</span> });
    });
    export function View(p = inject.get(Defaults)) {
      const read = () => inject.get(Label);
      class Local { value = inject.get(Label); }
      function Inner() { return <b>{inject.get(Label).text(p)}</b> }
      return <Inner title={inject.get(Title).text} />;
    }`;
  const result = (await transform(source))!;
  expect(result.code).toContain('function Rows() {\nreturn useXmobObserver');
  expect(result.code.match(/useXmobInjectedObserver\(__xmobInject =>/g)).toHaveLength(2);
  expect(result.code.match(/\binject\.get\(/g)).toHaveLength(4);
  expect(await transform(result.code)).toBeUndefined();
});

test('handles React wrappers, mapped children, directives and import name collisions', async () => {
  const source = `import * as React from 'react';
import { memo as remember, forwardRef as withRef } from 'react';
const useXmobObserver = 0;
export const Row = remember(withRef<HTMLDivElement, { text: string }>(
  function Row({ text }, ref) { return <div ref={ref}>{text}</div>; },
));
export const Rows = () => ['a', 'b'].map((text) => <Row key={text} text={text} />);
export default React.memo(() => <>default</>);`;
  const result = (await transform(source))!;
  expect(result.code).toContain('remember(withRef<HTMLDivElement, { text: string }>(');
  expect(result.code).toContain('return useXmobObserver1(() => { return <div');
  expect(result.code).toContain("useXmobObserver1(() => ['a', 'b'].map(");
  expect(result.code).toContain(
    'export default React.memo(() => useXmobObserver1(() => <>default</>))',
  );
  expect(result.code).toContain('import { useObserver as useXmobObserver1 }');
  await compile(result.code, { loader: 'tsx', jsx: 'automatic' });
});

test('skips explicit observers, classes, async functions and non-rendering logic', async () => {
  const source = `import React from 'react';
import { observer as observe } from 'mobx-react-lite';
import * as xmob from '@xmob/react';
export const Wrapped = observe(React.memo(() => <div />));
function Base() { return <i />; }
export const Observed = observe(Base);
export function Manual() {
  const content = xmob.useObserver(() => <p />);
  return content;
}
export const Inline = () => (xmob.useObserver(() => <q />));
export class Legacy extends React.Component {
  render() { return <div />; }
}
export async function Async() { return <p />; }
export function* Generator() { yield <p />; }
export const renderLabel = () => <em />;
export function Metadata() { return { element: <span /> }; }
export function Compute() {
  const make = () => { return <b />; };
  console.log(<p />, make);
  return 42;
}
export const element = <div />;`;
  expect(await transform(source)).toBeUndefined();
});

test('supports standalone JSX and excludes dependencies and asset requests', async () => {
  const source = 'export default () => <div />';
  expect((await transform(source, '/src/App.jsx?import'))?.code).toContain('useXmobObserver');
  for (const id of [
    '/src/App.ts',
    '/src/App.tsx?raw',
    '/src/App.tsx?import&url',
    '/repo/node_modules/lib/App.tsx',
    'C:\\repo\\node_modules\\lib\\App.tsx',
    '\0virtual:App.tsx',
  ]) {
    expect(await transform(source, id), id).toBeUndefined();
  }
});

function spyOnHooks(plugin: Plugin) {
  const { resolveId, load, transform } = plugin;
  if (
    typeof resolveId !== 'object' ||
    typeof load !== 'object' ||
    typeof transform !== 'object'
  )
    throw new Error('Expected filtered hooks');
  return {
    resolveId: vi.spyOn(resolveId, 'handler'),
    load: vi.spyOn(load, 'handler'),
    transform: vi.spyOn(transform, 'handler'),
  };
}

test('Vite dev skips irrelevant hooks before calling their handlers', async () => {
  const plugin = xmob();
  const calls = spyOnHooks(plugin);
  const server = await createServer({
    configFile: false,
    logLevel: 'silent',
    server: { middlewareMode: true, hmr: false, watch: null, preTransformRequests: false },
    plugins: [
      plugin,
      {
        name: 'fixture',
        enforce: 'pre',
        config(config) {
          config.optimizeDeps = { noDiscovery: true, include: [] };
        },
        resolveId(id) {
          if (id.includes('fixture')) return id;
        },
        load(id) {
          if (id === '/fixture/store.ts')
            return "import { observable } from '@xmob/core'; export const n = observable.box(0)";
          if (id === '/fixture/factory.jsx') return 'export const View = memo(() => value)';
          if (id.includes('fixture'))
            return id.includes('plain')
              ? 'export const value = 1'
              : 'export class Store { constructor() { fetch(url) } }';
        },
      },
    ],
  });
  try {
    const env = server.environments.client;
    await env.pluginContainer.resolveId('virtual:xmob/core');
    await env.pluginContainer.load('\0virtual:xmob/core');
    const matches = [
      '/fixture/App.tsx?import',
      'C:\\fixture\\App.tsx?mode=raw',
      '/fixture/a.mjs',
    ];
    for (const id of matches) {
      expect((await env.transformRequest(id))?.code).toContain('__xmobFetch');
    }
    expect((await env.transformRequest('/fixture/factory.jsx'))?.code).toContain(
      'useXmobObserver',
    );
    for (const id of [
      resolve('fixture/view.ts') + '?raw',
      resolve('fixture/view.ts') + '?import&url',
      '/fixture/view.js?x=1&worker=1',
      '/fixture/view.js?sharedworker',
      '/fixture/view.d.ts',
      '/fixture/view.d.mts',
      '/fixture/view.d.cts',
      '/fixture/node_modules/lib/a.js',
      'C:\\fixture\\node_modules\\lib\\App.tsx',
      '\0fixture:App.tsx',
      '/fixture/plain.js',
      '/fixture/plain.tsx',
      '/fixture/store.ts',
      '/fixture/notes.txt',
    ]) {
      expect((await env.transformRequest(id))?.code, id).not.toContain('__xmobFetch');
    }
    expect(calls.resolveId.mock.calls.map(([id]) => id)).toEqual(['virtual:xmob/core']);
    expect(calls.load.mock.calls.map(([id]) => id)).toEqual(['\0virtual:xmob/core']);
    expect(calls.transform.mock.calls.map(([, id]) => id)).toEqual([
      ...matches,
      '/fixture/factory.jsx',
    ]);
  } finally {
    await server.close();
  }
});

test('inserts Solid tracking after leading side effects and before value imports', async () => {
  const plugin = xmob({ framework: 'solid' });
  const setup = `'use client';
import type { User } from './types';
import 'core-js/actual/global-this';
import { type Props } from './props';
import './setup';`;
  const source = `${setup}
import { model } from './other';
import './later';
export const fragment = <>{model.name}</>;`;
  const result = (await transform(source, '/src/App.tsx', plugin))!;
  expect(result.code.startsWith(setup)).toBe(true);
  expect(result.code).toMatch(
    /import 'virtual:xmob\/solid-tracking';\s*import \{ model \} from '.\/other';/,
  );
  expect(result.map.sourcesContent).toEqual([source]);
  expect(await transform(result.code, '/src/App.tsx', plugin)).toBeUndefined();
  expect(await transform('export const value = 1;', '/src/value.tsx', plugin)).toBeUndefined();
  expect(await transform(source, '/repo/node_modules/lib/App.tsx', plugin)).toBeUndefined();

  const other = (await transform('export const el = <div />;', '/src/Other.jsx', plugin))!;
  const id = 'virtual:xmob/solid-tracking';
  expect(other.code).toContain(`import '${id}';`);
  const resolved = { id: '\0' + id, moduleSideEffects: true };
  for (const importer of ['/src/App.tsx', '/src/Other.jsx']) {
    expect(
      await hook(plugin, 'resolveId')(id, importer, { isEntry: false, attributes: {} }),
    ).toEqual(resolved);
  }
  expect(await hook(plugin, 'load')(resolved.id)).toContain('enableObservableTracking();');
});

test('runs polyfills before the Solid adapter and enables tracking once before JSX', async () => {
  const modules: Record<string, string> = {
    '/fixture/order.js': 'export const order = [];',
    '/fixture/polyfills.js': `import { order } from '/fixture/order.js';
      order.push('polyfills');`,
    '/fixture/App.tsx': `import '/fixture/polyfills.js';
      import { order } from '/fixture/Other.tsx';
      export const View = () => <main />;
      order.push('app');
      export { order };`,
    '/fixture/Other.tsx': `import { order } from '/fixture/order.js';
      export const Other = () => <span />;
      order.push('other');
      export { order };`,
    '/fixture/solid.js': `import { order } from '/fixture/order.js';
      order.push('adapter');
      export const enableObservableTracking = () => order.push('tracking');`,
  };
  const plugin = xmob({ framework: 'solid' });
  const calls = spyOnHooks(plugin);
  const result = await build({
    configFile: false,
    logLevel: 'silent',
    resolve: { alias: { '@xmob/solid': '/fixture/solid.js' } },
    plugins: [
      plugin,
      {
        name: 'fixture',
        resolveId(id) {
          if (Object.hasOwn(modules, id)) return id;
        },
        load(id) {
          return modules[id];
        },
      },
    ],
    build: {
      write: false,
      lib: { entry: '/fixture/App.tsx', formats: ['es'], fileName: 'app' },
    },
  });
  expect(calls.transform.mock.calls.map(([, id]) => id).sort()).toEqual([
    '/fixture/App.tsx',
    '/fixture/Other.tsx',
  ]);
  expect(calls.load.mock.calls.map(([id]) => id)).toEqual(['\0virtual:xmob/solid-tracking']);
  expect(new Set(calls.resolveId.mock.calls.map(([id]) => id))).toEqual(
    new Set(['virtual:xmob/solid-tracking']),
  );
  const buildOutput = Array.isArray(result) ? result[0] : result;
  if (!('output' in buildOutput)) throw new Error('Expected a build output');
  const chunk = buildOutput.output[0];
  if (chunk.type !== 'chunk') throw new Error('Expected a JavaScript chunk');
  const url = 'data:text/javascript;base64,' + Buffer.from(chunk.code).toString('base64');
  expect((await import(url)).order).toEqual([
    'polyfills',
    'adapter',
    'tracking',
    'other',
    'app',
  ]);
});

test('auto-detects the Solid plugin and allows explicit overrides', async () => {
  for (const framework of [undefined, 'react', false] as const) {
    const plugin = xmob({ framework });
    const config = await resolveConfig(
      { configFile: false, plugins: [[{ name: 'solid' }], plugin] },
      'serve',
    );
    const adapter = framework === 'react' ? '@xmob/react' : '@xmob/solid';
    // Late discovery of the virtual runtime or constructor helpers can change
    // Vite's dependency URLs during hydration.
    expect(config.optimizeDeps.include?.filter((id) => id.startsWith('@xmob/'))).toEqual(
      framework === false ? [] : [adapter, adapter + '/runtime', '@xmob/core/model'],
    );
    if (framework === false) {
      expect(plugin).not.toHaveProperty('transform');
      continue;
    }
    expect(config.resolve.dedupe).toContain(adapter);
    const result = await transform('export const View = () => <b/>;', 'App.jsx', plugin);
    if (framework === undefined) {
      expect(result?.code).toContain('virtual:xmob/solid-tracking');
      expect(config.resolve.dedupe).toContain('solid-js');
    } else {
      expect(result?.code).toContain('useXmobObserver');
    }
  }
});

test('Vue only binds compiled components and Vue imports in client application code', async () => {
  const plugin = xmob({ framework: 'vue' });
  const config = await resolveConfig(
    { configFile: false, plugins: [plugin, { name: 'solid' }] },
    'serve',
  );
  expect(config.resolve.dedupe).toEqual(
    expect.arrayContaining(['vue', '@xmob/vue', '@xmob/core']),
  );
  expect(config.optimizeDeps.include).not.toContain('@xmob/vue/runtime');
  const source = `import { computed as derive, ref } from 'vue';
    import * as Vue from 'vue';
    export { watch as listen } from 'vue';
    const __xmobVue = derive(() => store.count);`;
  const script = await transform(source, '/src/store.ts', plugin);
  expect(script?.code.match(/virtual:xmob\/vue/g)).toHaveLength(3);
  expect(script?.code).not.toContain('bindComponent');
  const sfc = source + '\nexport default { render() { return __xmobVue.value } };';
  const result = (await transform(sfc, '/src/App.vue', plugin))!;
  expect(result.code).toContain('bindComponent as __xmobVue_');
  expect(result.map.sourcesContent).toEqual([sfc]);
  expect(await transform(result.code, '/src/App.vue', plugin)).toBeUndefined();
  expect(await hook(plugin, 'transform')(sfc, '/src/App.vue', { ssr: true })).toBeUndefined();
  for (const id of [
    '/src/App.vue?raw',
    '/src/App.vue?vue&type=style',
    '/node_modules/a/App.vue',
  ])
    expect(await transform(sfc, id, plugin)).toBeUndefined();
  for (const code of [
    "import type { computed } from 'vue';",
    "import { ref as watch } from 'vue';",
    "import { computed } from '@xmob/core';",
  ])
    expect(await transform(code, '/src/store.ts', plugin)).toBeUndefined();
});

test('is opt-in for bare MobX aliases and dedupes the core runtime', async () => {
  expect(namedXmob).toBe(xmob);
  const aliasOnly = xmob({ framework: false, compat: ['mobx', 'mobx-solid'] });
  for (const name of ['resolveId', 'load', 'transform'])
    expect(aliasOnly).not.toHaveProperty(name);

  for (const [plugin, expected] of [
    [xmob(), {}],
    [aliasOnly, { mobx: expect.stringMatching(/[/\\]mobx\.js$/), 'mobx-solid': '@xmob/solid' }],
    [
      xmob({ compat: true }),
      {
        mobx: expect.stringMatching(/[/\\]mobx\.js$/),
        'mobx-solid': '@xmob/solid',
        'mobx-react-lite': '@xmob/react',
      },
    ],
  ] as const) {
    const config = await resolveConfig(
      mergeConfig(
        { configFile: false, plugins: [plugin] },
        {
          resolve: { alias: { '@app': '/app' }, dedupe: ['react'] },
        },
      ),
      'serve',
    );
    expect(config.resolve.dedupe).toEqual(expect.arrayContaining(['react', '@xmob/core']));
    expect(config.resolve.alias).toContainEqual({ find: '@app', replacement: '/app' });
    const keys = [
      'mobx',
      'mobx-solid',
      'mobx-react-lite',
      'mobx/utils',
      'mobx-solid/di',
      'mobx-react-lite/dist',
      'mobx-state-tree',
    ];
    const matches = keys.flatMap((id) =>
      config.resolve.alias
        .filter(({ find }) => find instanceof RegExp && find.test(id))
        .map(({ replacement }) => [id, replacement]),
    );
    const aliases = Object.fromEntries(matches);
    expect(aliases).toEqual(expected);
    // Vite's optimizer resolves imports inside third-party packages without
    // running the plugin's virtual module loader.
    if (aliases.mobx) expect(isAbsolute(aliases.mobx)).toBe(true);
  }
});
test.each(['react', 'solid'] as const)(
  'binds core components only to the selected %s runtime',
  async (framework) => {
    const plugin = xmob({ framework });
    const code = `import { component as define, observer as wrap } from '@xmob/core';
    function View(model: Screen) { return <b>{model.title}</b> }
    const ScreenView = define(Screen, View);
    export const App = wrap(() => <ScreenView />);`;
    const result = (await transform(code, '/src/App.tsx', plugin))!;
    expect(result.code).toContain('from "virtual:xmob/core"');
    expect(result.code).not.toContain('useXmobObserver');
    expect(result.map.sourcesContent).toEqual([code]);
    expect(await transform(result.code, '/src/App.tsx', plugin)).toBeUndefined();
    const resolved = await hook(plugin, 'resolveId')('virtual:xmob/core', '/src/App.tsx', {
      isEntry: false,
      attributes: {},
    });
    expect(resolved).toBe('\0virtual:xmob/core');
    const bound = await hook(plugin, 'load')(String(resolved));
    expect(bound).toContain("from '@xmob/" + framework + "/runtime'");
    expect(bound).not.toContain(framework === 'react' ? '@xmob/solid' : '@xmob/react');
  },
);

test('binds namespaces and barrel re-exports, leaving types and other modules alone', async () => {
  for (const code of [
    "import * as x from '@xmob/core'; export const App = x.component(Model, view);",
    "export { component as screen } from '@xmob/core';",
    "export { observer } from '@xmob/core';",
    "export * from '@xmob/core';",
    "export * as xmob from '@xmob/core';",
    "export * /* public API */ from '@xmob/core';",
    "import * // namespace\n as x from '@xmob/core';",
  ]) {
    const result = await transform(code, '/src/barrel.ts');
    expect(result?.code).toContain('virtual:xmob/core');
    expect(await transform(result!.code, '/src/barrel.ts')).toBeUndefined();
  }
  for (const code of [
    "import type { component } from '@xmob/core';",
    "import { type component, observable } from '@xmob/core';",
    "export type * from '@xmob/core';",
    "export { type observer, action } from '@xmob/core';",
    "import { observable as component } from '@xmob/core';",
    "import { component } from './other';",
    'export const demo = "import * as x from \'@xmob/core\';";',
  ])
    expect(await transform(code, '/src/barrel.ts')).toBeUndefined();
});

test.each(['react', 'solid'] as const)(
  'defers only discarded constructor calls and preserves full chains in %s',
  async (framework) => {
    const code = `'use strict';
      const __xmobTimer = 1;
      export class Store {
        constructor(readonly id: string, __xmobRequest: string) {
          const __xmobFetch = '/api/';
          if (id) void window.fetch(__xmobFetch + id)
            .then(r => r.json()).then(show).catch(error).finally(done);
          (globalThis.fetch(__xmobRequest) as Promise<Response>).then(success);
          fetch(url);
          setTimeout(work, __xmobTimer, id);
          globalThis.setInterval(() => fetch(url), 100);
        }
      }`;
    const plugin = xmob({ framework });
    const result = (await transform(code, '/src/store.ts', plugin))!;
    expect(result.map.sourcesContent).toEqual([code]);
    expect(result.code).toMatch(/^'use strict';/);
    expect(result.code.match(/from '@xmob\/core\/model'/g)).toHaveLength(1);
    expect(result.code).toContain('mountFetch as __xmobFetch1');
    expect(result.code).toContain('mountTimer as __xmobTimer1');
    expect(result.code).toContain(
      'void __xmobFetch1(__xmobRequest1 => __xmobRequest1(window.fetch.bind(window))',
    );
    expect(result.code).toContain('.then(show).catch(error).finally(done))');
    expect(result.code).toContain(
      '__xmobRequest1(globalThis.fetch.bind(globalThis))(__xmobRequest)',
    );
    expect(result.code).toContain('__xmobRequest1(fetch)(url)');
    expect(result.code).toContain('__xmobTimer1(() => setTimeout(work, __xmobTimer, id))');
    expect(result.code).toContain(
      '__xmobTimer1(() => globalThis.setInterval(() => fetch(url), 100), true)',
    );
    await compile(result.code, { loader: 'ts', format: 'esm' });
    expect(await transform(result.code, '/src/store.ts', plugin)).toBeUndefined();
  },
);

test('does not move consumed results, custom clients, shadowed names or nested callbacks', async () => {
  const code = `import { setInterval } from 'node:timers';
    export class Store {
      value = fetch(url);
      static { setTimeout(task, 100); }
      constructor() {
        const promise = fetch(url);
        this.timer = setTimeout(task, 100);
        this.client.fetch(url);
        client.setTimeout(task, 100);
        setInterval(task, 100);
        fetch(url).custom();
        use(fetch(url));
        autorun(() => { fetch(url); });
        this.handle = () => { window.setInterval(task, 100); };
        if (x) { const fetch = client.fetch; fetch(url); }
        class Inner { static { fetch(url); } }
      }
      onMount() { fetch(url); }
      run() { setTimeout(task, 100); }
    }
    class Local {
      constructor(fetch, window, globalThis, setTimeout) {
        fetch(url); window.fetch(url); globalThis.setInterval(task); setTimeout(task);
      }
    }
    class Params {
      constructor(private readonly fetch: Client, public window = client) {
        fetch(url); window.setTimeout(task);
      }
    }
    fetch(url);
    setTimeout(task);
  `;
  expect(await transform(code, '/src/worker.ts')).toBeUndefined();
});

test('constructor helpers work with decorators, JSX and the existing file filters', async () => {
  const source = `import { component, observable } from '@xmob/core';
    class Model {
      @observable accessor count = 0;
      constructor() { setTimeout(() => this.count++, 10); }
    }
    export const View = component(Model, model => <p>{model.count}</p>);`;
  for (const framework of ['react', 'solid'] as const) {
    const result = (await transform(source, '/src/App.tsx', xmob({ framework })))!;
    expect(result.code).toContain('mountTimer');
    expect(result.code).toContain('virtual:xmob/core');
    expect(result.map.sourcesContent).toEqual([source]);
    await compile(result.code, { loader: 'tsx', jsx: 'automatic' });
  }
  const plain = 'class Store { constructor() { fetch(url); } }';
  for (const id of [
    '/src/store.ts?raw',
    '/src/store.ts?worker',
    '/src/node_modules/store.js',
    '/src/store.d.ts',
  ])
    expect(await transform(plain, id)).toBeUndefined();
});

test('dynamic lookups in a MobX compatibility namespace keep DI out of a store bundle', async () => {
  const entry = '/fixture/compat.js';
  const result = await build({
    configFile: false,
    logLevel: 'silent',
    plugins: [
      xmob({ framework: false, compat: ['mobx'] }),
      {
        name: 'compat-fixture',
        resolveId(id) {
          if (id === entry) return entry;
        },
        load(id) {
          if (id === entry)
            return `
            import * as mobx from 'mobx';
            import { $mobx, _getGlobalState, _isComputingDerivation } from 'mobx';
            import {observable} from '@xmob/core';
            export const lookup = key => mobx[key];
            export {observable, $mobx, _getGlobalState, _isComputingDerivation};
          `;
        },
      },
    ],
    build: { write: false, lib: { entry, formats: ['es'], fileName: 'compat' } },
  });
  const output = Array.isArray(result) ? result[0] : result;
  if (!('output' in output)) throw Error('Expected output');
  const chunk = output.output[0];
  if (chunk.type !== 'chunk') throw Error('Missing entry chunk');
  // A subscription can find an existing owner without importing the injector.
  expect(chunk.code).not.toMatch(/@xmob\/(?:\d+\/)?di/);
  expect(
    Object.keys(chunk.modules).filter(
      (path) => path.endsWith('/core/dist/di.js') && chunk.modules[path].renderedLength,
    ),
  ).toEqual([]);
  const compiled = await import(
    'data:text/javascript;base64,' + Buffer.from(chunk.code).toString('base64')
  );
  expect(compiled.lookup('observable')).toBe(compiled.observable);
  // Third-party helpers such as yummies/mobx statically import these hooks.
  const core = await import('@xmob/core');
  for (const key of ['$mobx', '_getGlobalState', '_isComputingDerivation']) {
    expect(core).not.toHaveProperty(key);
    expect(compiled.lookup(key)).toBe(compiled[key]);
  }
  for (const key of ['signal', 'refBox']) {
    expect(core).not.toHaveProperty(key);
    expect(compiled.lookup(key)).toBeUndefined();
  }
  const count = core.observable.box(1);
  const log: number[] = [];
  const stop = core.autorun(() => {
    expect(compiled._isComputingDerivation()).toBe(true);
    log.push(count.get());
  });
  try {
    expect(compiled._isComputingDerivation()).toBe(false);
    const graph = compiled._getGlobalState();
    const derived = core.computed(() => ({ count: count.get() }));
    const cached = core.runInAction(() => {
      count.set(2);
      const current = derived.get();
      expect(log).toEqual([1]);

      // yummies/mobx flushPendingReactions drains the queue inside an action.
      const saved = graph.inBatch;
      expect(saved).toBeGreaterThan(0);
      graph.inBatch = 0;
      try {
        graph.isRunningReactions = true;
        expect(compiled._getGlobalState().inBatch).toBe(0);
        for (const pending of graph.pendingReactions.splice(0)) pending.runReaction_();
      } finally {
        graph.isRunningReactions = false;
        graph.inBatch = saved;
      }
      expect(graph.inBatch).toBe(saved);
      expect(log).toEqual([1, 2]);
      expect(derived.get()).toBe(current);
      return current;
    });
    expect(graph.inBatch).toBe(0);
    expect(derived.get()).not.toBe(cached);
    expect(log).toEqual([1, 2]);
  } finally {
    stop();
  }
  const di = await import('@xmob/core/di');
  for (const key of Object.keys(core)) {
    if (key in di) expect(compiled.lookup(key)).toBeUndefined();
    else expect(compiled.lookup(key), key).toBeDefined();
  }
});

test.each(['react', 'solid'] as const)(
  'binds inject methods in %s views with aliases, namespaces and conditional reads',
  async (framework) => {
    const source = `'use client';
      import { component, inject as read, observer } from '@xmob/core';
      import * as di from '@xmob/core/di';
      const __xmobInject = 0, useXmobInjection = 1, useXmobInjectedObserver = 2;
      export function Subcomp(props) {
        'use strict';
        if (!props.show) return null;
        const model = read.get(Status, { self: true });
        const parent = di.inject.optional(Status, { skipSelf: true });
        const cart = read.scoped(Cart);
        const session = read.singleton(Session);
        const create = read.factory(Product);
        const open = read.lazy(() => import('./dialog'));
        return <button onClick={() => model.reset()}>{model.label}{di.inject.get(Time).seconds}</button>;
      }
      export const Inline = () => <>{di['inject'].get(Status).label}</>;
      export const Wrapped = observer(() => <p>{read.get(Status).seconds}</p>);
      export const Badge = component(Status, () => <output>{read.get(Status).label}<Subcomp /></output>);
      export default () => <b>{(read.get)(Status).seconds}</b>;`;
    const plugin = xmob({ framework });
    const result = (await transform(source, 'Badge.tsx', plugin))!;
    expect(result.code).toMatch(/^'use client';/);
    const helper = framework === 'react' ? 'useXmobInjectedObserver1' : 'useXmobInjection1';
    expect(result.code).toContain('return ' + helper + '(__xmobInject1 => {');
    expect(result.code).toContain('const model = __xmobInject1.get(Status, { self: true })');
    expect(result.code).toContain('__xmobInject1.get(Time).seconds');
    expect(result.code).toContain('__xmobInject1.optional(Status, { skipSelf: true })');
    expect(result.code).toContain('__xmobInject1.scoped(Cart)');
    expect(result.code).toContain('__xmobInject1.singleton(Session)');
    expect(result.code).toContain('__xmobInject1.factory(Product)');
    expect(result.code).toContain("__xmobInject1.lazy(() => import('./dialog'))");
    expect(result.code).toContain('observer(() => useXmobInjection1(');
    expect(result.code).toContain('component(Status, () => useXmobInjection1(');
    expect(result.code).toContain('(__xmobInject1.get)(Status).seconds');
    expect(result.code).toContain('<>{__xmobInject1.get(Status).label}</>');
    expect(result.code).not.toContain('useXmobObserver(');
    expect(result.code.match(/from '@xmob\/(?:react|solid)\/runtime'/g)).toHaveLength(1);
    expect(result.code).toContain("from '@xmob/" + framework + "/runtime'");
    expect(result.map.sourcesContent).toEqual([source]);
    expect(await transform(result.code, 'Badge.tsx', plugin)).toBeUndefined();
    await compile(result.code, { loader: 'tsx', jsx: 'automatic' });
  },
);

test.each(['react', 'solid'] as const)(
  'binds inline and named fallback views only in xmob components for %s',
  async (framework) => {
    const source = `import { component as bind, inject } from '@xmob/core';
      import * as core from '@xmob/core';
      const Loader = () => inject.get(Label);
      export const Page = bind(PageModel, view, { fallback: Loader });
      export const Inline = core.component(PageModel, view, {
        ['fallback']: props => <b>{props.id}{inject.get(Title)}</b>
      } as const);
      export const Other = external(PageModel, view, {
        fallback: () => <i>{inject.get(OtherTitle)}</i>
      });`;
    const plugin = xmob({ framework });
    const result = (await transform(source, 'App.tsx', plugin))!;
    expect(result.code).toContain('__xmobInject.get(Label)');
    expect(result.code).toContain('__xmobInject.get(Title)');
    expect(result.code).toContain('fallback: () => <i>{inject.get(OtherTitle)}</i>');
    expect(await transform(result.code, 'App.tsx', plugin)).toBeUndefined();
  },
);

test('React tracks inline component fallbacks without any dependency reads', async () => {
  const source = `import { component } from '@xmob/core';
    export const Page = component(Model, render, { fallback: () => <i>{status.text}</i> });`;
  const result = (await transform(source))!;
  expect(result.code).toContain('fallback: () => useXmobObserver(() => <i>{status.text}</i>)');
  expect(await transform(result.code)).toBeUndefined();
});

test.each(['react', 'solid'] as const)(
  'declaring tokens and model decorators in a %s view needs no injection hook',
  async (framework) => {
    const source = `import { inject as read } from '@xmob/core';
      import * as di from '@xmob/core/di';
      export function View() {
        const key = read.token<string>('API_URL');
        const other = read['token']('other');
        const shared = di.inject.token.shared<string>('example/v1/url');
        const configure = read.model({ providers: [Cart] });
        const withRoot = di.inject['model']({ injector: root });
        return <span>{key.description}</span>;
      }`;
    const plugin = xmob({ framework });
    const result = await transform(source, 'View.tsx', plugin);
    expect(result?.code ?? source).not.toMatch(/useXmobInject|__xmobInject|useInjection/);

    const mixed = source.replace('key.description', 'di.inject.get(shared)');
    const code = (await transform(mixed, 'View.tsx', plugin))!.code;
    expect(code).toContain("read.token<string>('API_URL')");
    expect(code).toContain("read['token']('other')");
    expect(code).toContain("di.inject.token.shared<string>('example/v1/url')");
    expect(code).toContain('read.model({ providers: [Cart] })');
    expect(code).toContain("di.inject['model']({ injector: root })");
    expect(code).toContain('__xmobInject.get(shared)');
  },
);

test.each(['react', 'solid'] as const)(
  'leaves unrelated, shadowed and non-render injection in %s untouched',
  async (framework) => {
    const source = `import { inject } from '@xmob/core';
      import { inject as external } from 'other';
      import * as service from 'other';
      class Store {
        value = inject(Token);
        constructor() { inject(Token); }
      }
      function read() { return inject(Token); }
      function View({inject}) { return <b>{inject(Token)}</b>; }
      function Another() {
        class Local { value = inject(Token); }
        return <button onClick={() => inject(Token)}>{external(Token)}{service.inject(Token)}</button>;
      }
      async function Async() { return <>{inject(Token)}</> }
      function* Generator() { yield <>{inject(Token)}</> }
      export const element = <View />;`;
    const plugin = xmob({ framework });
    const result = (await transform(source, 'App.tsx', plugin))!;
    expect(result.code).not.toContain('/runtime');
    expect(result.code).not.toContain('__xmobInject');
    expect(result.code.match(/inject\(Token\)/g)).toHaveLength(9);
    const view =
      "import { inject } from '@xmob/core'; export default () => <span>{inject(Token)}</span>";
    for (const id of [
      'App.tsx?raw',
      'App.jsx?worker',
      '/node_modules/View.tsx',
      'App.tsx?url',
    ]) {
      expect(await transform(view, id, plugin)).toBeUndefined();
    }
  },
);

test('binds React memo and forwardRef and keeps the original hook order', async () => {
  const source = `import { memo, forwardRef, useState } from 'react';
    import { inject } from '@xmob/core';
    export const Row = memo(forwardRef((props, ref) => {
      const [show] = useState(true);
      if (!show) return null;
      return <span ref={ref}>{inject.get(Store).value}</span>;
    }));`;
  const result = (await transform(source))!;
  expect(result.code).toMatch(
    /return useXmobInjectedObserver\(__xmobInject => \{\s*const \[show\]/,
  );
  expect(result.code).toContain('if (!show) return null;');
  expect(result.code).toContain('ref={ref}>{__xmobInject.get(Store).value}');
  expect(await transform(result.code)).toBeUndefined();
});

test.each(['react', 'solid'] as const)(
  'binds direct %s model creation including parameters in the render body',
  async (framework) => {
    const source = `import { inject as make } from '@xmob/core/di';
      export function CartView() { return <span>{make(Cart, { id: 1 }).total}</span>; }`;
    const result = await transform(source, 'Cart.tsx', xmob({ framework }));
    expect(result!.code).toContain('__xmobInject(Cart, { id: 1 }).total');
  },
);

test('Vite preserves the product form as a separate dynamic import', async () => {
  const entry = resolve('examples/models/product-page.ts');
  const form = resolve('examples/models/product-form.ts');
  const result = await build({
    configFile: false,
    plugins: [xmob()],
    logLevel: 'silent',
    build: {
      write: false,
      lib: { entry, formats: ['es'] },
      target: 'es2022',
    },
  });
  const built = Array.isArray(result) ? result[0] : result;
  if (!('output' in built)) throw Error('No output');
  const chunks = built.output.filter((chunk) => chunk.type === 'chunk');
  const page = chunks.find((chunk) => entry in chunk.modules)!;
  const lazy = chunks.find((chunk) => form in chunk.modules)!;
  expect(lazy.isDynamicEntry).toBe(true);
  expect(page.dynamicImports).toContain(lazy.fileName);
  expect(page.imports).not.toContain(lazy.fileName);
  expect(form in page.modules).toBe(false);
});
