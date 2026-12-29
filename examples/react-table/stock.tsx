import { useState, type ComponentType } from 'react';

type Stock = { values(): Iterable<number> };
type DayProps = { day: number; stock: Stock; threshold: number };

export function Day({ day, stock, threshold }: DayProps) {
  let count = 0;
  for (const quantity of stock.values()) {
    if (quantity < threshold) count++;
  }
  const label = 'Day ' + day + ' · ' + count.toLocaleString(document.documentElement.lang);
  return (
    <div className="day" role="img" aria-label={label} title={label}>
      <div style={{ height: count / 100 + '%' }} />
      <small>{day}</small>
    </div>
  );
}

type StockProps = {
  Bar: ComponentType<DayProps>;
  create: (entries: [number, number][]) => Stock;
};

export function StockHistory({ Bar, create }: StockProps) {
  const [threshold, setThreshold] = useState(40);
  const [days] = useState(() =>
    Array.from({ length: 60 }, (_, day) =>
      create(
        Array.from({ length: 10_000 }, (_, i): [number, number] => [
          i + 1,
          // Weekly deliveries, with the same stock levels for both libraries.
          ((i * 37 + day * 13) % 80) + (6 - (day % 7)) * 4,
        ]),
      ),
    ),
  );
  return (
    <section className="stock">
      <h1>60-day stock history</h1>
      <p>
        Drag the slider to see how many of 10,000 products fall below the stock threshold each
        day. Switch libraries to compare responsiveness.
      </p>
      <label>
        <span>
          Stock threshold <output>{threshold} units</output>
        </span>
        <input
          type="range"
          min="0"
          max="104"
          value={threshold}
          onChange={(e) => setThreshold(e.currentTarget.valueAsNumber)}
        />
      </label>
      <div className="chart">
        <div className="scale" aria-hidden="true">
          {['10,000', '7,500', '5,000', '2,500', '0'].map((value) => (
            <span key={value}>{value}</span>
          ))}
        </div>
        {days.map((stock, i) => (
          <Bar key={i} day={i + 1} stock={stock} threshold={threshold} />
        ))}
      </div>
    </section>
  );
}
