import { expect, type Page } from '@playwright/test';
import { build } from 'esbuild';
import { bridgeKey, lease } from '../src/protocol.js';
import { openDevTools, openSidePanel, react, test } from './chrome.js';

async function loadApp(page: Page, contents: string, development = true) {
  const { outputFiles } = await build({
    stdin: { resolveDir: process.cwd(), contents },
    define: { 'process.env.NODE_ENV': development ? '"development"' : '"production"' },
    bundle: true,
    minify: !development,
    write: false,
  });
  const url = react + 'activity-regressions';
  await page.route(url, (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: '<button>ready</button><script>' + outputFiles[0].text + '</script>',
    }),
  );
  await page.goto(url);
}

const boxes = `
  import { action, autorun, observable, runInAction } from '@xmob/core';
  const a = observable.box(0), b = observable.box(0);
  const button = document.querySelector('button');
  const stop = autorun(() => { button.dataset.a = a.get(); }, { name: 'first' });
  autorun(() => { button.dataset.b = b.get(); }, { name: 'second' });
`;

for (const mode of ['development', 'production']) {
  test(
    'the visible panel captures the full synchronous action in ' + mode,
    async ({ page }) => {
      await loadApp(
        page,
        boxes +
          `
        button.onclick = action(() => {
          a.set(1);
          // A busy main thread cannot process the next poll during this action.
          const end = performance.now() + ${lease + 150};
          while (performance.now() < end) {}
          b.set(1);
        });
      `,
        mode === 'development',
      );
      const side = await openSidePanel(page);
      await side.click('[data-tab=Activity]');
      await page.evaluate(() => document.querySelector('button')!.click());
      await expect(page.locator('button')).toHaveAttribute('data-a', '1');
      await expect(page.locator('button')).toHaveAttribute('data-b', '1');
      await expect
        .poll(() =>
          side.run(
            "Array.from(document.querySelectorAll('.event .kind'), e => e.textContent).sort()",
          ),
        )
        .toEqual(['action', 'reaction', 'reaction', 'write', 'write']);
    },
  );
}

test('a write after disposal is not attributed to a nested action', async ({ page }) => {
  await loadApp(
    page,
    boxes +
      `
      button.onclick = action(() => {
        a.set(1);
        stop();
        a.set(2);
        runInAction(() => b.set(1));
      });
    `,
    false,
  );
  const side = await openSidePanel(page);
  await side.click('[data-tab=Activity]');
  await page.locator('button').click();
  await expect.poll(() => side.text('.activity')).toContain('Queued second');
  expect(
    await side.run(`Array.from(document.querySelectorAll('.event .kind.write'),
      node => node.parentElement.querySelector('code').textContent)`),
  ).toEqual(['Observable #2', 'Observable #1']);
});

const model = `
  import { createModel } from '@xmob/core/model';
  const objectKey = {}, alpha = Symbol('Alpha'), beta = Symbol('Beta');
  const button = document.querySelector('button');
  let complete;
  class Example {
    byObject = new Map([[objectKey, 1234]]);
    bySymbol = new Map([[alpha, 11111], [beta, 22222]]);
    async delayed(fail = false) {
      await new Promise(resolve => { complete = resolve; });
      button.textContent = 'done';
      if (fail) throw new Error('Request failed');
      return 42;
    }
  }
  const scope = createModel(Example, {});
  button.onclick = () => {
    if (complete) return complete();
    scope.model.byObject.set(objectKey, 2345);
    scope.model.bySymbol.delete(alpha);
    scope.model.bySymbol.set(beta, 33333);
  };
`;

async function switchTabs(
  page: Page,
  panel: Awaited<ReturnType<typeof openDevTools>>,
  whileHidden?: () => Promise<void>,
) {
  const other = await page.context().newPage();
  await other.bringToFront();
  await expect.poll(() => panel.run('document.hidden')).toBe(true);
  const installed = () =>
    page.evaluate((key) => Object.hasOwn(globalThis, Symbol.for(key)), bridgeKey);
  await expect.poll(installed).toBe(false);
  await whileHidden?.();
  // Chrome auto-opens DevTools for the second tab and can focus it again.
  await other.close();
  await page.bringToFront();
  await expect.poll(() => panel.run('document.hidden')).toBe(false);
  await expect.poll(installed).toBe(true);
}

