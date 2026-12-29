// Run the same workloads in a fresh process for each production bundle.
// Keep setup, assertions and disposal outside the timed intervals.
export function benchmark({
  makeAutoObservable,
  autorun,
  observable,
  computed,
  runInAction,
  compareStructural,
  comparer,
}) {
  function check(actual, expected) {
    if (actual !== expected) throw Error(`Expected ${expected}, got ${actual}`);
  }

  class Counter {
    constructor(count = 0) {
      this.count = count;
      makeAutoObservable(this);
    }
    increment() {
      this.count++;
    }
    get doubled() {
      return this.count * 2;
    }
  }

  function create() {
    let sum = 0;
    return {
      run(n) {
        for (let i = 1; i <= n; i++) sum += new Counter(i).count;
      },
      verify(n) {
        check(sum, (n * (n + 1)) / 2);
        sum = 0;
      },
    };
  }

  function counter(readers, derived = false) {
    const model = new Counter();
    let hits = 0,
      value = 0;
    const stops = Array.from({ length: readers }, () =>
      autorun(() => {
        value = derived ? model.doubled : model.count;
        hits++;
      }),
    );
    return {
      run(n) {
        for (let i = 0; i < n; i++) model.increment();
      },
      verify(_, total) {
        check(model.count, total);
        check(hits, (total + 1) * readers);
        if (readers) check(value, total * (derived ? 2 : 1));
      },
      dispose: () => stops.forEach((stop) => stop()),
    };
  }

  function batch() {
    const x = observable.box(0);
    let hits = 0,
      value = 0;
    const dispose = autorun(() => {
      value = x.get();
      hits++;
    });
    function write() {
      for (let i = 0; i < 20; i++) x.set(x.get() + 1);
    }
    return {
      run(n) {
        for (let i = 0; i < n; i++) runInAction(write);
      },
      verify(_, total) {
        check(hits, total + 1);
        check(value, 20 * total);
      },
      dispose,
    };
  }

  function keyed() {
    const map = observable.map(Array.from({ length: 100 }, (_, i) => [i, 0]));
    let hits = 0,
      value = 0,
      index = 0;
    const stops = Array.from({ length: 100 }, (_, key) =>
      autorun(() => {
        value = map.get(key);
        hits++;
      }),
    );
    function edit() {
      const key = index++ % 100;
      map.set(key, map.get(key) + 1);
    }
    return {
      run(n) {
        for (let i = 0; i < n; i++) runInAction(edit);
      },
      verify(_, total) {
        check(hits, total + 100);
        check(value, Math.ceil(total / 100));
      },
      dispose: () => stops.forEach((stop) => stop()),
    };
  }

  function collection(edit, read, expected, select = (x) => x) {
    let hits = 0,
      value = 0,
      gets = 0;
    const result = computed(() => {
      gets++;
      return read();
    });
    const dispose = autorun(() => {
      value = select(result.get());
      hits++;
    });
    return {
      run(n) {
        for (let i = 0; i < n; i++) runInAction(edit);
      },
      verify(_, total) {
        check(gets, total + 1);
        check(hits, total + 1);
        check(value, expected(total));
      },
      dispose,
    };
  }

  function array(read, expected, select, index = 0) {
    const rows = observable.array(Array.from({ length: 100 }, (_, i) => i));
    return collection(
      () => rows[index]++,
      () => read(rows),
      expected,
      select,
    );
  }

  const sum = (total) => 4950 + total;

  function mapValues() {
    const rows = observable.map(Array.from({ length: 100 }, (_, i) => [i, i]));
    let index = 0;
    return collection(
      () => {
        const key = index++ % 100;
        rows.set(key, rows.get(key) + 1);
      },
      () => {
        let total = 0;
        for (const value of rows.values()) total += value;
        return total;
      },
      sum,
    );
  }

  function compareMaps() {
    const compare = compareStructural ?? comparer.structural;
    const entries = Array.from({ length: 100 }, (_, i) => [i, i]);
    const left = new Map(entries);
    const right = new Map(entries);
    let matches = 0;
    return {
      run(n) {
        for (let i = 0; i < n; i++) if (compare(left, right)) matches++;
      },
      verify(_, total) {
        check(matches, total);
      },
    };
  }

  function prices() {
    const products = observable.array(Array.from({ length: 100 }, (_, price) => ({ price })));
    let index = 0;
    return collection(
      () => products[index++ % products.length].price++,
      () => products.reduce((total, product) => total + product.price, 0),
      sum,
    );
  }

  // The inverse of the counter with many readers. One reader tracks every box.
  function boxes(count) {
    const inputs = Array.from({ length: count }, () => observable.box(0));
    let index = 0,
      hits = 0,
      value = 0;
    const dispose = autorun(() => {
      let total = 0;
      for (const input of inputs) total += input.get();
      value = total;
      hits++;
    });
    function edit() {
      const input = inputs[index++ % count];
      input.set(input.get() + 1);
    }
    return {
      run(n) {
        for (let i = 0; i < n; i++) runInAction(edit);
      },
      verify(_, total) {
        check(hits, total + 1);
        check(value, total);
      },
      dispose,
    };
  }

  function filter() {
    const paths = observable.set();
    const files = Array.from({ length: 100 }, (_, i) => 'file' + i);
    let index = 0;
    return collection(
      () => {
        const path = files[index++ % 100];
        if (!paths.delete(path)) paths.add(path);
      },
      () => files.filter((file) => !paths.has(file)),
      (total) => Math.abs((total % 200) - 100),
      (pending) => pending.length,
    );
  }

  function direct(count, keepAlive = false) {
    const inputs = Array.from({ length: count }, () => observable.box(1));
    let gets = 0,
      sum = 0;
    const result = computed(
      () => {
        gets++;
        if (count === 1) return inputs[0].get();
        let value = 0;
        for (const input of inputs) value += input.get();
        return value;
      },
      { keepAlive },
    );
    return {
      run(n) {
        for (let i = 0; i < n; i++) sum += result.get();
      },
      verify(n, total) {
        check(sum, n * count);
        check(gets, keepAlive ? 1 : total);
        sum = 0;
      },
    };
  }

  function dependencies(repeat) {
    const inputs = Array.from({ length: 100 }, (_, i) => observable.box(i + 1));
    const tick = observable.box(0);
    let hits = 0,
      value = 0;
    const dispose = autorun(() => {
      const reverse = tick.get() % 2;
      value = 0;
      for (let i = 0; i < inputs.length; i++) {
        if (repeat) value += inputs[i].get() + inputs[0].get();
        else value += (i + 1) * inputs[reverse ? 99 - i : i].get();
      }
      hits++;
    });
    const edit = () => tick.set(tick.get() + 1);
    return {
      run(n) {
        for (let i = 0; i < n; i++) runInAction(edit);
      },
      verify(_, total) {
        check(hits, total + 1);
        check(value, repeat ? 5150 : total % 2 ? 171700 : 338350);
      },
      dispose,
    };
  }

  function queue(replace) {
    const input = Array.from({ length: 100 }, (_, i) => i);
    const rows = observable.array(input);
    let previous = 0,
      step = 0,
      hits = 0,
      first = 0;
    const dispose = autorun(() => {
      first = rows[0];
      hits++;
    });
    function edit() {
      step++;
      if (replace) {
        input[0] = step;
        previous = rows.replace(input)[0];
      } else {
        rows.push(99 + step);
        previous = rows.shift();
      }
    }
    return {
      run(n) {
        for (let i = 0; i < n; i++) runInAction(edit);
      },
      verify(_, total) {
        check(hits, total + 1);
        check(first, total);
        check(previous, total - 1);
        check(rows.length, 100);
        check(rows[99], replace ? 99 : 99 + total);
      },
      dispose,
    };
  }

  // Alternate a match at the far end with a miss, visiting all 100 entries.
  function search(index, read, match, miss) {
    const rows = observable.array(Array.from({ length: 100 }, (_, i) => i));
    return collection(
      () => {
        rows[index] = rows[index] < 0 ? index : -1;
      },
      () => read(rows),
      (total) => (total % 2 ? match : miss),
    );
  }

  const cases = {
    'Create store + read field': create,
    'Increment, no subscribers': () => counter(0),
    'Increment + autorun': () => counter(1),
    'Increment + computed + autorun': () => counter(1, true),
    'Increment + 100 autoruns': () => counter(100),
    'Batch 20 box writes': batch,
    'Update 1 of 100 map keys': keyed,
    'Change + sum 100 array items': () => array((rows) => rows.reduce((a, b) => a + b, 0), sum),
    'Toggle + filter 100 files': filter,
    'Change + map 100 array items': () =>
      array(
        (rows) => rows.map((x) => x * 2),
        (n) => n * 2,
        (items) => items[0],
      ),
    'Change + filter 100 array items': () =>
      array(
        (rows) => rows.filter((x) => x % 2 === 0),
        (n) => 50 - (n % 2),
        (items) => items.length,
      ),
    'Change + find last of 100': () =>
      array(
        (rows) => rows.find((x) => x >= 99),
        (n) => n + 99,
        undefined,
        99,
      ),
    'Change + forEach 100 items': () =>
      array((rows) => {
        let total = 0;
        rows.forEach((x) => {
          total += x;
        });
        return total;
      }, sum),
    'Change + sum 100 product prices': prices,
    'One autorun reads 100 boxes': () => boxes(100),
    'One autorun reads 1000 boxes': () => boxes(1000),
    'Read unobserved computed': () => direct(1),
    'Read unobserved sum of 100 boxes': () => direct(100),
    'Read keepAlive computed': () => direct(1, true),
    'Reverse order of 100 box reads': () => dependencies(false),
    'Repeat a box between 100 reads': () => dependencies(true),
    'Replace 100 array items': () => queue(true),
    'Push and shift at length 100': () => queue(false),
    'Change + findLastIndex of 100': () =>
      search(0, (rows) => rows.findLastIndex((n) => n < 0), 0, -1),
    'Change + findIndex of 100': () =>
      search(99, (rows) => rows.findIndex((n) => n < 0), 99, -1),
    'Change + findLast of 100': () =>
      search(0, (rows) => rows.findLast((n) => n < 0), -1, undefined),
    'Change + some of 100': () => search(99, (rows) => rows.some((n) => n < 0), true, false),
    'Change + every of 100': () => search(99, (rows) => rows.every((n) => n >= 0), false, true),
    'Change + sum 100 map values': mapValues,
    'Compare two equal maps of 100': compareMaps,
  };

  const results = {};
  for (const [name, setup] of Object.entries(cases)) {
    const task = setup();
    let total = 0;
    function sample(n) {
      const start = performance.now();
      task.run(n);
      const ms = performance.now() - start;
      total += n;
      task.verify(n, total);
      return ms;
    }
    // Target about 20 ms per sample even on a slow machine.
    let n = 64;
    const start = performance.now();
    do {
      const ms = sample(n);
      n = Math.max(16, Math.round(n * Math.min(5, 20 / ms)));
    } while (performance.now() - start < 120);
    results[name] = Array.from({ length: 7 }, () => (sample(n) * 1e6) / n);
    task.dispose?.();
  }
  return results;
}
