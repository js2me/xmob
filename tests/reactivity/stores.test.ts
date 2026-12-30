import {
  action,
  comparer,
  computed,
  extendObservable,
  flow,
  isAction,
  isComputedProp,
  isFlow,
  isObservableProp,
  makeAutoObservable,
  makeObservable,
  observable,
  runInAction,
} from '@xmob/core';
import { expect, test, vi } from 'vitest';
import { record } from './record';

test('a prototype getter is lazy and has a separate cache per instance', () => {
  const read = vi.fn((count: number) => count * 2);
  class Counter {
    count = 0;
    constructor() {
      makeAutoObservable(this);
    }
    get doubled() {
      return read(this.count);
    }
  }
  const a = new Counter();
  const b = new Counter();
  expect(read).not.toHaveBeenCalled();
  const view = record(() => [a.doubled, b.doubled]);
  a.count = 2;
  b.count = 3;
  expect(read.mock.calls).toEqual([[0], [0], [2], [3]]);
  expect(view.values).toEqual([
    [0, 0],
    [4, 0],
    [4, 6],
  ]);
});

test('an auto action called from a getter tracks the fields it reads', () => {
  class Catalog {
    prices = new Map([
      ['a', 1],
      ['b', 2],
    ]);
    constructor() {
      makeAutoObservable(this);
    }
    price(id: string) {
      return this.prices.get(id) ?? 0;
    }
    get total() {
      return this.price('a') + this.price('b');
    }
  }
  const catalog = new Catalog();
  const view = record(() => catalog.total);
  catalog.prices.set('a', 5);
  catalog.prices.delete('b');
  expect(view.values).toEqual([3, 7, 5]);
});

test('an explicit action called from a getter samples state without subscribing', () => {
  class Label {
    count = 1;
    prefix = 'a';
    constructor() {
      makeAutoObservable(this, { sample: action });
    }
    sample() {
      return this.prefix;
    }
    get text() {
      return this.sample() + this.count;
    }
  }
  const label = new Label();
  const view = record(() => label.text);
  label.prefix = 'b';
  expect(label.text).toBe('a1');
  label.count++;
  expect(view.values).toEqual(['a1', 'b2']);
});

test('makeObservable leaves unlisted fields plain while a computed tracks annotated fields', () => {
  class Row {
    id = 1;
    label = 'one';
    constructor() {
      makeObservable(this, { id: observable, text: computed });
    }
    get text() {
      return [this.id, this.label];
    }
  }
  const row = new Row();
  const view = record(() => row.text);
  expect(isObservableProp(row, 'label')).toBe(false);
  expect(isComputedProp(row, 'text')).toBe(true);
  row.label = 'two';
  row.id++;
  expect(view.values).toEqual([
    [1, 'one'],
    [2, 'two'],
  ]);
});

test('a write-only class setter batches updates to both ends of a range', () => {
  class Range {
    start = 0;
    end = 0;
    set bounds(pair: [number, number]) {
      [this.start, this.end] = pair;
    }
  }
  const range = makeAutoObservable(new Range());
  const length = record(() => range.end - range.start);
  range.bounds = [3, 8];
  expect(length.values).toEqual([0, 5]);
  expect(range.bounds).toBeUndefined();
  expect(isObservableProp(range, 'bounds')).toBe(false);
});

test.each(['observable', 'extendObservable', 'makeAutoObservable'])(
  '%s keeps a write-only setter as a non-enumerable action',
  (kind) => {
    const write = vi.fn();
    const source = {
      text: '',
      set title(value: string) {
        write(value);
        this.text = value.trim();
      },
    };
    const data =
      kind === 'observable'
        ? observable(source)
        : kind === 'extendObservable'
          ? extendObservable({}, source)
          : makeAutoObservable(source);
    const view = record(() => data.text);
    data.title = ' Saved ';
    data.title = ' Saved ';
    expect(view.values).toEqual(['', 'Saved']);
    expect(write.mock.calls).toEqual([[' Saved '], [' Saved ']]);
    expect(data.title).toBeUndefined();
    expect(isAction(Object.getOwnPropertyDescriptor(data, 'title')?.set)).toBe(true);
    expect(isObservableProp(data, 'title')).toBe(false);
    expect(Object.keys(data)).toEqual(['text']);
  },
);

