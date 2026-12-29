// These probes cover behavior outside the shared passing contract. Report the
// actual outcomes side by side so a fixed case can move into tests/reactivity.
import { deepStrictEqual } from 'node:assert';
import { inspect, isDeepStrictEqual } from 'node:util';
import * as local from '@xmob/core';
import * as v6 from 'mobx6';
import * as v7 from 'mobx7';

for (const mobx of [v6, v7])
  mobx.configure({ isolateGlobalState: true, enforceActions: 'never' });

function readings({ autorun }, read, edit) {
  const values = [];
  const stop = autorun(() => values.push(read()), {
    onError(error) {
      throw error;
    },
  });
  try {
    edit();
    return values;
  } finally {
    stop();
  }
}

function branch({ observable, computed, runInAction, autorun }) {
  const compact = observable.box(false);
  const enabled = observable.box(true);
  const flag = computed(() => enabled.get());
  const data = observable.box(1);
  let calls = 0;
  const details = computed(() => {
    calls++;
    return data.get();
  });
  const label = computed(() => {
    if (compact.get()) return flag.get() ? details.get() : null;
    return details.get() + Number(flag.get());
  });
  const values = readings(
    { autorun },
    () => label.get(),
    () => {
      compact.set(true);
      runInAction(() => {
        data.set(2);
        enabled.set(false);
      });
    },
  );
  deepStrictEqual(values, [2, 1, null]);
  return calls;
}

function entry(early) {
  return ({ observable, autorun, onBecomeObserved, onBecomeUnobserved }) => {
    const data = observable.map({ a: 1 });
    const events = [];
    const first = early ? undefined : autorun(() => data.get('a'));
    try {
      onBecomeObserved(data, 'a', () => events.push('+'));
      onBecomeUnobserved(data, 'a', () => events.push('-'));
    } finally {
      first?.();
    }
    autorun(() => data.get('a'))();
    autorun(() => data.get('a'))();
    return events.join('');
  };
}

