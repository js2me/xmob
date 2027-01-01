import type { DevEvent, TraceCause } from './devtools-protocol.js';
import type { Atom, Reaction } from './graph.js';

type Inputs = ReadonlyMap<Atom, number>;
type Causes = { causes: TraceCause[]; partial?: boolean };
type Change = Causes & { id: number; version: number };

// Keep only numeric identities and immutable paths. No app objects, reads of
// computed values, or changes to scheduling are needed to explain a notification.
export function createCauses() {
  const ids = new WeakMap<object, number>();
  let lastId = 0;
  const history: Change[] = [];
  const byAtom = new Map<number, Change[]>();
  const notifications = new WeakMap<Reaction, DevEvent>();

  function identity(target: object) {
    let id = ids.get(target);
    if (!id) ids.set(target, (id = ++lastId));
    return id;
  }

  function remember(change: Change) {
    if (history.length === 256) {
      const oldest = history.shift()!;
      const changes = byAtom.get(oldest.id)!;
      changes.shift();
      if (!changes.length) byAtom.delete(oldest.id);
    }
    history.push(change);
    const changes = byAtom.get(change.id);
    if (changes) changes.push(change);
    else byAtom.set(change.id, [change]);
  }

  function collect(inputs: Inputs, through?: string): Causes {
    const causes: TraceCause[] = [];
    const seen = new Set<string>();
    let partial = false;
    for (const [atom, previous] of inputs) {
      if (previous < 0 || atom.version === previous) continue;
      const id = ids.get(atom);
      const changes = id && byAtom.get(id);
      if (
        !changes ||
        changes[0].version > previous + 1 ||
        changes.at(-1)!.version !== atom.version
      ) {
        partial = true;
        if (!changes) continue;
      }
      for (const change of changes) {
        if (change.version <= previous || change.version > atom.version) continue;
        if (change.partial) partial = true;
        for (const cause of change.causes) {
          const path = through ? [...(cause.via ?? []), through] : cause.via;
          if (causes.length >= 32 || (path && path.length > 12))
            return { causes, partial: true };
          const key = JSON.stringify([cause.write, path]);
          if (seen.has(key)) continue;
          seen.add(key);
          causes.push({ write: cause.write, via: path });
        }
      }
    }
    return partial ? { causes, partial } : { causes };
  }

  return {
    identity,
    notifications,
    collect,
    write(atom: Atom, event: DevEvent) {
      event.observableId = identity(atom);
      // reportChanged records just before incrementing the version.
      remember({
        id: event.observableId,
        version: atom.version + 1,
        causes: [{ write: event.seq }],
      });
    },
    derive(tracker: Reaction, output: Atom, label: string) {
      const inputs = new Map(tracker.sources);
      return () => {
        const change = collect(inputs, label);
        remember({ id: identity(output), version: output.version, ...change });
      };
    },
  };
}
