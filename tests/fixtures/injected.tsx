import { component, inject, makeAutoObservable, observer } from '@xmob/core';
import * as di from '@xmob/core/di';

const scope = di.inject.token<string>('scope');

class Session {}

const options = {
  providers: [
    {
      provide: scope,
      useFactory: () =>
        inject.optional(scope, { skipSelf: true }) === null ? 'local' : 'override',
    },
  ],
};

class Status {
  session = inject.singleton(Session);
  count = 0;
  constructor(readonly props: { label: string }) {
    makeAutoObservable(this);
  }
}

class Counter {
  status = inject.get(Status);
  increment() {
    this.status.count++;
  }
}

function Subcomp() {
  const current = inject(Counter);
  const createCounter = di.inject.factory(Counter);
  const status = inject.get(Status, { self: true });
  const parent = di.inject.optional(Status, { skipSelf: true });
  const session = inject.singleton(Session);
  if (current.status !== status) throw Error('Wrong status in model');
  if (status.session !== session || (parent && parent.session !== session))
    throw Error('Session must follow the root');
  function increment() {
    using counter = createCounter();
    counter.increment();
  }
  return (
    <button data-scope={inject.get(scope)} onClick={increment}>
      {parent?.props.label ?? '-'} / {status.props.label} / {status.count}
    </button>
  );
}

// Solid evaluates this expression again outside the original setup call.
const Count = observer(() => <span>{inject.get(Status).count}</span>);
const Inner = component(
  Status,
  () => (
    <div>
      <Subcomp />
      <Count />
    </div>
  ),
  options,
);

const Badge = component(
  Status,
  () => (
    <section>
      <Subcomp />
      <Count />
      <Inner label="nested" />
    </section>
  ),
  options,
);

export function FileList() {
  return (
    <>
      <Badge label="a" />
      <Badge label="b" />
    </>
  );
}
