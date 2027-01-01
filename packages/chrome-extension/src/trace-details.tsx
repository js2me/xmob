import { useLayoutEffect, useRef, type RefObject } from 'react';
import { ArrowLeft, ArrowUpRight, Copy, Pin, PinOff } from 'lucide-react';
import type { DevEvent, Snapshot } from './protocol.js';
import {
  eventLabel,
  modelKey,
  ownerLabel,
  qualified,
  summary,
  type OperationTrace,
  type TraceIndex,
} from './traces.js';
import { internal, sourceFrames, location } from './source-resources.js';
import { TraceStack } from './trace-stack.js';
import { IconButton, time } from './ui.js';

const sections = ['Overview', 'Changes', 'Stack', 'Compare'] as const;
export type Section = (typeof sections)[number];
type Props = {
  inspectWrite: (write: DevEvent) => void;
  op: OperationTrace;
  pinned?: OperationTrace;
  index: TraceIndex;
  snapshot: Snapshot;
  section: Section;
  sectionChange: (section: Section) => void;
  focus?: number;
  scroll: RefObject<number>;
  open: (op: OperationTrace, event?: DevEvent) => void;
  close: () => void;
  pin: () => void;
  copy: (text: string) => void;
  jump: (model: number) => void;
  similar: () => void;
  only: (model: string) => void;
};

function parse(text: string) {
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}
function caller(trace: OperationTrace) {
  const frame = sourceFrames(trace.root.stack ?? '').find((frame) => !internal(frame));
  return frame && location(frame);
}

function display(text: string) {
  if (text.length < 85) return text;
  try {
    return JSON.stringify(JSON.parse(text), null, 2);
  } catch {
    return text;
  }
}

// Match by path, not position, so adding a property does not highlight
// every subsequent line. Incomplete/truncated previews remain readable.
export function Difference({
  left,
  right,
  labels = ['Before', 'After'],
}: {
  left?: string;
  right?: string;
  labels?: string[];
}) {
  const rows: { key: string; a?: string; b?: string }[] = [];
  function visit(a: unknown, b: unknown, path: string, depth: number) {
    if (
      depth < 3 &&
      a &&
      b &&
      typeof a === 'object' &&
      typeof b === 'object' &&
      Array.isArray(a) === Array.isArray(b)
    ) {
      const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
      if (keys.size) {
        for (const key of keys) {
          const read = (value: object) =>
            Object.hasOwn(value, key) ? Reflect.get(value, key) : undefined;
          visit(read(a), read(b), path ? path + '.' + key : key, depth + 1);
        }
        return;
      }
    }
    rows.push({ key: path, a: JSON.stringify(a), b: JSON.stringify(b) });
  }
  visit(
    left === undefined ? undefined : parse(left),
    right === undefined ? undefined : parse(right),
    '',
    0,
  );
  return (
    <div className="trace-diff">
      <small>{labels[0]}</small>
      <small>{labels[1]}</small>
      {rows.map(({ key, a, b }, i) => (
        <div key={i} className={a !== b ? 'different' : ''}>
          {key && <code>{key}</code>}
          <pre>{a ?? '—'}</pre>
          <pre>{b ?? '—'}</pre>
        </div>
      ))}
    </div>
  );
}

function Preview({ event }: { event: DevEvent }) {
  return event.change ? (
    <Difference left={event.change.before} right={event.change.after} />
  ) : (
    <small className="trace-muted">
      No snapshot · enable Capture changes before writing a field. In-place collection edits
      have no before/after preview.
    </small>
  );
}

