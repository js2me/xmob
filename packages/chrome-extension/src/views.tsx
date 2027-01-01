import { Component, createRef, useEffect, useRef, useState, type ReactNode } from 'react';
import {
  Activity,
  ArrowUpRight,
  Box,
  Boxes,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  CircleDot,
  Copy,
  Cpu,
  GitFork,
  Info,
  List,
  Pin,
  PinOff,
  SearchX,
  Terminal,
  Trash2,
} from 'lucide-react';
import { Fields } from './fields.js';
import { inDevTools } from './connection.js';
import type { ComponentInfo, DevEvent, Snapshot } from './protocol.js';
import { findSourceResource } from './source-resources.js';
import { buildTraces, isTrace, traceEvents, type Trace } from './traces.js';
import { Empty, Filter, IconButton, time } from './ui.js';
import { eventLimit, toggle, type Inspection } from './use-inspection.js';

type Props = { data: Inspection; snapshot: Snapshot; jump: (id: number) => void };

function tree(items: ComponentInfo[], collapsed: number[], flat: boolean) {
  const children = new Map<number, ComponentInfo[]>();
  for (const item of items) {
    const parent = flat ? 0 : (item.parent ?? 0);
    if (!children.has(parent)) children.set(parent, []);
    children.get(parent)!.push(item);
  }
  const output: { item: ComponentInfo; depth: number; hasChildren: boolean }[] = [];
  const visit = (id: number, depth: number) => {
    for (const item of children.get(id) ?? []) {
      output.push({ item, depth, hasChildren: children.has(item.id) });
      if (!collapsed.includes(item.id)) visit(item.id, depth + 1);
    }
  };
  visit(0, 0);
  return output;
}

export function Components({ data, snapshot, jump }: Props) {
  const { search, setSearch } = data;
  const [collapsed, setCollapsed] = useState<number[]>([]);
  const [flat, setFlat] = useState(false);
  const [compact, setCompact] = useState(false);
  const activeRow = useRef<HTMLButtonElement>(null);
  const { components, selected } = snapshot;
  const current = components.find((c) => c.id === selected);
  const parent = components.find((c) => c.id === current?.parent);
  const term = search.trim().toLowerCase();
  const visible = tree(components, collapsed, flat || !!term).filter(
    ({ item }) =>
      !term ||
      item.matches ||
      [item.name, item.hint, '#' + item.id, item.renderer]
        .join(' ')
        .toLowerCase()
        .includes(term),
  );
  useEffect(() => {
    activeRow.current?.scrollIntoView({ block: 'nearest' });
  }, [selected]);
  if (!current)
    return (
      <Empty
        icon={Boxes}
        title={
          snapshot.connected
            ? 'No mounted components'
            : snapshot.graphSession
              ? 'Runtime and Activity available'
              : 'Runtime only'
        }
      >
        {snapshot.connected
          ? 'Waiting for component() or createModel() to activate.'
          : 'Inspect the graph in Runtime. Component models require a development build of xmob.'}
        {!snapshot.connected && (
          <button className="primary" onClick={() => jump(0)}>
            Inspect runtime
          </button>
        )}
      </Empty>
    );
  return (
    <div className={'components' + (compact ? ' compact' : '')}>
      <aside>
        <div className="tools">
          <Filter
            shortcut
            placeholder="Find component or field"
            value={search}
            change={setSearch}
          />
          <IconButton
            icon={flat ? GitFork : List}
            label={flat ? 'Tree view' : 'List view'}
            onClick={() => setFlat(!flat)}
          />
          <IconButton
            icon={compact ? ChevronDown : ChevronUp}
            label={compact ? 'Show tree' : 'Hide tree'}
            className="fold"
            onClick={() => setCompact(!compact)}
          />
        </div>
        <div className="tree" aria-label="Component tree">
          {visible.length === 0 && <Empty icon={SearchX} title="No components found" />}
          {visible.map(({ item, depth, hasChildren }) => {
            const closed = collapsed.includes(item.id);
            return (
              <div
                key={item.id}
                className={'tree-line' + (item.id === selected ? ' selected' : '')}
                style={{ paddingLeft: Math.min(12, depth) * 15 + 5 }}
              >
                {hasChildren ? (
                  <IconButton
                    className="branch"
                    icon={closed ? ChevronRight : ChevronDown}
                    label={(closed ? 'Expand ' : 'Collapse ') + item.name}
                    onClick={() => setCollapsed((c) => toggle(c, item.id))}
                  />
                ) : (
                  <span className="branch" />
                )}
                <button
                  className="tree-node"
                  data-model={item.name}
                  aria-current={selected === item.id}
                  ref={item.id === selected ? activeRow : undefined}
                  onClick={() => jump(item.id)}
                  title={[item.name, item.hint, '#' + item.id].join(' ')}
                >
                  <Box size={14} />
                  <strong>{item.name}</strong>
                  {item.hint && <span className="hint">{item.hint}</span>}
                  <code>#{item.id}</code>
                </button>
              </div>
            );
          })}
        </div>
      </aside>
      <main className="details">
        <div className="model-head">
          {parent && (
            <button
              className="breadcrumb"
              title="Inspect parent"
              onClick={() => jump(parent.id)}
            >
              {parent.name} <ChevronRight size={13} />
            </button>
          )}
          <h1 title={current.name}>{current.name}</h1>
          <code>#{current.id}</code>
          <span className="framework" title={'Mounted at ' + time(current.mounted)}>
            {current.renderer}
          </span>
          <IconButton
            icon={Copy}
            label="Copy model"
            onClick={() => void data.execute({ kind: 'copy', id: current.id + '/model' })}
          />
          <IconButton
            icon={Terminal}
            label="Save model to page console"
            onClick={() => void data.execute({ kind: 'console', id: current.id + '/model' })}
          />
        </div>
        <Fields key={current.id} sections={snapshot.sections} data={data} />
      </main>
    </div>
  );
}

