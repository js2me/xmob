import { computed, reaction, untracked } from '@xmob/core';
import { signal } from '@xmob/core/internal';
import { compile, match, parse, type ParamData } from 'path-to-regexp';
import { buildSearchString, type RawQuery } from './search.js';
import { createRouteQuery, encodeQuery, type QuerySchema } from './schema.js';
import { decodeField } from './query.js';
import type { Disposer, Location } from './history.js';
import { Lifetime, type Pending, type Snapshot } from './lifetime.js';
import type { NavigationOptions, Router, RouteOptions } from './types.js';
import { parsePath, withHash } from './url.js';

type Options = RouteOptions<string, QuerySchema, object, unknown>;
type Target = NavigationOptions<object> & { params?: Record<string, unknown> };
export interface Hit extends Snapshot {
  path: string;
  raw: ParamData;
}

export type PathHit = Omit<Hit, 'query'>;

export interface RouteOwner {
  router: Router;
  baseUrl: string;
  nextOrder(): number;
  refresh(): void;
  register(route: PathRoute): void;
  remove(route: PathRoute): void;
  report(error: unknown): void;
}

// Match the encoded pathname exposed by the URL API. Preserve escapes already
// present in literal segments so e.g. %20 never becomes %2520.
function encodePath(text: string) {
  return encodeURI(text)
    .replace(/%25([0-9a-f]{2})/gi, '%$1')
    .replace(/[?#]/g, encodeURIComponent);
}

function join(parent: string, path: string) {
  parent = parent.replace(/\/+$/, '');
  return parent + (path.startsWith('/') || path.startsWith('{') ? path : '/' + path);
}

export class PathRoute {
  readonly lifetime: Lifetime;
  readonly hit = signal<Hit | null>(null);
  readonly pending = signal<Pending>(undefined);
  readonly order: number;
  readonly depth: number;
  readonly pathDeclaration: string;
  readonly base: string;
  readonly descendants = signal<readonly PathRoute[]>([]);
  readonly meta: unknown;
  readonly isIndex: boolean;
  readonly cleanups: Disposer[] = [];
  disposed = false;
  private readonly schema;
  private readonly exact;
  private readonly prefix;
  private readonly build;
  private readonly opened;
  private readonly decoded;

  constructor(
    private owner: RouteOwner,
    path: string,
    readonly options: Options = {},
    readonly parent: PathRoute | null = null,
  ) {
    this.order = owner.nextOrder();
    this.depth = parent ? parent.depth + 1 : 0;
    this.pathDeclaration = join(parent?.pathDeclaration ?? '', path);
    this.schema = createRouteQuery(options.query, parent?.schema.fields);
    const base = options.baseUrl ?? parent?.base ?? owner.baseUrl;
    this.base = base ? parsePath(base).pathname.replace(/\/+$/, '') : '';
    this.meta = options.meta;
    this.isIndex = !!options.index;
    this.lifetime = new Lifetime(options);

    const pattern = parse(this.pathDeclaration.replace(/\/+$/, '') || '/', { encodePath });
    this.exact = match(pattern);
    this.prefix = match(pattern, { end: false });
    this.build = compile(pattern);
    this.opened = computed(() => {
      const hit = this.hit.get();
      return !!hit && (!this.options.checkOpened || this.options.checkOpened(hit));
    });
    this.decoded = decodeField(
      () => owner.router.query.data,
      (data) => this.schema.parse(data, parent?.query),
    );
  }

  watch() {
    if (this.options.checkOpened) {
      this.cleanups.push(
        reaction(
          () => this.isOpened,
          () => this.sync(),
          { onError: this.owner.report, manualCleanup: true },
        ),
      );
    }
  }

  get path() {
    return this.hit.get()?.path ?? null;
  }
  get params() {
    return this.hit.get()?.params ?? null;
  }
  get query(): Snapshot['query'] {
    return this.hit.get()?.query ?? this.decoded.get();
  }
  get signal() {
    return this.lifetime.active.get();
  }
  get isOpened() {
    return this.opened.get();
  }
  get isOpening() {
    return this.pending.get() === 'opening';
  }
  get isClosing() {
    return this.pending.get() === 'closing';
  }
  get children() {
    return this.descendants.get();
  }
  get hasOpenedChildren(): boolean {
    return this.children.some((child) => child.isOpened || child.hasOpenedChildren);
  }
  get isPathMatched() {
    return !!this.match(this.owner.router.location.pathname, true);
  }

  private match(pathname: string, prefix: boolean) {
    if (this.base && pathname !== this.base && !pathname.startsWith(this.base + '/'))
      return null;
    const path = pathname.slice(this.base.length) || '/';
    if (prefix && this.pathDeclaration === '/') return { path: '/', params: {} };
    try {
      return (prefix ? this.prefix : this.exact)(path) || null;
    } catch (error) {
      // A malformed percent escape in an incoming URL is a failed match.
      if (error instanceof URIError) return null;
      throw error;
    }
  }

  matchPath(path?: string) {
    const pathname =
      path === undefined ? this.owner.router.location.pathname : parsePath(path).pathname;
    const match = this.match(pathname, false);
    if (!match) return null;
    const params = this.options.params
      ? this.options.params(match.params, this.meta)
      : match.params;
    return params ? { path: match.path, params } : null;
  }

  resolve(location: Location, childParams?: ParamData): PathHit | null {
    let pathname = location.pathname;
    if (childParams) {
      // An optional parent segment must not swallow a child's first segment.
      // Use the child's captures to count segments, and keep the original URL
      // spelling (including escapes) for subsequent parent updates.
      const path = this.build(childParams);
      const end = path === '/' ? 1 : path.split('/').length;
      const prefix = pathname.slice(this.base.length).split('/').slice(0, end).join('/');
      pathname = pathname.slice(0, this.base.length) + (prefix || '/');
    }
    const match = this.match(pathname, false);
    if (!match) return null;
    const raw = match.params;
    const params = this.options.params ? this.options.params(raw, this.meta) : raw;
    if (!params) return null;
    return { path: match.path, raw, params, location };
  }

  withQuery(hit: PathHit, raw: RawQuery, parent?: Hit): Hit {
    const prev = this.hit.get();
    if (prev?.location === hit.location && prev.path === hit.path) return prev;
    return { ...hit, query: this.schema.parse(raw, parent?.query) };
  }

  sync() {
    this.lifetime.sync(this.isOpened ? this.hit.get() : null);
  }

  extend(path: string, options?: Options) {
    if (this.disposed) throw new Error('Route destroyed');
    const child = new PathRoute(this.owner, path, options, this);
    this.owner.register(child);
    return child;
  }

  private url(options: Target, current?: Hit) {
    const params: ParamData = Object.create(null);
    for (const [name, value] of Object.entries({ ...current?.raw, ...options.params })) {
      if (value != null)
        params[name] = Array.isArray(value) ? value.map(String) : String(value);
    }
    let path = this.base + (this.build(params) || '/');
    if (current) {
      const rest = current.location.pathname.slice(this.base.length + current.path.length);
      if (rest) path = path.replace(/\/$/, '') + '/' + rest.replace(/^\//, '');
    }
    const merge = options.mergeQuery ?? !!current;
    const query = {
      ...(merge && this.owner.router.query.data),
      ...encodeQuery(this.schema.fields, options.query ?? {}),
    };
    return (
      path + buildSearchString(query) + withHash(options.hash ?? current?.location.hash ?? '')
    );
  }

  createUrl(options: Target = {}) {
    return this.url(options);
  }

  open = async (options: Target = {}) => {
    if (this.disposed) return false;
    return this.owner.router.navigate({
      url: untracked(() => this.createUrl(options)),
      replace: options.replace,
      state: options.state,
    });
  };

  update = async (options: Target = {}) => {
    const active = untracked(() => this.isOpened && this.hit.get());
    if (!active) return false;
    return this.owner.router.navigate({
      url: untracked(() => this.url(options, active)),
      replace: options.replace ?? true,
      state: 'state' in options ? options.state : active.location.state,
    });
  };

  destroy = () => this.owner.remove(this);
}