function Compare({ base, op }: { base: OperationTrace; op: OperationTrace }) {
  const labels = ['Pinned #' + base.root.seq, 'Selected #' + op.root.seq];
  const rows = new Map<string, { name: string; pair: (DevEvent | undefined)[] }>();
  for (const [i, trace] of [base, op].entries()) {
    const counts = new Map<string, number>();
    for (const write of trace.writes) {
      const id = write.observableId
        ? '#' + write.observableId
        : modelKey(write) + ':' + write.label;
      const n = (counts.get(id) ?? 0) + 1;
      counts.set(id, n);
      const key = id + '/' + n;
      const entry = rows.get(key) ?? {
        name: qualified(write) + (n > 1 ? ' · ' + n : ''),
        pair: [],
      };
      entry.pair[i] = write;
      rows.set(key, entry);
    }
  }
  return (
    <>
      <h3>Calls · {Math.abs(op.root.at - base.root.at)} ms apart</h3>
      <div className="trace-compare">
        {[base, op].map((trace, i) => (
          <div key={trace.root.seq}>
            <small>{labels[i]}</small>
            <strong>{qualified(trace.root)}</strong>
            <time>{time(trace.root.at)}</time>
            <small>{summary(trace)}</small>
            <small>{caller(trace)}</small>
          </div>
        ))}
      </div>
      <h3>Arguments</h3>
      {base.root.args || op.root.args ? (
        <Difference left={base.root.args} right={op.root.args} labels={labels} />
      ) : (
        <small>Enable Capture arguments before recording both calls.</small>
      )}
      <h3>Writes</h3>
      {!rows.size && <small>No writes recorded</small>}
      {[...rows].map(([key, { name, pair }]) => (
        <div key={key} className="trace-block">
          <strong>{name}</strong>
          <Difference
            labels={labels}
            left={compareValue(pair[0])}
            right={compareValue(pair[1])}
          />
        </div>
      ))}
      <h3>Reactions</h3>
      <Difference
        labels={labels}
        left={JSON.stringify(base.reactions.map(eventLabel))}
        right={JSON.stringify(op.reactions.map(eventLabel))}
      />
    </>
  );
}
function compareValue(event?: DevEvent) {
  if (!event) return;
  if (!event.change) return '"Recorded without values"';
  return JSON.stringify({
    before: parse(event.change.before),
    after: parse(event.change.after),
  });
}

function Outcome({
  event,
  index,
  op,
  open,
  show,
}: Pick<Props, 'index' | 'op' | 'open'> & { event: DevEvent; show: (seq: number) => void }) {
  return (
    <div className="trace-block" data-event={event.seq} tabIndex={-1}>
      <div className="trace-line">
        <span className="kind reaction">{event.phase ?? 'reaction'}</span>
        <strong>{eventLabel(event)}</strong>
        <time>{time(event.at)}</time>
      </div>
      {event.phase === 'notified' && (
        <small className="trace-muted">Observer notified · no render or effect confirmed</small>
      )}
      {event.causes?.map(({ write, via }, i) => {
        const source = index.bySeq.get(write);
        const owner = index.owners.get(write)?.[0];
        const here = op.writes.some((e) => e.seq === write);
        return (
          <div className="trace-path" key={i}>
            <span>From </span>
            {source && (here || owner) ? (
              <button
                className="trace-link"
                onClick={() => (here ? show(write) : open(owner!, source))}
              >
                {!here && owner?.root.label + ' → '}
                {qualified(source)} #{write}
              </button>
            ) : (
              <span>
                {source ? qualified(source) : 'Write outside buffer'} #{write}
              </span>
            )}
            {via?.map((name, j) => (
              <span key={j}> → {name}</span>
            ))}
          </div>
        );
      })}
      {event.partial && (
        <small className="trace-muted">Some dependency history is unavailable.</small>
      )}
    </div>
  );
}

