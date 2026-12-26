import { observable } from '@xmob/core';
import { createInjector, InjectionToken } from '@xmob/core/di';
import { createModule } from '@xmob/core/modules';
import { createRoot } from 'react-dom/client';

export function start(target: HTMLElement) {
  const state = observable({ count: 0 });
  const token = InjectionToken.shared<typeof state>('example/v1/counter');
  const root = createInjector([{ provide: token, useValue: state }]);
  const { connect } = createModule(root);
  const ui = createRoot(target);

  function Counter() {
    return <button onClick={() => state.count++}>{state.count}</button>;
  }
  ui.render(<Counter />);
  root.onDestroy(() => ui.unmount());
  return { connect, destroy: () => root.destroy() };
}
