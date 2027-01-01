import { expect } from '@playwright/test';
import { bridgeKey } from '../src/protocol.js';
import { openDevTools, openSidePanel, react, solid, test } from './chrome.js';

test('the toolbar inspects live React models and their parents, writes and activity', async ({
  context,
}) => {
  const page = context.pages()[0];
  await page.goto(react);
  await expect(page.locator('output')).toHaveText('5 of 5 remaining');
  const panel = await openSidePanel(page);
  await expect.poll(() => panel.text('body')).toContain('pendingOnly');
  await expect.poll(() => panel.text('h1')).toBe('Review');
  expect(await panel.text('.framework')).toBe('React');
  expect(await panel.value('pendingOnly')).toBe('false');
  expect(await panel.run('document.body.scrollWidth<=innerWidth')).toBe(true);
  await panel.action('pendingOnly', 'Show reactive links');
  await expect.poll(() => panel.text('.links')).toContain('visible');
  await panel.action('pendingOnly', 'Show reactive links');
  await panel.action('pendingOnly', 'Watch');
  await panel.click('[data-model=Row]');
  await expect.poll(() => panel.value('file')).toBe('"src/router.ts"');
  await panel.submit('toggle', '', true);
  await expect(page.locator('output')).toHaveText('4 of 5 remaining');
  await panel.click('.breadcrumb');
  await panel.submit('pendingOnly', 'true');
  await expect(page.locator('li')).toHaveCount(4);
  await panel.click('[data-tab=Watches]');
  await expect.poll(() => panel.text('.watch-value')).toContain('true');
  await panel.click('[data-tab=Activity]');
  await expect.poll(() => panel.text('.activity')).toContain('pendingOnly');
  expect(await panel.text('.activity')).toContain('unmount');
  await panel.click('[data-tab=Runtime]');
  await expect.poll(() => panel.value('actions')).toBe('0');
  expect(await panel.text('.stats')).toContain('5Mounted');
});

test('settings link to the installed version’s release notes', async ({ context }) => {
  const page = context.pages()[0];
  await page.goto(react);
  const panel = await openSidePanel(page);
  await expect.poll(() => panel.text('.framework')).toBe('React');
  const version = await panel.run<string>('chrome.runtime.getManifest().version');
  await panel.click('[aria-label=Settings]');
  await expect.poll(() => panel.text('.release span')).toBe('xmob v' + version);
  expect(await panel.run("document.querySelector('.release a').href")).toBe(
    'https://github.com/js2me/xmob/releases/tag/%40xmob/chrome-extension%40' + version,
  );
  expect(await panel.run("document.querySelector('.release a').target")).toBe('_blank');
});

test.describe('Chrome DevTools', () => {
  test.use({ devtools: true });
  test('can inspect an existing Solid tree, call a method and follow navigation', async ({
    context,
  }) => {
    const page = context.pages()[0];
    await page.goto(solid);
    await expect(page.locator('output')).toHaveText('5 of 5 remaining');
    const panel = await openDevTools(page);
    await expect.poll(() => panel.text('body')).toContain('pendingOnly');
    expect(await panel.text('.framework')).toBe('Solid');
    await panel.action('pendingOnly', 'Copy value');
    await expect.poll(() => panel.text('.notice')).toContain('Copied pendingOnly');
    await panel.submit('toggleFilter', '', true);
    await expect(page.locator('button')).toHaveAttribute('aria-pressed', 'true');
    await panel.select(false);
    await page.goto(react);
    await panel.select(true);
    await expect.poll(() => panel.text('.framework')).toBe('React');
    expect(await panel.value('pendingOnly')).toBe('false');
  });

  test('Trace Explorer opens recorded stack frames in Sources', async ({ context }) => {
    const page = context.pages()[0];
    await page.goto(react);
    const panel = await openDevTools(page);
    await expect.poll(() => panel.text('.framework')).toBe('React');
    await page.getByRole('button', { name: 'Pending only' }).click();
    await panel.click('[data-tab="Trace Explorer"]');
    await panel.click('.trace-summary');
    await expect.poll(() => panel.exists('.trace-stack')).toBe(true);
    await panel.click('.trace-stack summary');
    await expect
      .poll(() => panel.exists('.trace-stack-frame [aria-label^="Open frame"]'))
      .toBe(true);
    expect(
      await panel.run(
        `document.querySelector('.trace-stack-frame [aria-label^="Open frame"]').disabled`,
      ),
    ).toBe(false);
    await panel.click('.trace-stack-frame [aria-label^="Open frame"]');
    await expect.poll(() => panel.selected()).toBe('sources');
    expect(await panel.exists('.trace-source-note.danger')).toBe(false);
  });
});

