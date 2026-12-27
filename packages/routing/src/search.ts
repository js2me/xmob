export type RawValue = string | readonly string[] | undefined;
export type RawQuery = Readonly<Record<string, RawValue>>;
export type QueryValue = string | number | boolean;
export type QueryInput = Record<string, QueryValue | readonly QueryValue[] | null | undefined>;

export function parseSearchString(search: string): RawQuery {
  const result: Record<string, string | string[]> = Object.create(null);
  new URLSearchParams(search).forEach((text, name) => {
    const current = result[name];
    if (current === undefined) result[name] = text;
    else if (typeof current === 'string') result[name] = [current, text];
    else current.push(text);
  });
  return result;
}

export function buildSearchString(data: QueryInput): string {
  const search = new URLSearchParams();
  for (const [name, input] of Object.entries(data)) {
    if (input == null) continue;
    if (Array.isArray(input)) {
      for (const value of input) search.append(name, String(value));
    } else search.append(name, String(input));
  }
  const text = search.toString();
  return text ? '?' + text : '';
}
