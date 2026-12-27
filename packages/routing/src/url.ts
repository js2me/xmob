export interface Path {
  readonly pathname: string;
  readonly search: string;
  readonly hash: string;
}

export type To = string | Partial<Path>;

export function createPath({ pathname, search, hash }: Path): string {
  return pathname + search + hash;
}

const origin = 'https://xmob.invalid';

export function parsePath(to: To, current?: Path): Path {
  const base = current ? createPath(current) : '/';
  if (typeof to !== 'string') {
    const search = to.search ?? '';
    const hash = to.hash ?? '';
    to =
      (to.pathname ?? current?.pathname ?? '/') +
      (search && !search.startsWith('?') ? '?' : '') +
      search +
      (hash && !hash.startsWith('#') ? '#' : '') +
      hash;
  }
  // Resolve relative references without using document.baseURI during SSR.
  const { pathname, search, hash, origin: target } = new URL(to, origin + base);
  if (
    target !== origin ||
    pathname.startsWith('//') ||
    /^[a-z][\w+.-]*:|^\/\//i.test(to.trim())
  ) {
    throw new TypeError('Expected an application URL');
  }
  return { pathname, search, hash };
}

export function withHash(hash: string): string {
  return hash && !hash.startsWith('#') ? '#' + hash : hash;
}