export function Runtime({ data, snapshot }: Props) {
  const value = (name: string) => snapshot.runtime.find((row) => row.name === name)?.value;
  return (
    <main className="details runtime">
      <div className="model-head">
        <Cpu size={17} />
        <h1>Global state</h1>
        <code>{snapshot.graph}</code>
        <span className="framework">
          {snapshot.connected
            ? 'Development'
            : snapshot.graphSession
              ? 'Graph activity'
              : 'Graph only'}
        </span>
      </div>
      <div className="stats">
        <div>
          <b>{snapshot.connected ? snapshot.components.length : '—'}</b>Mounted
        </div>
        <div>
          <b>{value('actions') ?? '—'}</b>Action depth
        </div>
        <div>
          <b>{value('pendingReactions')?.match(/\d+/)?.[0] ?? '—'}</b>Pending
        </div>
        <div>
          <b>{value('enforceActions')?.replaceAll('"', '')}</b>Enforce actions
        </div>
      </div>
      <Fields
        data={data}
        sections={[
          { name: 'Stores', rows: snapshot.stores },
          { name: 'Root services', rows: snapshot.services },
          { name: 'Runtime', rows: snapshot.runtime },
        ]}
      />
    </main>
  );
}

export function Watches({ data, jump, snapshot }: Props) {
  if (!data.pins.length)
    return (
      <Empty icon={Pin} title="No watches yet">
        Use the pin on a field to keep its latest values here, even as you inspect another
        component.
      </Empty>
    );
  return (
    <main className="watch-list scroll">
      <div className="monitor-head">
        <h1>Watches</h1>
        <button onClick={() => data.setPins([])}>Clear all</button>
      </div>
      {data.pins.map((pin) => (
        <section className="watch" key={pin.id}>
          <div className="toolbar">
            <button
              className="source"
              disabled={
                pin.model !== 0 && !snapshot.components.some((model) => model.id === pin.model)
              }
              onClick={() => jump(pin.model)}
            >
              {pin.label}
              {!!pin.model && ' #' + pin.model} <ArrowUpRight size={12} />
            </button>
            <IconButton
              icon={PinOff}
              label="Unpin"
              onClick={() => data.setPins((list) => list.filter((p) => p.id !== pin.id))}
            />
          </div>
          <div className="watch-value">
            <code title={pin.id}>{pin.name}</code>
            <code>{pin.samples[0].value}</code>
          </div>
          <details>
            <summary>
              {pin.samples.length === 1
                ? 'Initial value'
                : pin.samples.length + ' recent values'}
            </summary>
            {pin.samples.map((sample, i) => (
              <div className="sample" key={i}>
                <time>{time(sample.at)}</time>
                <code>{sample.value}</code>
              </div>
            ))}
          </details>
        </section>
      ))}
    </main>
  );
}

