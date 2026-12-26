import type { QueryKey } from './types.js';

// Only plain JSON values have a stable identity across renders and bundles.
export function hashKey(key: QueryKey): string {
  if (!Array.isArray(key)) throw new TypeError('Expected an array query key');
  return JSON.stringify(key, (_, value) => {
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      const proto = Object.getPrototypeOf(value);
      if (!proto || proto === Object.prototype)
        return Object.fromEntries(
          Object.keys(value)
            .sort()
            .map((name) => [name, value[name]]),
        );
    } else if (
      value === null ||
      Array.isArray(value) ||
      typeof value === 'string' ||
      typeof value === 'boolean' ||
      Number.isFinite(value)
    )
      return value;
    throw new TypeError('Expected JSON values in query key');
  });
}
