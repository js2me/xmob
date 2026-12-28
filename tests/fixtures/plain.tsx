import { makeAutoObservable } from '@xmob/core';
import { Heading, Subtitle } from './heading';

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
const subtitle = Subtitle({ text: 'Changes' });
const Item = ({ id, text }: { id: number; text: string }) => <li key={id}>{text}</li>;
const renderItem = Item;

export function FileList() {
  return (
    <>
      {heading}
      {subtitle}
      <button onClick={store.add}>{store.count}</button>
      <p>{store.user.name}</p>
      <span>{store.items.join(',')}</span>
      <ul>
        {Array.from(
          store.items.map((text, id) => ({ id, text })),
          renderItem,
        )}
      </ul>
      <output>{store.status.get(1)}</output>
    </>
  );
}
