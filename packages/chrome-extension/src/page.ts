import { bridgeKey, lease, type Request, type Reply } from './protocol.js';
import { findGraph, getRegistry, Inspector } from './inspector.js';
import { watchGraph, type GraphActivity } from './graph-activity.js';
import { errorText } from './values.js';

// Runs in the page, with no extension APIs, message listeners or network access.
// Panels share one recorder, but never selections, expanded values or commands.
const key = Symbol.for(bridgeKey);
if (!Object.hasOwn(globalThis, key)) {
  const documentId = String(performance.timeOrigin);
  type Client = { inspector: Inspector; cancel?: () => void; recording: boolean };
  const clients = new Map<string, Client>();
  let graph: object | undefined;
  let registry: ReturnType<typeof getRegistry>;
  let activity: GraphActivity | undefined;
  // The panel can disappear between injecting this file and its first read.
  const cancelIdle = expire(uninstall);

  // Page code can replace setTimeout and pause its clock without stopping
  // user input. Prefer a cancellable delayed task on Chromium's scheduler.
  function expire(end: () => void) {
    type Scheduler = {
      postTask(
        task: () => void,
        options: { signal: AbortSignal; delay: number },
      ): Promise<void>;
    };
    const { scheduler } = window as Window & { scheduler?: Scheduler };
    if (typeof scheduler?.postTask === 'function') {
      const controller = new AbortController();
      void scheduler.postTask(end, { signal: controller.signal, delay: lease }).catch(() => {});
      return () => controller.abort();
    }
    const timer = window.setTimeout(end, lease);
    return () => clearTimeout(timer);
  }

  function reset() {
    for (const client of clients.values()) {
      client.cancel?.();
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
    cancelIdle();
    window.removeEventListener('pagehide', uninstall);
    if (Object.getOwnPropertyDescriptor(globalThis, key)?.value === inspect)
      Reflect.deleteProperty(globalThis, key);
    reset();
  }

  function release(token: string, suspend = false) {
    const client = clients.get(token);
    if (client) {
      client.cancel?.();
      client.inspector.dispose(suspend ? registry : undefined);
      clients.delete(token);
    }
    if (!clients.size) uninstall();
    else updateRecording();
  }

  // A synchronous action can block both a poll and its expiry timer. Let the
  // timer end the lease between tasks, never halfway through an action.
  function updateRecording() {
    const recording = Array.from(clients.values()).some((client) => client.recording);
    if (registry) registry.recordUntil = recording ? Infinity : 0;
    if (activity) activity.recording = recording;
  }

  function renew(token: string, client: Client, recording: boolean) {
    client.cancel?.();
    client.cancel = expire(() => release(token, true));
    client.recording = recording;
    updateRecording();
  }

  function inspect({ token, document, task }: Request): Reply {
    try {
      if (Object.getOwnPropertyDescriptor(globalThis, key)?.value !== inspect)
        return { absent: true };
      if (task.kind === 'close') {
        release(token, task.suspend);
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
        // A paused panel keeps its history but does not own a recording lease.
        if (client && document === documentId) renew(token, client, false);
        return { message: 'Paused' };
      }
      if (task.kind !== 'read') {
        if (!client || document !== documentId)
          return {
            error: true,
            message: 'The inspected document changed. Refresh before trying again.',
          };
        try {
          return client.inspector.execute(task);
        } finally {
          // The panel defers polls while a command is running. Give its first
          // follow-up read a full lease before dropping the recorded events.
          if (clients.get(token) === client) renew(token, client, client.recording);
        }
      }
      if (!graph) {
        graph = current.graph;
        registry = next;
        if (current.key === '@xmob/4' && !('devtools' in graph)) activity = watchGraph(graph);
      }
      if (!client) {
        client = { inspector: new Inspector(documentId, activity), recording: false };
        clients.set(token, client);
        // Start at the live edge even if another panel recorded while we were hidden.
        task = { ...task, after: undefined };
      }
      cancelIdle();
      renew(token, client, !task.paused);
      return client.inspector.read(current.key, graph, task);
    } catch (error) {
      release(token);
      return { error: true, message: errorText(error) };
    }
  }

  window.addEventListener('pagehide', uninstall);
  Object.defineProperty(globalThis, key, { value: inspect, configurable: true });
}
