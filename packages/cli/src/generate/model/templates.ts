export function modelFiles(name: string) {
  return {
    'model.ts': `export class ${name} {}
`,
  };
}
