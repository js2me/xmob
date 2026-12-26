// @vitest-environment jsdom
import { autorun } from '@xmob/core';
import { createInjector, DestroyRef, inject, InjectionToken } from '@xmob/core/di';
import type { Signal } from '@xmob/core/signals';
import { InjectorProvider, useInject, useInput } from '@xmob/react/di';
import { observer } from '@xmob/react';
import { StrictMode, act } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, test, vi } from 'vitest';

test('committed React scopes isolate children, preserve input identity and clean up on unmount', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  const token = new InjectionToken<Signal<string>>('input');
  const events: string[] = [];
  class Panel {
    name = inject(token);
    scope = inject(DestroyRef);
    constructor() {
      autorun(() => events.push(this.name()), { signal: this.scope.signal });
    }
  }
  const instances = new Set<Panel>();
  const Row = observer(() => {
    const panel = useInject(Panel);
    instances.add(panel);
    return <span>{panel.name()}</span>;
  });
  function Page({ label }: { label: string }) {
    const input = useInput(label);
    return (
      <InjectorProvider providers={[Panel, { provide: token, useValue: input }]}>
        <Row />
        <Row />
      </InjectorProvider>
    );
  }
  const element = document.createElement('main');
  const root = createRoot(element);
  const injector = createInjector();
  const render = (label: string) =>
    act(() =>
      root.render(
        <StrictMode>
          <InjectorProvider injector={injector}>
            <Page label={label} />
          </InjectorProvider>
        </StrictMode>,
      ),
    );
  try {
    await render('one');
    expect(element.textContent).toBe('oneone');
    await render('two');
    expect(instances.size).toBe(1);
    expect(element.textContent).toBe('twotwo');
    expect(events).toEqual(['one', 'two']);
  } finally {
    await act(() => root.unmount());
    vi.unstubAllGlobals();
  }
  expect([...instances][0].scope.destroyed).toBe(true);
  expect(injector.destroyed).toBe(false);
  injector.destroy();
});
