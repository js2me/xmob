import { bridgeKey, type Request, type Reply } from './protocol.js';
import { findGraph, Inspector } from './inspector.js';
import { errorText } from './values.js';

// Runs in the page, with no extension APIs, message listeners or network access.
// Independent panels own their selections, expanded values and command handles.
const key = Symbol.for(bridgeKey);
if (!Object.hasOwn(globalThis, key)) {
  const documentId = performance.timeOrigin + '-' + Math.random().toString(36).slice(2);
  const clients = new Map<string, { inspector: Inspector; timer: number }>();
  function release(token: string) {
    const client = clients.get(token);
    if (!client) return;
    clearTimeout(client.timer);
    client.inspector.dispose();
    clients.delete(token);
  }
  function inspect({ token, document, task }: Request): Reply {
    try {
      const graph = findGraph();
      if (!graph) return { absent: true };
      let client = clients.get(token);
      if (task.kind === 'close') {
        release(token);
        return { message: 'Closed' };
      }
      if (task.kind !== 'read') {
        if (!client || document !== documentId)
          return {
            error: true,
            message: 'The inspected document changed. Refresh before trying again.',
          };
        return client.inspector.execute(task);
      }
      if (!client) {
        client = { inspector: new Inspector(documentId), timer: 0 };
        clients.set(token, client);
      }
      clearTimeout(client.timer);
      client.timer = window.setTimeout(() => release(token), 5000);
      return client.inspector.read(graph.key, graph.graph, task);
    } catch (error) {
      return { error: true, message: errorText(error) };
    }
  }
  Object.defineProperty(globalThis, key, { value: inspect, configurable: true });
}
