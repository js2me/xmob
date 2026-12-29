export function parseName(input: string) {
  if (!/^(?:[A-Z][A-Za-z0-9]*|[a-z][a-z0-9]*(?:-[a-z0-9]+)*)$/.test(input)) {
    throw new Error(`Invalid name "${input}". Use PascalCase or kebab-case.`);
  }
  const name = input
    .split('-')
    .map((word) => word[0].toUpperCase() + word.slice(1))
    .join('');
  const directory = input
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1-$2')
    .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
    .toLowerCase();
  return { name, directory };
}
