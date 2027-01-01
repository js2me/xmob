import { useEffect, useRef, useState } from 'react';
import {
  Braces,
  ChevronDown,
  ChevronRight,
  Copy,
  Eye,
  Network,
  Pencil,
  Pin,
  Play,
  SearchX,
  Terminal,
  X,
} from 'lucide-react';
import type { Row, Section } from './protocol.js';
import { Empty, Filter, IconButton } from './ui.js';
import { toggle, type Inspection } from './use-inspection.js';

function Editor({ row, data, cancel }: { row: Row; data: Inspection; cancel: () => void }) {
  const [value, setValue] = useState(row.callable ? '' : row.value);
  const [problem, setProblem] = useState('');
  const original = useRef(row.revision);
  const editor = useRef<HTMLFormElement>(null);
  useEffect(() => {
    editor.current?.scrollIntoView({ block: 'nearest' });
  }, []);
  const label = row.callable ? 'Call method' : 'Apply edit';
  const changed = original.current !== row.revision;
  return (
    <form
      ref={editor}
      className="editor"
      onSubmit={async (event) => {
        event.preventDefault();
        if (changed) return;
        try {
          JSON.parse(row.callable ? '[' + value + ']' : value);
        } catch {
          setProblem(
            row.callable
              ? 'Use comma-separated JSON arguments.'
              : 'Enter a JSON value. Strings need double quotes.',
          );
          return;
        }
        if (
          await data.execute({
            kind: row.callable ? 'call' : 'set',
            id: row.id,
            revision: original.current,
            input: value,
          })
        )
          cancel();
      }}
    >
      <div className="toolbar">
        <strong>
          {row.callable ? 'Call' : 'Edit'} {row.name}
        </strong>
        <IconButton icon={X} label="Cancel" onClick={cancel} />
      </div>
      <input
        autoFocus
        spellCheck={false}
        aria-label={row.callable ? 'Arguments' : 'JSON value'}
        placeholder={row.callable ? 'JSON arguments, e.g. 2, "USD"' : 'JSON value'}
        value={value}
        onChange={(e) => {
          setProblem('');
          setValue(e.target.value);
        }}
        onFocus={(e) => e.target.select()}
        onKeyDown={(e) => {
          if (e.key === 'Escape') cancel();
        }}
      />
      <div className="toolbar">
        <span className={problem || changed ? 'danger' : ''}>
          {changed
            ? 'Value changed. Reopen the editor.'
            : problem ||
              (row.callable
                ? 'Runs in the inspected app. Leave blank for no arguments.'
                : 'Changes the running app.')}
        </span>
        <button disabled={data.busy || changed} className="primary">
          {label}
        </button>
      </div>
    </form>
  );
}

