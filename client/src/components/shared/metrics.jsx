import { money } from '@/lib/format';

export function MetricGrid({ metrics }) {
  return <div className="metric-grid">
    {metrics.map(({ label, value }) => (
      <div key={label}><small>{label}</small><strong>{value}</strong></div>
    ))}
  </div>;
}

export function Balance({ data }) {
  return <MetricGrid metrics={[
    { label: 'Outstanding balance', value: money(data.outstandingPaise) },
    { label: 'Unbilled meals', value: money(data.unbilledPaise) },
    { label: 'Finalized charges', value: money(data.billedPaise) },
  ]} />;
}
