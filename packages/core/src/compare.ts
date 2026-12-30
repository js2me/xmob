// Keep this predicate independent of the shared graph for standalone utilities.
export const isArray = Array.isArray;
export const compareDefault = Object.is;

const equal = (a: any, b: any, depth: number, seen?: Map<object, object>): boolean => {
  if (compareDefault(a, b)) return true;
  if (!(a && b && typeof a === 'object' && typeof b === 'object' && depth)) return false;
  if (isArray(a) !== isArray(b) || (isArray(a) && a.length !== b.length)) return false;
  for (const Type of [Map, Set, Date, RegExp]) {
    if (a instanceof Type !== b instanceof Type) return false;
  }
  // Primitive values and identical references need no cycle detection.
  seen ??= new Map();
  if (seen.get(a)) return seen.get(a) === b;
  seen.set(a, b);
  try {
    if (a instanceof RegExp) return String(a) === String(b);
    if (a instanceof Date) return +a === +b;
    if (a instanceof Set) return equal([...a], [...b], depth, seen);

    // A map exposes insertion order. Check each next key by identity before
    // comparing the corresponding values at the requested depth.
    const map = a instanceof Map;
    const keys = map ? [...a.keys()] : Object.keys(a);
    const other = map ? [...b.keys()] : Object.keys(b);
    return (
      keys.length === other.length &&
      keys.every(
        (k: any, i: number) =>
          (map ? compareDefault(k, other[i]) : Object.hasOwn(b, k)) &&
          equal(map ? a.get(k) : a[k], map ? b.get(k) : b[k], depth - 1, seen),
      )
    );
  } finally {
    seen.delete(a);
  }
};
export const compareIdentity = (a: unknown, b: unknown) => a === b;
export const compareShallow = (a: unknown, b: unknown) => equal(a, b, 1);

export const compareStructural = (a: unknown, b: unknown) => equal(a, b, Infinity);
export const comparer = {
  default: compareDefault,
  identity: compareIdentity,
  structural: compareStructural,
  shallow: compareShallow,
};
