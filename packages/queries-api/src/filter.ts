export type Filter = string | readonly string[] | RegExp;

export function matches(value: string | undefined, filter?: Filter) {
  if (filter === undefined) return true;
  if (value === undefined) return false;
  if (filter instanceof RegExp) return new RegExp(filter).test(value);
  return typeof filter === 'string' ? value === filter : filter.includes(value);
}
