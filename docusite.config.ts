import { readFileSync } from 'node:fs';
import { defineConfig } from 'docusite';
import type { DefaultTheme, EnhanceAppContext, UserConfig } from 'vitepress';
import { groups, translations } from './docs/locales.ts';

const base = '/xmob/';
const github = 'https://github.com/js2me/xmob';

// Docusite inlines runtimeScript in the theme's enhanceApp({ app, router }).
declare const app: EnhanceAppContext['app'];

function sidebar(prefix: string, labels: typeof groups) {
  // Reuse each page's H1 so the translated sidebar stays in sync with the guide.
  function page(path: string, text?: string) {
    const link = prefix + '/' + path;
    if (!text) {
      const source = readFileSync('docs' + link + '.md', 'utf8');
      text = source.match(/^# (.+?)(?: \{#[^}]+\})?$/m)?.[1];
      if (!text) throw Error('Missing page title in ' + link);
      text = text.replace(/^xmob (\d+) — /, '$1 · ');
    }
    return { text, link };
  }

  function api(text: string, ...names: string[]) {
    return { text, items: names.map((name) => page('api/' + name)) };
  }

  return {
    [prefix + '/api']: [
      {
        text: labels.api,
        items: [
          page('api', labels.overview),
          page('api/observable'),
          page('api/computed'),
          page('api/action'),
          page('api/run-in-action'),
          page('api/autorun'),
          page('api/reaction'),
          page('api/when'),
        ],
      },
      api(
        labels.stores,
        'make-auto-observable',
        'make-observable',
        'extend-observable',
        'observable-box',
        'comparer',
        'to-js',
      ),
      api(
        labels.collections,
        'observable-array',
        'observable-map',
        'observable-set',
        'collection-helpers',
      ),
      api(labels.async, 'flow', 'transaction', 'untracked', 'configure'),
      {
        text: labels.tracking,
        items: [
          page('api/is-observable', labels.checks),
          page('api/create-atom'),
          page('api/reaction-class'),
        ],
      },
      api(
        labels.services,
        'component',
        'observer',
        'create-model',
        'inject',
        'create-injector',
        'create-module',
      ),
      api(
        labels.requests,
        'query',
        'infinite-query',
        'mutation',
        'create-query-client',
        'create-router',
      ),
    ],
    [prefix + '/']: [
      {
        text: labels.introduction,
        items: [page('getting-started'), page('examples'), page('migration')],
      },
      {
        text: labels.reactivity,
        items: [
          page('stores'),
          page('collections'),
          page('actions'),
          page('computed'),
          page('reactions'),
        ],
      },
      {
        text: labels.components,
        items: [
          page('models'),
          page('react', 'React <ReactMark />'),
          page('solid', 'Solid <SolidMark />'),
          page('vue', 'Vue <VueMark />'),
          page('ssr'),
          page('vite'),
        ],
      },
      {
        text: labels.structure,
        items: [
          page('scopes'),
          page('di'),
          page('queries'),
          page('queries-api'),
          page('routing'),
          page('modules'),
        ],
      },
      {
        text: labels.reference,
        items: [page('api'), page('atoms'), page('devtools'), page('testing')],
      },
      {
        text: labels.errors,
        collapsed: true,
        items: [
          page('errors/', labels.allErrors),
          ...Array.from({ length: 12 }, (_, i) => page('errors/' + (i + 1))),
        ],
      },
    ],
  };
}

const sidebars = sidebar('', groups);
const locales: UserConfig<DefaultTheme.Config>['locales'] = {
  root: {
    label: 'English',
    lang: 'en',
    head: [['meta', { property: 'og:locale', content: 'en_US' }]],
  },
};
for (const [lang, ui] of Object.entries(translations)) {
  const prefix = '/' + lang;
  Object.assign(sidebars, sidebar(prefix, ui.groups));
  locales[lang] = {
    label: ui.label,
    lang,
    link: prefix + '/',
    description: ui.description,
    head: [
      ['meta', { property: 'og:locale', content: ui.locale }],
      ['meta', { property: 'og:description', content: ui.description }],
      ['meta', { name: 'twitter:description', content: ui.description }],
    ],
    themeConfig: {
      ...ui.theme,
      nav: [
        { text: ui.guide, link: prefix + '/getting-started' },
        { text: ui.examples, link: prefix + '/examples' },
        { text: 'API', link: prefix + '/api', activeMatch: '^' + prefix + '/api(?:/|$)' },
        { text: 'CHANGELOG', link: prefix + '/changelog' },
        { text: ui.ai + ' 🤖', link: base + 'llms.txt' },
      ],
      outline: { level: [1, 5], label: ui.outline },
      search: { provider: 'local', options: { translations: ui.search } },
    },
  };
}

export default defineConfig({
  title: 'xmob',
  description: 'xmob is a library for reactive state management in TypeScript applications.',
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
  sidebar: sidebars,
  search: 'local',
  // Skip the frontmatter-only home pages and the shared English release notes.
  llms: {
    ignoreFiles: Object.keys(translations).flatMap((lang) => [
      lang + '/index.md',
      lang + '/changelog.md',
      lang + '/changelog/**',
    ]),
  },
  siteConfigOverrides: { locales },
  runtimeScript: () => {
    void import('./docs/controls.ts').then(({ localizeControls }) => localizeControls(app));
  },
  sourceLinks: { from: '..', target: github + '/blob/main' },
  changelog: [
    { name: 'Core', path: 'packages/core/CHANGELOG.md' },
    { name: 'React', path: 'packages/react/CHANGELOG.md' },
    { name: 'Solid', path: 'packages/solid/CHANGELOG.md' },
    { name: 'Vue', path: 'packages/vue/CHANGELOG.md' },
    { name: 'Vite plugin', path: 'packages/vite-plugin/CHANGELOG.md' },
    { name: 'Chrome extension', path: 'packages/chrome-extension/CHANGELOG.md' },
  ],
});
