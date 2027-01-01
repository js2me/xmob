// Each seed describes the same acyclic graph and edits in all three runtimes.
// Keep the random choices outside getters so a missed run can't change the test.
import { deepStrictEqual } from 'node:assert';
import * as xmob from '@xmob/core';
import * as mobx6 from 'mobx6';
import * as mobx7 from 'mobx7';

for (const lib of [mobx6, mobx7])
  lib.configure({ isolateGlobalState: true, enforceActions: 'never' });

// Alternate independent boxes with shared collections. A change to one array
// index can invalidate both inputs. A map lookup can lose its key and regain it.
function sources(observable, seed, initial) {
  if (seed % 2) return initial.map((value) => observable.box(value));
  const record = observable({ a: initial[0], b: initial[1] });
  const rows = observable.array(initial.slice(2, 4));
  const map = observable.map([
    [0, initial[4]],
    [1, initial[5]],
  ]);
  const flags = observable.set([0, 1].filter((key) => initial[6 + key] % 2));
  const field = (target, key) => ({
    get: () => target[key],
    set: (value) => (target[key] = value),
  });
  return [
    field(record, 'a'),
    field(record, 'b'),
    field(rows, 0),
    field(rows, 1),
    ...[0, 1].map((key) => ({
      get: () => map.get(key) ?? 0,
      set: (value) => (value ? map.set(key, value) : map.delete(key)),
    })),
    ...[0, 1].map((key) => ({
      get: () => Number(flags.has(key)),
      set: (value) => (value % 2 ? flags.add(key) : flags.delete(key)),
    })),
    observable.box(initial[8]),
    observable.box(initial[9]),
  ];
}

function trace({ observable, computed, autorun, runInAction }, seed, standalone) {
  let state = seed;
  function index(n) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return Math.floor((state / 2 ** 32) * n);
  }
  const inputs = sources(
    observable,
    seed,
    Array.from({ length: 10 }, () => index(5)),
  );
  const nodes = inputs.slice();
  const calls = Array(18).fill(0);
  for (let i = 0; i < calls.length; i++) {
    const last = nodes.at(-1);
    const a = nodes[index(nodes.length)];
    const b = nodes[index(nodes.length)];
    const flag = inputs[index(inputs.length)];
    const kind = index(4);
    const modulus = index(3) ? 17 : 2;
    const read = () => {
      calls[i]++;
      if (kind === 0) return (last.get() + a.get() + b.get()) % modulus;
      if (kind === 1) return (last.get() % 2 ? b.get() : a.get()) % modulus;
      if (kind === 2) {
        // Repeat an input and change the order while preserving the input set.
        return (
          (flag.get() % 2
            ? last.get() * 3 + a.get() + last.get()
            : a.get() - last.get() * 2 + a.get()) % modulus
        );
      }
      return ((last.get() + a.get()) * b.get()) % modulus;
    };
    nodes.push(computed(read, { keepAlive: index(6) === 0 }));
  }

  let step = 0;
  const reads = [];
  const runs = [[], [], []];
  const stops = runs.map((log, i) => {
    const last = nodes.at(-1 - i);
    const middle = nodes.at(-2 - i);
    const first = nodes.at(-3 - i);
    return autorun(
      () => {
        log.push([step, last.get(), middle.get(), last.get() % 2 ? first.get() : 0]);
      },
      {
        onError(error) {
          throw error;
        },
      },
    );
  });
  try {
    for (step = 1; step <= 40; step++) {
      // Standalone writes can refresh a shared computed before visiting its readers.
      if (standalone) inputs[index(inputs.length)].set(index(5));
      else
        runInAction(() => {
          const edits = 1 + index(7);
          for (let i = 0; i < edits; i++) {
            if (index(6)) inputs[index(inputs.length)].set(index(5));
            else reads.push(nodes[inputs.length + index(calls.length)].get());
          }
        });
      reads.push(nodes.at(-1).get(), nodes.at(-2).get(), nodes.at(-3).get());
    }
    return { reads, runs, calls };
  } finally {
    for (const stop of stops) stop();
  }
}

const count = Number(process.argv[2] ?? 100);
if (!Number.isSafeInteger(count) || count < 1) throw Error('Expected a positive graph count');
for (const standalone of [false, true]) {
  const mode = standalone ? 'standalone writes' : 'transactions';
  for (let seed = 1; seed <= count; seed++) {
    const local = trace(xmob, seed, standalone);
    for (const [version, runtime] of [
      ['6', mobx6],
      ['7', mobx7],
    ]) {
      const reference = trace(runtime, seed, standalone);
      for (const key of Object.keys(local))
        deepStrictEqual(
          local[key],
          reference[key],
          `Graph ${seed}, ${key} differ from MobX ${version} during ${mode}`,
        );
    }
  }
  console.log(`${count} graphs matched MobX 6 and 7 over ${count * 40} ${mode}`);
}
