import { expect, type Page } from '@playwright/test';
import { build } from 'esbuild';
import { bridgeKey, lease, pollInterval } from '../src/protocol.js';
import { openDevTools, openSidePanel, react, test } from './chrome.js';

async function production(page: Page) {
  const { outputFiles } = await build({
    stdin: {
      resolveDir: process.cwd(),
      contents: `
        import { action, observable, autorun } from '@xmob/core';
        const count = observable.box(0);
        const button = document.querySelector('button');
        autorun(() => { button.textContent = count.get(); }, { name: 'Counter' });
        button.onclick = action(() => {
          count.set(count.get() + 1);
          count.set(count.get() + 1);
        });
      `,
    },
    bundle: true,
    minify: true,
    write: false,
  });
  const script = outputFiles[0].text;
  expect(script).not.toMatch(/recordUntil|\.devtools\b/);
  const url = react + 'production';
  await page.route(url, (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: '<button></button><script>' + script + '</script>',
    }),
  );
  await page.goto(url);
  await expect(page.locator('button')).toHaveText('0');
}

function state(page: Page) {
  return page.evaluate((key) => {
    const graph = Reflect.get(globalThis, Symbol.for('@xmob/5'));
    return {
      bridge: Object.hasOwn(globalThis, Symbol.for(key)),
      depth: !!Object.getOwnPropertyDescriptor(graph, 'n')?.get,
      write: !!Object.getOwnPropertyDescriptor(graph, 'w')?.set,
      queue: Object.hasOwn(graph.q, 'push'),
      development: !!graph.devtools?.recordUntil,
    };
  }, bridgeKey);
}

const off = { bridge: false, depth: false, write: false, queue: false, development: false };
const live = { bridge: true, depth: true, write: true, queue: true, development: false };
const eventCount = "document.querySelectorAll('.event').length";

async function freezePageTimers(page: Page) {
  const now = Date.now();
  await page.clock.install({ time: now });
  await page.clock.pauseAt(now + 60_000);
}

// Only an explicit close can detach the recorder when both expiry mechanisms are blocked.
async function blockExpiry(page: Page) {
  await page.evaluate(() => {
    Object.defineProperty(window, 'scheduler', { value: undefined, configurable: true });
  });
  await freezePageTimers(page);
}

async function closeDevTools(page: Page) {
  const cdp = await page.context().browser()!.newBrowserCDPSession();
  const { targetInfos } = await cdp.send('Target.getTargets');
  const target = targetInfos.find((item) => item.url.startsWith('devtools://'))!;
  await cdp.send('Target.closeTarget', { targetId: target.targetId });
  await expect
    .poll(async () =>
      (await cdp.send('Target.getTargets')).targetInfos.some(
        (item) => item.targetId === target.targetId,
      ),
    )
    .toBe(false);
  // Forced teardown can destroy inspectedWindow before the panel can send close.
  await expect
    .poll(() => state(page), { timeout: lease + pollInterval, intervals: [50] })
    .toEqual(off);
}

test('closing the side panel releases production hooks without waiting for expiry', async ({
  page,
}) => {
  await production(page);
  await blockExpiry(page);
  // An upgrade on a running app must not reuse the previous inspector.
  await page.evaluate(() =>
    Reflect.set(globalThis, Symbol.for('@xmob/chrome-extension/1'), () => ({ absent: true })),
  );
  expect(await state(page)).toEqual(off);
  const side = await openSidePanel(page);
  await expect.poll(() => state(page)).toEqual(live);
  await side.click('[data-tab=Runtime]');
  await expect.poll(() => side.value('actions')).toBe('0');
  await side.click('[data-tab=Activity]');
  await page.locator('button').click();
  await expect(page.locator('button')).toHaveText('2');
  await expect.poll(() => side.text('.activity')).toContain('Queued Counter');
  expect(
    await side.run("Array.from(document.querySelectorAll('.event .kind'), e => e.textContent)"),
  ).toEqual(['write', 'reaction', 'write', 'action']);
  await side.close();
  await expect.poll(() => state(page)).toEqual(off);
  await page.locator('button').click();
  await expect(page.locator('button')).toHaveText('4');
});

