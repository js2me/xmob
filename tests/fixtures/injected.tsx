import { component, inject, makeAutoObservable, observer } from '@xmob/core';
import * as di from '@xmob/core/di';

class Status {
  count = 0;
  constructor(readonly props: { label: string }) {
    makeAutoObservable(this);
  }
}

function Subcomp() {
  const status = inject(Status, { self: true });
  const parent = di.inject(Status, { skipSelf: true, optional: true });
  return (
    <button onClick={() => status.count++}>
      {parent?.props.label ?? '-'} / {status.props.label} / {status.count}
    </button>
  );
}

// Solid evaluates this expression again outside the original setup call.
const Count = observer(() => <span>{inject(Status).count}</span>);
const Inner = component(Status, () => (
  <div>
    <Subcomp />
    <Count />
  </div>
));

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
