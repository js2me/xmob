export const compareDefault = Object.is;
export function compareIdentity(a: unknown, b: unknown) {
  return a === b;
}

function equal(a: any, b: any, depth: number, seen: Map<any, any>): boolean {
  if (Object.is(a, b)) return true;
  if (!depth || !a || !b || typeof a !== 'object' || typeof b !== 'object') return false;
  if (seen.has(a)) return seen.get(a) === b;
  seen.set(a, b);
  try {
    return compareObjects(a, b, depth, seen);
  } finally {
    seen.delete(a);
  }
}

function compareObjects(a: any, b: any, depth: number, seen: Map<any, any>): boolean {
  if (a instanceof Date || b instanceof Date)
    return a instanceof Date && b instanceof Date && +a === +b;
  if (a instanceof RegExp || b instanceof RegExp) return String(a) === String(b);
  if (a instanceof Map || b instanceof Map) {
    if (!(a instanceof Map && b instanceof Map && a.size === b.size)) return false;
    for (const [k, v] of a) if (!b.has(k) || !equal(v, b.get(k), depth - 1, seen)) return false;
    return true;
  }
  if (a instanceof Set || b instanceof Set) {
    if (!(a instanceof Set && b instanceof Set)) return false;
    a = [...a];
    b = [...b];
  }
  if (Array.isArray(a) !== Array.isArray(b) || (Array.isArray(a) && a.length !== b.length))
    return false;
  const keys = Object.keys(a);
  return (
    keys.length === Object.keys(b).length &&
    keys.every((k) => Object.hasOwn(b, k) && equal(a[k], b[k], depth - 1, seen))
  );
}

export const compareStructural = (a: unknown, b: unknown) => equal(a, b, Infinity, new Map());
export const compareShallow = (a: unknown, b: unknown) => equal(a, b, 1, new Map());
export const comparer = {
  default: compareDefault,
  identity: compareIdentity,
  structural: compareStructural,
  shallow: compareShallow,
};
