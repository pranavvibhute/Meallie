import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { useConfirmation } from '@/components/ui/confirm-dialog';
import { ActionError, Feedback, Pending } from '@/components/shared/feedback';
import { Field } from '@/components/shared/field';
import { Card } from '@/components/shared/panels';
import { DataRow, Items } from '@/components/shared/data-rows';
import { Status } from '@/components/shared/status';
import { label, money } from '@/lib/format';
import { OrderForm } from './order-form';
import { useOrderAction, useOrderMenu } from './order-hooks';
import { CONFIRM_ACTIONS, PRIMARY_ACTIONS, orderPermissions } from './order-actions';

function EditOrder({ order, close }) {
  const query = useOrderMenu(order._id);
  return <Pending query={query}>{menu => <OrderForm menu={menu} order={order} onDone={close} />}</Pending>;
}

function ChangeRequest({ request }) {
  return (
    <div className="notice">
      <strong>{label(request.kind)} request · {label(request.state)}</strong>
      <p>{request.reason}</p>
      {request.items && <><Items items={request.items} /><p>Proposed total {money(request.totalPaise)}</p></>}
      {request.resolutionReason && <p>{request.resolutionReason}</p>}
    </div>
  );
}

function OrderActions({ order, owner }) {
  const [edit, setEdit] = useState(false);
  const [reason, setReason] = useState('');
  const write = useOrderAction(order._id);
  const confirmation = useConfirmation();
  const { actions, canEdit, canDispute } = orderPermissions(order, owner);

  function performAction(action, title) {
    const body = { action, revision: order.revision, ...(reason.trim() ? { reason } : {}) };
    const perform = () => write.mutate(body);
    if (CONFIRM_ACTIONS.includes(action)) {
      confirmation.ask({ title, description: 'Confirm this action for the selected meal order.', confirmLabel: title, onConfirm: perform });
    } else perform();
  }

  function submitDispute(event) {
    event.preventDefault();
    write.mutate({ dispute: true, reason }, { onSuccess: () => setReason('') });
  }

  return <>
    {actions.length > 0 && <>
      <Field label="Reason (optional, required for cancellation after cutoff)"><input value={reason} onChange={e => setReason(e.target.value)} /></Field>
      <div className="actions mt-2">
        {actions.map(([value, title]) => (
          <Button key={value} variant={PRIMARY_ACTIONS.includes(value) ? 'default' : 'outline'}
            disabled={write.isPending} onClick={() => performAction(value, title)}>{title}</Button>
        ))}
      </div>
    </>}
    {canEdit && <Button className="mt-2" variant="outline" onClick={() => setEdit(!edit)}>{edit ? 'Close editor' : 'Edit order'}</Button>}
    {edit && <EditOrder key={order.revision} order={order} close={() => setEdit(false)} />}
    {canDispute && (
      <form className="mt-3" onSubmit={submitDispute}>
        <Field label="Dispute reason"><input required value={reason} onChange={e => setReason(e.target.value)} /></Field>
        <Button type="submit" className="mt-2" variant="outline" disabled={write.isPending}>Submit dispute</Button>
      </form>
    )}
    <ActionError mutation={write} />
    {write.isSuccess && <Feedback variant="success">Saved.</Feedback>}
    {confirmation.dialog}
  </>;
}

export function OrderCard({ order, owner, customer, calendar = false }) {
  return (
    <Card>
      <div className="card-heading">
        <div>
          <h2>{order.sessionNameSnapshot} · {order.serviceDate}</h2>
          {customer && <p className="muted">{customer}</p>}
          <p className="muted">Source: {label(order.source)} · Acknowledgement: {label(order.acknowledgement)}</p>
        </div>
        <Status value={order.status} />
      </div>
      <Items items={order.items} />
      <DataRow><strong>Order total</strong><strong>{money(order.totalPaise)}</strong></DataRow>
      {order.correctionPaise !== undefined && order.correctionPaise !== 0 &&
        <DataRow><span>Approved correction</span><strong>{money(order.correctionPaise)}</strong></DataRow>}
      {order.instructions && <p className="muted">Instructions: {order.instructions}</p>}
      {order.changeRequest && <ChangeRequest request={order.changeRequest} />}
      {!calendar && <OrderActions order={order} owner={owner} />}
    </Card>
  );
}