test('Trace Explorer groups action events without changing the Activity stream', async ({
  page,
}) => {
  await production(page);
  const side = await openSidePanel(page);
  await expect.poll(() => side.exists('[data-tab=Activity]')).toBe(true);
  const tabs = (await side.run(
    "Array.from(document.querySelectorAll('nav button'), button => button.dataset.tab)",
  )) as string[];
  expect(tabs.indexOf('Trace Explorer')).toBe(tabs.indexOf('Activity') - 1);

  await side.click('[data-tab="Trace Explorer"]');
  expect(await side.run("document.querySelector('.trace-capture input').disabled")).toBe(true);
  await expect
    .poll(() => side.text('.trace-capture-note'))
    .toContain('production graph tracing');
  await page.locator('button').click();
  await expect.poll(() => side.text('.trace-explorer')).toContain('2 writes · 1 reaction');
  expect(
    await side.run("document.querySelector('.trace-summary').getBoundingClientRect().height"),
  ).toBeLessThanOrEqual(36);
  await side.click('.trace-summary');
  await expect.poll(() => side.text('.trace-detail')).toContain('Observable #');

  await side.click('[data-tab=Activity]');
  await expect.poll(() => side.text('.activity')).toContain('Queued Counter');
});

test('Trace Explorer keeps the open operation in place as new actions arrive', async ({
  page,
}) => {
  await production(page);
  const side = await openSidePanel(page);
  await side.click('[data-tab="Trace Explorer"]');
  const click = (count: number) =>
    page.evaluate((n) => {
      const button = document.querySelector('button')!;
      for (let i = 0; i < n; i++) button.click();
    }, count);
  await click(35);
  const count = () => side.run("document.querySelectorAll('.trace-summary').length");
  await expect.poll(count).toBe(35);
  await click(5);
  await expect.poll(count).toBe(40);
  expect(await side.run("document.querySelector('.trace-list').scrollTop")).toBe(0);
  await side.click('.trace-summary');
  await expect.poll(() => side.exists('.trace-detail')).toBe(true);
  const top = () =>
    side.run("document.querySelector('.trace-detail')?.getBoundingClientRect().top");
  const initial = await top();
  await click(5);
  await expect.poll(count).toBe(45);
  expect(await top()).toBe(initial);
  expect(await side.run("document.querySelector('.trace-list').scrollTop")).toBeGreaterThan(0);
  await side.run("document.querySelector('.trace-list').scrollTop += 50");
  const scrolled = await top();
  await click(40);
  await expect.poll(count).toBe(75);
  expect(await top()).toBe(scrolled);
  await click(40);
  await expect.poll(count).toBe(76);
  expect(await top()).toBe(scrolled);
  await side.click('[aria-label="Clear events"]');
  await expect.poll(count).toBe(0);
  await click(1);
  await expect.poll(count).toBe(1);
  await page.reload();
  await expect.poll(count).toBe(0);
  await expect.poll(() => side.exists('.trace-explorer')).toBe(true);
});

test('Trace Explorer captures best-effort call stacks from older development registries', async ({
  page,
}) => {
  await page.goto(react);
  await expect(page.getByRole('button', { name: 'Pending only' })).toBeVisible();
  await page.evaluate(() => {
    const graph = Reflect.get(globalThis, Symbol.for('@xmob/5'));
    const registry = graph.devtools;
    delete registry.traceDetails;
    delete registry.traceLinks;
    const original = registry.trace;
    registry.trace = function (...args: unknown[]) {
      const result = original.apply(this, args as Parameters<typeof original>);
      if (args[0] === 'action') delete registry.events.at(-1)?.stack;
      return result;
    };
  });
  const side = await openSidePanel(page);
  await expect.poll(() => side.text('.framework')).toBe('React');
  await page.getByRole('button', { name: 'Pending only' }).click();
  await side.click('[data-tab="Trace Explorer"]');
  await expect.poll(() => side.exists('.trace-summary')).toBe(true);
  await side.click('.trace-summary');
  await expect.poll(() => side.exists('.trace-stack')).toBe(true);
  await expect.poll(() => side.exists('.trace-help')).toBe(true);
  await side.click('.trace-help summary');
  await expect.poll(() => side.text('.trace-help-popover')).toContain('newer @xmob/core');
  expect(await side.run("document.querySelector('.trace-capture input').disabled")).toBe(true);
});

