import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUp,
  ArrowUpRight,
  Filter as Funnel,
  GitFork,
  Info,
  Pin,
  Trash2,
  X,
} from 'lucide-react';
import type { DevEvent, Snapshot } from './protocol.js';
import type { Inspection } from './use-inspection.js';
import {
  indexTraces,
  matchesEvent,
  modelKey,
  ownerLabel,
  summary,
  type OperationTrace,
} from './traces.js';
import { TraceDetails, type Section } from './trace-details.js';
import { ObservableDialog } from './observable-dialog.js';
import { Timeline } from './views.js';
import { Empty, Filter, IconButton, time } from './ui.js';

type Props = {
  data: Inspection;
  snapshot: Snapshot;
  jump: (id: number) => void;
  tab: string;
  navigate: (tab: 'Trace Explorer' | 'Activity') => void;
};
const defaults = {
  query: '',
  model: '',
  kind: '',
  writes: false,
  reactions: false,
  similar: '',
};
type Selection = { op: OperationTrace; focus?: number; section: Section };
type Position = { seq: number; offset: number; top: number };

function Capture({ data, snapshot }: Pick<Props, 'data' | 'snapshot'>) {
  return (
    <>
      <label className="trace-capture" title="Record bounded previews of action arguments">
        <input
          type="checkbox"
          checked={data.captureValues}
          disabled={!snapshot.captureValuesAvailable}
          onChange={(e) => data.setCaptureValues(e.target.checked)}
        />
        Capture arguments
      </label>
      <label
        className="trace-capture"
        title="Record before and after values for observable fields"
      >
        <input
          type="checkbox"
          checked={data.captureChanges}
          disabled={!snapshot.traceLinks}
          onChange={(e) => data.setCaptureChanges(e.target.checked)}
        />
        Capture changes
      </label>
      <details className="trace-help">
        <summary aria-label="Capture requirements">
          <Info size={14} />
        </summary>
        <div className="trace-help-popover">
          {!snapshot.captureValuesAvailable &&
            'Argument previews need a newer @xmob/core development runtime. '}
          {!snapshot.traceLinks &&
            'Change previews and reaction links require a newer @xmob/core development runtime. '}
          Only future events are captured. Previews can contain private data. Arguments are
          shared by recording panels. Clear events clears this panel. Reload the page to discard
          the shared buffer.
        </div>
      </details>
    </>
  );
}