test('extendObservable replaces an existing getter with a write-only setter', () => {
  const target = {
    get title() {
      return 'old';
    },
  };
  const write = vi.fn();
  const data = extendObservable(target, {
    set title(value: string) {
      write(value);
    },
  });
  data.title = 'new';
  expect(write).toHaveBeenCalledWith('new');
  expect(data.title).toBeUndefined();
});

test('a write-only record setter adds plain fields to its receiver', () => {
  const source: { title: string; saved?: string } = {
    set title(value: string) {
      this.saved = value;
    },
  };
  const data = observable(source);
  const names = record(() => Object.keys(data));
  data.title = 'one';
  expect(data.saved).toBe('one');
  expect(source.saved).toBeUndefined();
  expect(isObservableProp(data, 'saved')).toBe(false);
  expect(names.values).toEqual([[]]);
});

test('reads inside a write-only setter do not subscribe the calling reaction', () => {
  const input = observable.box('one');
  const labels: string[] = [];
  const data = observable({
    prefix: 'a',
    set title(value: string) {
      labels.push(this.prefix + value);
    },
  });
  record(() => (data.title = input.get()));
  data.prefix = 'b';
  input.set('two');
  expect(labels).toEqual(['aone', 'btwo']);
});

test('excluding a write-only setter preserves its original descriptor', () => {
  const source = {
    text: '',
    set title(value: string) {
      this.text = value.trim();
    },
  };
  const data = observable(source, { title: false });
  expect(Object.getOwnPropertyDescriptor(data, 'title')).toEqual(
    Object.getOwnPropertyDescriptor(source, 'title'),
  );
  data.title = ' Saved ';
  expect(data.text).toBe('Saved');
});

test('a writable getter on a plain observable object commits both fields in one step', () => {
  const name = observable({
    first: 'Ada',
    last: 'Lovelace',
    get full() {
      return this.first + ' ' + this.last;
    },
    set full(value: string) {
      [this.first, this.last] = value.split(' ');
    },
  });
  const view = record(() => [name.first, name.last, name.full]);
  name.full = 'Grace Hopper';
  expect(view.values).toEqual([
    ['Ada', 'Lovelace', 'Ada Lovelace'],
    ['Grace', 'Hopper', 'Grace Hopper'],
  ]);
});

test('computed.struct on a class preserves the snapshot while its nested values are equal', () => {
  class Progress {
    completed = 1;
    constructor() {
      makeAutoObservable(this, { page: computed.struct });
    }
    get page() {
      return { range: [Math.floor(this.completed / 10)] };
    }
  }
  const progress = new Progress();
  const view = record(() => progress.page);
  progress.completed = 9;
  expect(progress.page).toBe(view.values[0]);
  progress.completed = 10;
  expect(view.values).toEqual([{ range: [0] }, { range: [1] }]);
});

test('a decorated computed can cache a service until its constructor inputs change', () => {
  class Images {
    constructor(readonly size: number) {}
    avatar(id: string) {
      return id + '/' + this.size;
    }
  }
  class Avatar {
    @observable accessor id = 'a';
    @observable accessor compact = false;
    @computed get images() {
      return new Images(this.compact ? 64 : 128);
    }
    @computed get url() {
      return this.images.avatar(this.id);
    }
  }
  const avatar = new Avatar();
  const view = record(() => avatar.url);
  const first = avatar.images;
  avatar.id = 'b';
  expect(avatar.images).toBe(first);
  avatar.compact = true;
  expect(avatar.images).not.toBe(first);
  expect(view.values).toEqual(['a/128', 'b/128', 'b/64']);
});

test('decorated accessors track only the active branch of a private getter', () => {
  class Account {
    @observable accessor signedIn = false;
    @observable accessor name = 'Ada';
    @computed get #title() {
      return this.signedIn ? this.name : 'Guest';
    }
    get title() {
      return this.#title;
    }
  }
  const account = new Account();
  const view = record(() => account.title);
  account.name = 'Lin';
  account.signedIn = true;
  account.signedIn = false;
  account.name = 'Sam';
  expect(view.values).toEqual(['Guest', 'Lin', 'Guest']);
});

