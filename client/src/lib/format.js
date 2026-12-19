export const money = value => new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
}).format((value ?? 0) / 100);

export const label = value => value?.replaceAll('_', ' ').toLowerCase().replace(/^./, c => c.toUpperCase());
