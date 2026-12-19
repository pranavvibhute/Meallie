import { money } from '@/lib/format';

export function DataRow({ children }) {
  return <div className="list-row">{children}</div>;
}

export function Items({ items }) {
  return (
    <div className="items">
      {items.map((item, index) => (
        <div className="item" key={index}>
          <span>
            {item.dishNameSnapshot}{item.variantNameSnapshot && ' · ' + item.variantNameSnapshot}
            <small>{item.quantity} × {money(item.unitPricePaise)}</small>
          </span>
          <strong>{money(item.lineTotalPaise)}</strong>
        </div>
      ))}
    </div>
  );
}
