import { Card } from '@/components/shared/panels';
import { Empty } from '@/components/shared/feedback';
import { MetricGrid } from '@/components/shared/metrics';
import { money } from '@/lib/format';
import { OrderCard } from '@/features/orders/order-card';
import { fulfilledQuantities } from './calendar-utils';

export function DayDetails({ date, detail, owner, customers }) {
  const quantities = fulfilledQuantities(detail?.orders);
  return <>
    <Card title={new Date(date + 'T00:00:00Z').toLocaleDateString('en-IN', { dateStyle: 'full', timeZone: 'UTC' })}>
      {detail ? <>
        <MetricGrid metrics={[
          { label: 'Billable meals', value: money(detail.billablePaise) },
          { label: 'Approved corrections', value: money(detail.correctionPaise) },
          { label: 'Net billable', value: money(detail.billablePaise + detail.correctionPaise) },
        ]} />
        {owner && <p className="muted">Fulfilled quantities: {Object.entries(quantities).map(([name, qty]) => name + ' ' + qty).join(' · ') || 'None'}</p>}
      </> : <Empty>No orders on this date.</Empty>}
    </Card>
    {detail?.orders.map(order => (
      <OrderCard key={order._id} order={order} owner={owner} calendar customer={owner ? customers?.find(c => c.id === order.customerId)?.name : undefined} />
    ))}
  </>;
}
