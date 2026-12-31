import { readFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import {
  defaultClientConditions,
  defaultServerConditions,
  searchForWorkspaceRoot,
  type EnvironmentOptions,
  type UserConfig,
} from 'vite';
import { commonJsEntries, type PackageEntries } from './commonjs.js';
import {
  findClosestPkgJsonPath,
  findDepPkgJsonPath,
  isDepExcluded,
  isDepIncluded,
} from 'vitefu';

interface Manifest {
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
  optionalDependencies?: Record<string, string>;
  peerDependencies?: Record<string, string>;
  type?: string;
  main?: string;
  exports?: unknown;
}

interface Package extends PackageEntries {
  name: string;
  parents: Set<Package>;
}

interface Alias {
  name: string;
  replacement: string;
}

export async function analyze(root: string, aliases: Alias[]) {
  const packages = new Map<string, Package>();
  const users = new Map(aliases.map(({ name }) => [name, new Set<Package>()]));

  // Cache real manifest paths; record reverse edges before traversing cyclic nested installs.
  async function visit(
    file: string,
    name: string,
    id: string,
    parent?: Package,
  ): Promise<void> {
    const seen = packages.get(file);
    if (seen) {
      if (parent) seen.parents.add(parent);
      return;
    }
    const pkg: Package = {
      name,
      id,
      dir: dirname(file),
      parents: new Set(parent ? [parent] : []),
    };
    packages.set(file, pkg);
    const manifest: Manifest = JSON.parse(await readFile(file, 'utf8'));
    pkg.type = manifest.type;
    pkg.main = manifest.main;
    pkg.exports = manifest.exports;
    const deps = Object.keys({
      ...manifest.dependencies,
      ...manifest.optionalDependencies,
      ...manifest.peerDependencies,
      ...(!id && manifest.devDependencies),
    });
    await Promise.all(
      deps.map(async (dep) => {
        const direct = users.get(dep);
        if (direct) {
          if (id) direct.add(pkg);
          return;
        }
        const child = await findDepPkgJsonPath(dep, pkg.dir);
        // Use Vite's parent > child syntax for nested dependencies.
        if (child) await visit(child, dep, id ? id + ' > ' + dep : dep, pkg);
      }),
    );
  }

  const roots = new Set([root, searchForWorkspaceRoot(root)]);
  await Promise.all(
    [...roots].map(async (dir) => {
      const file = await findClosestPkgJsonPath(dir);
      if (file) await visit(file, '', '');
    }),
  );

  const names = new Set<string>();
  const consumers = new Map<Package, Set<string>>();
  for (const { name, replacement } of aliases) {
    // Use the same Vite module for aliased adapters and direct imports.
    if (name !== 'mobx') names.add(replacement);
    const affected = users.get(name)!;
    for (const pkg of affected) {
      names.add(pkg.name);
      const adapters = consumers.get(pkg) ?? new Set<string>();
      if (name !== 'mobx') adapters.add(replacement);
      consumers.set(pkg, adapters);
      for (const parent of pkg.parents) if (parent.name) affected.add(parent);
    }
  }
  const packagesToInline = [...names].sort();
  const shared = ['@xmob/core', 'react'];
  if (users.has('mobx')) shared.push('@xmob/vite-plugin/legacy');
  const usesAlias = new RegExp(
    `\\brequire\\s*\\(\\s*['"](?:${aliases.map((a) => a.name).join('|')})['"]`,
  );
  async function candidates(conditions: readonly string[]) {
    const active = new Set([...conditions, 'import', 'default']);
    if (active.has('development|production')) {
      active.add(process.env.NODE_ENV === 'production' ? 'production' : 'development');
    }
    const entries = new Set<string>();
    for (const [pkg, adapters] of consumers) {
      const ids = await commonJsEntries(pkg, active, usesAlias);
      if (!ids.length) continue;
      for (const id of ids) entries.add(id);
      for (const adapter of adapters) entries.add(adapter);
    }
    return [...entries].sort();
  }

  function inlineRules(skip: string[], build = false) {
    const included = packagesToInline.filter((name) => !skip.includes(name));
    // The server may omit plugin devDependencies.
    if (build && users.has('mobx') && !skip.includes('@xmob/vite-plugin')) {
      included.push('@xmob/vite-plugin');
    }
    if (!included.length) return;

    // Match the last node_modules segment so nested unrelated packages stay external.
    const pattern = included
      .map((name) => name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
      .join('|');
    return [new RegExp('(?:^|/node_modules/)(?:' + pattern + ')(?:$|/(?!.*\\bnode_modules/))')];
  }

  async function server(
    options: EnvironmentOptions,
    build: boolean,
  ): Promise<EnvironmentOptions | undefined> {
    const external = options.resolve?.external;
    const skip = Array.isArray(external) ? external : [];
    const noExternal = inlineRules(skip, build);
    if (!noExternal) return;
    // Production bundling already converts CommonJS.
    if (build) return { resolve: { noExternal } };
    const deps = await candidates(options.resolve?.conditions ?? defaultServerConditions);
    const entries = deps.filter(
      (id) => !id.split(' > ').some((part) => isDepExcluded(part, skip)),
    );
    return {
      resolve: { noExternal },
      optimizeDeps: optimize(entries, [...shared, 'solid-js'], options.optimizeDeps),
    };
  }

  async function vitest(config: UserConfig & TestConfig) {
    const file = await findDepPkgJsonPath('vitest', root);
    const version: string | undefined =
      file && JSON.parse(await readFile(file, 'utf8')).version;
    // Set Vitest 4.0 inline deps early; pure ESM also needs aliases.
    const deps = config.test?.server?.deps;
    let inline: RegExp[] | undefined;
    if (version?.startsWith('4.0.') && deps?.inline !== true) {
      const skip = [config.ssr?.external, config.environments?.ssr?.resolve?.external].flatMap(
        (names) => (Array.isArray(names) ? names : []),
      );
      for (const name of deps?.external ?? []) if (typeof name === 'string') skip.push(name);
      inline = inlineRules(skip);
    }
    const server = inline && { deps: { inline } };
    const ssr = await candidates(
      config.environments?.ssr?.resolve?.conditions ??
        config.ssr?.resolve?.conditions ??
        defaultServerConditions,
    );
    const browser = await candidates(
      config.environments?.client?.resolve?.conditions ??
        config.resolve?.conditions ??
        defaultClientConditions,
    );
    if (!ssr.length && !browser.length) return server && { test: { server } };
    // Use only the version-specific browser optimizer key to avoid Vitest 5 warnings.
    const client = version && parseInt(version, 10) < 4 ? 'web' : 'client';
    const optimizer = config.test?.deps?.optimizer;
    const forTest = (entries: string[], options?: Optimizer) => {
      if (options?.enabled === false) return;
      // Preserve vite-plugin-solid browser conditions for DOM tests.
      if (entries.includes('@xmob/solid')) entries.push('solid-js', 'solid-js/web');
      const deps = optimize(entries, shared, options);
      if (deps) return { ...deps, enabled: true };
    };
    return {
      test: {
        server,
        deps: {
          optimizer: {
            ssr: forTest(ssr, optimizer?.ssr),
            [client]: forTest(browser, optimizer?.[client]),
          },
        },
      },
    };
  }
  return { server, vitest };
}

interface Optimizer {
  enabled?: boolean;
  include?: string[];
  exclude?: string[];
}

// Vitest reads SSR noExternal but disables the optimizer by default.
interface TestConfig {
  test?: {
    server?: { deps?: { inline?: true | (string | RegExp)[]; external?: (string | RegExp)[] } };
    deps?: { optimizer?: Partial<Record<'ssr' | 'client' | 'web', Optimizer>> };
  };
}

// Share the app runtime while respecting explicit optimizer choices.
function optimize(entries: string[], shared: string[], options?: Optimizer) {
  if (!entries.length) return;
  const include = entries.filter((id) => !isDepExcluded(id, options?.exclude ?? []));
  if (!include.length) return;
  const exclude = shared.filter((id) => !isDepIncluded(id, options?.include ?? []));
  return { include, exclude };
}
