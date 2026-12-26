import { defineConfig } from 'docusite';

const github = 'https://github.com/js2me/xmob';
const guides = [
  { text: 'Getting started', link: '/getting-started' },
  { text: 'Migrating from MobX', link: '/migration' },
  { text: 'Models and services', link: '/scopes' },
];

export default defineConfig({
  title: 'xmob',
  description: 'MobX-style mutable stores for TypeScript, React and Solid.',
  base: '/xmob/',
  sitemap: { hostname: 'https://js2me.github.io/xmob/' },
  github,
  logos: { main: '/public/logo.png' },
  colors: {
    light: ['#6538ab', '#45356c', '#975300'],
    dark: ['#b99aff', '#e0c7ff', '#ffe064'],
  },
  nav: guides,
  sidebar: [{ text: 'Guides', items: guides }],
  search: 'local',
  sourceLinks: { from: '..', target: github + '/blob/main' },
  changelog: [
    { name: 'Core', path: 'packages/core/CHANGELOG.md' },
    { name: 'React', path: 'packages/react/CHANGELOG.md' },
    { name: 'Solid', path: 'packages/solid/CHANGELOG.md' },
    { name: 'Vite plugin', path: 'packages/vite-plugin/CHANGELOG.md' },
  ],
});
