/** @jsxImportSource solid-js */
import { component, makeAutoObservable } from '@xmob/core';
import { inject } from '@xmob/core/di';
import type { ModuleContext } from '@xmob/core/modules';
import { render } from 'solid-js/web';

const Counter = inject.token.shared<{ count: number }>('example/v1/counter');
export let destroyed = 0;

export function mount({ injector }: ModuleContext) {
  class Panel {
    static injector = injector;
    shared = inject.get(Counter);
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

  function CounterButton() {
    const panel = inject.get(Panel);
    const shared = inject.get(Counter);
    return (
      <button onClick={panel.increment}>
        {shared.count}/{panel.local}
      </button>
    );
  }

  const View = component(Panel, () => <CounterButton />);
  return render(() => <View />, document.getElementById('remote')!);
}