test('Trace Explorer captures bounded action arguments only when enabled in development', async ({
  context,
}) => {
  const page = context.pages()[0];
  await page.goto(react);
  const side = await openSidePanel(page);
  await expect.poll(() => side.text('.framework')).toBe('React');
  await side.click('[data-tab="Trace Explorer"]');
  expect(await side.run("document.querySelector('.trace-capture input').checked")).toBe(false);

  await page.getByRole('button', { name: 'Pending only' }).click();
  await expect.poll(() => side.text('.trace-explorer')).toContain('toggleFilter');
  await side.click('.trace-summary');
  expect(await side.exists('.trace-value')).toBe(false);
  await side.click('.trace-summary');
  await side.click('[aria-label="Clear events"]');

  await side.click('.trace-capture input');
  await expect
    .poll(() =>
      page.evaluate(() => {
        const graph = Reflect.get(globalThis, Symbol.for('@xmob/5'));
        return graph?.devtools?.captureValues;
      }),
    )
    .toBe(true);
  await page.getByRole('button', { name: 'Pending only' }).click();
  await expect.poll(() => side.text('.trace-explorer')).toContain('toggleFilter');
  await side.click('.trace-summary');
  const details = await side.text('.trace-detail');
  expect(details).toContain('Arguments');
  expect(details).toContain('SyntheticBaseEvent');
  expect(details).toContain('Call stack');
  expect(await side.exists('.trace-stack [aria-label^="Copy path"]')).toBe(true);
  expect(await side.exists('.trace-stack [aria-label^="Open frame"]')).toBe(false);
});

test('pausing past expiry preserves Activity on manual refresh and resume', async ({
  page,
}) => {
  await production(page);
  const side = await openSidePanel(page);
  await side.click('[data-tab=Activity]');
  await page.locator('button').click();
  await expect.poll(() => side.run(eventCount)).toBe(4);
  await side.click('[aria-label=Pause]');
  await page.evaluate(
    (ms) => new Promise<void>((resolve) => setTimeout(resolve, ms)),
    lease + pollInterval,
  );
  expect(await state(page)).toEqual(live);
  await page.locator('button').click();
  await side.click('[aria-label=Refresh]');
  await side.click('[aria-label=Resume]');
  await page.locator('button').click();
  await expect.poll(() => side.run(eventCount)).toBe(8);
});

