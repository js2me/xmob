import { bridgeKey, lease, type Request, type Reply } from './protocol.js';
import { findGraph, getRegistry, Inspector } from './inspector.js';
import { watchGraph, type GraphActivity } from './graph-activity.js';
import { watchTrace } from './trace-recorder.js';
import { errorText } from './values.js';

// Page recorder uses no extension APIs, listeners or network.
// Panels share recording only, not inspection or commands.
const key = Symbol.for(bridgeKey);
if (!Object.hasOwn(globalThis, key)) {
  const documentId = String(performance.timeOrigin);
  type Client = {
    inspector: Inspector;
    cancel?: () => void;
    recording: boolean;
    captureValues: boolean;
    changesAfter?: number;
  };
  const clients = new Map<string, Client>();
  let graph: object | undefined;
  let registry: ReturnType<typeof getRegistry>;
  let activity: GraphActivity | undefined;
  let stopTrace: (() => void) | undefined;
  // A panel can close before its first read.
  const cancelIdle = expire(uninstall);

  // Use Chromium's scheduler because the page can replace or pause timers.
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
    stopTrace?.();
    stopTrace = undefined;
    if (registry) {
      registry.recordUntil = 0;
      registry.captureValues = false;
      if (registry.traceLinks) registry.captureChanges = false;
      registry.events.length = 0;
      registry.resetRecording?.();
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

  // Expire recording leases between tasks, never during a synchronous action.
  function updateRecording() {
    const recording = Array.from(clients.values()).some((client) => client.recording);
    if (registry) registry.recordUntil = recording ? Infinity : 0;
    if (registry)
      registry.captureValues = Array.from(clients.values()).some(
        (client) => client.recording && client.captureValues,
      );
    if (registry?.traceLinks)
      registry.captureChanges = Array.from(clients.values()).some(
        (client) => client.recording && client.changesAfter !== undefined,
      );
    if (activity) activity.recording = recording;
  }

  function renew(
    token: string,
    client: Client,
    recording: boolean,
    captureValues = client.captureValues,
  ) {
    client.cancel?.();
    client.cancel = expire(() => release(token, true));
    client.recording = recording;
    if (!recording) client.changesAfter = undefined;
    client.captureValues = captureValues;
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
          // Allow a full lease after a command delays polling.
          if (clients.get(token) === client) renew(token, client, client.recording);
        }
      }
      if (!graph) {
        graph = current.graph;
        registry = next;
        if ((current.key === '@xmob/5' || current.key === '@xmob/4') && !('devtools' in graph))
          activity = watchGraph(graph);
        else if (registry) stopTrace = watchTrace(registry, graph, current.key);
      }
      if (!client) {
        client = {
          inspector: new Inspector(documentId, activity),
          recording: false,
          captureValues: false,
        };
        clients.set(token, client);
        // Resume from the live edge, not another panel's history.
        task = { ...task, after: undefined };
      }
      cancelIdle();
      // Shared recorder, independent opt-in periods. Never replay a preview
      // captured for another client before this one enabled changes.
      if (task.captureChanges && registry?.traceLinks && !task.paused)
        client.changesAfter ??= registry.sequence;
      else client.changesAfter = undefined;
      renew(token, client, !task.paused, task.captureValues);
      const snapshot = client.inspector.read(current.key, graph, task);
      const since = client.changesAfter ?? Infinity;
      snapshot.events = snapshot.events.map((event) => {
        if (!event.change || event.seq > since) return event;
        const copy = { ...event };
        delete copy.change;
        return copy;
      });
      return snapshot;
    } catch (error) {
      release(token);
      return { error: true, message: errorText(error) };
    }
  }

  window.addEventListener('pagehide', uninstall);
  Object.defineProperty(globalThis, key, { value: inspect, configurable: true });
}