test.describe('DevTools interactions in the same document', () => {
  test.use({ devtools: true });

  test('a watch does not change its key when another browser tab is selected', async ({
    context,
  }) => {
    const page = context.pages()[0];
    await loadApp(page, model);
    const panel = await openDevTools(page);
    for (const name of ['byObject', 'bySymbol']) {
      await panel.click(panel.field(name) + ' .field-name');
      await panel.click(panel.field(name) + ' .field [aria-label=Watch]');
    }
    await panel.click('[data-tab=Watches]');
    const pins = () =>
      panel.run(
        "Array.from(document.querySelectorAll('.watch-value code:last-child'), n => n.textContent)",
      );
    await expect.poll(pins).toEqual(['1234', '11111']);
    await switchTabs(page, panel, () =>
      page.evaluate(() => document.querySelector('button')!.click()),
    );
    await expect.poll(pins).toEqual(['2345', 'Unavailable']);
  });

  test('a completed method does not stay pending across a tab switch', async ({ context }) => {
    const page = context.pages()[0];
    await loadApp(page, model);
    const panel = await openDevTools(page);
    await panel.submit('delayed', '', true);
    await expect.poll(() => panel.text('.notice')).toContain('pending');
    await switchTabs(page, panel);
    await page.locator('button').click();
    await expect(page.locator('button')).toHaveText('done');
    await expect.poll(() => panel.text('.notice')).toBe('delayed() → 42');
  });

  test('a method that rejects while hidden reports its error on return', async ({
    context,
  }) => {
    const page = context.pages()[0];
    await loadApp(page, model);
    const panel = await openDevTools(page);
    await panel.submit('delayed', 'true', true);
    await expect.poll(() => panel.text('.notice')).toContain('pending');
    await switchTabs(page, panel, async () => {
      await page.evaluate(() => document.querySelector('button')!.click());
      await expect(page.locator('button')).toHaveText('done');
    });
    await expect.poll(() => panel.text('.notice.failed')).toBe('Request failed');
  });

  test('a synchronous method called through DevTools keeps its complete trace', async ({
    context,
  }) => {
    const page = context.pages()[0];
    await loadApp(
      page,
      `
        import { createModel } from '@xmob/core/model';
        import { makeAutoObservable, autorun } from '@xmob/core';
        class Example {
          x = 0;
          y = 0;
          constructor() { makeAutoObservable(this); }
          slow(ms) {
            this.x++;
            const until = performance.now() + ms;
            while (performance.now() < until) {}
            this.y++;
            return this.x + this.y;
          }
        }
        const scope = createModel(Example, {});
        autorun(() => {
          document.querySelector('button').textContent = scope.model.x + '/' + scope.model.y;
        }, { name: 'Calc' });
      `,
    );
    const tab = await openDevTools(page);
    const trace = () =>
      tab.run("Array.from(document.querySelectorAll('.event code'), e => e.textContent)");
    const expected = ['Calc', 'y', 'x', 'slow'];
    await tab.submit('slow', '0', true);
    await expect(page.locator('button')).toHaveText('1/1');
    await tab.click('[data-tab=Activity]');
    await expect.poll(trace).toEqual(expected);
    await tab.click('[aria-label="Clear events"]');
    await tab.click('[data-tab=Components]');
    await tab.submit('slow', String(lease + 200), true);
    await expect(page.locator('button')).toHaveText('2/2');
    await expect.poll(() => tab.text('.notice')).toBe('slow() → 4');
    await tab.click('[data-tab=Activity]');
    await expect.poll(trace).toEqual(expected);
  });

  test('switching browser tabs preserves a draft for an unchanged field', async ({
    context,
  }) => {
    const page = context.pages()[0];
    await page.goto(react);
    await expect(page.locator('output')).toHaveText('5 of 5 remaining');
    const tab = await openDevTools(page);
    await tab.action('pendingOnly', 'Edit');
    await tab.input('.editor input', 'true');
    await switchTabs(page, tab);
    // Wait for a new snapshot before submitting the retained draft.
    await tab.click('[aria-label=Refresh]');
    await expect.poll(() => tab.value('pendingOnly')).toBe('false');
    await expect
      .poll(() => tab.run("document.querySelector('.editor input')?.value"))
      .toBe('true');
    await expect.poll(() => tab.exists('.editor .primary:enabled')).toBe(true);
    await tab.click('.editor .primary');
    await expect(page.locator('button')).toHaveAttribute('aria-pressed', 'true');
  });
});
