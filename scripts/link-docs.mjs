import { deepStrictEqual } from 'node:assert';
import { existsSync, globSync, readFileSync, writeFileSync } from 'node:fs';
import { join, posix, sep } from 'node:path';
import config from '../docusite.config.ts';
import { translations } from '../docs/locales.ts';

const dist = 'docs/.vitepress/dist';

// Changing language preserves the URL fragment. Compare the rendered headings
// and old bookmarks, since VitePress generates some IDs from the heading text.
function structure(file) {
  const html = readFileSync(join(dist, file), 'utf8');
  const content = html.match(/<main\b[\s\S]*?<\/main>/)?.[0] ?? '';
  const ids = content.matchAll(/<(?:h[1-6]|span|div)\b[^>]*\sid="([^"]+)"/g);
  return {
    anchors: Array.from(ids, (match) => match[1]),
    // Check the rendered rows and cells, including tables with escaped pipes in types.
    tables: content.match(/<(?:table|tr|th|td)\b/g) ?? [],
  };
}

for (const file of globSync(['*.html', 'api/*.html', 'errors/*.html', 'changelog/*.html'], {
  cwd: dist,
})) {
  if (file === '404.html') continue;
  const original = structure(file);
  for (const lang of Object.keys(translations)) {
    const translated = join(lang, file);
    deepStrictEqual(
      structure(translated),
      original,
      'Mismatched sections or tables in ' + translated,
    );
  }
}

// Docusite moves errors/index.md to errors.md for AI readers. Its Markdown
// exports keep the original links, without the base URL or source link rewrite.
const source = config.sourceLinks.from + '/';
const pages = new Set(
  globSync('**/*.md', { cwd: dist }).map((path) => path.replaceAll(sep, '/')),
);
const full = join(dist, 'llms-full.txt');
let bundle = readFileSync(full, 'utf8');
for (const page of pages) {
  const file = join(dist, page);
  const text = readFileSync(file, 'utf8');
  const route = page.slice(0, -3);
  const directory = existsSync(join('docs', route, 'index.md')) ? route : posix.dirname(page);

  // Leave fenced examples, prompts, external links and in-page anchors intact.
  const linked = text.replace(
    /^```[\s\S]*?^```$|\]\(([^\s():#]+)(#[^\s)]*)?\)/gm,
    (original, path, hash = '') => {
      if (!path) return original;
      if (path.startsWith(source)) {
        return '](' + config.sourceLinks.target + '/' + path.slice(source.length) + hash + ')';
      }
      if (!path.endsWith('.md') && !path.endsWith('/')) return original;
      const dest = path.endsWith('/') ? path + 'index.md' : path;
      const name = posix
        .resolve('/', directory, dest)
        .slice(1)
        .replace(/\/index\.md$/, '.md');
      if (!pages.has(name)) throw Error('Missing Markdown target ' + path + ' in ' + page);
      return '](' + config.sitemap.hostname + name + hash + ')';
    },
  );
  if (linked === text) continue;
  if (!bundle.includes(text)) throw Error('Missing ' + page + ' in llms-full.txt');
  bundle = bundle.replace(text, () => linked);
  writeFileSync(file, linked);
}
writeFileSync(full, bundle);

// Keep the explicit heading IDs for cross-language links out of the index labels.
const index = join(dist, 'llms.txt');
writeFileSync(index, readFileSync(index, 'utf8').replace(/ \{#[^}\n]+\}(?=\]\()/g, ''));
