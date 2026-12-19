export function monthInfo(month) {
  const [year, number] = month.split('-').map(Number);
  const first = new Date(Date.UTC(year, number - 1, 1));
  return {
    year, number, first,
    offset: (first.getUTCDay() + 6) % 7,
    last: new Date(Date.UTC(year, number, 0)).getUTCDate(),
  };
}

export function shiftMonth(month, delta) {
  const { year, number } = monthInfo(month);
  return new Date(Date.UTC(year, number - 1 + delta, 1)).toISOString().slice(0, 7);
}

export function fulfilledQuantities(orders = []) {
  const quantities = Object.create(null);
  for (const order of orders) {
    if (order.status !== 'FULFILLED') continue;
    for (const item of order.items) {
      const key = item.variantNameSnapshot || 'Combination';
      quantities[key] = (quantities[key] || 0) + item.quantity;
    }
  }
  return quantities;
}
