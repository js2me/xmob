import { useLayoutEffect, useRef } from 'react';
import { ArrowUpRight, ChevronDown, ChevronRight, Pin, PinOff, X } from 'lucide-react';
import { Field } from './fields.js';
import type { DevEvent, Snapshot } from './protocol.js';
import { Difference } from './trace-details.js';
import { qualified, type OperationTrace, type TraceIndex } from './traces.js';
import { IconButton, time } from './ui.js';
import type { Inspection } from './use-inspection.js';

type Props = {
  data: Inspection;
  path: string;
  snapshot: Snapshot;
  index: TraceIndex;
  jump: (id: number) => void;
  open: (op: OperationTrace, write: DevEvent) => void;
};

export function ObservableDialog({ data, path, snapshot, index, jump, open }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const node = dialog.current!;
    node.showModal();
    return () => node.close();
  }, []);
  const close = () => data.setObservable(undefined);
  const id = Number(path.split('/')[3]);
  const writes = [...index.bySeq.values()]
    .filter((e) => e.kind === 'write' && e.observableId === id)
    .reverse();
  const info = snapshot.observable?.id === path ? snapshot.observable : undefined;
  const row = info?.row;
  const watched = data.pins.some((pin) => pin.id === path);
  const expanded = data.expanded.includes(path);
  const known = writes.find((write) => write.modelName);
  const model = info?.modelId ?? known?.modelId;
  const name = info?.name ?? (known && qualified(known));
  return (
    <dialog
      className="observable-dialog"
      ref={dialog}
      aria-label={'Observable #' + id}
      onCancel={close}
    >
      <div className="trace-heading">
        <div>
          <strong>Observable #{id}</strong>
          <small>{name || 'Unknown owner'}</small>
        </div>
        <IconButton label="Close observable" icon={X} onClick={close} />
      </div>
      <div className="trace-content scroll">
        {model && snapshot.components.some((item) => item.id === model) && (
          <button
            className="trace-link"
            onClick={() => {
              close();
              jump(model);
            }}
          >
            Open in Components <ArrowUpRight size={12} />
          </button>
        )}
        {snapshot.graphSession ? (
          <p>
            Production tracing shows write history only. Inspect a development build for values
            and readers.
          </p>
        ) : !info ? (
          <p>Inspecting observable…</p>
        ) : !info.readers ? (
          <p>This observable is no longer available. Only recorded writes remain.</p>
        ) : (
          <>
            <div className="observable-toolbar">
              <h3>
                {data.paused ? 'Last sampled value' : 'Current value'} · v{info.version}
              </h3>
              {row && (
                <button className="trace-link" onClick={() => data.pin(row)}>
                  {watched ? <PinOff size={12} /> : <Pin size={12} />}
                  {watched ? 'Remove from Watches' : 'Add to Watches'}
                </button>
              )}
            </div>
            {row ? (
              <>
                {row.expandable ? (
                  <button
                    className="observable-link"
                    aria-expanded={expanded}
                    onClick={() => data.expand(path)}
                  >
                    {expanded ? <ChevronDown size={13} /> : <ChevronRight size={13} />}{' '}
                    {row.value}
                  </button>
                ) : (
                  <code className="observable-value">{row.value}</code>
                )}
                {row.children?.map((child) => (
                  <Field key={child.id} row={child} data={data} depth={0} />
                ))}
                {row.children?.length === 0 && <small>No properties</small>}
              </>
            ) : (
              <small>This signal has no readable boxed value.</small>
            )}
            <h3>Current readers · {info.readers.length}</h3>
            {info.readers.map((name, i) => (
              <div className="observable-reader" key={i}>
                <small>{i + 1}</small>
                <code>{name}</code>
              </div>
            ))}
            {!info.readers.length && <small>No active readers</small>}
          </>
        )}
        <h3>Recorded writes · {writes.length}</h3>
        {!writes.length && <small>No writes left in the event buffer.</small>}
        {!snapshot.graphSession && writes.length > 0 && !writes.some((e) => e.change) && (
          <p className="muted">
            {snapshot.traceLinks
              ? 'No value previews recorded. Enable Capture changes before the next write to a field or box.'
              : 'Before and after values require a newer development runtime.'}
          </p>
        )}
        {writes.map((write) => {
          const owner = index.owners.get(write.seq)?.[0];
          return (
            <div key={write.seq} className="trace-block">
              <div className="trace-line">
                <time>{time(write.at)}</time>
                <small>#{write.seq}</small>
                {owner ? (
                  <button
                    className="trace-link"
                    onClick={() => {
                      close();
                      open(owner, write);
                    }}
                  >
                    {qualified(owner.root)} #{owner.root.seq} <ArrowUpRight size={12} />
                  </button>
                ) : (
                  <small>Unlinked</small>
                )}
              </div>
              {write.change && (
                <Difference left={write.change.before} right={write.change.after} />
              )}
            </div>
          );
        })}
      </div>
    </dialog>
  );
}
