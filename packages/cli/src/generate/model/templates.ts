export function modelFiles(name: string) {
  return {
    'model.ts': `import { inject } from '@xmob/core';

@inject.model()
export class ${name} {}
`,
  };
}
