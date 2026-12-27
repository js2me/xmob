import type { QueryData, QueryInput, QuerySchema, QueryValues, RawQuery } from './codecs.js';
import type { Disposer, History, Location, Redirect } from './history.js';
import type { QueryParams } from './query.js';

export type InputParam = string | number | boolean;
type Simplify<T> = { [K in keyof T]: T[K] };

// Track optional groups separately from segment boundaries. A group can be
// nested or contain just part of a segment, e.g. /files/:name{.:ext}.
type Delimiter =
  | '/'
  | '.'
  | '-'
  | '{'
  | '}'
  | ':'
  | '*'
  | '\\'
  | '~'
  | '@'
  | ','
  | '='
  | '&'
  | ' '
  | ';'
  | '#'
  | '%'
  | '|';

type ReadKey<
  P extends string,
  Key extends string = '',
> = P extends `"${infer Quoted}"${infer Tail}`
  ? [Quoted, Tail]
  : P extends `${infer Char}${infer Tail}`
    ? Char extends Delimiter
      ? [Key, P]
      : ReadKey<Tail, `${Key}${Char}`>
    : [Key, ''];

type Param<Key extends string, Value, Groups extends unknown[]> = Groups extends []
  ? Record<Key, Value>
  : Partial<Record<Key, Value>>;

type PathFields<
  P extends string,
  V,
  Groups extends unknown[] = [],
  Fields = {},
> = string extends P
  ? Fields & Partial<Record<string, V | V[]>>
  : P extends `\\${infer _Escaped}${infer Tail}`
    ? PathFields<Tail, V, Groups, Fields>
    : P extends `{${infer Tail}`
      ? PathFields<Tail, V, [1, ...Groups], Fields>
      : P extends `}${infer Tail}`
        ? PathFields<Tail, V, Groups extends [1, ...infer Rest] ? Rest : [], Fields>
        : P extends `${infer Char}${infer Tail}`
          ? Char extends ':' | '*'
            ? ReadKey<Tail> extends [infer Key extends string, infer Rest extends string]
              ? PathFields<
                  Rest,
                  V,
                  Groups,
                  Fields & Param<Key, Char extends '*' ? V[] : V, Groups>
                >
              : never
            : PathFields<Tail, V, Groups, Fields>
          : Fields;

export type PathParams<P extends string> = Simplify<PathFields<P, string>>;
export type InputParams<P extends string> = Simplify<PathFields<P, InputParam>>;
export type ChildPath<P extends string, C extends string> = P extends `${infer Base}/`
  ? ChildPath<Base, C>
  : C extends `/${string}` | `{${string}`
    ? `${P}${C}`
    : `${P}/${C}`;

type Arguments<T> = {} extends T ? [options?: T] : [options: T];
type WithParams<P> = keyof P extends never
  ? { params?: never }
  : {} extends P
    ? { params?: P }
    : { params: P };
type Inherit<S, C> = Simplify<Omit<S, keyof C> & C>;

export interface UrlOptions<Q = QueryInput> {
  query?: Q;
  mergeQuery?: boolean;
  hash?: string;
}
export interface NavigationOptions<Q = QueryInput> extends UrlOptions<Q> {
  state?: unknown;
  replace?: boolean;
}
export interface Navigation extends NavigationOptions {
  url: string;
}

export interface PathMatch<P> {
  readonly path: string;
  readonly params: P;
}

export type GuardResult = void | boolean | Redirect;
export type Guard<T> = (context: T) => GuardResult | Promise<GuardResult>;

export interface RouteContext<P, Q> {
  readonly params: P;
  readonly query: Q;
  readonly location: Location;
  readonly signal: AbortSignal;
}

export interface RouteHooks<P, Q> {
  beforeOpen?: Guard<RouteContext<P, Q>>;
  beforeClose?: Guard<RouteContext<P, Q>>;
  afterOpen?: (context: RouteContext<P, Q>) => void | Disposer;
  afterUpdate?: (context: RouteContext<P, Q>) => void;
  afterClose?: (context: RouteContext<P, Q>) => void;
}

export interface RouteOptions<
  P extends string,
  S extends QuerySchema = {},
  Output extends object = PathParams<P>,
  Meta = unknown,
  Parent extends QuerySchema = {},
> extends RouteHooks<NoInfer<Output>, QueryData<Inherit<Parent, NoInfer<S>>>> {
  query?: S;
  baseUrl?: string;
  meta?: Meta;
  index?: boolean;
  signal?: AbortSignal;
  params?: (raw: PathParams<P>, meta: NoInfer<Meta>) => Output | null | false;
  checkOpened?: (
    context: PathMatch<NoInfer<Output>> & {
      query: QueryData<Inherit<Parent, NoInfer<S>>>;
      location: Location;
    },
  ) => boolean;
}

