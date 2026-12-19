import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/select';
import { Card, PageTitle } from '@/components/shared/panels';
import { Empty, Pending } from '@/components/shared/feedback';
import { CustomerSelect } from '@/features/customers/customer-select';
import { useCustomers } from '@/features/customers/customer-hooks';
import { OrderCard } from './order-card';
import { useOrders } from './order-hooks';
import { ORDER_STATUS_OPTIONS } from './order-actions';

export function OrdersPage({ owner = false }) {
  const customerQuery = useCustomers({ enabled: owner });
  const [filter, setFilter] = useState('');
  const [customer, setCustomer] = useState('');
  const query = useOrders(owner, { status: filter, customerId: customer });

  return <>
    <PageTitle title={owner ? 'Orders' : 'My orders'} description="Review meal records and manage order status." />
    <Card>
      <div className="form-grid">
        <Select label="Status" value={filter} onValueChange={setFilter} emptyLabel="All statuses" options={ORDER_STATUS_OPTIONS} />
        {owner && <Pending query={customerQuery}>{rows => <CustomerSelect customers={rows} value={customer} onChange={setCustomer} all />}</Pending>}
      </div>
    </Card>
    <Pending query={query}>{rows => {
      const visible = rows.filter(order => (!filter || filter === order.status) && (!customer || customer === order.customerId));
      return visible.length ? <>{visible.map(order => (
        <OrderCard key={order._id} order={order} owner={owner} customer={owner ? customerQuery.data?.find(c => c.id === order.customerId)?.name : undefined} />
      ))}{query.hasNextPage && <Button variant="outline" disabled={query.isFetchingNextPage} onClick={() => query.fetchNextPage()}>{query.isFetchingNextPage ? 'Loading\u2026' : 'Load older orders'}</Button>}</> : <Card><Empty>No matching orders.</Empty></Card>;
    }}</Pending>
  </>;
}
