import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { useConfirmation } from '@/components/ui/confirm-dialog';
import { ActionError, Pending } from '@/components/shared/feedback';
import { Field } from '@/components/shared/field';
import { Card } from '@/components/shared/panels';
import { Status } from '@/components/shared/status';
import { money } from '@/lib/format';
import { usePaymentReview, useDisputeReview, useDisputedMeal } from './billing-hooks';

function PaymentReview({ payment }) {
  const confirmation = useConfirmation();
  const write = usePaymentReview(payment._id);
  const [reason, setReason] = useState('');

  function verify() {
    confirmation.ask({
      title: 'Verify payment',
      description: 'Confirm that this payment was received. It will reduce the outstanding balance.',
      confirmLabel: 'Verify payment',
      onConfirm: () => write.mutate({ action: 'verify' }),
    });
  }
  return <>
    <Field label="Rejection reason"><input value={reason} onChange={e => setReason(e.target.value)} /></Field>
    <div className="actions mt-2">
      <Button disabled={write.isPending} onClick={verify}>Verify</Button>
      <Button disabled={write.isPending || !reason.trim()} variant="outline" onClick={() => write.mutate({ action: 'reject', body: { reason } })}>Reject</Button>
    </div>
    <ActionError mutation={write} />
    {confirmation.dialog}
  </>;
}

export function PaymentCard({ payment, owner, customer, timezone }) {
  return (
    <Card>
      <div className="card-heading">
        <div>
          <h2>{money(payment.amountPaise)} · {payment.method}</h2>
          <p className="muted">{customer || ''} {new Date(payment.paidAt).toLocaleDateString('en-IN', { timeZone: timezone })}</p>
        </div>
        <Status value={payment.state} />
      </div>
      {payment.reference && <p>Reference: {payment.reference}</p>}
      {payment.rejectionReason && <p>{payment.rejectionReason}</p>}
      {owner && payment.state === 'PENDING' && <PaymentReview payment={payment} />}
    </Card>
  );
}

function DisputeReview({ dispute }) {
  const confirmation = useConfirmation();
  const write = useDisputeReview(dispute._id);
  const [reason, setReason] = useState('');
  const [reduction, setReduction] = useState('');

  function approve(event) {
    event.preventDefault();
    confirmation.ask({
      title: 'Approve correction',
      description: 'Apply this permanent correction to the meal record and balance?',
      confirmLabel: 'Approve correction',
      onConfirm: () => write.mutate({ action: 'resolve', body: { reason, reductionPaise: Math.round(Number(reduction) * 100) } }),
    });
  }

  return (
    <form className="form-grid mt-3" onSubmit={approve}>
      <Field label="Resolution rationale"><input required value={reason} onChange={e => setReason(e.target.value)} /></Field>
      <Field label="Reduction (₹)"><input type="number" min="0.01" step="0.01" required value={reduction} onChange={e => setReduction(e.target.value)} /></Field>
      <div className="actions">
        <Button type="submit" disabled={write.isPending}>Approve correction</Button>
        <Button type="button" variant="outline" disabled={write.isPending || !reason.trim()}
          onClick={() => write.mutate({ action: 'reject', body: { reason } })}>Reject dispute</Button>
      </div>
      <ActionError mutation={write} />
      {confirmation.dialog}
    </form>
  );
}

function DisputedMeal({ orderId }) {
  const query = useDisputedMeal(orderId);
  return <Pending query={query}>{order => <div className="subpanel mt-3">
    <strong>{order.serviceDate} · {order.sessionNameSnapshot}</strong>
    {order.items.map(item => <p key={item.offeringId + ':' + item.variantId}>
      {item.quantity} × {item.dishNameSnapshot}{item.variantNameSnapshot ? ' · ' + item.variantNameSnapshot : ''}
      {' — '}{money(item.unitPricePaise)} each · {money(item.lineTotalPaise)}
    </p>)}
    <p>Original meal total: {money(order.totalPaise)}</p>
  </div>}</Pending>;
}

export function DisputeCard({ dispute, owner, customer, timezone }) {
  return (
    <Card>
      <div className="card-heading">
        <div>
          <h2>{customer || 'Meal dispute'}</h2>
          <p className="muted">{new Date(dispute.createdAt).toLocaleDateString('en-IN', { timeZone: timezone })}</p>
        </div>
        <Status value={dispute.state} />
      </div>
      <p>{dispute.reason}</p>
      {owner && <DisputedMeal orderId={dispute.orderId} />}
      {dispute.resolutionReason && <p className="muted">{dispute.resolutionReason}</p>}
      {dispute.state === 'APPROVED' && <p>Correction: {money(dispute.signedAmountPaise)}</p>}
      {owner && dispute.state === 'OPEN' && <DisputeReview dispute={dispute} />}
    </Card>
  );
}
