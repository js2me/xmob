export type SourceResource = { url: string };

export function findSourceResource<T extends SourceResource>(url: string, resources: T[]) {
  let expected: URL;
  try {
    expected = new URL(url);
  } catch {
    return resources.find((resource) => resource.url === url);
  }
  const exact = resources.find((resource) => {
    try {
      return new URL(resource.url).href === expected.href;
    } catch {
      return false;
    }
  });
  if (exact) return exact;
  return resources.find((resource) => {
    try {
      const actual = new URL(resource.url);
      return actual.origin === expected.origin && actual.pathname === expected.pathname;
    } catch {
      return false;
    }
  });
}
