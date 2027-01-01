import { useCallback, useEffect, useRef, useState } from 'react';
import { Connection, panelVisible } from './connection.js';
import { pollInterval, observablePath } from './protocol.js';
import type { DevEvent, Operation, Read, Result, Row, Snapshot } from './protocol.js';
import { errorText } from './values.js';

export const eventLimit = 300;

export interface Pin {
  id: string;
  model: number;
  label: string;
  name: string;
  samples: { value: string; at: number }[];
}

function sample(pins: Pin[], rows: Row[]) {
  let changed = false;
  const next = pins.map((pin) => {
    const current = rows.find((row) => row.id === pin.id);
    const value = current?.value ?? 'Unavailable';
    if (pin.samples[0]?.value === value) return pin;
    changed = true;
    return { ...pin, samples: [{ value, at: Date.now() }, ...pin.samples].slice(0, 30) };
  });
  return changed ? next : pins;
}

export function toggle<T>(values: T[], item: T): T[] {
  return values.includes(item) ? values.filter((v) => v !== item) : [...values, item];
}

export function useInspection(connection?: Connection) {
  const [search, setSearch] = useState('');
  const [snapshot, setSnapshot] = useState<Snapshot>();
  const [error, setError] = useState<string>();
  const [paused, setPaused] = useState(false);
  const [captureValues, setCaptureValues] = useState(false);
  const [captureChanges, setCaptureChanges] = useState(false);
  const [observable, setObservable] = useState<string>();
  const [traceEpoch, setTraceEpoch] = useState(0);
  const [events, setEvents] = useState<DevEvent[]>([]);
  const [pins, setPins] = useState<Pin[]>([]);
  const [selected, setSelected] = useState<number>();
  const [expanded, setExpanded] = useState<string[]>([]);
  const [limits, setLimits] = useState<Record<string, number>>({});
  const [message, setMessage] = useState<Result>();
  const [busy, setBusy] = useState(false);
  const last = useRef<Snapshot | undefined>(undefined);
  const signature = useRef('');
  const hidden = useRef(!panelVisible());
  const reading = useRef(false);
  const queued = useRef(false);
  const executing = useRef(false);
  const disposed = useRef(false);
  const options = useRef<Read>({ kind: 'read', expanded: [], watches: [], limits: {} });
  const watchIds = pins.map((p) => p.id);

  const refresh = useCallback(
    async function read() {
      if (disposed.current || hidden.current || !connection) return;
      if (reading.current || executing.current) {
        queued.current = true;
        return;
      }
      reading.current = true;
      const before = last.current;
      const requested = options.current;
      try {
        const reply = await connection.request({ ...requested, after: before?.sequence });
        if (disposed.current || hidden.current) return;
        if ('absent' in reply) {
          signature.current = '';
          setSnapshot(undefined);
          setError('No xmob runtime found');
          return;
        }
        if (!('document' in reply))
          throw new Error('message' in reply ? reply.message : 'Waiting for the page');
        const next = JSON.stringify(reply);
        if (next === signature.current) return;
        signature.current = next;
        if (before && before.document !== reply.document) {
          setSearch('');
          setExpanded([]);
          setSelected(undefined);
          setLimits({});
          setPins([]);
          setObservable(undefined);
          setEvents([]);
          setTraceEpoch((v) => v + 1);
          options.current.pendingCall = undefined;
          setMessage(undefined);
        } else {
          if (
            before &&
            (reply.graphSession !== before.graphSession ||
              reply.recorderSession !== before.recorderSession ||
              reply.sequence < before.sequence)
          ) {
            setObservable(undefined);
            setPins((list) => list.filter((pin) => !pin.id.startsWith('0/observable/')));
            setEvents([]);
            setTraceEpoch((v) => v + 1);
          }
          if (reply.events.length)
            setEvents((list) => [...list, ...reply.events].slice(-eventLimit));
          setPins((previous) => sample(previous, reply.pins));
          if (reply.result && reply.result.callId === options.current.pendingCall) {
            options.current.pendingCall = undefined;
            setMessage(reply.result);
          }
        }
        last.current = reply;
        setError(undefined);
        setSnapshot(reply);
        setSelected((current) => (current === requested.selected ? reply.selected : current));
      } catch (e) {
        signature.current = '';
        if (!disposed.current && !hidden.current) {
          setSnapshot(undefined);
          setError(errorText(e));
        }
      } finally {
        reading.current = false;
        if (queued.current && !disposed.current && !executing.current) {
          queued.current = false;
          void read();
        }
      }
    },
    [connection],
  );

  useEffect(() => {
    if (!connection) return;
    options.current.paused = paused;
    let timer: number | undefined;
    function hide() {
      clearInterval(timer);
      timer = undefined;
      if (hidden.current) return;
      hidden.current = true;
      connection?.suspend();
    }
    function keepAlive() {
      if (last.current && !hidden.current)
        void connection?.request({ kind: 'keepalive' }, last.current.document).catch(() => {});
    }
    function show() {
      if (!panelVisible()) return;
      if (timer === undefined) {
        if (paused) keepAlive();
        else if (!hidden.current && last.current) void refresh();
        timer = window.setInterval(paused ? keepAlive : refresh, pollInterval);
      }
      if (!hidden.current) return;
      hidden.current = false;
      void refresh();
    }
    function visibility() {
      if (panelVisible()) show();
      else hide();
    }
    window.addEventListener('xmob-shown', show);
    window.addEventListener('xmob-hidden', hide);
    window.addEventListener('pagehide', hide);
    window.addEventListener('pageshow', show);
    document.addEventListener('visibilitychange', visibility);
    visibility();
    return () => {
      clearInterval(timer);
      window.removeEventListener('xmob-shown', show);
      window.removeEventListener('xmob-hidden', hide);
      window.removeEventListener('pagehide', hide);
      window.removeEventListener('pageshow', show);
      document.removeEventListener('visibilitychange', visibility);
    };
  }, [connection, refresh, paused]);

  const watches = JSON.stringify(watchIds);
  useEffect(() => {
    options.current = {
      ...options.current,
      captureValues,
      captureChanges,
      observable,
      expanded,
      selected,
      limits,
      search: search.trim().toLowerCase(),
      watches: JSON.parse(watches),
    };
    void refresh();
  }, [
    observable,
    captureChanges,
    captureValues,
    expanded,
    selected,
    limits,
    search,
    watches,
    refresh,
  ]);
  useEffect(
    () => () => {
      disposed.current = true;
      connection?.close();
    },
    [connection],
  );
  useEffect(() => {
    if (!message || message.pending) return;
    const timer = window.setTimeout(() => setMessage(undefined), message.error ? 8500 : 4000);
    return () => clearTimeout(timer);
  }, [message]);

  async function execute(task: Operation) {
    if (!connection || !snapshot || hidden.current || executing.current) return false;
    setBusy(true);
    executing.current = true;
    try {
      const result = await connection.request(task, snapshot.document);
      if (!('message' in result))
        throw new Error('The document changed. Refresh and try again.');
      if (task.kind === 'copy' && typeof result.copy === 'string' && !disposed.current)
        await connection.copy(result.copy);
      if (task.kind === 'call') options.current.pendingCall = result.callId;
      setMessage(result);
      return !result.error;
    } catch (e) {
      setMessage({ error: true, message: errorText(e) });
      return false;
    } finally {
      executing.current = false;
      setBusy(false);
      void refresh();
    }
  }

  function pin(row: Row) {
    const model = Number(row.id.split('/')[0]);
    const label = snapshot?.components.find((c) => model === c.id)?.name ?? 'Runtime';
    setPins((prev) =>
      prev.some((pin) => pin.id === row.id)
        ? prev.filter((pin) => pin.id !== row.id)
        : [
            ...prev,
            {
              id: row.id,
              model,
              label,
              name: row.path ?? row.name,
              samples: [{ value: row.value, at: Date.now() }],
            },
          ],
    );
  }
  return {
    search,
    setSearch,
    snapshot,
    error,
    refresh,
    paused,
    setPaused,
    captureValues,
    setCaptureValues,
    selected,
    setSelected,
    pins,
    setPins,
    pin,
    message,
    setMessage,
    busy,
    events,
    observable,
    setObservable,
    inspectWrite: (event: DevEvent) => {
      const session = snapshot?.recorderSession ?? snapshot?.graphSession;
      if (event.observableId && session)
        setObservable(observablePath(session, event.observableId));
    },
    traceEpoch,
    captureChanges,
    setCaptureChanges,
    clearEvents: () => {
      setEvents([]);
      setTraceEpoch((v) => v + 1);
    },
    copyText: async (text: string) => {
      try {
        if (!connection) return;
        await connection.copy(text);
        setMessage({ message: 'Copied to clipboard' });
      } catch (e) {
        setMessage({ message: errorText(e), error: true });
      }
    },
    execute,
    expanded,
    expand: (id: string) => setExpanded((old) => toggle(old, id)),
    more: (id: string) => setLimits((old) => ({ ...old, [id]: (old[id] ?? 100) + 100 })),
  };
}

export type Inspection = ReturnType<typeof useInspection>;
