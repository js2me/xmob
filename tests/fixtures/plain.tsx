import { makeAutoObservable } from '@xmob/core';

class Review {
  count = 0;
  user = { name: 'Ada' };
  items: string[] = [];
  status = new Map<number, string>();

  constructor() {
    makeAutoObservable(this, {}, { autoBind: true });
  }

  add() {
    this.count++;
    this.user.name = 'Lin';
    this.items.push(this.user.name);
    this.status.set(this.count, 'done');
  }
}

const store = new Review();

export function FileList() {
  return (
    <>
      <button onClick={store.add}>{store.count}</button>
      <p>{store.user.name}</p>
      <span>{store.items.join(',')}</span>
      <output>{store.status.get(1)}</output>
    </>
  );
}
