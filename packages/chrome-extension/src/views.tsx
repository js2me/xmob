import { useEffect, useRef, useState } from 'react';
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
  List,
  Pin,
  PinOff,
  SearchX,
  Terminal,
  Trash2,
} from 'lucide-react';
import { Fields } from './fields.js';
import { observableRoot } from './protocol.js';
import type { ComponentInfo, DevEvent, Snapshot } from './protocol.js';
import {
  eventLabel,
  matchesEvent,
  ownerLabel,
  type TraceIndex,
  type OperationTrace,
} from './traces.js';
import { Empty, Filter, IconButton, time } from './ui.js';
import { toggle, type Inspection } from './use-inspection.js';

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
              onClick={() =>
                observableRoot(pin.id)
                  ? data.setObservable(observableRoot(pin.id))
                  : jump(pin.model)
              }
            >
              {observableRoot(pin.id) ? 'Observable #' + pin.id.split('/')[3] : pin.label}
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

export function Timeline({
  data,
  snapshot,
  jump,
  index,
  open,
  unlinked,
  onAll,
  back,
}: Props & {
  index: TraceIndex;
  open: (op: OperationTrace, event: DevEvent) => void;
  unlinked?: Set<number>;
  onAll: () => void;
  back: () => void;
}) {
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
      (!unlinked || unlinked.has(e.seq)) &&
      (kind === 'all' || e.kind === kind) &&
      (!own || e.modelId === snapshot.selected) &&
      matchesEvent(e, filter),
  );
  const current = snapshot.components.find((c) => c.id === snapshot.selected);
  const canOpen = (event: DevEvent) => snapshot.components.some((c) => c.id === event.modelId);
  return (
    <main className="activity">
      {unlinked && (
        <div className="activity-scope">
          <button onClick={back}>← Traces</button>
          <strong>Unlinked events</strong>
          <button onClick={onAll}>Show all</button>
        </div>
      )}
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
                : 'Activity needs a compatible xmob v4 or v5 graph or development registry.')}
        </Empty>
      ) : (
        <div className="scroll">
          {visible.reverse().map((e) => (
            <div className="event" key={e.seq} id={'activity-' + e.seq} tabIndex={-1}>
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
                {e.storeId && <small>{ownerLabel(e)}</small>}
                {e.kind === 'write' &&
                e.observableId &&
                (snapshot.recorderSession || snapshot.graphSession) ? (
                  <button
                    className="observable-link"
                    title={'Inspect Observable #' + e.observableId}
                    onClick={() => data.inspectWrite(e)}
                  >
                    <code>{eventLabel(e)}</code>
                    <ArrowUpRight size={12} />
                  </button>
                ) : (
                  <code>{e.reactionId ? e.label : eventLabel(e)}</code>
                )}
                {e.reactionId && <small>#{e.reactionId}</small>}
                {e.phase && e.phase !== 'queued' && <small>{e.phase}</small>}
                {index.owners.get(e.seq)?.map((op) => (
                  <button
                    key={op.root.seq}
                    className="source"
                    title={'Open ' + op.root.label + ' #' + op.root.seq + ' in Trace Explorer'}
                    onClick={() => open(op, e)}
                  >
                    {op.root.label} #{op.root.seq} <ArrowUpRight size={11} />
                  </button>
                ))}
                {!index.owners.has(e.seq) &&
                  e.causes?.map((c, i) => {
                    const write = index.bySeq.get(c.write);
                    if (!write) return null;
                    return (
                      <button
                        className="source"
                        key={i}
                        onClick={() => {
                          setKind('all');
                          setFilter('');
                          setOwn(false);
                          onAll();
                          requestAnimationFrame(() =>
                            document.getElementById('activity-' + c.write)?.focus(),
                          );
                        }}
                      >
                        From {eventLabel(write)} #{c.write}
                      </button>
                    );
                  })}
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
