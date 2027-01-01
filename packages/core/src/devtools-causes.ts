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

  function collect(
    inputs: Inputs,
    through?: string,
    boundary = Infinity,
    confirmed: TraceCause[] = [],
  ): Causes {
    // A notification may outlive the rolling history. Preserve its known
    // causes and use the remaining slots only for additional input writes.
    const causes = [...confirmed];
    const seen = new Set(confirmed.map((cause) => JSON.stringify([cause.write, cause.via])));
    let partial = false;
    for (const [atom, previous] of inputs) {
      if (previous < 0 || atom.version === previous) continue;
      const id = ids.get(atom);
      const changes = id && byAtom.get(id);
      let version = previous;
      for (const change of changes || []) {
        if (change.version <= previous || change.version > atom.version) continue;
        if (change.partial || change.version !== version + 1) partial = true;
        version = change.version;
        for (const cause of change.causes) {
          if (cause.write > boundary) continue;
          const path = through ? [...(cause.via ?? []), through] : cause.via;
          const key = JSON.stringify([cause.write, path]);
          if (seen.has(key)) continue;
          if (causes.length >= 32 || (path && path.length > 12))
            return { causes, partial: true };
          seen.add(key);
          causes.push({ write: cause.write, via: path });
        }
      }
      if (version !== atom.version) partial = true;
    }
    return partial ? { causes, partial } : { causes };
  }

  return {
    identity,
    notifications: new WeakMap<Reaction, DevEvent>(),
    reset() {
      history.length = 0;
      byAtom.clear();
      this.notifications = new WeakMap();
    },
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
    derive(inputs: Inputs, output: Atom, label: string) {
      return () => {
        const change = collect(inputs, label);
        remember({ id: identity(output), version: output.version, ...change });
      };
    },
  };
}