const probes = {
  'Input passed to a deep box comparer'({ observable, isObservable }) {
    const candidates = [];
    const box = observable.box(
      { id: 1 },
      {
        equals(previous, next) {
          candidates.push(next);
          return previous.id === next.id;
        },
      },
    );
    const rejected = { id: 1 };
    const accepted = { id: 2 };
    box.set(rejected);
    box.set(accepted);
    deepStrictEqual(candidates.length, 2);
    const stored = box.get();
    deepStrictEqual([stored.id, isObservable(stored), stored === accepted], [2, true, false]);
    if (candidates[0] === rejected && candidates[1] === accepted) return 'original';
    deepStrictEqual(
      candidates.map((value) => isObservable(value)),
      [true, true],
    );
    deepStrictEqual(candidates[1] === stored, true);
    return 'observable';
  },
  'Getter calls after reordering a computed': branch,
  'Recursive setter calls'({ computed }) {
    let calls = 0;
    const value = computed(() => 0, {
      set(n) {
        if (++calls === 1) value.set(n);
      },
    });
    try {
      value.set(1);
    } catch (error) {
      if (calls !== 1) throw error;
    }
    return calls;
  },
  'Map entry hooks before first read': entry(true),
  'Map entry hooks across subscriptions': entry(false),
  'Structural equality of distinct object keys'(api) {
    // xmob intentionally uses key identity, even in a structural comparison.
    const compare = api.compareStructural ?? api.comparer.structural;
    const snapshot = () => new Map([[{ id: 1 }, 'row']]);
    return compare(snapshot(), snapshot());
  },
  'Stable array method references'({ observable }) {
    const rows = observable.array([]);
    return ['push', 'shift', 'replace'].map((method) => rows[method] === rows[method]);
  },
  'Snapshots during fill'(api) {
    const rows = api.observable.array([1, 2]);
    return readings(
      api,
      () => rows.join(','),
      () => rows.fill(3),
    );
  },
  'Sort and reverse inside a tracked getter'({ observable, computed, autorun }) {
    return ['sort', 'reverse'].map((method) => {
      const rows = observable.array([2, 1]);
      const derived = computed(() => rows[method]().join(','));
      let result;
      const stop = autorun(() => (result = derived.get()), {
        onError(error) {
          if (!error.message.includes(method) && !error.message.includes('37')) throw error;
          result = 'rejected';
        },
      });
      stop();
      return result;
    });
  },
  'Runs after same-value replace, splice, sort'(api) {
    const rows = api.observable.array([1, 2]);
    return readings(
      api,
      () => rows.slice(),
      () => {
        rows.replace(rows);
        rows.splice(1, 1, 2);
        rows.sort();
      },
    ).length;
  },
  'Length after replacing with 150k values'({ observable }) {
    const rows = observable.array([1]);
    rows.replace(Array.from({ length: 150_000 }, (_, i) => i));
    return rows.length;
  },
  'Box and computed coercion'(api) {
    const item = api.observable.box(2);
    const total = api.computed(() => item.get() * 3);
    return readings(
      api,
      () => [Number(item), String(total)],
      () => item.set(4),
    );
  },
  'Enumerable symbol copied by toJS'({ observable, toJS }) {
    const key = Symbol();
    return toJS(observable({ [key]: 1 }))[key] === 1;
  },
  'Keys after extending in place'(api) {
    const data = api.extendObservable({}, { a: 1 });
    return readings(
      api,
      () => api.keys(data),
      () => api.extendObservable(data, { b: 2 }),
    );
  },
  'Replaced method in an observable record'(api) {
    const data = api.observable({
      format() {
        return 'a';
      },
      get text() {
        return this.format();
      },
    });
    return readings(
      api,
      () => data.text,
      () => {
        data.format = () => 'b';
      },
    );
  },
  'Replaced function field in a class'(api) {
    class Row {
      render = () => 'a';
    }
    const data = api.makeAutoObservable(new Row());
    return readings(
      api,
      () => data.render(),
      () => {
        data.render = () => 'b';
      },
    );
  },
  'Action and flow inference in a box'({ observable, isAction, isFlow }) {
    const callback = observable.box(() => 1);
    const action = isAction(callback.get());
    callback.set(function* () {});
    return [action, isFlow(callback.get())];
  },
  'Action inference in array, map and set'({ observable, isAction }) {
    const fn = () => 1;
    return [
      observable.array([fn])[0],
      observable.map({ a: fn }).get('a'),
      ...observable.set([fn]),
    ].map(isAction);
  },
  'Write-only class setter'(api) {
    class Range {
      start = 0;
      end = 0;
      set bounds(pair) {
        [this.start, this.end] = pair;
      }
    }
    const range = api.makeAutoObservable(new Range());
    return readings(
      api,
      () => range.end - range.start,
      () => {
        range.bounds = [3, 8];
      },
    );
  },
  'Write-only record setter'(api) {
    const data = api.observable({
      text: '',
      set title(value) {
        this.text = value.trim();
      },
    });
    return readings(
      api,
      () => data.text,
      () => {
        data.title = ' Saved ';
      },
    );
  },
};

function run(probe, api) {
  try {
    return probe(api);
  } catch (error) {
    if (error instanceof RangeError || error.message?.includes('/xmob/errors/5.html'))
      return error.message.split('\n')[0];
    throw error;
  }
}

// console.table truncates nested arrays. Format those without quoting scalars.
const display = (value) => (Array.isArray(value) ? inspect(value) : value);
const results = {};
for (const [name, probe] of Object.entries(probes)) {
  const xmob = run(probe, local);
  const expected = probe(v6);
  const other = probe(v7);
  deepStrictEqual(other, expected, name);
  if (!isDeepStrictEqual(xmob, expected))
    results[name] = { xmob: display(xmob), 'MobX 6 and 7': display(expected) };
}
console.table(results);
console.log(
  Object.keys(results).length,
  'differences in',
  Object.keys(probes).length,
  'probes',
);