export function Timeline({ data, snapshot, jump }: Props) {
  const [filter, setFilter] = useState('');
  const [selectedKind, setKind] = useState('all');
  const [own, setOwn] = useState(false);
  const { events } = data;
  const kinds = snapshot.graphSession
    ? ['write', 'action', 'reaction']
    : ['write', 'action', 'flow', 'reaction', 'mount', 'unmount'];
  const kind = kinds.includes(selectedKind) ? selectedKind : 'all';
  const visible = events.filter(
    (e) =>
      (kind === 'all' || e.kind === kind) &&
      (!own || e.modelId === snapshot.selected) &&
      [e.label, e.kind, e.modelName, e.modelId]
        .join(' ')
        .toLowerCase()
        .includes(filter.toLowerCase()),
  );
  const current = snapshot.components.find((c) => c.id === snapshot.selected);
  const canOpen = (event: DevEvent) => snapshot.components.some((c) => c.id === event.modelId);
  return (
    <main className="activity">
      <div className="tools">
        <Filter shortcut placeholder="Filter events" value={filter} change={setFilter} />
        <select value={kind} aria-label="Event type" onChange={(e) => setKind(e.target.value)}>
          <option value="all">All events</option>
          {kinds.map((type) => (
            <option key={type}>{type}</option>
          ))}
        </select>
        {current && (
          <IconButton
            icon={CircleDot}
            label={'Only ' + current.name + ' #' + current.id}
            active={own}
            onClick={() => setOwn(!own)}
          />
        )}
        <IconButton icon={Trash2} label="Clear events" onClick={data.clearEvents} />
      </div>
      {snapshot.graphSession && (
        <small className="graph-note">
          Tracking actions, writes to observed values and queued reactions. Field names, methods
          and component lifetimes require a development build.
        </small>
      )}
      {!visible.length ? (
        <Empty
          icon={Activity}
          title={events.length ? 'No matching events' : 'Waiting for activity'}
        >
          {!events.length &&
            (snapshot.graphSession
              ? 'Interact with the app to see new graph events.'
              : snapshot.connected
                ? 'Interact with the app to see writes, actions, reactions and model lifetimes.'
                : 'Activity needs a compatible xmob v4 graph or development registry.')}
        </Empty>
      ) : (
        <div className="scroll">
          {visible.reverse().map((e) => (
            <div className="event" key={e.seq}>
              <time>{time(e.at)}</time>
              <span className={'kind ' + e.kind}>{e.kind}</span>
              <div className="event-name">
                {e.modelId && (
                  <button
                    className="source"
                    disabled={!canOpen(e)}
                    onClick={() => jump(e.modelId!)}
                  >
                    {e.modelName} #{e.modelId}
                    {canOpen(e) && <ArrowUpRight size={12} />}
                  </button>
                )}
                <code>{e.label}</code>
              </div>
              <small title={'Action depth ' + e.depth + ' · Pending reactions ' + e.pending}>
                {e.readers !== undefined ? e.readers + ' readers' : 'depth ' + e.depth}
              </small>
            </div>
          ))}
        </div>
      )}
    </main>
  );
}

function matchesTrace(trace: Trace, filter: string) {
  const query = filter.toLowerCase();
  return [trace.root, ...traceEvents(trace)].some((event) =>
    [event.label, event.kind, event.modelName, event.modelId, event.args, event.stack]
      .join(' ')
      .toLowerCase()
      .includes(query),
  );
}

function TraceEvent({
  event,
  jump,
  canOpen,
}: {
  event: DevEvent;
  jump: (id: number) => void;
  canOpen: boolean;
}) {
  return (
    <div className="trace-event">
      <span className={'kind ' + event.kind}>{event.kind}</span>
      <code title={event.label}>{event.label}</code>
      {event.modelId && (
        <button className="source" disabled={!canOpen} onClick={() => jump(event.modelId!)}>
          {event.modelName} #{event.modelId} {canOpen && <ArrowUpRight size={12} />}
        </button>
      )}
      <time>{time(event.at)}</time>
      {event.args !== undefined && (
        <pre className="trace-value">
          <strong>Arguments</strong>
          {event.args}
        </pre>
      )}
      {event.stack && <TraceStack stack={event.stack} />}
    </div>
  );
}

