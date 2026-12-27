export const compareDefault = Object.is;

function equal(a: any, b: any, depth: number, seen = new Map()): boolean {
  if (compareDefault(a, b)) return true;
  if (!(a && b && typeof a === 'object' && typeof b === 'object' && depth)) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a) && a.length !== b.length) return false;
  if (seen.has(a)) return seen.get(a) === b;
  seen.set(a, b);
  try {
    if (a instanceof RegExp || b instanceof RegExp) return String(a) === String(b);
    for (const Type of [Map, Set, Date]) {
      if (a instanceof Type !== b instanceof Type) return false;
    }

    if (a instanceof Date) return +a === +b;
    if (a instanceof Set) return equal([...a], [...b], depth, seen);

    const map = a instanceof Map;
    const keys = map ? [...a.keys()] : Object.keys(a);
    return (
      keys.length === (map ? b.size : Object.keys(b).length) &&
      keys.every(
        (k) =>
          (map ? b.has(k) : Object.hasOwn(b, k)) &&
          equal(map ? a.get(k) : a[k], map ? b.get(k) : b[k], depth - 1, seen),
      )
    );
  } finally {
    seen.delete(a);
  }
}
export const compareIdentity = (a: unknown, b: unknown) => a === b;
export const compareShallow = (a: unknown, b: unknown) => equal(a, b, 1);

export const compareStructural = (a: unknown, b: unknown) => equal(a, b, Infinity);
export const comparer = {
  default: compareDefault,
  identity: compareIdentity,
  structural: compareStructural,
  shallow: compareShallow,
};
