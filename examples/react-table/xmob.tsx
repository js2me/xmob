import { observable, runInAction } from '@xmob/core';
import { observer } from '@xmob/react';
import { Day, StockHistory } from './stock';
import { Row, Table } from './table';

const ObservedDay = observer(Day);

export function History() {
  return <StockHistory Bar={ObservedDay} create={(entries) => observable.map(entries)} />;
}

const ObservedTable = observer(Table);
const ObservedRow = observer(Row);

export default function Demo() {
  return (
    <ObservedTable
      title="xmob"
      Row={ObservedRow}
      create={(items) => observable.array(items)}
      update={runInAction}
    />
  );
}