test('moving selection only reruns the previously and newly selected rows', () => {
  const selected = observable.box<number | null>(null);
  const rows = [1, 2, 3].map((id) => {
    const active = computed(() => id === selected.get());
    return record(() => active.get()).values;
  });
  selected.set(2);
  selected.set(3);
  selected.set(null);
  expect(rows).toEqual([[false], [false, true, false], [false, true, false]]);
});

test('a filtered file list updates its rows independently of the list of matching IDs', () => {
  const files = observable.map({
    a: { path: 'a.ts', reviewed: false },
    b: { path: 'b.ts', reviewed: true },
    c: { path: 'c.ts', reviewed: false },
  });
  const onlyOpen = observable.box(true);
  const ids = computed(
    () => [...files.keys()].filter((id) => !onlyOpen.get() || !files.get(id)!.reviewed),
    {
      equals: comparer.shallow,
    },
  );
  const list = record(() => ids.get());
  const paths = record(() => ids.get().map((id) => files.get(id)!.path));
  files.get('b')!.path = 'hidden.ts';
  files.get('a')!.path = 'renamed.ts';
  runInAction(() => {
    files.get('a')!.reviewed = true;
    files.get('b')!.reviewed = false;
  });
  onlyOpen.set(false);
  files.get('c')!.reviewed = true;
  expect(list.values).toEqual([
    ['a', 'c'],
    ['b', 'c'],
    ['a', 'b', 'c'],
  ]);
  expect(paths.values).toEqual([
    ['a.ts', 'c.ts'],
    ['renamed.ts', 'c.ts'],
    ['hidden.ts', 'c.ts'],
    ['renamed.ts', 'hidden.ts', 'c.ts'],
  ]);
});

test('in-place conversion needs an extensible target', () => {
  const create = () => Object.preventExtensions({ count: 0 });
  expect(() => makeAutoObservable(create())).toThrow();
  expect(() => makeObservable(create(), { count: observable })).toThrow();
});

test('reference and shallow fields preserve callbacks as supplied', () => {
  const fn = () => 1;
  const row = observable({ fn, list: [fn] }, { fn: observable.ref, list: observable.shallow });
  expect(row.fn).toBe(fn);
  expect(row.list[0]).toBe(fn);
  const view = record(() => row.fn());
  row.fn = () => 2;
  expect(isAction(row.fn)).toBe(false);
  expect(view.values).toEqual([1, 2]);
});

test('replacing a class callback updates its readers and switches their dependencies', () => {
  class Row {
    a = 1;
    b = 2;
    render = () => this.a;
  }
  const row = makeAutoObservable(new Row());
  const view = record(() => row.render());
  expect(isObservableProp(row, 'render')).toBe(true);
  expect(isAction(row.render)).toBe(true);
  row.render = () => row.b;
  expect(isAction(row.render)).toBe(true);
  row.a++;
  row.b++;
  row.render = row.render;
  expect(view.values).toEqual([1, 2, 3]);
});

test('reference and shallow class fields track callback replacements without wrapping them', () => {
  const initial = () => 1;
  const next = () => 2;
  class Row {
    render = initial;
  }
  for (const row of [
    makeAutoObservable(new Row(), { render: observable.ref }),
    makeAutoObservable(new Row(), {}, { deep: false }),
  ]) {
    const view = record(() => row.render());
    expect(row.render).toBe(initial);
    row.render = next;
    expect(row.render).toBe(next);
    expect(view.values).toEqual([1, 2]);
  }
});

test('autoBind binds the initial callback but leaves the receiver of replacements to the caller', () => {
  function render(this: { tag: string }) {
    return this.tag;
  }
  class Row {
    tag = 'row';
    render = render;
  }
  const row = makeAutoObservable(new Row(), {}, { autoBind: true });
  const other = { tag: 'other' };
  expect(row.render.call(other)).toBe('row');
  row.render = render;
  expect(isAction(row.render)).toBe(true);
  expect(row.render.call(other)).toBe('other');
});

