export const compareDefault = Object.is;

function equal(a: any, b: any, depth: number, seen = new Map()): boolean {
  if (compareDefault(a, b)) return true;
  if (!(a && b && typeof a === 'object' && typeof b === 'object' && depth)) return false;
  if (Array.isArray(a) !== Array.isArray(b) || (Array.isArray(a) && a.length !== b.length))
    return false;
  for (const Type of [Map, Set, Date, RegExp]) {
    if (a instanceof Type !== b instanceof Type) return false;
  }
  if (seen.get(a)) return seen.get(a) === b;
  seen.set(a, b);
  try {
    if (a instanceof RegExp) return String(a) === String(b);
    if (a instanceof Date) return +a === +b;
    if (a instanceof Set) return equal([...a], [...b], depth, seen);

    // A map exposes insertion order. Check each next key by identity before
    // comparing the corresponding values at the requested depth.
    const map = a instanceof Map;
    const order = map && b.keys();
    const keys = map ? [...a.keys()] : Object.keys(a);
    return (
      keys.length === (map ? b.size : Object.keys(b).length) &&
      keys.every(
        (k) =>
          (map ? compareDefault(order.next().value, k) : Object.hasOwn(b, k)) &&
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
