import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Empty, Pending } from '@/components/shared/feedback';
import { Card, PageTitle } from '@/components/shared/panels';
import { Balance } from '@/components/shared/metrics';
import { DEFAULT_TIMEZONE } from '@/lib/date';
import { useBusinessSettings } from '@/features/settings/settings-hooks';
import { useCustomerDirectory } from '@/features/customers/customer-hooks';
import { useLedger, usePayments, useDisputes } from './billing-hooks';
import { GenerateBillForm } from './generate-bill-form';
import { BillCard } from './bill-card';
import { PaymentCard, DisputeCard } from './review-cards';

const TABS = [['bills', 'Bills'], ['payments', 'Payments'], ['disputes', 'Disputes']];

export function BillingPage({ owner = false }) {
  const customers = useCustomerDirectory(owner);
  const business = useBusinessSettings();
  const timezone = business.data?.timezone || DEFAULT_TIMEZONE;
  const [customer, setCustomer] = useState('');
  const [tab, setTab] = useState('bills');
  const ledger = useLedger(customer);
  const payments = usePayments(customer);
  const disputes = useDisputes(customer);
  const name = id => owner ? customers.data?.find(c => c.id === id)?.name : undefined;

  return <>
    <PageTitle title={owner ? 'Billing & payments' : 'My bills & payments'} description="Track finalized charges, verified payments and auditable corrections." />
    {owner && <GenerateBillForm customers={customers} customer={customer} onCustomerChange={setCustomer} />}
    <Pending query={ledger}>{data => <Balance data={data} />}</Pending>
    <div className="actions mb-4">
      {TABS.map(([key, title]) => <Button key={key} variant={tab === key ? 'default' : 'outline'} onClick={() => setTab(key)}>{title}</Button>)}
    </div>
    {tab === 'bills' && <Pending query={ledger}>{data => data.bills.length ? data.bills.map(bill => (
      <BillCard key={bill._id} bill={bill} owner={owner} customer={name(bill.customerId)} timezone={timezone} />
    )) : <Card><Empty>No bills yet.</Empty></Card>}</Pending>}
    {tab === 'payments' && <Pending query={payments}>{rows => rows.length ? rows.map(payment => (
      <PaymentCard key={payment._id} payment={payment} owner={owner} customer={name(payment.customerId)} timezone={timezone} />
    )) : <Card><Empty>No payment records.</Empty></Card>}</Pending>}
    {tab === 'disputes' && <Pending query={disputes}>{rows => rows.length ? rows.map(dispute => (
      <DisputeCard key={dispute._id} dispute={dispute} owner={owner} customer={name(dispute.customerId)} timezone={timezone} />
    )) : <Card><Empty>No disputed meals.</Empty></Card>}</Pending>}
  </>;
}