test('inferred prototype methods stay shared while callback fields can change independently', () => {
  class Row {
    render = () => 1;
    label() {
      return this.render();
    }
  }
  const first = makeAutoObservable(new Row());
  const second = makeAutoObservable(new Row());
  expect(first.label).toBe(second.label);
  expect(isObservableProp(first, 'label')).toBe(false);
  const view = record(() => [first.label(), second.label()]);
  first.render = () => 2;
  expect(view.values).toEqual([
    [1, 1],
    [2, 1],
  ]);
});

test('assigning the original callback creates a fresh action, assigning the wrapper preserves it', () => {
  const render = () => 1;
  class Row {
    render = render;
  }
  const row = makeAutoObservable(new Row());
  const first = row.render;
  const view = record(() => row.render);
  row.render = render;
  expect(row.render).not.toBe(first);
  expect(isAction(row.render)).toBe(true);
  row.render = row.render;
  expect(view.values).toEqual([first, row.render]);
});

test('replacing a method on an observable record invalidates a computed getter', () => {
  const row = observable({
    format(): string {
      return 'a';
    },
    get text() {
      return this.format();
    },
  });
  const view = record(() => row.text);
  row.format = () => 'b';
  expect(view.values).toEqual(['a', 'b']);
});

test('reassigned function fields infer actions and flows and preserve wrapped functions', () => {
  class Form {
    submit?: () => unknown;
  }
  const form = makeAutoObservable(new Form());
  const view = record(() => form.submit);
  form.submit = () => 1;
  const plain = form.submit;
  expect(isAction(plain)).toBe(true);
  form.submit = function* () {};
  const generator = form.submit;
  expect(isFlow(generator)).toBe(true);
  form.submit = plain;
  expect(form.submit).toBe(plain);
  form.submit = generator;
  expect(form.submit).toBe(generator);
  form.submit = undefined;
  expect(view.values).toEqual([undefined, plain, generator, plain, generator, undefined]);
});

test('spreading an observable payload copies its callbacks', () => {
  const submit = vi.fn();
  const state = observable({ payload: { title: 'Edit', onSubmit: submit } });
  const copy = { ...state.payload };
  expect(copy.onSubmit).toBe(state.payload.onSubmit);
  copy.onSubmit(copy.title);
  expect(submit).toHaveBeenCalledWith('Edit');
});

test('extendObservable enumerates inferred callbacks and generators only', () => {
  const record = extendObservable(
    {},
    {
      save() {},
      *load() {},
      reset() {},
      *reload() {},
    },
    { reset: action, reload: flow },
  );
  expect(Object.keys(record)).toEqual(['save', 'load']);
  expect(isAction(record.save)).toBe(true);
  expect(isFlow(record.load)).toBe(true);
});

test('a store enumerates callback fields but hides prototype methods and explicit actions', () => {
  class Store {
    onChange = () => 1;
    reset = () => 2;
    read() {
      return this.onChange();
    }
  }
  Object.defineProperty(Store.prototype, 'read', { enumerable: true });
  const store = makeAutoObservable(new Store(), { reset: action }, { autoBind: true });
  expect(Object.keys(store)).toEqual(['onChange']);
  expect(store.read()).toBe(1);
});

test('autoBind binds inferred methods but leaves explicit actions with their caller', () => {
  class Row {
    id = 1;
    read() {
      return this.id;
    }
    explicit() {
      return this.id;
    }
    constructor() {
      makeAutoObservable(this, { explicit: action }, { autoBind: true });
    }
  }
  const row = new Row();
  const other = { id: 2 };
  expect(row.read.call(other)).toBe(1);
  expect(row.explicit.call(other)).toBe(2);
});

test.each(['record', 'store'])(
  'inferring methods in a %s preserves actions and flows',
  (kind) => {
    const save = action(() => 1);
    const load = flow(function* () {
      return 2;
    });
    const source = { save, load };
    const model = kind === 'record' ? observable(source) : makeAutoObservable(source);
    expect(model.save).toBe(save);
    expect(model.load).toBe(load);
    expect(isAction(model.save)).toBe(true);
    expect(isFlow(model.load)).toBe(true);
    expect(isAction(model.load)).toBe(false);
    expect(isFlow(model.save)).toBe(false);
  },
);
