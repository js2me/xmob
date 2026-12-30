import { bridgeKey, pollInterval, type Request, type Reply } from './protocol.js';

export const inDevTools = !!chrome.devtools?.inspectedWindow;
export const origins = ['http://*/*', 'https://*/*'];
export const panelVisible = () =>
  !document.hidden &&
  (!inDevTools || document.documentElement.hasAttribute('data-xmob-visible'));

export interface SideClient {
  target: { tabId: number; documentIds: [string] };
  token: string;
}
type Target = 'devtools' | SideClient['target'];
export type Select = (target?: Target, message?: string) => void;

// Chrome serializes this function into the inspected page's main world. It
// must have no closed-over names. All dynamic inputs travel as data.
function invoke(key: string, request: Request): Reply {
  const handler = Object.getOwnPropertyDescriptor(globalThis, Symbol.for(key))?.value;
  if (typeof handler === 'function') return handler(request);
  const found = ['@xmob/4', '@xmob/3', '@xmob/2', '@xmob'].some((name) =>
    Object.hasOwn(globalThis, Symbol.for(name)),
  );
  return found ? { install: true } : { absent: true };
}

export async function sendToDocument(target: SideClient['target'], request: Request) {
  const [frame] = await chrome.scripting.executeScript({
    target,
    world: 'MAIN',
    func: invoke,
    args: [bridgeKey, request],
  });
  if (!frame?.result) throw new Error('The page did not respond');
  return frame.result;
}

function evaluate<T>(expression: string) {
  return new Promise<T>((resolve, reject) => {
    chrome.devtools.inspectedWindow.eval<T>(expression, (result, error) => {
      if (error)
        reject(new Error(error.value || error.description || 'Unable to inspect this page'));
      else resolve(result);
    });
  });
}

let script: Promise<string> | undefined;

export class Connection {
  readonly token = crypto.randomUUID();
  private client?: string;
  private port?: chrome.runtime.Port;
  private alive = true;
  constructor(readonly target: Target) {}

  private async send(request: Request): Promise<Reply> {
    if (this.target === 'devtools') {
      return evaluate(
        '(' + invoke.toString() + ')(...' + JSON.stringify([bridgeKey, request]) + ')',
      );
    }
    return sendToDocument(this.target, request);
  }

  async request(task: Request['task'], document?: string) {
    if (!this.alive || !panelVisible()) throw new Error('The panel is hidden');
    const token = (this.client ??= crypto.randomUUID());
    const current = () => this.alive && token === this.client && panelVisible();
    const request = { token, task, document };
    if (this.target !== 'devtools' && task.kind !== 'read' && task.kind !== 'keepalive') {
      const [active] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (!current() || active?.id !== this.target.tabId)
        throw new Error('The active tab changed');
    }
    let response = await this.send(request);
    if (current() && 'install' in response && task.kind === 'read') {
      if (this.target === 'devtools') {
        script ??= fetch(chrome.runtime.getURL('page.js')).then((r) => r.text());
        const source = await script;
        if (current()) await evaluate(source + '\n; null');
      } else {
        await chrome.scripting.executeScript({
          target: this.target,
          world: 'MAIN',
          files: ['page.js'],
        });
      }
      // Never retry a command. It could already have changed application state.
      if (current()) response = await this.send(request);
    }
    // A hide can race injection or the first read. Don't leave an orphan,
    // and don't close a new session if the user already switched back.
    if (!current()) this.release(token);
    else if (
      this.target !== 'devtools' &&
      !this.port &&
      ('document' in response || task.kind === 'keepalive')
    ) {
      // Let the worker close this exact client even if Chrome destroys the panel.
      const port = chrome.runtime.connect({ name: bridgeKey });
      this.port = port;
      port.onDisconnect.addListener(() => {
        // A worker can go idle. Register again on the next poll.
        if (this.port === port) this.port = undefined;
      });
      port.postMessage({ target: this.target, token } satisfies SideClient);
    }
    return response;
  }