export function Field({ row, data, depth }: { row: Row; data: Inspection; depth: number }) {
  const [editing, setEditing] = useState(false);
  const [links, setLinks] = useState(false);
  const line = useRef<HTMLDivElement>(null);
  const marker = row.value + '|' + row.version;
  const last = useRef(marker);
  useEffect(() => {
    if (last.current !== marker && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      line.current?.animate(
        [{ backgroundColor: 'var(--changed)' }, { backgroundColor: 'transparent' }],
        { duration: 1000 },
      );
    }
    last.current = marker;
  }, [marker]);
  if (row.more)
    return (
      <button className="more" onClick={() => data.more(row.id)}>
        Load next 100
      </button>
    );
  const pinned = data.pins.some((pin) => pin.id === row.id);
  const open = data.expanded.includes(row.id);
  const canRead = (!row.readable || row.evaluated) && row.kind !== 'error';
  const method = row.callable;
  const label = row.name + (method ? '()' : '');
  const command = (kind: 'get' | 'copy' | 'console') =>
    void data.execute({ id: row.id, kind, revision: row.revision });
  const kind = row.kind === 'value' ? '' : row.kind;
  const detail = [
    row.owner && 'From ' + row.owner,
    row.version !== undefined && 'Version ' + row.version,
    row.readers &&
      (row.readers.length ? 'Observed by ' + row.readers.join(', ') : 'Unobserved'),
  ]
    .filter(Boolean)
    .join(' · ');
  return (
    <div className="field" data-key={row.id} data-name={row.name}>
      <div
        className={'field-line' + (open ? ' expanded' : '')}
        ref={line}
        style={{ paddingLeft: 'min(' + (10 + depth * 14) + 'px, 25vw)' }}
      >
        {row.expandable ? (
          <button
            className="field-name"
            aria-expanded={open}
            title={[label, detail].filter(Boolean).join(' · ')}
            onClick={() => data.expand(row.id)}
          >
            {open ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
            <code>{label}</code>
          </button>
        ) : (
          <span className="field-name" title={[label, detail].filter(Boolean).join(' · ')}>
            <span className={'mark ' + row.kind} />
            <code>{label}</code>
          </span>
        )}
        <span className="field-value">
          {row.readable && !row.evaluated ? (
            <button
              className="read"
              onClick={() => command('get')}
              title="Evaluate this getter once"
            >
              <Eye size={12} />
              Read
            </button>
          ) : method ? (
            <button className="read call" onClick={() => setEditing(true)}>
              <Play size={11} />
              Call
            </button>
          ) : (
            <code className={row.kind === 'error' ? 'danger' : row.type} title={row.value}>
              {row.value}
            </code>
          )}
        </span>
        <span className="annotation" title={detail || kind}>
          {pinned && <Pin size={12} />}
          {row.readers && row.readers.length > 0 && (
            <span className="readers">
              <Eye size={11} />
              {row.readers.length}
            </span>
          )}
          {kind && <span className={'kind ' + kind}>{kind}</span>}
          {row.owner && (!kind || kind === 'provider') && <small>{row.owner}</small>}
        </span>
        <div className="field-actions">
          {row.readers && (
            <IconButton
              label="Show reactive links"
              icon={Network}
              active={links}
              onClick={() => setLinks((v) => !v)}
            />
          )}
          {row.readable && row.evaluated && (
            <IconButton label="Read again" icon={Eye} onClick={() => command('get')} />
          )}
          {row.editable && (
            <IconButton label="Edit" icon={Pencil} onClick={() => setEditing(true)} />
          )}
          {canRead && (
            <>
              {!row.readable && !row.callable && (
                <IconButton
                  label={pinned ? 'Unpin' : 'Watch'}
                  active={pinned}
                  icon={Pin}
                  onClick={() => data.pin(row)}
                />
              )}
              <IconButton label="Copy value" icon={Copy} onClick={() => command('copy')} />
              <IconButton
                label="Save to page console"
                icon={Terminal}
                onClick={() => command('console')}
              />
            </>
          )}
        </div>
      </div>
      {links && row.readers && (
        <div className="links">
          <strong>Version {row.version}</strong>
          <div>
            Observed by <code>{row.readers.join(', ') || 'nobody'}</code>
          </div>
          {row.dependencies && (
            <div>
              Visible dependencies <code>{row.dependencies.join(', ')}</code>
            </div>
          )}
        </div>
      )}
      {editing && <Editor row={row} data={data} cancel={() => setEditing(false)} />}
      {row.children?.length === 0 && <div className="muted nested">No properties</div>}
      {row.children?.map((child) => (
        <Field key={child.id} row={child} data={data} depth={depth + 1} />
      ))}
    </div>
  );
}

function matches(row: Row, term: string): boolean {
  return (
    [row.name, row.value, row.kind, row.owner].join(' ').toLowerCase().includes(term) ||
    !!row.children?.some((child) => matches(child, term))
  );
}

export function Fields({ sections, data }: { sections: Section[]; data: Inspection }) {
  const [filter, setFilter] = useState('');
  const [folded, setFolded] = useState<string[]>([]);
  const term = filter.trim().toLowerCase();
  const groups = sections
    .map((section) => ({
      ...section,
      rows: term ? section.rows.filter((row) => matches(row, term)) : section.rows,
    }))
    .filter((section) => section.rows.length);
  return (
    <>
      <div className="field-filter">
        <Filter placeholder="Filter properties and methods" value={filter} change={setFilter} />
      </div>
      <div className="field-list">
        {!groups.length && (
          <Empty
            icon={term ? SearchX : Braces}
            title={term ? 'No matching properties' : 'No properties'}
          />
        )}
        {groups.map(({ name, rows }) => {
          const open = !!term || !folded.includes(name);
          return (
            <section key={name} aria-label={name}>
              <button
                className="section-title"
                aria-expanded={open}
                onClick={() => setFolded((v) => toggle(v, name))}
              >
                {open ? <ChevronDown size={13} /> : <ChevronRight size={13} />} {name}
                <span>
                  {rows.filter((r) => !r.more).length}
                  {rows.some((r) => r.more) ? '+' : ''}
                </span>
              </button>
              {open &&
                rows.map((row) => <Field key={row.id} row={row} data={data} depth={0} />)}
            </section>
          );
        })}
      </div>
    </>
  );
}