type SourceFrame = { name: string; url: string; line: number; column: number };

function sourceFrames(stack: string): SourceFrame[] {
  return stack.split('\n').flatMap((line) => {
    const chrome = line.match(/^\s*at (?:(.*?) \()?(.+):(\d+):(\d+)\)?$/);
    const firefox = line.match(/^(.*?)@(.+):(\d+):(\d+)$/);
    const match = chrome ?? firefox;
    if (!match) return [];
    return [
      {
        name: match[1] || '(anonymous)',
        url: match[2],
        line: Number(match[3]),
        column: Number(match[4]),
      },
    ];
  });
}

function TraceStack({ stack }: { stack: string }) {
  const [sourceError, setSourceError] = useState('');
  const frames = sourceFrames(stack);
  if (!frames.length) return null;
  const appFrames = frames.filter(
    (frame) =>
      !frame.url.includes('/packages/core/') &&
      !frame.url.includes('/node_modules/') &&
      !frame.url.startsWith('chrome-extension://'),
  );
  const callSite = appFrames[0];
  const open = async (frame: SourceFrame) => {
    setSourceError('');
    try {
      const resources = await chrome.devtools.inspectedWindow.getResources();
      const resource = findSourceResource(frame.url, resources);
      if (!resource) throw new Error('Frame URL is not available as a page resource.');
      await new Promise<void>((resolve, reject) => {
        resource.getContent((content) =>
          content ? resolve() : reject(new Error('Chrome could not read this script source.')),
        );
      });
      await new Promise<void>((resolve) =>
        chrome.devtools.panels.openResource(
          resource.url,
          Math.max(0, frame.line - 1),
          Math.max(0, frame.column - 1),
          resolve,
        ),
      );
    } catch (error) {
      setSourceError(
        error instanceof Error ? error.message : 'Unable to load this source frame.',
      );
    }
  };
  return (
    <details className="trace-stack">
      <summary>
        Call stack · {frames.length} frames
        {callSite
          ? ` · ${callSite.name} at ${callSite.url}:${callSite.line}:${callSite.column}`
          : ' · no application frame in this synchronous stack'}
      </summary>
      <div className="trace-stack-list">
        {callSite ? (
          <button
            className="trace-open-callsite"
            disabled={!inDevTools}
            onClick={() => open(callSite)}
          >
            {inDevTools ? 'Open app call site in Sources' : 'Open app call site in DevTools'}{' '}
            <ArrowUpRight size={12} />
          </button>
        ) : (
          <small className="trace-no-callsite">
            The synchronous stack has no application frame. Open an individual frame below or
            trigger the action from application code.
          </small>
        )}
        {frames.map((frame, index) => (
          <div className="trace-stack-frame" key={index}>
            <span>
              <code>{frame.name}</code>
              <small title={frame.url}>
                {frame.url}:{frame.line}:{frame.column}
              </small>
            </span>
            <button
              aria-label={'Open frame ' + (index + 1) + ' in Sources'}
              disabled={!inDevTools}
              onClick={() => open(frame)}
            >
              {inDevTools ? 'Open in Sources' : 'Open in DevTools'} <ArrowUpRight size={12} />
            </button>
          </div>
        ))}
        {!inDevTools && (
          <small className="trace-source-note">
            Open the xmob panel inside Chrome DevTools to jump to Sources. The side panel cannot
            switch DevTools panels.
          </small>
        )}
        {sourceError && <small className="trace-source-note danger">{sourceError}</small>}
      </div>
    </details>
  );
}

