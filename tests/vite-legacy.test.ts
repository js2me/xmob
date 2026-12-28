import { build } from 'vite';
import { expect, test } from 'vitest';
import xmob, { type XmobOptions } from '@xmob/vite-plugin';

async function bundle(compat: XmobOptions['compat'], code: string) {
  const entry = '/fixture/store.js';
  const result = await build({
    configFile: false,
    logLevel: 'silent',
    plugins: [
      xmob({ framework: false, compat }),
      {
        name: 'store',
        resolveId: (id) => (id === entry ? id : null),
        load: (id) => (id === entry ? code : null),
      },
    ],
    build: { write: false, lib: { entry, formats: ['es'], fileName: 'store' } },
  });
  const output = Array.isArray(result) ? result[0] : result;
  if (!('output' in output)) throw Error('Не удалось собрать хранилище');
  const chunk = output.output[0];
  if (chunk.type !== 'chunk') throw Error('В сборке нет модуля хранилища');
  return chunk;
}

async function store(compat: true | ['mobx']): Promise<typeof import('mobx6')> {
  const { code } = await bundle(compat, "export * from 'mobx'");
  return import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'));
}

test('без подмены mobx в сборку ядра не попадают старые декораторы', async () => {
  const source = "export * from '@xmob/core'";
  const base = await bundle(undefined, source);
  expect(Object.keys(base.modules).some((id) => id.includes('vite-plugin/dist/legacy'))).toBe(
    false,
  );
  for (const compat of [false, [], ['mobx-react-lite'], ['mobx-solid']] as const) {
    expect((await bundle(compat, source)).code).toBe(base.code);
  }
});

test('применяет вызовы декораторов на экземпляре при makeObservable', async () => {
  const { action, autorun, computed, isObservableProp, makeObservable, observable } =
    await store(true);
  class Query {
    response = { id: 0 };
    get params() {
      return { id: this.response.id };
    }
    setInput(id: number) {
      this.response = { id };
    }
    constructor() {
      computed.struct(this, 'params');
      observable.ref(this, 'response');
      action.bound(this, 'setInput');
      expect(isObservableProp(this, 'response')).toBe(false);
      makeObservable(this);
    }
  }

  const query = new Query();
  const seen: number[] = [];
  const stop = autorun(() => seen.push(query.params.id));
  const { setInput } = query;
  setInput(1);
  setInput(1);
  query.response.id = 5;
  setInput(2);
  stop();
  expect(seen).toEqual([0, 1, 2]);
});

test('наследует аннотации прототипа и привязывает методы каждого экземпляра один раз', async () => {
  const {
    action,
    computed,
    flow,
    isAction,
    isFlow,
    isObservableProp,
    makeObservable,
    observable,
  } = await store(['mobx']);
  const key = Symbol('count');
  class Base {
    [key] = 0;
    constructor() {
      makeObservable(this);
    }
    inc() {
      this[key]++;
    }
  }
  observable(Base.prototype, key);
  action.bound(Base.prototype, 'inc');
  class Counter extends Base {
    step = 2;
    constructor() {
      super();
      const inc = this.inc;
      makeObservable(this);
      expect(this.inc).toBe(inc);
    }
    get total() {
      return this[key] * this.step;
    }
    *load() {
      yield Promise.resolve();
      return this.total;
    }
  }
  observable.ref(Counter.prototype, 'step');
  computed({ equals: Object.is })(Counter.prototype, 'total');
  flow.bound(Counter.prototype, 'load');

  const first = new Counter();
  const second = new Counter();
  const { inc, load } = first;
  expect(isObservableProp(first, key)).toBe(true);
  expect(isObservableProp(first, 'step')).toBe(true);
  expect(isAction(inc)).toBe(true);
  expect(isFlow(load)).toBe(true);
  inc();
  expect(await load()).toBe(2);
  expect(second.total).toBe(0);
});

test('сохраняет стандартные декораторы и явные карты аннотаций', async () => {
  const {
    action,
    computed,
    isAction,
    makeAutoObservable,
    makeObservable,
    observable,
    extendObservable,
  } = await store(true);
  class Modern {
    @observable accessor value = 1;
    @computed get double() {
      return this.value * 2;
    }
    @action.bound inc() {
      this.value++;
    }
  }
  const modern = new Modern();
  const { inc } = modern;
  inc();
  expect(modern.double).toBe(4);

  const make = () => ({
    value: 0,
    inc() {
      return ++this.value;
    },
  });
  const map = Object.freeze({ value: observable, inc: action.bound });
  for (const obj of [
    makeObservable(make(), map),
    makeAutoObservable(make(), map),
    extendObservable({}, make(), map),
    observable(make(), map),
    observable.object(make(), map),
  ]) {
    const { inc } = obj;
    expect(isAction(inc)).toBe(true);
    expect(inc()).toBe(1);
  }
});

test('учитывает аннотации базового класса, добавленные после аннотаций подкласса', async () => {
  const { isObservable, isObservableProp, makeObservable, observable } = await store(true);
  class Base {
    base = 1;
    data = {};
  }
  class Child extends Base {
    child = 2;
  }
  observable(Child.prototype, 'child');
  observable.ref(Child.prototype, 'data');
  observable(Base.prototype, 'base');
  observable(Base.prototype, 'data');

  const instance = makeObservable(new Child());
  expect(isObservableProp(instance, 'base')).toBe(true);
  expect(isObservableProp(instance, 'child')).toBe(true);
  expect(isObservableProp(instance, 'data')).toBe(true);
  expect(isObservable(instance.data)).toBe(false);
  expect(isObservable(makeObservable(new Base()).data)).toBe(true);
});

test('сохраняет неперечислимые строковые и символьные ключи карты аннотаций', async () => {
  const { isObservableProp, makeObservable, observable } = await store(true);
  const key = Symbol('value');
  const map = Object.freeze(
    Object.defineProperties(
      { count: observable },
      {
        value: { value: true },
        [key]: { value: true },
      },
    ),
  );
  const instance = makeObservable({ count: 1, value: 2, [key]: 3 }, map);
  expect(isObservableProp(instance, 'count')).toBe(true);
  expect(isObservableProp(instance, 'value')).toBe(true);
  expect(isObservableProp(instance, key)).toBe(true);
  expect(map.count).toBe(observable);
});
