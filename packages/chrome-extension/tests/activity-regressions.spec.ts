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
      if (mode === 'production') {
        await side.click('.event .observable-link');
        await expect
          .poll(() => side.text('.observable-dialog'))
          .toContain('Recorded writes · 1');
        expect(await side.text('.observable-dialog')).toContain('Production tracing');
        expect(await side.exists('.observable-value')).toBe(false);
      }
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

test('Trace Explorer compares two calls and returns to the same selection from Activity', async ({
  page,
}) => {
  await loadApp(
    page,
    `
   import { makeAutoObservable, autorun, observable } from '@xmob/core';
   class UserStore {
     payload = {id: 0};
     constructor(){makeAutoObservable(this)}
     get currentUser(){return this.payload.id}
     setPayload(id){this.payload={id}}
   }
   const store=new UserStore();
   const loose=observable.box(0);
   autorun(()=>store.currentUser,{name:'UserProfile'});
   let id=0;
   document.querySelector('button').onclick=()=>{store.setPayload(++id);loose.set(id)};
 `,
  );
  const side = await openSidePanel(page);
  await side.click('[data-tab="Trace Explorer"]');
  const count = () => side.run("document.querySelectorAll('.trace-summary').length");
  await side.click('.trace-capture:nth-of-type(2) input');
  await expect
    .poll(() =>
      page.evaluate(
        () => Reflect.get(globalThis, Symbol.for('@xmob/5')).devtools.captureChanges,
      ),
    )
    .toBe(true);
  await page.locator('button').click();
  await expect.poll(count).toBe(1);
  await side.click('.trace-summary');
  await expect.poll(() => side.text('.trace-detail')).toContain('UserStore.payload');
  expect(await side.text('.trace-detail')).toContain('UserProfile');
  expect(await side.text('.trace-detail')).toContain('currentUser');
  expect(await side.text('.trace-diff .different')).toContain('id01');
  expect(await side.exists('.trace-value')).toBe(false);
  await side.click('.trace-block .observable-link');
  await expect
    .poll(() => side.text('.observable-dialog .trace-heading'))
    .toContain('UserStore #');
  await side.click('.observable-dialog .observable-link[aria-expanded=false]');
  await expect
    .poll(() => side.text('.observable-dialog [data-name=id] .field-value'))
    .toBe('1');
  await expect.poll(() => side.text('.observable-dialog .trace-diff')).toContain('id01');
  await side.click('[aria-label="Close observable"]');
  await side.click('[aria-label="Pin operation"]');
  await page.locator('button').click();
  await expect.poll(() => side.text('.trace-new')).toContain('+1 new');
  await side.click('[aria-label="Back to operations"]');
  await side.click('.trace-summary');
  await side.click('.trace-sections button:last-child');
  await expect.poll(() => side.text('.trace-compare')).toContain('Pinned');
  expect(await side.text('.trace-content')).toContain('after.id12');
  await side.click('.trace-intro .trace-link');
  await expect.poll(() => side.text('.activity-scope')).toContain('Unlinked');
  expect(await side.run("document.querySelectorAll('.event').length")).toBe(2);
  expect(await side.text('.activity')).not.toContain('setPayload');
  await side.click('.activity-scope button:first-child');
  await expect.poll(() => side.exists('.trace-compare')).toBe(true);
  await side.click('[aria-label="Back to operations"]');
  await side.input('[aria-label="Search traces"]', 'UserProfile');
  await expect.poll(count).toBe(2);
  await side.input('[aria-label="Search traces"]', '"id":2');
  await expect.poll(count).toBe(1);
  await side.click('[data-tab="Activity"]');
  await side.click('.event:has(.kind.reaction) .source[title^="Open "]');
  await expect.poll(() => side.text('.trace-detail')).toContain('UserProfile');
  expect(await side.run("document.activeElement?.classList.contains('trace-block')")).toBe(
    true,
  );
  await side.click('[aria-label="Clear events"]');
  await expect.poll(count).toBe(0);
  expect(await side.exists('.trace-baseline')).toBe(false);
});

test('an anonymous legacy write opens the live box, its readers, history and a watch', async ({
  page,
}) => {
  await loadApp(
    page,
    boxes +
      `
    const registry=globalThis[Symbol.for('@xmob/5')].devtools;
    const trace=registry.trace;
    delete registry.traceLinks;
    registry.trace=function(...args) {
      trace.apply(this,args);
      if (args[0]==='write') delete registry.events.at(-1).observableId;
    };
    autorun(()=>a.get(), {name:'other'});
    let n=0;
    button.onclick=action(function updateResult(){a.set(++n);b.set(n+100)});
  `,
  );
  const side = await openSidePanel(page);
  await side.click('[data-tab="Trace Explorer"]');
  await page.locator('button').click();
  await side.click('.trace-summary');
  await side.click('.trace-block .observable-link');
  await expect.poll(() => side.text('.observable-value')).toBe('1');
  expect(
    await side.run(
      "document.querySelector('.observable-value').getBoundingClientRect().height > 0",
    ),
  ).toBe(true);
  expect(await side.text('.observable-dialog')).toContain('first');
  expect(await side.text('.observable-dialog')).toContain('other');
  expect(await side.text('.observable-dialog')).not.toContain('second');
  await side.click('.observable-toolbar button');
  await page.locator('button').click();
  await expect.poll(() => side.text('.observable-value')).toBe('2');
  await expect.poll(() => side.text('.observable-dialog')).toContain('Recorded writes · 2');
  await side.click('.observable-dialog .trace-block button');
  await expect.poll(() => side.exists('.observable-dialog')).toBe(false);
  await side.click('[data-tab="Watches"]');
  await expect.poll(() => side.text('.watch-value code:last-child')).toBe('2');
  await page.locator('button').click();
  await expect.poll(() => side.text('.watch-value code:last-child')).toBe('3');
  await side.click('.watch .source');
  await expect.poll(() => side.text('.observable-value')).toBe('3');
  await side.click('[aria-label="Close observable"]');
  await side.click('[data-tab="Activity"]');
  await side.click('.event .observable-link');
  await expect.poll(() => side.text('.observable-value')).toBe('103');
});

test('selected and pinned traces retain delayed effects after the live buffer rolls over', async ({
  page,
}) => {
  await loadApp(
    page,
    `
    import {action,observable,reaction} from '@xmob/core';
    const source = observable.box(0), noise = observable.box(0);
    let step=0, run;
    reaction(()=>source.get(),()=>{}, {name:'delayed',scheduler:fn=>run=fn});
    const write=action(function update(){source.set(1)});
    document.querySelector('button').onclick=()=>{
      step++;
      if(step===1) write();
      else if(step===2) run();
      else for(let i=0;i<180;i++) noise.set(step*200+i);
    };
  `,
  );
  const side = await openSidePanel(page);
  const click = () => page.locator('button').click();
  await side.click('[data-tab="Trace Explorer"]');
  await click();
  await side.click('.trace-summary');
  const phase = () => side.text('.trace-detail .kind.reaction');
  await expect.poll(phase).toBe('notified');
  await side.click('[aria-label="Pin operation"]');
  await click();
  await expect.poll(phase).toBe('effect');
  await click();
  await expect.poll(() => side.text('.trace-intro')).toContain('180 unlinked');
  await click();
  await expect.poll(() => side.text('.trace-intro')).toContain('300 unlinked');
  expect(await phase()).toBe('effect');
  await side.click('[aria-label="Back to operations"]');
  await side.click('[title="Open pinned operation"]');
  await expect.poll(phase).toBe('effect');
});
