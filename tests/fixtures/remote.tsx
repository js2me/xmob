/** @jsxImportSource solid-js */
import { component, makeAutoObservable } from '@xmob/core';
import { inject, InjectionToken } from '@xmob/core/di';
import type { ModuleContext } from '@xmob/core/modules';
import { render } from 'solid-js/web';

const Counter = InjectionToken.shared<{ count: number }>('example/v1/counter');
export let destroyed = 0;

class Panel {
  shared = inject(Counter);
  local = 0;
  constructor() {
    makeAutoObservable(this);
  }
  increment = () => {
    this.local++;
    this.shared.count++;
  };
  ngOnDestroy() {
    destroyed++;
  }
}

export function mount({ injector }: ModuleContext) {
  const View = component(
    Panel,
    (panel) => (
      <button onClick={panel.increment}>
        {panel.shared.count}/{panel.local}
      </button>
    ),
    { injector },
  );
  return render(() => <View />, document.getElementById('remote')!);
}
