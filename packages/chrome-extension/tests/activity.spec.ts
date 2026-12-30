import { expect, type Page } from '@playwright/test';
import { build } from 'esbuild';
import { bridgeKey } from '../src/protocol.js';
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
    const graph = Reflect.get(globalThis, Symbol.for('@xmob/4'));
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

test('closing the side panel releases production hooks without waiting for expiry', async ({
  page,
}) => {
  await production(page);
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
  await expect.poll(() => state(page), { timeout: 1100 }).toEqual(off);
  await page.locator('button').click();
  await expect(page.locator('button')).toHaveText('4');
});

test.describe('visible panel lifetime', () => {
  test.use({ devtools: true });

  test('closing DevTools removes the last recorder', async ({ context }) => {
    const page = context.pages()[0];
    await production(page);
    const tab = await openDevTools(page);
    await tab.click('[data-tab=Activity]');
    expect(await state(page)).toEqual(live);
    const cdp = await context.browser()!.newBrowserCDPSession();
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
    await expect.poll(() => state(page), { timeout: 1600, intervals: [50] }).toEqual(off);
  });

  test('DevTools alone never instruments the app, two visible panels share one recorder', async ({
    context,
  }) => {
    const page = context.pages()[0];
    await production(page);
    expect(await state(page)).toEqual(off);
    const tab = await openDevTools(page);
    await tab.click('[data-tab=Activity]');
    expect(await state(page)).toEqual(live);
    await tab.select(false);
    await expect.poll(() => state(page), { timeout: 1100 }).toEqual(off);
    await page.locator('button').click();
    await tab.select(true);
    await expect.poll(() => state(page)).toEqual(live);
    const side = await openSidePanel(page);
    await side.click('[data-tab=Activity]');
    await page.locator('button').click();
    for (const panel of [side, tab]) {
      await expect.poll(() => panel.text('.activity')).toContain('Queued Counter');
      expect(await panel.run("document.querySelectorAll('.event').length")).toBe(4);
    }
    await tab.select(false);
    await page.locator('button').click();
    await expect.poll(() => side.run("document.querySelectorAll('.event').length")).toBe(8);
    expect(await state(page)).toEqual(live);
    await side.close();
    await expect.poll(() => state(page), { timeout: 1100 }).toEqual(off);
  });

  test('development tracing stops immediately and does not replace the built-in registry', async ({
    context,
  }) => {
    const page = context.pages()[0];
    await page.goto(react);
    await expect(page.locator('output')).toHaveText('5 remaining');
    expect(await state(page)).toEqual(off);
    const tab = await openDevTools(page);
    await tab.click('[data-model=Row]');
    await tab.action('file', 'Watch');
    expect(await state(page)).toEqual({ ...off, bridge: true, development: true });
    await tab.select(false);
    await expect.poll(() => state(page), { timeout: 1100 }).toEqual(off);
    await page.locator('button').click();
    await tab.select(true);
    await expect.poll(() => state(page)).toEqual({ ...off, bridge: true, development: true });
    await expect.poll(() => tab.text('h1')).toBe('Row');
    expect(await tab.text('[data-tab=Watches]')).toBe('Watches1');
    await tab.click('[data-tab=Activity]');
    await expect.poll(() => tab.text('.activity')).toContain('Waiting for activity');
  });
});