test('side panel follows only granted documents, including a same-document navigation', async ({
  context,
}) => {
  const page = context.pages()[0];
  await page.goto(react);
  const side = await openSidePanel(page);
  await expect.poll(() => side.text('.framework')).toBe('React');
  await side.input('[aria-label="Find component or field"]', 'toggleFilter');
  await expect.poll(() => side.exists('[data-model=Row]')).toBe(false);
  await expect.poll(() => side.exists('[data-model=Review]')).toBe(true);
  await side.click('[aria-label="Clear search"]');
  await side.action('pendingOnly', 'Watch');
  await side.action('pendingOnly', 'Edit');
  await side.input('.editor input', 'true');
  await page.evaluate(() => history.pushState({}, '', '/inside'));
  await expect
    .poll(() => side.run("document.querySelector('.editor input')?.value"))
    .toBe('true');
  await side.click('.editor .primary');
  await expect(page.locator('button')).toHaveAttribute('aria-pressed', 'true');
  await side.click('[aria-label=Pause]');
  await page.locator('button').click();
  await expect(page.locator('button')).toHaveAttribute('aria-pressed', 'false');
  await side.click('[aria-label=Refresh]');
  await expect.poll(() => side.value('pendingOnly')).toBe('false');
  await side.click('[aria-label=Resume]');
  const other = await context.newPage();
  await other.goto(solid);
  await expect.poll(() => side.text('body')).toContain('Site access needed');
  await expect
    .poll(() => page.evaluate((key) => Object.hasOwn(globalThis, Symbol.for(key)), bridgeKey))
    .toBe(false);
  expect(await side.exists('[data-name=pendingOnly]')).toBe(false);
  // Chrome can expose the newly granted URL before the renderer accepts scripting.
  await side.run(`{
    const execute = chrome.scripting.executeScript.bind(chrome.scripting);
    chrome.scripting.executeScript = (options) => {
      if (!options.injectImmediately) return execute(options);
      chrome.scripting.executeScript = execute;
      return Promise.reject(new Error('Waiting for activeTab'));
    };
  }`);
  await side.grant(other);
  await expect.poll(() => side.text('.framework')).toBe('Solid');
  expect(await side.text('[data-tab=Watches]')).toBe('Watches');
  await side.submit('toggleFilter', '', true);
  await expect(other.locator('button')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('button')).toHaveAttribute('aria-pressed', 'false');
  await other.reload();
  await expect.poll(() => side.value('pendingOnly')).toBe('false');
  await page.bringToFront();
  await expect.poll(() => side.text('.framework')).toBe('React');
});

test('no-runtime pages receive no inspector, then recover without reloading', async ({
  context,
}) => {
  const page = context.pages()[0];
  await page.route(react + 'empty', (route) =>
    route.fulfill({ body: '<h1>Empty app</h1>', contentType: 'text/html' }),
  );
  await page.goto(react + 'empty');
  const side = await openSidePanel(page);
  await expect.poll(() => side.text('body')).toContain('No xmob runtime found');
  expect(
    await page.evaluate((key) => Object.hasOwn(globalThis, Symbol.for(key)), bridgeKey),
  ).toBe(false);
  await page.evaluate(() => Reflect.set(globalThis, Symbol.for('@xmob/4'), { n: 0, q: [] }));
  await expect.poll(() => side.text('body')).toContain('Runtime and Activity available');
  await side.click('[data-tab=Runtime]');
  await expect.poll(() => side.value('pendingReactions')).toBe('Array(0)');
  expect(await side.exists('[aria-label=Edit]')).toBe(false);
  await page.goto(react);
  await expect.poll(() => side.text('.framework')).toBe('Development');
  await side.click('[data-tab=Components]');
  await expect.poll(() => side.text('.framework')).toBe('React');
});

test.describe('two independent inspector surfaces', () => {
  test.use({ devtools: true });
  test('selection, console references, watches and edits stay local to the right document', async ({
    context,
  }) => {
    const page = context.pages()[0];
    await page.goto(react);
    const tab = await openDevTools(page);
    await tab.click('[data-model=Row]');
    await expect.poll(() => tab.value('file')).toBe('"src/router.ts"');
    await tab.action('file', 'Watch');
    await tab.click('[aria-label="Save model to page console"]');
    await expect
      .poll(() => page.evaluate(() => Reflect.get(globalThis, '$xmob1')?.props?.file))
      .toBe('src/router.ts');
    const side = await openSidePanel(page);
    await expect.poll(() => side.text('h1')).toBe('Review');
    await expect.poll(() => tab.text('h1')).toBe('Row');
    await tab.select(false);
    await side.submit('toggleFilter', '', true);
    await expect(page.locator('button')).toHaveAttribute('aria-pressed', 'true');
    await tab.select(true);
    await expect.poll(() => tab.text('h1')).toBe('Row');
    expect(await tab.text('[data-tab=Watches]')).toBe('Watches1');
    await tab.click('.breadcrumb');
    await expect.poll(() => tab.value('pendingOnly')).toBe('true');
    await tab.action('pendingOnly', 'Edit');
    await page.reload();
    await expect.poll(() => tab.value('pendingOnly')).toBe('false');
    expect(await tab.exists('.editor')).toBe(false);
    expect(await tab.text('[data-tab=Watches]')).toBe('Watches');
    expect(await page.evaluate(() => Object.hasOwn(globalThis, '$xmob1'))).toBe(false);
  });
});

test.describe('private change previews', () => {
  test.use({ devtools: true });
  test('only the panel requesting snapshots can compare field values', async ({ context }) => {
    const page = context.pages()[0];
    await page.goto(react);
    const tab = await openDevTools(page);
    const side = await openSidePanel(page);
    for (const client of [tab, side]) await client.click('[data-tab="Trace Explorer"]');
    await side.click('.trace-capture:nth-of-type(2) input');
    await expect
      .poll(() =>
        page.evaluate(
          () => Reflect.get(globalThis, Symbol.for('@xmob/5')).devtools.captureChanges,
        ),
      )
      .toBe(true);
    await page.getByRole('button', { name: 'Pending only' }).click();
    for (const client of [tab, side]) {
      await client.click('.trace-summary');
      await expect.poll(() => client.text('.trace-detail')).toContain('pendingOnly');
      await client.click('.trace-sections button:nth-child(2)');
    }
    await expect.poll(() => side.text('.trace-diff')).toContain('falsetrue');
    expect(await tab.exists('.trace-diff')).toBe(false);
    expect(await tab.text('.trace-content')).toContain('No snapshot');
    await side.close();
    await expect
      .poll(() =>
        page.evaluate(
          () => Reflect.get(globalThis, Symbol.for('@xmob/5')).devtools.captureChanges,
        ),
      )
      .toBe(false);
  });
});
