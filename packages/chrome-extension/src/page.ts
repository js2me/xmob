import { bridgeKey, lease, type Request, type Reply } from './protocol.js';
import { findGraph, getRegistry, Inspector } from './inspector.js';
import { watchGraph, type GraphActivity } from './graph-activity.js';
import { errorText } from './values.js';

// Runs in the page, with no extension APIs, message listeners or network access.
// Panels share one recorder, but never selections, expanded values or commands.
const key = Symbol.for(bridgeKey);
if (!Object.hasOwn(globalThis, key)) {
  const documentId = String(performance.timeOrigin);
  const clients = new Map<string, { inspector: Inspector; timer: number }>();
  let graph: object | undefined;
  let registry: ReturnType<typeof getRegistry>;
  let activity: GraphActivity | undefined;
  // The panel can disappear between injecting this file and its first read.
  const idle = window.setTimeout(uninstall, lease);

  function reset() {
    for (const client of clients.values()) {
      clearTimeout(client.timer);
      client.inspector.dispose();
    }
    clients.clear();
    activity?.dispose();
    activity = undefined;
    if (registry) {
      registry.recordUntil = 0;
      registry.events.length = 0;
    }
    registry = undefined;
    graph = undefined;
  }

  function uninstall() {
    clearTimeout(idle);
    window.removeEventListener('pagehide', uninstall);
    if (Object.getOwnPropertyDescriptor(globalThis, key)?.value === inspect)
      Reflect.deleteProperty(globalThis, key);
    reset();
  }

  function release(token: string) {
    const client = clients.get(token);
    if (client) {
      clearTimeout(client.timer);
      client.inspector.dispose();
      clients.delete(token);
    }
    if (!clients.size) uninstall();
  }

  function renew(token: string, client: { timer: number }) {
    clearTimeout(client.timer);
    client.timer = window.setTimeout(() => release(token), lease);
  }

  function inspect({ token, document, task }: Request): Reply {
    try {
      if (Object.getOwnPropertyDescriptor(globalThis, key)?.value !== inspect)
        return { absent: true };
      if (task.kind === 'close') {
        release(token);
        return { message: 'Closed' };
      }
      const current = findGraph();
      if (!current) {
        uninstall();
        return { absent: true };
      }
      const next = getRegistry(current.graph);
      if (graph && (graph !== current.graph || registry !== next)) {
        if (task.kind === 'read') reset();
        else uninstall();
      }
      let client = clients.get(token);
      if (task.kind === 'keepalive') {
        // A visible, paused panel keeps its history without reading state
        // or extending the recorder's deadline. Never attach from a heartbeat.
        if (client && document === documentId) renew(token, client);
        return { message: 'Paused' };
      }
      if (task.kind !== 'read') {
        if (!client || document !== documentId)
          return {
            error: true,
            message: 'The inspected document changed. Refresh before trying again.',
          };
        return client.inspector.execute(task);
      }
      if (!graph) {
        graph = current.graph;
        registry = next;
        if (current.key === '@xmob/4' && !('devtools' in graph)) activity = watchGraph(graph);
      }
      if (!client) {
        client = { inspector: new Inspector(documentId, activity), timer: 0 };
        clients.set(token, client);
        // Start at the live edge even if another panel recorded while we were hidden.
        task = { ...task, after: undefined };
      }
      clearTimeout(idle);
      renew(token, client);
      return client.inspector.read(current.key, graph, task);
    } catch (error) {
      release(token);
      return { error: true, message: errorText(error) };
    }
  }

  window.addEventListener('pagehide', uninstall);
  Object.defineProperty(globalThis, key, { value: inspect, configurable: true });
}