  async copy(text: string) {
    try {
      await navigator.clipboard.writeText(text);
    } catch (error) {
      if (!this.alive || this.target !== 'devtools') throw error;
      // DevTools provides its own clipboard helper when the embedded frame
      // does not have focus. The copied string is passed as a JSON literal.
      await evaluate('copy(' + JSON.stringify(text) + '); null');
    }
  }

  close() {
    this.alive = false;
    this.suspend();
  }

  suspend() {
    if (this.port) this.port.disconnect();
    else if (this.client) this.release(this.client);
    this.port = undefined;
    this.client = undefined;
  }

  private release(token: string) {
    const suspend = this.alive && this.target === 'devtools';
    void this.send({ token, task: { kind: 'close', suspend } }).catch(() => {});
  }
}

export function observeTarget(select: Select) {
  if (inDevTools) {
    let changed = true;
    const show = () => {
      if (!changed || !panelVisible()) return;
      select('devtools');
      changed = false;
    };
    const navigate = () => {
      changed = true;
      show();
    };
    chrome.devtools.network.onNavigated.addListener(navigate);
    window.addEventListener('xmob-shown', show);
    document.addEventListener('visibilitychange', show);
    show();
    return () => {
      chrome.devtools.network.onNavigated.removeListener(navigate);
      window.removeEventListener('xmob-shown', show);
      document.removeEventListener('visibilitychange', show);
    };
  }

  let generation = 0;
  let tabId: number | undefined;
  let windowId: number | undefined;
  let current: string | undefined;
  const access =
    'Click the xmob toolbar icon on this tab to grant access. Chrome blocks extensions on internal pages.';
  const update = async () => {
    const revision = ++generation;
    if (document.hidden) return;
    try {
      const [tab] = await chrome.tabs.query({
        active: true,
        ...(windowId == null ? { currentWindow: true } : { windowId }),
      });
      if (revision !== generation || !tab?.id) return;
      windowId = tab.windowId;
      tabId = tab.id;
      if (!/^https?:/.test(tab.url || tab.pendingUrl || '')) {
        current = undefined;
        select(undefined, access);
        return;
      }
      const target = { tabId };
      const probe = () =>
        chrome.scripting.executeScript({
          target,
          injectImmediately: true,
          func: () => null,
        });
      const [frame] = await probe().catch(async () => {
        // activeTab can expose the URL before scripting access reaches the renderer.
        // Retry only this read-only probe and only while the target is unchanged.
        await new Promise((resolve) => window.setTimeout(resolve, pollInterval));
        return revision === generation ? probe() : [];
      });
      if (revision !== generation || !frame || current === frame.documentId) return;
      current = frame.documentId;
      select({ tabId, documentIds: [current] });
    } catch {
      if (revision !== generation) return;
      current = undefined;
      select(undefined, access);
    }
  };
  const reset = () => {
    current = undefined;
    tabId = undefined;
    select();
    void update();
  };
  const activate = (event: chrome.tabs.OnActivatedInfo) => {
    if (windowId == null || windowId === event.windowId) reset();
  };
  const change = (id: number, info: chrome.tabs.OnUpdatedInfo) => {
    if (id === tabId && info.status) void update();
  };
  const grant = (tab: chrome.tabs.Tab) => {
    if (tab.id === tabId) void update();
  };
  const replace = (_added: number, removed: number) => {
    if (removed === tabId) reset();
  };
  chrome.tabs.onActivated.addListener(activate);
  chrome.tabs.onUpdated.addListener(change);
  chrome.tabs.onReplaced.addListener(replace);
  chrome.permissions.onAdded.addListener(update);
  chrome.permissions.onRemoved.addListener(reset);
  chrome.action.onClicked.addListener(grant);
  document.addEventListener('visibilitychange', reset);
  void update();
  return () => {
    generation++;
    chrome.tabs.onActivated.removeListener(activate);
    chrome.tabs.onUpdated.removeListener(change);
    chrome.tabs.onReplaced.removeListener(replace);
    chrome.permissions.onAdded.removeListener(update);
    chrome.permissions.onRemoved.removeListener(reset);
    chrome.action.onClicked.removeListener(grant);
    document.removeEventListener('visibilitychange', reset);
  };
}
