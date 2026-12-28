import { readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { glob } from 'tinyglobby';

export interface PackageEntries {
  id: string;
  dir: string;
  type?: string;
  main?: string;
  exports?: unknown;
  legacy?: string[];
  files?: string[];
}

// Vite imports each optimizer entry as ESM. A require-only branch of a dual
// package doesn't make the import branch CommonJS.
function importTarget(value: unknown, conditions: Set<string>): string | null | undefined {
  if (typeof value === 'string' || value === null) return value;
  if (!value || typeof value !== 'object') return;
  for (const [condition, target] of Object.entries(value)) {
    if (!Array.isArray(value) && !conditions.has(condition)) continue;
    const entry = importTarget(target, conditions);
    if (entry !== undefined) return entry;
  }
}

// Exact exports and more specific patterns, including null, take precedence.
function overrides(key: string, pattern: string, subpath: string) {
  const star = key.indexOf('*');
  if (star < 0) return key === subpath;
  const base = pattern.indexOf('*');
  return (
    (star > base || (star === base && key.length > pattern.length)) &&
    subpath.startsWith(key.slice(0, star)) &&
    subpath.endsWith(key.slice(star + 1))
  );
}

export async function commonJsEntries(
  pkg: PackageEntries,
  conditions: Set<string>,
  usesAlias: RegExp,
) {
  const { id, dir, exports, type, main } = pkg;
  const isCommonJs = (file: string) =>
    file.endsWith('.cjs') || (type !== 'module' && (!extname(file) || file.endsWith('.js')));
  const entries: string[] = [];
  if (!exports) {
    if (pkg.legacy) return pkg.legacy;
    // Older libraries expose sibling entry points without an exports map.
    // Avoid prebundling unrelated scripts such as build and test configs.
    const files = await glob('*.{js,cjs}', { cwd: dir, followSymbolicLinks: false });
    const entry = main?.replace(/^\.\//, '') ?? 'index.js';
    if ((main || files.includes(entry)) && isCommonJs(entry)) entries.push(id);
    for (const file of files) {
      if (!isCommonJs(file) || file === entry || file === entry + '.js') continue;
      if (!usesAlias.test(await readFile(join(dir, file), 'utf8'))) continue;
      entries.push(id + '/' + file);
      if (file.endsWith('.js')) entries.push(id + '/' + file.slice(0, -3));
    }
    pkg.legacy = entries;
    return entries;
  }

  const paths: [string, unknown][] =
    typeof exports === 'object' && Object.keys(exports).some((key) => key[0] === '.')
      ? Object.entries(exports)
      : [['.', exports]];
  for (const [path, target] of paths) {
    const file = importTarget(target, conditions);
    if (!file) continue;
    if (!path.includes('*')) {
      if (isCommonJs(file)) entries.push(id + path.slice(1));
      continue;
    }
    // Vite's glob expansion also includes the package root, which may not
    // exist, and cannot resolve a pattern inside a "parent > child" entry.
    if (!file.includes('*') || (!file.endsWith('*') && !isCommonJs(file))) continue;
    const [prefix, suffix] = file.slice(2).split('*');
    pkg.files ??= await glob('**/*.{js,cjs}', {
      cwd: dir,
      ignore: ['**/node_modules/**'],
      followSymbolicLinks: false,
    });
    for (const entry of pkg.files) {
      if (!isCommonJs(entry) || !entry.startsWith(prefix) || !entry.endsWith(suffix)) continue;
      const subpath = path.replace(
        '*',
        entry.slice(prefix.length, entry.length - suffix.length),
      );
      if (!paths.some(([key]) => overrides(key, path, subpath)))
        entries.push(id + subpath.slice(1));
    }
  }
  return entries;
}