function TraceGroup({
  trace,
  jump,
  expanded,
  toggle,
  canOpen,
}: {
  trace: Trace;
  jump: (id: number) => void;
  expanded: number[];
  toggle: (seq: number) => void;
  canOpen: (event: DevEvent) => boolean;
}) {
  const open = expanded.includes(trace.root.seq);
  const events = traceEvents(trace);
  const writes = events.filter((event) => event.kind === 'write').length;
  const reactions = events.filter((event) => event.kind === 'reaction').length;
  const summary = [
    writes && `${writes} ${writes === 1 ? 'write' : 'writes'}`,
    reactions && `${reactions} ${reactions === 1 ? 'reaction' : 'reactions'}`,
  ]
    .filter(Boolean)
    .join(' · ');
  return (
    <section className="trace-card">
      <button
        className="trace-summary"
        aria-expanded={open}
        onClick={() => toggle(trace.root.seq)}
      >
        {open ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
        <span className={'kind ' + trace.root.kind}>{trace.root.kind}</span>
        <span className="trace-title">
          <code title={trace.root.label}>{trace.root.label}</code>
        </span>
        {trace.root.modelName && (
          <small className="trace-model">
            {trace.root.modelName}
            {trace.root.modelId ? ' #' + trace.root.modelId : ''}
          </small>
        )}
        <small className="trace-count">{summary || `${events.length} related events`}</small>
        <time>{time(trace.root.at)}</time>
      </button>
      {open && (
        <div className="trace-detail">
          <small className="trace-meta">
            Action depth {trace.root.depth} · Pending reactions {trace.root.pending}
          </small>
          <TraceEvent event={trace.root} jump={jump} canOpen={canOpen(trace.root)} />
          {trace.items.map((item) =>
            isTrace(item) ? (
              <TraceGroup
                key={item.root.seq}
                trace={item}
                jump={jump}
                expanded={expanded}
                toggle={toggle}
                canOpen={canOpen}
              />
            ) : (
              <TraceEvent key={item.seq} event={item} jump={jump} canOpen={canOpen(item)} />
            ),
          )}
        </div>
      )}
    </section>
  );
}

type TraceListProps = {
  events: DevEvent[];
  expanded: number[];
  filter: string;
  children: ReactNode;
};
type Anchor = { row: HTMLElement; top: number };

// Measure before React inserts rows. The buffer can lose rows at the bottom
// simultaneously, so the change in scrollHeight alone doesn't tell us enough.
class TraceList extends Component<TraceListProps> {
  private list = createRef<HTMLDivElement>();

  override getSnapshotBeforeUpdate(previous: TraceListProps): Anchor | null {
    const list = this.list.current!;
    if (previous.events === this.props.events) return null;
    if (!list.scrollTop && !list.querySelector('[aria-expanded="true"], details[open]'))
      return null;
    const top = list.getBoundingClientRect().top;
    for (const row of list.querySelectorAll<HTMLElement>('.trace-summary, .trace-event')) {
      const rect = row.getBoundingClientRect();
      if (rect.bottom > top) return { row, top: rect.top };
    }
    return null;
  }

  override componentDidUpdate(previous: TraceListProps, _: unknown, anchor: Anchor | null) {
    const list = this.list.current!;
    if (previous.filter !== this.props.filter || previous.expanded !== this.props.expanded) {
      list.style.removeProperty('--trace-space');
      return;
    }
    if (previous.events === this.props.events) return;
    // Leave space below an open operation if all older rows were evicted.
    const target = anchor?.row.isConnected
      ? list.scrollTop + anchor.row.getBoundingClientRect().top - anchor.top
      : 0;
    list.style.removeProperty('--trace-space');
    const missing = target + list.clientHeight - list.scrollHeight;
    if (missing > 0) list.style.setProperty('--trace-space', missing + 'px');
    list.scrollTop = target;
  }

  override render() {
    return (
      <div ref={this.list} className="scroll trace-list">
        {this.props.children}
      </div>
    );
  }
}

export function TraceExplorer(props: Props) {
  const { document, graphSession } = props.snapshot;
  return <TraceSession key={JSON.stringify([document, graphSession])} {...props} />;
}

function TraceSession({ data, snapshot, jump }: Props) {
  const [filter, setFilter] = useState('');
  const [expanded, setExpanded] = useState<number[]>([]);
  const [saved, setSaved] = useState<DevEvent[]>([]);
  const first = data.events[0]?.seq;
  const events =
    first === undefined || !saved.length
      ? data.events
      : [...saved.filter((event) => event.seq < first), ...data.events];
  const { traces, ungrouped } = buildTraces(events);
  const visible = traces.reverse().filter((trace) => matchesTrace(trace, filter));
  const loose = ungrouped
    .reverse()
    .filter((event) =>
      [event.label, event.kind, event.modelName, event.modelId, event.args, event.stack]
        .join(' ')
        .toLowerCase()
        .includes(filter.toLowerCase()),
    );
  const toggleTrace = (seq: number) => {
    const next = toggle(expanded, seq);
    // Hold complete open operations separately from Activity's rolling buffer.
    const keep: DevEvent[] = [];
    const roots = new Map(traces.map((trace) => [trace.root.seq, trace]));
    for (const id of [...next].reverse()) {
      const trace = roots.get(id);
      if (!trace) continue;
      const items = traceEvents(trace);
      if (keep.length + items.length + 1 <= eventLimit) keep.push(trace.root, ...items);
    }
    setSaved(keep);
    const available = new Set([...keep, ...data.events].map((event) => event.seq));
    setExpanded(next.filter((id) => available.has(id)));
  };
  const clear = () => {
    setExpanded([]);
    setSaved([]);
    data.clearEvents();
  };
  const canOpen = (event: DevEvent) =>
    !!event.modelId && snapshot.components.some((component) => component.id === event.modelId);
  const visibleEventCount =
    visible.reduce((total, trace) => total + traceEvents(trace).length + 1, 0) + loose.length;
  return (
    <main className="trace-explorer">
      <div className="tools">
        <Filter shortcut placeholder="Filter traces" value={filter} change={setFilter} />
        <label
          className="trace-capture"
          title="Keeps bounded action argument previews in this browser session."
        >
          <input
            type="checkbox"
            checked={data.captureValues}
            disabled={!snapshot.captureValuesAvailable}
            onChange={(event) => data.setCaptureValues(event.target.checked)}
          />
          Capture arguments
        </label>
        {snapshot.connected && !snapshot.captureValuesAvailable && (
          <details className="trace-help">
            <summary
              title="Why are argument previews unavailable?"
              aria-label="Capture requirements"
            >
              <Info size={14} />
            </summary>
            <div className="trace-help-popover">
              Argument previews need a newer @xmob/core development runtime. Source frames can
              still be captured best-effort by the extension.
            </div>
          </details>
        )}
        <IconButton icon={Trash2} label="Clear events" onClick={clear} />
      </div>
      <div className="trace-intro">
        <strong>
          {visible.length} {visible.length === 1 ? 'operation' : 'operations'}
        </strong>
        <span>{visibleEventCount} shown events · grouped by action depth</span>
      </div>
      {snapshot.graphSession && (
        <small className="graph-note">
          Production graph trace: event labels and grouping are best-effort; queued reactions
          may not run.
        </small>
      )}
      {!snapshot.connected && (
        <small className="trace-capture-note">
          Source stacks and argument previews need a current development build; production graph
          tracing is metadata-only.
        </small>
      )}
      {(snapshot.captureValuesActive || events.some((event) => event.args !== undefined)) && (
        <small className="trace-capture-note">
          Previews may contain sensitive app data. Capture stays on while any recording panel
          has it enabled; turn it off in every panel to stop new previews. Clear events only
          clears this panel's display; reload the page to discard the shared buffer.
        </small>
      )}
      {!visible.length && !loose.length ? (
        <Empty
          icon={GitFork}
          title={data.events.length ? 'No matching traces' : 'Waiting for traces'}
        >
          {data.events.length
            ? 'Try another search, or use Activity to inspect the raw event stream.'
            : 'Interact with the app to see action-centered traces. Activity remains available for the raw event stream.'}
        </Empty>
      ) : (
        <TraceList events={data.events} expanded={expanded} filter={filter}>
          {visible.map((trace) => (
            <TraceGroup
              key={trace.root.seq}
              trace={trace}
              jump={jump}
              expanded={expanded}
              toggle={toggleTrace}
              canOpen={canOpen}
            />
          ))}
          {!!loose.length && (
            <section className="trace-loose">
              <h2>Ungrouped events</h2>
              <p>
                No enclosing action was recorded. Its root may be outside the retained event
                buffer, or this runtime may not expose a matching boundary.
              </p>
              {loose.map((event) => (
                <TraceEvent
                  key={event.seq}
                  event={event}
                  jump={jump}
                  canOpen={canOpen(event)}
                />
              ))}
            </section>
          )}
        </TraceList>
      )}
    </main>
  );
}
