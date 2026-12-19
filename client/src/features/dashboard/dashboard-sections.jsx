import { Link } from 'react-router-dom';
import { Card } from '@/components/shared/panels';
import { Empty } from '@/components/shared/feedback';
import { Status } from '@/components/shared/status';
import { MetricGrid } from '@/components/shared/metrics';
import { DataRow } from '@/components/shared/data-rows';
import { label, money } from '@/lib/format';

export function DashboardToday({ data, owner }) {
  return <Card title={'Today · ' + data.today}>
    <MetricGrid metrics={[
      ...Object.entries(data.counts).map(([status, count]) => ({ label: label(status), value: count })),
      ...(owner ? [{ label: 'Active customers', value: data.customers }] : []),
    ]} />
    <div className="actions mt-4">
      <Link className="primary-link" to={owner ? '/preparation' : '/menu'}>{owner ? 'Kitchen preparation' : 'Order a meal'}</Link>
      <Link className="secondary-link" to="/orders">View orders</Link>
      <Link className="secondary-link" to="/history">Meal calendar</Link>
    </div>
  </Card>;
}
export function CustomerActivity({ data }) {
  return <>
    <DashboardToday data={data} />
    <Card title="Open meal sessions">
      {data.menus.length ? data.menus.map(menu => (
        <DataRow key={menu.id}>
          <div><strong>{menu.mealSessionName}</strong><small>{menu.offerings.join(' · ')}</small></div>
          <small>{menu.manualOrderingOverride === 'OPEN' ? 'Open until' : 'Cutoff'}{' '}
            {new Date(menu.orderingEndsAt).toLocaleTimeString('en-IN', {
              hour: '2-digit', minute: '2-digit', timeZone: data.timezone,
            })}
          </small>
        </DataRow>
      )) : <Empty>No open menu right now.</Empty>}
    </Card>
    <Card title="Active orders">
      {data.activeOrders.length ? data.activeOrders.map(order => (
        <DataRow key={order._id}>
          <div>
            <strong>{order.sessionNameSnapshot} · {money(order.totalPaise)}</strong>
            <small>{order.serviceDate}{order.acknowledgement === 'PENDING' && ' · Awaiting your acknowledgement'}</small>
          </div>
          <Status value={order.status} />
        </DataRow>
      )) : <Empty>No active orders.</Empty>}
    </Card>
  </>;
}
export function DashboardPreparation({ data }) {
  return <Card title="Preparation overview">
    {Object.keys(data.preparation).length ? Object.entries(data.preparation).map(([name, count]) =>
      <DataRow key={name}><span>{name}</span><strong>{count} plates</strong></DataRow>) :
      <Empty>No confirmed meals to prepare.</Empty>}
    {Object.entries(data.sessionCounts).map(([name, counts]) =>
      <DataRow key={name}>
        <strong>{name}</strong>
        <span>{Object.entries(counts).map(([status, count]) => label(status) + ' ' + count).join(' · ')}</span>
      </DataRow>)}
  </Card>;
}
export function RecentFinance({ data }) {
  return <>
    <Card title="Recent payments">
      {data.recentPayments.length ? data.recentPayments.map((payment, i) =>
        <DataRow key={i}>
          <span>{money(payment.amountPaise)} · {new Date(payment.paidAt).toLocaleDateString('en-IN', { timeZone: data.timezone })}</span>
          <Status value={payment.state} />
        </DataRow>) : <Empty>No payment records yet.</Empty>}
    </Card>
    <Card title="Recent bills">
      {data.bills.length ? data.bills.slice(0, 5).map(bill =>
        <DataRow key={bill._id}>
          <span>{bill.periodStart} – {bill.periodEndExclusive} (exclusive)</span>
          <strong>{money(bill.outstandingPaise)}</strong>
        </DataRow>) : <Empty>No finalized bills yet.</Empty>}
      <Link className="secondary-link mt-3" to="/billing">View billing</Link>
    </Card>
  </>;
}
