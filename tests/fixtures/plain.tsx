import { makeAutoObservable } from '@xmob/core';
import { Heading } from './heading';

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
const heading = Heading('Review');
const Item = ({ id, text }: { id: number; text: string }) => <li key={id}>{text}</li>;

export function FileList() {
  return (
    <>
      {heading}
      <button onClick={store.add}>{store.count}</button>
      <p>{store.user.name}</p>
      <span>{store.items.join(',')}</span>
      <ul>{store.items.map((text, id) => ({ id, text })).map(Item)}</ul>
      <output>{store.status.get(1)}</output>
    </>
  );
}
