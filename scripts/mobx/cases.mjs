// Run the same workloads in a fresh process for each production bundle.
// Only time setup or disposal when it is the operation being measured.
export function benchmark({
  makeAutoObservable,
  autorun,
  observable,
  computed,
  runInAction,
  reaction,
  isObservable,
  toJS,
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

  function chain() {
    const source = observable.box(0);
    let tail = source;
    // The computed in collection() is the twentieth link.
    for (let i = 1; i < 20; i++) {
      const previous = tail;
      tail = computed(() => previous.get() + 1);
    }
    return collection(
      () => source.set(source.get() + 1),
      () => tail.get() + 1,
      (total) => total + 20,
    );
  }

  function diamond() {
    const source = observable.box(0);
    const branches = Array.from({ length: 32 }, (_, i) => computed(() => source.get() + i));
    return collection(
      () => source.set(source.get() + 1),
      () => branches.reduce((sum, branch) => sum + branch.get(), 0),
      (total) => 32 * total + (31 * 32) / 2,
    );
  }

  function switchInputs() {
    const group = observable.box(0);
    const groups = [1, 2].map((value) =>
      Array.from({ length: 100 }, () => observable.box(value)),
    );
    return collection(
      () => group.set(1 - group.get()),
      () => groups[group.get()].reduce((sum, input) => sum + input.get(), 0),
      (total) => (total % 2 ? 200 : 100),
    );
  }

  function filteredReaction() {
    const source = observable.box(0);
    let reads = 0,
      hits = 0,
      value = 0;
    const dispose = reaction(
      () => {
        reads++;
        return Math.floor(source.get() / 10);
      },
      (next) => {
        value = next;
        hits++;
      },
    );
    const increment = () => source.set(source.get() + 1);
    return {
      run(n) {
        for (let i = 0; i < n; i++) runInAction(increment);
      },
      verify(_, total) {
        check(reads, total + 1);
        check(hits, Math.floor(total / 10));
        check(value, hits);
      },
      dispose,
    };
  }

  function subscribe() {
    const inputs = Array.from({ length: 10 }, () => observable.box(1));
    let hits = 0,
      sum = 0;
    function read() {
      hits++;
      for (const input of inputs) sum += input.get();
    }
    return {
      run(n) {
        for (let i = 0; i < n; i++) autorun(read)();
      },
      verify(_, total) {
        check(hits, total);
        check(sum, total * 10);
      },
      dispose() {
        // A leaked subscription would still react to these writes.
        const before = hits;
        runInAction(() => {
          for (const input of inputs) input.set(2);
        });
        check(hits, before);
      },
    };
  }

  function toggleKey() {
    const map = observable.map();
    return collection(
      () => {
        if (map.has('row')) map.delete('row');
        else map.set('row', 1);
      },
      () => map.get('row'),
      (total) => (total % 2 ? 1 : undefined),
    );
  }

  function convertRows(deep) {
    const input = Array.from({ length: 100 }, (_, id) => ({ id, price: id + 1 }));
    const options = { deep };
    let rows;
    return {
      run(n) {
        for (let i = 0; i < n; i++) rows = observable.array(input, options);
      },
      verify() {
        check(rows.length, input.length);
        check(isObservable(rows), true);
        for (let i = 0; i < rows.length; i++) {
          check(rows[i].id, i);
          check(rows[i].price, i + 1);
          check(isObservable(rows[i]), deep);
          check(rows[i] === input[i], !deep);
        }
      },
    };
  }

  function cart() {
    const items = observable.array(
      Array.from({ length: 100 }, (_, i) => ({ price: (i + 1) * 10, quantity: 1 })),
    );
    const subtotal = computed(() =>
      items.reduce((sum, item) => sum + item.price * item.quantity, 0),
    );
    const discount = computed(() => (subtotal.get() >= 75000 ? subtotal.get() / 10 : 0));
    let index = 0;
    return collection(
      () => {
        const item = items[index++ % items.length];
        item.quantity = item.quantity === 1 ? 2 : 1;
      },
      () => subtotal.get() - discount.get(),
      (total) => {
        // Every 100 edits all quantities alternate between one and two.
        const step = total % 200;
        const changed = step % 100;
        const extra = (10 * changed * (changed + 1)) / 2;
        const amount = step < 100 ? 50500 + extra : 101000 - extra;
        return amount >= 75000 ? (amount * 9) / 10 : amount;
      },
    );
  }

  function catalogSearch() {
    const products = observable.array(
      Array.from({ length: 1000 }, (_, id) => ({ name: 'Product ' + id })),
    );
    const query = observable.box('Product 1');
    return collection(
      () => query.set(query.get() === 'Product 1' ? 'Product 12' : 'Product 1'),
      () => {
        const term = query.get();
        return products.filter((item) => item.name.includes(term));
      },
      (total) => (total % 2 ? 11 : 111),
      (matches) => matches.length,
    );
  }

  // Each row has its own reader. Verify every row, including those that should stay idle.
  function watchRows(edit, reader, changes, expected) {
    const values = Array(1000);
    let hits = 0;
    const stops = Array.from({ length: values.length }, (_, id) => {
      const read = reader(id);
      return autorun(() => {
        values[id] = read();
        hits++;
      });
    });
    return {
      run(n) {
        for (let i = 0; i < n; i++) runInAction(edit);
      },
      verify(_, total) {
        check(hits, values.length + total * changes);
        for (let id = 0; id < values.length; id++) check(values[id], expected(total, id));
      },
      dispose: () => stops.forEach((stop) => stop()),
    };
  }

  function selection() {
    const selected = observable.box(0);
    return watchRows(
      () => selected.set((selected.get() + 1) % 1000),
      (id) => {
        const active = computed(() => selected.get() === id);
        return () => active.get();
      },
      2,
      (total, id) => id === total % 1000,
    );
  }

  function scroll() {
    const rows = observable.array(Array.from({ length: 1000 }, (_, id) => ({ id })));
    const offset = observable.box(0);
    const positions = rows.length - 20 + 1;
    return collection(
      () => offset.set((offset.get() + 1) % positions),
      () => {
        const start = offset.get();
        return rows.slice(start, start + 20).reduce((sum, row) => sum + row.id, 0);
      },
      (total) => (total % positions) * 20 + 190,
    );
  }

  function form() {
    const fields = Array.from({ length: 20 }, () => observable.box('valid'));
    const valid = fields.map((field) => computed(() => field.get().trim().length >= 3));
    let step = 0;
    return collection(
      () => {
        const field = fields[Math.floor(step / 2) % fields.length];
        field.set(step++ % 2 ? 'valid' : '');
      },
      () => valid.every((field) => field.get()),
      (total) => total % 2 === 0,
    );
  }

  function quotes() {
    const prices = observable.map(Array.from({ length: 1000 }, (_, id) => [id, 0]));
    let index = 0;
    return watchRows(
      () => {
        for (let i = 0; i < 20; i++) {
          const id = index++ % 1000;
          prices.set(id, prices.get(id) + 1);
        }
      },
      (id) => () => prices.get(id),
      20,
      (total, id) => Math.floor(total / 50) + Number(id < (total % 50) * 20),
    );
  }

  function snapshot() {
    const document = observable({
      rows: Array.from({ length: 100 }, (_, id) => ({ id, details: { price: id + 1 } })),
    });
    let copy;
    return {
      run(n) {
        for (let i = 0; i < n; i++) copy = toJS(document);
      },
      verify() {
        check(copy.rows.length, 100);
        check(isObservable(copy), false);
        check(isObservable(copy.rows), false);
        for (const [id, row] of copy.rows.entries()) {
          check(isObservable(row), false);
          check(isObservable(row.details), false);
          check(row.id, id);
          check(row.details.price, id + 1);
        }
        copy.rows[0].details.price = 0;
        check(document.rows[0].details.price, 1);
      },
    };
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
    'Update a 20-step computed chain': chain,
    'Update and sum 32 computed branches': diamond,
    'Switch between two groups of 100 boxes': switchInputs,
    'Reaction effect on 1 in 10 writes': filteredReaction,
    'Start and stop autorun on 10 boxes': subscribe,
    'Toggle one observed map key': toggleKey,
    'Convert 100 objects, deep': () => convertRows(true),
    'Convert 100 objects, shallow': () => convertRows(false),
    'Reprice 100 cart items with discount': cart,
    'Search 1000 products': catalogSearch,
    'Move selection across 1000 rows': selection,
    'Scroll 20 visible rows out of 1000': scroll,
    'Validate a 20-field form': form,
    'Batch 20 of 1000 price updates': quotes,
    'Snapshot 100 nested rows with toJS': snapshot,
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