test.describe('visible panel lifetime', () => {
  test.use({ devtools: true });

  test('closing DevTools removes the last recorder', async ({ context }) => {
    const page = context.pages()[0];
    await production(page);
    const tab = await openDevTools(page);
    await tab.click('[data-tab=Activity]');
    expect(await state(page)).toEqual(live);
    await closeDevTools(page);
  });

  test('a lost side panel close request releases only its own client', async ({ context }) => {
    const page = context.pages()[0];
    await production(page);
    await blockExpiry(page);
    const tab = await openDevTools(page);
    await tab.click('[data-tab=Activity]');
    const side = await openSidePanel(page);
    await side.click('[data-tab=Activity]');
    await page.locator('button').click();
    await expect.poll(() => side.run(eventCount)).toBe(4);
    // A closing panel can lose access to scripting before its final request reaches the page.
    await side.run(`{
      chrome.scripting.executeScript = () => Promise.reject(new Error('Panel destroyed'));
    }`);
    await side.close();
    await page.locator('button').click();
    await expect.poll(() => tab.run(eventCount)).toBe(8);
    await tab.select(false);
    await expect.poll(() => state(page)).toEqual(off);
  });

  test('DevTools alone never instruments the app, two visible panels share one recorder', async ({
    context,
  }) => {
    const page = context.pages()[0];
    await production(page);
    await blockExpiry(page);
    expect(await state(page)).toEqual(off);
    const tab = await openDevTools(page);
    await tab.click('[data-tab=Activity]');
    expect(await state(page)).toEqual(live);
    await page.locator('button').click();
    await expect.poll(() => tab.run(eventCount)).toBe(4);
    await tab.select(false);
    await expect.poll(() => state(page)).toEqual(off);
    await page.locator('button').click();
    const side = await openSidePanel(page);
    await side.click('[data-tab=Activity]');
    // The new recorder has already passed the old sequence when DevTools returns.
    await page.locator('button').click();
    await page.locator('button').click();
    await expect.poll(() => side.run(eventCount)).toBe(8);
    await tab.select(true);
    await expect.poll(() => tab.run(eventCount)).toBe(0);
    await page.locator('button').click();
    await expect.poll(() => tab.run(eventCount)).toBe(4);
    await expect.poll(() => side.run(eventCount)).toBe(12);
    await tab.select(false);
    await page.locator('button').click();
    await expect.poll(() => side.run(eventCount)).toBe(16);
    expect(await state(page)).toEqual(live);
    await side.close();
    await expect.poll(() => state(page)).toEqual(off);
  });

  test('development tracing stops immediately and does not replace the built-in registry', async ({
    context,
  }) => {
    const page = context.pages()[0];
    await page.goto(react);
    await expect(page.locator('output')).toHaveText('5 of 5 remaining');
    await blockExpiry(page);
    expect(await state(page)).toEqual(off);
    const tab = await openDevTools(page);
    await tab.click('[data-model=Row]');
    await tab.action('file', 'Watch');
    expect(await state(page)).toEqual({ ...off, bridge: true, depth: true, development: true });
    await tab.select(false);
    await expect.poll(() => state(page)).toEqual(off);
    await page.locator('button').click();
    await tab.select(true);
    await expect
      .poll(() => state(page))
      .toEqual({ ...off, bridge: true, depth: true, development: true });
    await expect.poll(() => tab.text('h1')).toBe('Row');
    expect(await tab.text('[data-tab=Watches]')).toBe('Watches1');
    await tab.click('[data-tab=Activity]');
    await expect.poll(() => tab.text('.activity')).toContain('Waiting for activity');
  });
});

test('Activity drops a development filter when the page switches to a production graph', async ({
  page,
}) => {
  await page.goto(react);
  await expect(page.locator('output')).toHaveText('5 of 5 remaining');
  const side = await openSidePanel(page);
  await side.click('[data-tab=Activity]');
  const filter = 'document.querySelector(".activity select")';
  await side.run(`{
    const select = ${filter};
    select.value = 'mount';
    select.dispatchEvent(new Event('change', { bubbles: true }));
  }`);
  await expect.poll(() => side.run(filter + '.value')).toBe('mount');

  // Swap the graph without navigating. The existing Timeline stays mounted.
  await page.evaluate(() => Reflect.set(globalThis, Symbol.for('@xmob/5'), { n: 0, q: [] }));
  await expect.poll(() => state(page)).toEqual(live);
  await expect.poll(() => side.exists('.graph-note')).toBe(true);
  await expect.poll(() => side.run(filter + '.value')).toBe('all');
  await page.evaluate(() => {
    const graph = Reflect.get(globalThis, Symbol.for('@xmob/5'));
    graph.n++;
    graph.n--;
  });
  await expect.poll(() => side.run(eventCount)).toBe(1);
});

test.describe('abrupt DevTools teardown with the inspected clock paused', () => {
  test.use({ devtools: true });

  for (const mode of ['production', 'development']) {
    test(mode + ' stops recording even when the page uses fake timers', async ({ context }) => {
      const page = context.pages()[0];
      if (mode === 'production') await production(page);
      else {
        await page.goto(react);
        await expect(page.locator('output')).toHaveText('5 of 5 remaining');
      }
      await freezePageTimers(page);
      const tab = await openDevTools(page);
      await tab.click('[data-tab=Activity]');
      const attached =
        mode === 'production' ? live : { ...off, bridge: true, depth: true, development: true };
      await expect.poll(() => state(page)).toEqual(attached);

      await closeDevTools(page);
      if (mode === 'development') {
        const sequence = () =>
          page.evaluate(() => Reflect.get(globalThis, Symbol.for('@xmob/5')).devtools.sequence);
        const before = await sequence();
        await page.locator('button').click();
        await expect(page.locator('button')).toHaveAttribute('aria-pressed', 'true');
        expect(await sequence()).toBe(before);
      }
    });
  }
});
