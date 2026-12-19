import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { ActionError, Feedback, Pending } from '@/components/shared/feedback';
import { Field } from '@/components/shared/field';
import { Card } from '@/components/shared/panels';
import { CustomerSelect } from '@/features/customers/customer-select';
import { useGenerateBill } from './billing-hooks';

export function GenerateBillForm({ customers, customer, onCustomerChange }) {
  const [serviceDate, setDate] = useState('');
  const write = useGenerateBill();

  function submit(event) {
    event.preventDefault();
    write.mutate({ customerId: customer, serviceDate });
  }

  return (
    <Card title="Generate finalized bill">
      <Pending query={customers}>{rows => (
        <form className="form-grid" onSubmit={submit}>
          <CustomerSelect customers={rows} value={customer} onChange={onCustomerChange} all />
          <Field label="Date within closed billing period"><input type="date" required value={serviceDate} onChange={e => setDate(e.target.value)} /></Field>
          <Button type="submit" disabled={!customer || write.isPending}>Generate bill</Button>
          <ActionError mutation={write} />
          {write.isSuccess && <Feedback variant="success">Finalized bill available below.</Feedback>}
        </form>
      )}</Pending>
    </Card>
  );
}
