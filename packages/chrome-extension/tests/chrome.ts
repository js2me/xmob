import { expect, test as base, type CDPSession, type Page } from '@playwright/test';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { unzipSync } from 'fflate';

export const react = 'http://127.0.0.1:4395/';
export const solid = 'http://127.0.0.1:4396/';

export const test = base.extend<{ devtools: boolean }>({
  devtools: [false, { option: true }],
  context: async ({ playwright, devtools }, use) => {
    const folder = mkdtempSync(join(tmpdir(), 'xmob-extension-'));
    try {
      const { version } = JSON.parse(readFileSync('package.json', 'utf8'));
      const name = 'xmob-chrome-extension-' + version + '.zip';
      const files = unzipSync(readFileSync(join('artifacts', name)));
      for (const [path, file] of Object.entries(files)) {
        expect(path).toMatch(/^[a-z]+\.(css|js|json|png|html)$/);
        writeFileSync(join(folder, path), file);
      }
      const context = await playwright.chromium.launchPersistentContext('', {
        channel: 'chromium',
        headless: true,
        viewport: null,
        args: [
          '--load-extension=' + folder,
          '--disable-extensions-except=' + folder,
          '--window-size=1600,1100',
          ...(devtools ? ['--auto-open-devtools-for-tabs'] : []),
        ],
      });
      const errors: string[] = [];
      context.on('weberror', (error) => errors.push(error.error().message));
      try {
        await use(context);
        expect(errors).toEqual([]);
      } finally {
        await context.close();
      }
    } finally {
      rmSync(folder, { recursive: true, force: true });
    }
  },
});

// DevTools and side panels are real Chrome targets, but Playwright doesn't
// expose them as Pages. Send CDP messages on their own sessions.
async function attach(cdp: CDPSession, prefix: string, suffix = '') {
  let targetId: string | undefined;
  await expect
    .poll(
      async () => {
        const { targetInfos } = await cdp.send('Target.getTargets');
        targetId = targetInfos.find(
          (t) => t.url.startsWith(prefix) && t.url.endsWith(suffix),
        )?.targetId;
        return targetId;
      },
      { message: 'Opening ' + prefix + '…' + suffix },
    )
    .toBeTruthy();
  const { sessionId } = await cdp.send('Target.attachToTarget', { targetId: targetId! });
  let id = 0;
  return <T = unknown>(expression: string) =>
    new Promise<T>((resolve, reject) => {
      const message = {
        id: ++id,
        method: 'Runtime.evaluate',
        params: {
          expression,
          userGesture: true,
          returnByValue: true,
          awaitPromise: true,
        },
      };
      function receive(event: { sessionId: string; message: string }) {
        if (event.sessionId !== sessionId) return;
        const reply = JSON.parse(event.message);
        if (reply.id !== message.id) return;
        cdp.off('Target.receivedMessageFromTarget', receive);
        const error =
          reply.error?.message ?? reply.result.exceptionDetails?.exception?.description;
        if (error) reject(new Error(error));
        else resolve(reply.result.result.value);
      }
      cdp.on('Target.receivedMessageFromTarget', receive);
      cdp
        .send('Target.sendMessageToTarget', { sessionId, message: JSON.stringify(message) })
        .catch(reject);
    });
}

async function controls(cdp: CDPSession, path: string) {
  const run = await attach(cdp, 'chrome-extension://', path);
  const find = (selector: string) => 'document.querySelector(' + JSON.stringify(selector) + ')';
  const text = (selector: string) => run<string>(find(selector) + '?.textContent');
  const exists = (selector: string) => run<boolean>('!!' + find(selector));
  const click = async (selector: string) => {
    await expect.poll(() => exists(selector), { message: selector }).toBe(true);
    await run(find(selector) + '.click()');
  };
  const input = async (selector: string, value: string) => {
    await expect.poll(() => exists(selector), { message: selector }).toBe(true);
    await run(`{
      const node=${find(selector)};
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(node,${JSON.stringify(value)});
      node.dispatchEvent(new Event('input',{bubbles:true}));
    }`);
  };
  const field = (name: string) => '[data-name=' + JSON.stringify(name) + ']';
  const value = (name: string) => text(field(name) + ' .field-value');
  const action = (name: string, action: string) =>
    click(field(name) + ' [aria-label=' + JSON.stringify(action) + ']');
  const submit = async (name: string, value: string, call = false) => {
    if (call) await click(field(name) + ' .call');
    else await action(name, 'Edit');
    await input(field(name) + ' .editor input', value);
    await click(field(name) + ' .editor .primary');
    await expect.poll(() => exists('.editor')).toBe(false);
  };
  return { run, text, exists, click, input, field, value, action, submit };
}

export async function openSidePanel(page: Page) {
  const context = page.context();
  const cdp = await context.browser()!.newBrowserCDPSession();
  const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
  // A fulfilled empty page can finish before the freshly unpacked worker
  // has installed the toolbar listener. Wait for activation, as Chrome does.
  await expect
    .poll(() =>
      worker.evaluate(
        () =>
          chrome.action.onClicked.hasListeners() &&
          Reflect.get(globalThis, 'registration').active?.state === 'activated',
      ),
    )
    .toBe(true);
  async function grant(app: Page) {
    const { targetInfos } = await cdp.send('Target.getTargets', { filter: [{ type: 'tab' }] });
    const tab = targetInfos.find((t) => t.url === app.url());
    if (!tab) throw new Error('No Chrome tab for ' + app.url());
    await cdp.send('Extensions.triggerAction', {
      id: new URL(worker.url()).host,
      targetId: tab.targetId,
    });
  }
  await grant(page);
  const close = () =>
    worker.evaluate(async () => {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      await chrome.sidePanel.close({ windowId: tab.windowId });
    });
  return { ...(await controls(cdp, '/panel.html')), grant, close };
}

export async function openDevTools(page: Page) {
  const cdp = await page.context().newCDPSession(page);
  await expect
    .poll(async () =>
      (await cdp.send('Target.getTargets')).targetInfos.some(
        (t) => t.url.startsWith('chrome-extension://') && t.url.endsWith('/devtools.html'),
      ),
    )
    .toBe(true);
  const chromeUI = await attach(cdp, 'devtools://');
  const select = (show: boolean) =>
    chromeUI(`(async()=>{
    const ui=await import('./ui/legacy/legacy.js');
    const tabs=ui.InspectorView.InspectorView.instance().tabbedPane;
    const id=${show} ? tabs.tabIds().find(id=>id.endsWith('xmob')) : 'elements';
    return !!id && tabs.selectTab(id,true);
  })()`);
  const selected = () =>
    chromeUI(`(async()=>{
    const ui=await import('./ui/legacy/legacy.js');
    return ui.InspectorView.InspectorView.instance().tabbedPane.selectedTabId;
  })()`);
  await expect.poll(() => select(true)).toBe(true);
  return { ...(await controls(cdp, '/panel.html?devtools')), select, selected };
}
