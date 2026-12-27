import { component, inject, makeAutoObservable, observer } from '@xmob/core';
import * as di from '@xmob/core/di';

const scope = new di.InjectionToken<string>('scope');

class Status {
  static providers = [{ provide: scope, useValue: 'local' }];

  count = 0;
  constructor(readonly props: { label: string }) {
    makeAutoObservable(this);
  }
}

function Subcomp() {
  const status = inject(Status, { self: true });
  const parent = di.inject(Status, { skipSelf: true, optional: true });
  return (
    <button data-scope={inject(scope)} onClick={() => status.count++}>
      {parent?.props.label ?? '-'} / {status.props.label} / {status.count}
    </button>
  );
}

// Solid evaluates this expression again outside the original setup call.
const Count = observer(() => <span>{inject(Status).count}</span>);
const Inner = component(
  Status,
  () => (
    <div>
      <Subcomp />
      <Count />
    </div>
  ),
  { providers: [{ provide: scope, useValue: 'override' }] },
);

const Badge = component(Status, () => (
  <section>
    <Subcomp />
    <Count />
    <Inner label="nested" />
  </section>
));

export function FileList() {
  return (
    <>
      <Badge label="a" />
      <Badge label="b" />
    </>
  );
}
