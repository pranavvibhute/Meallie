import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { ActionError, Empty, Pending } from '@/components/shared/feedback';
import { Field } from '@/components/shared/field';
import { Card, PageTitle } from '@/components/shared/panels';
import { DataRow } from '@/components/shared/data-rows';
import { CustomerSelect } from './customer-select';
import { useCustomers, useRotateInvite, useUpdateCustomer } from './customer-hooks';

function InviteCard() {
  const rotate = useRotateInvite();
  return (
    <Card title="Invite a customer">
      <p className="muted">Share a private invitation code with your customer. Rotating the code invalidates the previous one.</p>
      <Button className="mt-3" disabled={rotate.isPending} onClick={() => rotate.mutate()}>Generate invitation</Button>
      {rotate.data && <div className="notice mt-3">
        <Field label="Invitation code"><input readOnly value={rotate.data.data.inviteCode} onFocus={e => e.target.select()} /></Field>
      </div>}
      <ActionError mutation={rotate} />
    </Card>
  );
}

function CustomerList() {
  const customers = useCustomers();
  const update = useUpdateCustomer();
  const [selected, setSelected] = useState('');
  return (
    <Card title="Registered customers">
      <Pending query={customers}>{rows => <>
        {!rows.length ? <Empty>No customers yet.</Empty> : <>
          <CustomerSelect label="Filter customers" customers={rows} value={selected} onChange={setSelected} all />
          {rows.filter(c => !selected || selected === c.id).map(c => (
            <DataRow key={c.id}>
              <span><strong>{c.name}</strong><small>{c.email} · {c.active ? 'Active' : 'Inactive'}</small></span>
              <Button variant="outline" disabled={update.isPending}
                onClick={() => update.mutate({ id: c.id, active: !c.active })}>{c.active ? 'Deactivate' : 'Reactivate'}</Button>
            </DataRow>
          ))}
        </>}
        <ActionError mutation={update} />
      </>}</Pending>
    </Card>
  );
}

export function CustomersPage() {
  return <>
    <PageTitle title="Customers" description="Invite and manage the people ordering your meals." />
    <InviteCard />
    <CustomerList />
  </>;
}
