import { useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/select';
import { ActionError, Feedback } from '@/components/shared/feedback';
import { Field } from '@/components/shared/field';
import { localDate, zonedInstant } from '@/lib/date';
import { useRecordPayment } from './billing-hooks';

const PAYMENT_METHODS = [{ value: 'CASH', label: 'Cash' }, { value: 'UPI', label: 'UPI' }];

export function PaymentForm({ bill, owner, timezone }) {
  const [value, setValue] = useState('');
  const [method, setMethod] = useState('CASH');
  const [reference, setReference] = useState('');
  const [paidAt, setPaidAt] = useState(null);
  const paymentDate = paidAt ?? localDate(timezone);
  const write = useRecordPayment();
  const attempt = useRef(null);

  function submit(event) {
    event.preventDefault();
    const body = {
      billId: bill._id,
      amountPaise: Math.round(Number(value) * 100),
      method,
      reference,
      paidAt: zonedInstant(paymentDate, '00:00', timezone),
    };
    const signature = JSON.stringify(body);
    if (attempt.current?.signature !== signature) attempt.current = { signature, key: crypto.randomUUID() };
    write.mutate({ ...body, idempotencyKey: attempt.current.key }, { onSuccess: () => {
      attempt.current = null; setValue(''); setReference('');
    } });
  }

  return (
    <form className="form-grid subpanel" onSubmit={submit}>
      <Field label="Amount (₹)">
        <input type="number" min="0.01" max={bill.outstandingPaise / 100} step="0.01" required value={value} onChange={e => setValue(e.target.value)} />
      </Field>
      <Select label="Method" value={method} onValueChange={setMethod} options={PAYMENT_METHODS} />
      {method === 'UPI' && <Field label="UPI reference"><input required value={reference} onChange={e => setReference(e.target.value)} /></Field>}
      <Field label="Payment date"><input type="date" max={localDate(timezone)} required value={paymentDate} onChange={e => setPaidAt(e.target.value)} /></Field>
      <Button type="submit" disabled={write.isPending}>{owner ? 'Record verified payment' : 'Submit for verification'}</Button>
      <ActionError mutation={write} />
      {write.isSuccess && <Feedback variant="success">Payment recorded.</Feedback>}
    </form>
  );
}
