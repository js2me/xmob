import { useCallback, useLayoutEffect, useRef, useState, type ComponentType } from 'react';

const rowHeight = 42;
const overscan = 6;

type Item = { id: number; name: string; quantity: string; active: boolean };
type RowProps = {
  item: Item;
  index: number;
  last: boolean;
  move: (from: number, to: number) => void;
  update: (change: () => void) => void;
};

export function Row({ item, index, last, move, update }: RowProps) {
  return (
    <tr
      aria-rowindex={index + 2}
      style={{ height: rowHeight }}
      onDragOver={(event) => {
        if (!event.dataTransfer.types.includes('application/x-table-row')) return;
        event.preventDefault();
        event.currentTarget.classList.add('target');
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null))
          event.currentTarget.classList.remove('target');
      }}
      onDrop={(event) => {
        const source = event.dataTransfer.getData('application/x-table-row');
        if (!source) return;
        event.preventDefault();
        event.currentTarget.classList.remove('target');
        move(Number(source), index);
      }}
    >
      <td className="order">
        <span
          draggable
          title="Drag row"
          onDragStart={(event) => {
            event.dataTransfer.effectAllowed = 'move';
            event.dataTransfer.setData('application/x-table-row', String(index));
          }}
        >
          ⠿
        </span>
        <button
          disabled={index === 0}
          aria-label="Move up"
          title="Move up"
          onClick={() => move(index, index - 1)}
        >
          ↑
        </button>
        <button
          disabled={last}
          aria-label="Move down"
          title="Move down"
          onClick={() => move(index, index + 1)}
        >
          ↓
        </button>
      </td>
      <th scope="row">{item.id}</th>
      <td>
        <input
          aria-label="Name"
          value={item.name}
          onChange={(e) =>
            update(() => {
              item.name = e.currentTarget.value;
            })
          }
        />
      </td>
      <td>
        <input
          aria-label="Qty"
          type="number"
          value={item.quantity}
          onChange={(e) =>
            update(() => {
              item.quantity = e.currentTarget.value;
            })
          }
        />
      </td>
      <td>
        <input
          aria-label="Active"
          type="checkbox"
          checked={item.active}
          onChange={(e) =>
            update(() => {
              item.active = e.currentTarget.checked;
            })
          }
        />
      </td>
    </tr>
  );
}

type TableProps = {
  title: string;
  Row: ComponentType<RowProps>;
  create: (items: Item[]) => Item[];
  update: RowProps['update'];
};

function Spacer({ count }: { count: number }) {
  if (!count) return null;
  return (
    <tr aria-hidden="true">
      <td colSpan={5} style={{ height: count * rowHeight, padding: 0, border: 0 }} />
    </tr>
  );
}

export function Table({ title, Row, create, update }: TableProps) {
  const newItem = (id: number): Item => ({
    id,
    name: 'Item ' + id,
    quantity: String(((id - 1) % 100) + 1),
    active: id % 2 === 1,
  });
  const initialRows = () => create(Array.from({ length: 10_000 }, (_, i) => newItem(i + 1)));
  const inserted = useRef<'start' | 'end' | null>(null);
  const [rows, setRows] = useState(initialRows);
  const viewport = useRef<HTMLDivElement>(null);
  const [first, setFirst] = useState(0);
  const [visible, setVisible] = useState(0);

  useLayoutEffect(() => {
    const element = viewport.current!;
    const measure = () => setVisible(Math.ceil(element.clientHeight / rowHeight));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const move = useCallback(
    (from: number, to: number) => {
      if (
        !Number.isInteger(from) ||
        from < 0 ||
        from >= rows.length ||
        to < 0 ||
        to >= rows.length ||
        from === to
      )
        return;
      update(() => {
        const [item] = rows.splice(from, 1);
        rows.splice(to, 0, item);
      });
      const element = viewport.current!;
      const top = to * rowHeight;
      const bottom = top + rowHeight + element.querySelector('thead')!.offsetHeight;
      if (top < element.scrollTop) element.scrollTop = top;
      else if (bottom > element.scrollTop + element.clientHeight)
        element.scrollTop = bottom - element.clientHeight;
    },
    [rows, update],
  );

  function insert(side: 'start' | 'end') {
    const item = newItem(rows.length + 1);
    inserted.current = side;
    update(() => {
      if (side === 'start') rows.unshift(item);
      else rows.push(item);
    });
  }

  useLayoutEffect(() => {
    const element = viewport.current!;
    const side = inserted.current;
    element.scrollTop = side === 'end' ? element.scrollHeight : 0;
    setFirst(Math.floor(element.scrollTop / rowHeight));
  }, [rows, rows.length]);

  const start = Math.max(0, first - overscan);
  const end = Math.min(rows.length, first + visible + overscan);

  useLayoutEffect(() => {
    const side = inserted.current;
    if (!side) return;
    const index = side === 'start' ? 2 : rows.length + 1;
    const input = viewport.current!.querySelector<HTMLInputElement>(
      `tr[aria-rowindex="${index}"] input`,
    );
    if (input) {
      inserted.current = null;
      input.focus({ preventScroll: true });
      input.select();
    }
  }, [start, end, rows.length]);

  return (
    <section aria-label={title}>
      <header>
        <strong>
          {title} · {rows.length.toLocaleString(document.documentElement.lang)}
        </strong>
        <button onClick={() => insert('start')}>Insert at start</button>
        <button onClick={() => insert('end')}>Insert at end</button>
        <button onClick={() => setRows(initialRows())}>Reset</button>
      </header>
      <div
        className="scroll"
        ref={viewport}
        onScroll={(e) => setFirst(Math.floor(e.currentTarget.scrollTop / rowHeight))}
      >
        <table aria-label={title} aria-rowcount={rows.length + 1}>
          <thead>
            <tr aria-rowindex={1}>
              <th>Order</th>
              <th>ID</th>
              <th>Name</th>
              <th>Qty</th>
              <th>Active</th>
            </tr>
          </thead>
          <tbody>
            <Spacer count={start} />
            {rows.slice(start, end).map((item, i) => (
              <Row
                key={item.id}
                index={start + i}
                last={start + i === rows.length - 1}
                move={move}
                item={item}
                update={update}
              />
            ))}
            <Spacer count={rows.length - end} />
          </tbody>
        </table>
      </div>
    </section>
  );
}