export function TraceDetails(props: Props) {
  const { op, pinned, index, section, sectionChange, focus, scroll, snapshot, copy, jump } =
    props;
  const { root } = op;
  const writeName = (write: DevEvent) =>
    write.observableId && (snapshot.recorderSession || snapshot.graphSession) ? (
      <button
        className="observable-link"
        onClick={() => props.inspectWrite(write)}
        title={'Inspect Observable #' + write.observableId}
      >
        {qualified(write)} <ArrowUpRight size={12} />
      </button>
    ) : (
      <strong>{qualified(write)}</strong>
    );
  const container = useRef<HTMLDivElement>(null);
  const canCompare = !!pinned && pinned !== op;
  const model = op.events.find((e) => !!modelKey(e));
  const modelId = op.events.find(
    (e) => e.modelId && snapshot.components.some((item) => item.id === e.modelId),
  )?.modelId;
  function show(seq: number) {
    const target = container.current?.querySelector<HTMLElement>('[data-event="' + seq + '"]');
    target?.focus({ preventScroll: true });
    target?.scrollIntoView({ block: 'nearest' });
  }
  useLayoutEffect(() => {
    if (container.current) container.current.scrollTop = scroll.current;
    if (focus && !scroll.current)
      show(op.reactions.find((r) => r.notificationSeq === focus)?.seq ?? focus);
  }, [section, focus, scroll]);
  const nested = op.events.filter(
    (e) => e !== root && (e.kind === 'action' || e.kind === 'flow'),
  );
  return (
    <section className="trace-detail" aria-label="Operation details">
      <div className="trace-heading">
        <IconButton icon={ArrowLeft} label="Back to operations" onClick={props.close} />
        <div>
          <strong title={qualified(root)}>{root.label}</strong>
          <small>
            {[ownerLabel(root), '#' + root.seq, time(root.at)].filter(Boolean).join(' · ')}
          </small>
        </div>
        <IconButton
          icon={pinned === op ? PinOff : Pin}
          label={pinned === op ? 'Unpin selected operation' : 'Pin operation'}
          active={pinned === op}
          onClick={() => {
            if (section === 'Compare') sectionChange('Overview');
            props.pin();
          }}
        />
        <IconButton
          icon={Copy}
          label="Copy operation"
          onClick={() => copy(JSON.stringify(op.events, null, 2))}
        />
      </div>
      <div className="trace-sections">
        {sections.map((name) => (
          <button
            key={name}
            aria-pressed={section === name}
            disabled={name === 'Compare' && !canCompare}
            title={
              name === 'Compare' && !canCompare ? 'Pin one operation and select another' : name
            }
            onClick={() => sectionChange(name)}
          >
            {name}
            {name === 'Changes' ? ' ' + op.writes.length : ''}
          </button>
        ))}
      </div>
      <div
        className="scroll trace-content"
        ref={container}
        onScroll={(e) => {
          scroll.current = e.currentTarget.scrollTop;
        }}
      >
        {section === 'Overview' && (
          <>
            <div className="trace-shortcuts">
              <button onClick={props.similar}>Show similar</button>
              {model && (
                <button onClick={() => props.only(modelKey(model))}>Only this model</button>
              )}
              {modelId && (
                <button onClick={() => jump(modelId)}>
                  Open in Components <ArrowUpRight size={12} />
                </button>
              )}
            </div>
            {root.args !== undefined && (
              <pre className="trace-value">
                <strong>Arguments</strong>
                {display(root.args)}
              </pre>
            )}
            {root.stack && <TraceStack stack={root.stack} copy={copy} />}
            {!!nested.length && <h3>Nested calls</h3>}
            {nested.map((call) => (
              <details
                className="trace-block"
                key={call.seq}
                data-event={call.seq}
                tabIndex={-1}
              >
                <summary>
                  {qualified(call)} #{call.seq}
                </summary>
                {call.args && <pre className="trace-value">{display(call.args)}</pre>}
                {call.stack && <TraceStack stack={call.stack} copy={copy} />}
              </details>
            ))}
            <h3>Writes · {op.writes.length}</h3>
            {op.writes.map((write) => {
              const causes = op.reactions.filter((r) =>
                r.causes?.some((c) => c.write === write.seq),
              );
              const parent = index.bySeq.get(write.parentSeq ?? -1);
              return (
                <div
                  className="trace-block"
                  key={write.seq}
                  data-event={write.seq}
                  tabIndex={-1}
                >
                  <div className="trace-line">
                    <span className="kind write">write</span>
                    {writeName(write)}
                    <small>#{write.seq}</small>
                    {write.readers !== undefined && <small>{write.readers} readers</small>}
                  </div>
                  {parent && parent !== root && (
                    <small>
                      Inside {parent.label} #{parent.seq}
                    </small>
                  )}
                  {write.change && (
                    <Difference left={write.change.before} right={write.change.after} />
                  )}
                  {!!causes.length && (
                    <div className="trace-path">
                      →{' '}
                      {causes.map((r) => (
                        <button key={r.seq} className="trace-link" onClick={() => show(r.seq)}>
                          {eventLabel(r)}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
            {!op.writes.length && <small>No recorded writes</small>}
            <h3>Reactions · {op.reactions.length}</h3>
            {op.reactions.map((event) => (
              <Outcome key={event.seq} {...props} event={event} show={show} />
            ))}
            {!op.reactions.length && (
              <small>
                {snapshot.traceLinks
                  ? 'No linked notifications recorded.'
                  : 'Detailed reaction links need a current development build.'}
              </small>
            )}
          </>
        )}
        {section === 'Changes' && (
          <>
            {!op.writes.length && <small>No writes recorded</small>}
            {op.writes.map((write) => (
              <div key={write.seq} className="trace-block">
                <div className="trace-line">
                  {writeName(write)}
                  <small>#{write.seq}</small>
                  <time>{time(write.at)}</time>
                </div>
                <Preview event={write} />
              </div>
            ))}
          </>
        )}
        {section === 'Stack' &&
          (root.stack ? (
            <TraceStack expanded stack={root.stack} copy={copy} />
          ) : (
            <small>No stack captured for this operation. Use a development build.</small>
          ))}
        {section === 'Compare' && canCompare && <Compare base={pinned} op={op} />}
      </div>
    </section>
  );
}
