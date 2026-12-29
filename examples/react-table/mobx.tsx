import { observable, runInAction } from 'mobx';
import { observer } from 'mobx-react-lite';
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
      title="MobX 7"
      Row={ObservedRow}
      create={(items) => observable.array(items)}
      update={runInAction}
    />
  );
}