export interface RouteState {
  readonly isOpened: boolean;
  readonly isOpening: boolean;
  readonly isClosing: boolean;
  readonly isIndex: boolean;
  readonly meta: unknown;
  readonly signal: AbortSignal | undefined;
  destroy(): void;
}

export interface MatchedRoute extends RouteState {
  readonly pathDeclaration: string;
  readonly path: string | null;
  readonly params: object | null;
  readonly query: object;
  readonly parent: MatchedRoute | null;
  readonly children: readonly MatchedRoute[];
  readonly hasOpenedChildren: boolean;
  readonly isPathMatched: boolean;
}

type UrlArgs<P extends string, S extends QuerySchema> = WithParams<InputParams<P>> &
  UrlOptions<QueryValues<S>>;
type OpenArgs<P extends string, S extends QuerySchema> = WithParams<InputParams<P>> &
  NavigationOptions<QueryValues<S>>;
export type UpdateOptions<P extends string, S extends QuerySchema> = NavigationOptions<
  QueryValues<S>
> & { params?: keyof InputParams<P> extends never ? never : Partial<InputParams<P>> };

export interface Route<
  P extends string,
  S extends QuerySchema = {},
  Output extends object = PathParams<P>,
  Meta = unknown,
> extends MatchedRoute {
  readonly pathDeclaration: ChildPath<'', P>;
  readonly params: Output | null;
  readonly query: QueryData<S>;
  readonly meta: Meta;
  matchPath(path?: string): PathMatch<Output> | null;
  createUrl(...args: Arguments<UrlArgs<P, S>>): string;
  open(...args: Arguments<OpenArgs<P, S>>): Promise<boolean>;
  update(options?: UpdateOptions<P, S>): Promise<boolean>;
  extend<
    C extends string,
    Q extends QuerySchema = {},
    R extends object = PathParams<ChildPath<P, C>>,
    M = unknown,
  >(
    path: C,
    options?: RouteOptions<ChildPath<P, C>, Q, R, M, S>,
  ): Route<ChildPath<P, C>, Inherit<S, Q>, R, M>;
}

export interface VirtualOptions<P extends object = {}, M = unknown> extends RouteHooks<
  P,
  RawQuery
> {
  meta?: M;
  signal?: AbortSignal;
  index?: boolean;
  initialParams?: P;
  checkOpened?: (route: VirtualRoute<P, M>) => boolean;
  open?: Guard<RouteContext<P, RawQuery>>;
  close?: Guard<RouteContext<P, RawQuery>>;
}
export interface VirtualRoute<P extends object = {}, M = unknown> extends RouteState {
  readonly params: P | null;
  readonly query: RawQuery;
  readonly meta: M;
  open(...args: Arguments<WithParams<P>>): Promise<boolean>;
  close(): Promise<boolean>;
}

export interface Navigable {
  readonly isIndex?: boolean;
  readonly canNavigate?: boolean;
  readonly hasOpenedChildren?: boolean;
  readonly isOpened: boolean;
  open(...args: any[]): Promise<boolean>;
}
export type RouteCollection = readonly Navigable[] | Record<string, Navigable>;
export interface RouteGroup<
  T extends RouteCollection,
  I extends Navigable | undefined = undefined,
> {
  readonly routes: T;
  readonly indexRoute: I extends Navigable ? I : Navigable | undefined;
  readonly canNavigate: boolean;
  readonly isOpened: boolean;
  open(
    ...args: I extends Navigable ? Parameters<I['open']> : [options?: object]
  ): Promise<boolean>;
}

export interface RouterOptions {
  history?: History;
  baseUrl?: string;
  signal?: AbortSignal;
  onError?: (error: unknown) => void;
}

export interface Router extends Disposable {
  readonly history: History;
  readonly location: Location;
  readonly query: QueryParams;
  readonly matches: readonly (MatchedRoute | VirtualRoute<any>)[];
  readonly isNotFound: boolean;
  readonly ready: Promise<boolean>;
  route<
    P extends string,
    S extends QuerySchema = {},
    Output extends object = PathParams<P>,
    M = unknown,
  >(
    path: P,
    options?: RouteOptions<P, S, Output, M>,
  ): Route<P, S, Output, M>;
  virtual<P extends object = {}, M = unknown>(
    options?: VirtualOptions<P, M>,
  ): VirtualRoute<P, M>;
  group<T extends RouteCollection, I extends Navigable | undefined = undefined>(
    routes: T,
    options?: { index?: I },
  ): RouteGroup<T, I>;
  start(): Promise<boolean>;
  navigate(options: Navigation): Promise<boolean>;
  back(): Promise<boolean>;
  forward(): Promise<boolean>;
  go(delta: number): Promise<boolean>;
  destroy(): void;
}
