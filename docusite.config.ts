import { defineConfig } from 'docusite';

const base = '/xmob/';
const github = 'https://github.com/js2me/xmob';

export default defineConfig({
  title: 'xmob',
  description: 'MobX-style mutable stores for TypeScript, React and Solid.',
  base,
  head: [['link', { rel: 'stylesheet', href: base + 'theme.css' }]],
  sitemap: { hostname: 'https://js2me.github.io/xmob/' },
  github,
  logos: { main: '/public/logo.png' },
  colors: {
    light: ['#6538ab', '#45356c', '#975300'],
    dark: ['#b99aff', '#e0c7ff', '#ffe064'],
  },
  nav: [
    { text: 'Guide', link: '/getting-started' },
    { text: 'Examples', link: '/examples' },
    { text: 'API', link: '/api', activeMatch: '^/api(?:/|$)' },
  ],
  sidebar: {
    '/api': [
      {
        text: 'API reference',
        items: [
          { text: 'Overview', link: '/api' },
          { text: 'observable', link: '/api/observable' },
          { text: 'computed', link: '/api/computed' },
          { text: 'action', link: '/api/action' },
          { text: 'runInAction', link: '/api/run-in-action' },
          { text: 'autorun', link: '/api/autorun' },
          { text: 'reaction', link: '/api/reaction' },
          { text: 'when', link: '/api/when' },
        ],
      },
      {
        text: 'Stores',
        items: [
          { text: 'makeAutoObservable', link: '/api/make-auto-observable' },
          { text: 'makeObservable', link: '/api/make-observable' },
          { text: 'extendObservable', link: '/api/extend-observable' },
          { text: 'observable.box', link: '/api/observable-box' },
          { text: 'comparer', link: '/api/comparer' },
          { text: 'toJS', link: '/api/to-js' },
        ],
      },
      {
        text: 'Collections',
        items: [
          { text: 'observable.array', link: '/api/observable-array' },
          { text: 'observable.map', link: '/api/observable-map' },
          { text: 'observable.set', link: '/api/observable-set' },
          { text: 'Collection helpers', link: '/api/collection-helpers' },
        ],
      },
      {
        text: 'Async work and batching',
        items: [
          { text: 'flow', link: '/api/flow' },
          { text: 'transaction', link: '/api/transaction' },
          { text: 'untracked', link: '/api/untracked' },
          { text: 'configure', link: '/api/configure' },
        ],
      },
      {
        text: 'Inspection and tracking',
        items: [
          { text: 'isObservable and other checks', link: '/api/is-observable' },
          { text: 'createAtom', link: '/api/create-atom' },
          { text: 'Reaction', link: '/api/reaction-class' },
        ],
      },
      {
        text: 'Views and scopes',
        items: [
          { text: 'component', link: '/api/component' },
          { text: 'observer', link: '/api/observer' },
          { text: 'createModel', link: '/api/create-model' },
          { text: 'inject', link: '/api/inject' },
          { text: 'createInjector', link: '/api/create-injector' },
          { text: 'createModule', link: '/api/create-module' },
        ],
      },
      {
        text: 'Queries and routing',
        items: [
          { text: 'query', link: '/api/query' },
          { text: 'infiniteQuery', link: '/api/infinite-query' },
          { text: 'mutation', link: '/api/mutation' },
          { text: 'createQueryClient', link: '/api/create-query-client' },
          { text: 'createRouter', link: '/api/create-router' },
        ],
      },
    ],
    '/': [
      {
        text: 'Introduction',
        items: [
          { text: 'Getting started', link: '/getting-started' },
          { text: 'Live examples', link: '/examples' },
          { text: 'Migrating from MobX', link: '/migration' },
        ],
      },
      {
        text: 'Reactivity',
        items: [
          { text: 'Observable stores', link: '/stores' },
          { text: 'Collections and snapshots', link: '/collections' },
          { text: 'Actions and async work', link: '/actions' },
          { text: 'Computed values', link: '/computed' },
          { text: 'Reactions', link: '/reactions' },
        ],
      },
      {
        text: 'Views',
        items: [
          { text: 'Component models', link: '/models' },
          { text: 'React <ReactMark />', link: '/react' },
          { text: 'Solid <SolidMark />', link: '/solid' },
          { text: 'Server rendering and hydration', link: '/ssr' },
          { text: 'Vite plugin', link: '/vite' },
        ],
      },
      {
        text: 'Application structure',
        items: [
          { text: 'Choosing a lifetime', link: '/scopes' },
          { text: 'Dependency injection', link: '/di' },
          { text: 'Queries and mutations', link: '/queries' },
          { text: 'Generating an API client', link: '/queries-api' },
          { text: 'Routing and navigation', link: '/routing' },
          { text: 'Modular architecture', link: '/modules' },
        ],
      },
      {
        text: 'Reference',
        items: [
          { text: 'API reference', link: '/api' },
          { text: 'Custom observables', link: '/atoms' },
          { text: 'Chrome DevTools', link: '/devtools' },
          { text: 'Testing and troubleshooting', link: '/testing' },
        ],
      },
      {
        text: 'Error codes',
        collapsed: true,
        items: [
          { text: 'All error codes', link: '/errors/' },
          { text: '1 · xmob() needs Vite', link: '/errors/1' },
          { text: '2 · Circular reaction', link: '/errors/2' },
          { text: '3 · Circular computed', link: '/errors/3' },
          { text: '4 · No setter', link: '/errors/4' },
          { text: '5 · No observable', link: '/errors/5' },
          { text: '6 · Already observable', link: '/errors/6' },
          { text: '7 · Already destroyed', link: '/errors/7' },
          { text: '8 · No context', link: '/errors/8' },
          { text: '9 · Already resolved', link: '/errors/9' },
          { text: '10 · Circular provider', link: '/errors/10' },
          { text: '11 · No provider', link: '/errors/11' },
        ],
      },
    ],
  },
  search: 'local',
  sourceLinks: { from: '..', target: github + '/blob/main' },
  changelog: [
    { name: 'Core', path: 'packages/core/CHANGELOG.md' },
    { name: 'React', path: 'packages/react/CHANGELOG.md' },
    { name: 'Solid', path: 'packages/solid/CHANGELOG.md' },
    { name: 'Vite plugin', path: 'packages/vite-plugin/CHANGELOG.md' },
    { name: 'Chrome extension', path: 'packages/chrome-extension/CHANGELOG.md' },
  ],
});
