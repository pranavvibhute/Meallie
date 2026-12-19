import { useState } from 'react';
import { Select } from '@/components/ui/select';
import { Card, PageTitle } from '@/components/shared/panels';
import { Empty, Pending } from '@/components/shared/feedback';
import { Field } from '@/components/shared/field';
import { DataRow } from '@/components/shared/data-rows';
import { localDate } from '@/lib/date';
import { useBusinessSettings, useConfiguration } from '@/features/settings/settings-hooks';
import { useCustomers } from '@/features/customers/customer-hooks';
import { OrderCard } from './order-card';
import { usePreparation } from './order-hooks';

export function PreparationPage() {
  const business = useBusinessSettings();
  const sessions = useConfiguration('meal-sessions');
  const customers = useCustomers();
  const [date, setDate] = useState('');
  const [session, setSession] = useState('');
  const day = date || localDate(business.data?.timezone);
  const query = usePreparation(day, session);

  return <>
    <PageTitle title="Kitchen preparation" description="Confirmed quantities grouped by meal session and plate variant." />
    <Card>
      <div className="form-grid">
        <Field label="Service date"><input type="date" value={day} onChange={e => setDate(e.target.value)} /></Field>
        <Select label="Session" value={session} onValueChange={setSession} emptyLabel="All sessions"
          options={(sessions.data ?? []).map(item => ({ value: item._id, label: item.name }))} />
      </div>
    </Card>
    <Pending query={query}>{data => <>
      <Card title="Preparation totals">
        {Object.keys(data.counts).length ? Object.entries(data.counts).map(([name, count]) => (
          <DataRow key={name}><span>{name}</span><strong>{count} plates</strong></DataRow>
        )) : <Empty>No confirmed orders to prepare.</Empty>}
      </Card>
      {data.orders.map(order => <OrderCard key={order._id} order={order} owner customer={customers.data?.find(c => c.id === order.customerId)?.name} />)}
    </>}</Pending>
  </>;
}
