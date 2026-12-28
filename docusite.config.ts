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
    { text: 'API', link: '/api' },
  ],
  sidebar: [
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
        { text: 'API by package', link: '/api' },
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