// Keep navigation state above the two views, scoped to one document/recorder.
// Only a selected operation and a comparison baseline may outlive the live buffer.
export function TracePanel({ data, snapshot, jump, tab, navigate }: Props) {
  const [selection, select] = useState<Selection>();
  const [pin, setPin] = useState<OperationTrace>();
  const [filters, setFilters] = useState(defaults);
  const [more, setMore] = useState(false);
  const [unlinked, setUnlinked] = useState(false);
  const [seen, setSeen] = useState<number>();
  const list = useRef<HTMLDivElement>(null);
  const position = useRef<Position | null>(null);
  const detailsTop = useRef(0);
  const active = tab === 'Trace Explorer';
  const browsing = active || tab === 'Activity' || !!data.observable;
  const index = useMemo(() => {
    const events = new Map<number, DevEvent>();
    if (browsing || pin || selection) {
      for (const saved of [pin, selection?.op])
        for (const e of saved?.events ?? []) events.set(e.seq, e);
      for (const e of data.events) events.set(e.seq, e);
    }
    return indexTraces([...events.values()].sort((a, b) => a.seq - b.seq));
  }, [browsing, data.events, pin, selection?.op]);
  const selected = index.operations.find((op) => op.root.seq === selection?.op.root.seq);
  const pinned = index.operations.find((op) => op.root.seq === pin?.root.seq);
  // A scheduled effect may arrive after selection, including while another
  // tab is visible. Save new events before they leave the rolling buffer.
  useLayoutEffect(() => {
    if (selection && selected && selected.events.length > selection.op.events.length)
      select({ ...selection, op: selected });
    if (pin && pinned && pinned.events.length > pin.events.length) setPin(pinned);
  }, [selection, selected, pin, pinned]);
  const visible = useMemo(
    () =>
      index.operations.filter((op) => {
        if (filters.kind && op.root.kind !== filters.kind) return false;
        if (filters.similar && op.root.label !== filters.similar) return false;
        if (filters.writes && !op.writes.length) return false;
        if (filters.reactions && !op.reactions.length) return false;
        if (filters.model && !op.events.some((e) => modelKey(e) === filters.model))
          return false;
        return !filters.query || op.events.some((e) => matchesEvent(e, filters.query));
      }),
    [index, filters],
  );
  const topSeq = visible[0]?.root.seq;
  const pending = seen === undefined ? 0 : visible.filter((op) => op.root.seq > seen).length;
  const scrollToTop = () => {
    position.current = null;
    setSeen(undefined);
    const node = list.current;
    if (node) {
      node.style.removeProperty('--trace-space');
      node.scrollTop = 0;
    }
  };
  // Measure the first visible operation, not the total height (rows expire at
  // the opposite end). The same anchor works after returning from Activity.
  function remember() {
    const node = list.current;
    if (!node || !node.clientHeight) return;
    if (!node.scrollTop && !selected) {
      position.current = null;
      setSeen(undefined);
      return;
    }
    const row = node.children[
      Math.floor(
        node.scrollTop / ((node.firstElementChild as HTMLElement | null)?.offsetHeight || 1),
      )
    ] as HTMLElement | undefined;
    if (row?.dataset.seq) {
      position.current = {
        seq: Number(row.dataset.seq),
        offset: node.scrollTop - row.offsetTop,
        top: node.scrollTop,
      };
      setSeen((previous) => previous ?? topSeq);
    }
  }
  useLayoutEffect(() => {
    if (!active) return;
    const node = list.current;
    if (!node) return;
    const anchor = position.current;
    node.style.removeProperty('--trace-space');
    if (!anchor) {
      node.scrollTop = 0;
      return;
    }
    const row = node.querySelector<HTMLElement>('[data-seq="' + anchor.seq + '"]');
    const top = row ? row.offsetTop + anchor.offset : anchor.top;
    const gap = top + node.clientHeight - node.scrollHeight;
    if (gap > 0 && row) node.style.setProperty('--trace-space', gap + 'px');
    node.scrollTop = top;
  }, [active, visible]);
  useLayoutEffect(() => {
    if (tab !== 'Activity') setUnlinked(false);
  }, [tab]);
  if (!browsing) return null;
  const open = (op: OperationTrace, event?: DevEvent) => {
    if (!position.current && visible.length)
      position.current = { seq: visible[0].root.seq, top: 0, offset: 0 };
    setSeen((previous) => previous ?? topSeq);
    detailsTop.current = 0;
    select({ op, focus: event?.seq, section: 'Overview' });
    navigate('Trace Explorer');
  };
  const dialog = data.observable && (
    <ObservableDialog
      data={data}
      snapshot={snapshot}
      path={data.observable}
      index={index}
      jump={jump}
      open={open}
    />
  );
  if (!active && tab !== 'Activity') return dialog || null;
  const close = () => {
    select(undefined);
    if (!list.current?.scrollTop) scrollToTop();
  };
  const update = (patch: Partial<typeof defaults>) => {
    select(undefined);
    setFilters((old) => ({ ...old, ...patch }));
    scrollToTop();
  };
  const reset = () => {
    update(defaults);
    setMore(false);
  };
  const loose = index.unlinked.filter((event) => matchesEvent(event, filters.query));
  if (tab === 'Activity')
    return (
      <>
        {dialog}
        <Timeline
          data={data}
          snapshot={snapshot}
          jump={jump}
          index={index}
          open={open}
          unlinked={unlinked ? new Set(loose.map((e) => e.seq)) : undefined}
          onAll={() => setUnlinked(false)}
          back={() => navigate('Trace Explorer')}
        />
      </>
    );
  const models = new Map<string, string>();
  for (const op of index.operations)
    for (const event of op.events)
      if (modelKey(event)) models.set(modelKey(event), ownerLabel(event));
  const hasFilters = Object.keys(defaults).some(
    (key) => filters[key as keyof typeof filters] !== defaults[key as keyof typeof defaults],
  );
  const activity = () => {
    setUnlinked(loose.length > 0);
    navigate('Activity');
  };
  const filterTo = (patch: Partial<typeof defaults>) => {
    update({ ...defaults, ...patch });
    setMore(true);
    close();
  };
  return (
    <main className={'trace-explorer' + (selected ? ' inspecting' : '')}>
      {dialog}
      <div className="tools trace-tools">
        <Filter
          shortcut
          placeholder="Search traces"
          value={filters.query}
          change={(query) => update({ query })}
        />
        <IconButton
          icon={Funnel}
          active={more || hasFilters}
          label="Trace filters"
          onClick={() => setMore(!more)}
        />
        <IconButton icon={Trash2} label="Clear events" onClick={data.clearEvents} />
        <div className="trace-settings">
          <Capture data={data} snapshot={snapshot} />
        </div>
      </div>
      {more && (
        <div className="trace-filters">
          <select
            aria-label="Trace model"
            value={filters.model}
            onChange={(e) => update({ model: e.target.value })}
          >
            <option value="">All models</option>
            {filters.model && !models.has(filters.model) && (
              <option value={filters.model}>Unavailable model</option>
            )}
            {[...models].map(([key, name]) => (
              <option key={key} value={key}>
                {name}
              </option>
            ))}
          </select>
          <select
            aria-label="Operation type"
            value={filters.kind}
            onChange={(e) => update({ kind: e.target.value })}
          >
            <option value="">All types</option>
            <option value="action">Action</option>
            <option value="flow">Flow</option>
          </select>
          <label>
            <input
              type="checkbox"
              checked={filters.writes}
              onChange={(e) => update({ writes: e.target.checked })}
            />
            Writes
          </label>
          <label>
            <input
              type="checkbox"
              checked={filters.reactions}
              onChange={(e) => update({ reactions: e.target.checked })}
            />
            Reactions
          </label>
          {filters.similar && (
            <button className="trace-link" onClick={() => update({ similar: '' })}>
              {filters.similar}
              <X size={12} />
            </button>
          )}
          {hasFilters && (
            <button className="trace-link" onClick={reset}>
              Reset
            </button>
          )}
        </div>
      )}
      {!snapshot.connected && (
        <small className="trace-capture-note">
          Limited production graph tracing · reactions are queued, execution is unknown.
        </small>
      )}
      {(snapshot.captureValuesActive || data.captureChanges) && (
        <small className="trace-capture-note">
          Previews may contain private data. Clear events after debugging.
        </small>
      )}
      <div className="trace-intro">
        <strong>
          {visible.length} operation{visible.length === 1 ? '' : 's'}
        </strong>
        {pending > 0 && (
          <button
            className="trace-new"
            onClick={() => {
              scrollToTop();
              select(undefined);
            }}
          >
            <ArrowUp size={12} />+{pending} new
          </button>
        )}
        <span className="spacer" />
        {!!loose.length && (
          <button
            className="trace-link"
            title="Events without a recorded operation"
            onClick={activity}
          >
            {loose.length} unlinked · Activity <ArrowUpRight size={12} />
          </button>
        )}
      </div>
      {pinned && (
        <div className="trace-baseline">
          <button title="Open pinned operation" onClick={() => open(pinned)}>
            <Pin size={12} />
            <code>{pinned.root.label}</code> #{pinned.root.seq}
          </button>
          <small>
            {selected && pinned.root.seq !== selected.root.seq
              ? 'Ready to compare'
              : 'Choose another operation to compare'}
          </small>
          <IconButton
            icon={X}
            label="Unpin operation"
            onClick={() => {
              setPin(undefined);
              if (selection?.section === 'Compare')
                select({ ...selection, section: 'Overview' });
            }}
          />
        </div>
      )}
      <div className="trace-split">
        <div className="scroll trace-list" ref={list} onScroll={remember}>
          {visible.map((op) => {
            const { root } = op;
            const current = selected?.root.seq === root.seq;
            return (
              <button
                key={root.seq}
                data-seq={root.seq}
                aria-current={current}
                className="trace-summary"
                title={qualifiedTitle(op)}
                onClick={() => (current ? close() : open(op))}
              >
                <span className={'kind ' + root.kind}>{root.kind}</span>
                <code>{root.label}</code>
                <time>{time(root.at)}</time>
                <span className="trace-model">{ownerLabel(root) || '#' + root.seq}</span>
                <small>{summary(op)}</small>
              </button>
            );
          })}
          {!visible.length && (
            <Empty
              icon={GitFork}
              title={hasFilters ? 'No matching operations' : 'Waiting for an action or flow'}
            >
              {hasFilters ? (
                <button className="access" onClick={reset}>
                  Clear filters
                </button>
              ) : (
                'Interact with the app to record a trace.'
              )}
              <button className="access" onClick={activity}>
                View {loose.length ? 'unlinked events in ' : ''}Activity
              </button>
            </Empty>
          )}
        </div>
        {selected && selection ? (
          <TraceDetails
            key={selected.root.seq}
            inspectWrite={data.inspectWrite}
            op={selected}
            index={index}
            pinned={pinned}
            pin={() => setPin(pinned === selected ? undefined : selected)}
            section={selection.section}
            sectionChange={(section) => {
              detailsTop.current = 0;
              select({ op: selected, section });
            }}
            focus={selection.focus}
            scroll={detailsTop}
            close={close}
            copy={data.copyText}
            jump={jump}
            snapshot={snapshot}
            open={open}
            similar={() => filterTo({ similar: selected.root.label })}
            only={(model) => filterTo({ model })}
          />
        ) : (
          <div className="trace-placeholder">
            <Empty icon={GitFork} title="Select an operation">
              Inspect changes, reactions and the call stack.
            </Empty>
          </div>
        )}
      </div>
    </main>
  );
}

function qualifiedTitle(op: OperationTrace) {
  return [ownerLabel(op.root), op.root.label, '#' + op.root.seq, summary(op)]
    .filter(Boolean)
    .join(' · ');
}
