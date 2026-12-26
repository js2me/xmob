import { createAtom } from '@xmob/core';
import { enableStaticRendering, isUsingStaticRendering, observer } from '@xmob/react';
import { useState } from 'react';
import { renderToString } from 'react-dom/server';
import { afterEach, expect, test, vi } from 'vitest';

afterEach(() => enableStaticRendering(false));

test('server rendering runs the component without subscribing, with or without static mode', () => {
  const observed = vi.fn();
  const atom = createAtom('server', observed);
  const View = observer(function View() {
    const [value] = useState('server');
    atom.reportObserved();
    return <span>{value}</span>;
  });

  expect(isUsingStaticRendering()).toBe(false);
  expect(renderToString(<View />)).toBe('<span>server</span>');
  enableStaticRendering(true);
  expect(isUsingStaticRendering()).toBe(true);
  expect(renderToString(<View />)).toBe('<span>server</span>');
  expect(observed).not.toHaveBeenCalled();
});
