export function componentFiles(name: string) {
  return {
    'index.tsx': `import { component } from '@xmob/core';
import { ${name}VM } from './model/vm';

export const ${name} = component(${name}VM, () => <></>);
`,
    'model/vm.ts': `import { makeAutoObservable } from '@xmob/core';

export type ${name}Props = {};

export class ${name}VM {
  constructor(readonly props: ${name}Props) {
    makeAutoObservable(this, { props: false });
  }
}
`,
  };
}
