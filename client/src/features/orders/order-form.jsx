import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { ActionError, Feedback } from '@/components/shared/feedback';
import { Field } from '@/components/shared/field';
import { money } from '@/lib/format';
import { useSaveOrder } from './order-hooks';
import { choicesWithHistory, initialItems, itemKey, menuChoices, orderPayload } from './order-form-utils';

function OrderItem({ choice, item, onChange }) {
  return (
    <div className="menu-item">
      <div><strong>{choice.name}</strong><p className="muted">{choice.description}</p><span>{money(item?.unitPricePaise ?? choice.unitPricePaise)}</span></div>
      <Field label={'Quantity for ' + choice.name}>
        <input className="qty" aria-label={'Quantity for ' + choice.name} type="number" min="0" max="100"
          value={item?.quantity || 0} onChange={e => onChange(choice, Number(e.target.value))} />
      </Field>
    </div>
  );
}

export function OrderForm({ menu, customerId, order, onDone }) {
  const [items, setItems] = useState(() => initialItems(order));
  const [instructions, setInstructions] = useState(order?.instructions || '');
  const [reason, setReason] = useState('');
  const write = useSaveOrder(order?._id);
  const choices = choicesWithHistory(menuChoices(menu), items, order);
  const total = items.reduce((sum, item) => sum + item.quantity * item.unitPricePaise, 0);

  function changeQuantity(choice, quantity) {
    setItems(old => [
      ...old.filter(item => itemKey(item) !== itemKey(choice)),
      ...(quantity > 0 ? [{ offeringId: choice.offeringId, variantId: choice.variantId, quantity, unitPricePaise: choice.unitPricePaise }] : []),
    ]);
  }

  function submit(event) {
    event.preventDefault();
    write.mutate(orderPayload({ menu, order, customerId, items, instructions, reason }), {
      onSuccess: () => { setItems([]); onDone?.(); },
    });
  }

  return (
    <form onSubmit={submit}>
      {choices.map(choice => (
        <OrderItem key={itemKey(choice)} choice={choice} item={items.find(item => itemKey(item) === itemKey(choice))} onChange={changeQuantity} />
      ))}
      <Field label="Instructions (optional)"><textarea value={instructions} maxLength={500} onChange={e => setInstructions(e.target.value)} /></Field>
      {order && <Field label="Reason for change (required after cutoff)"><input value={reason} onChange={e => setReason(e.target.value)} /></Field>}
      <div className="checkout">
        <strong>Total {money(total)}</strong>
        <Button type="submit" disabled={!items.length || write.isPending}>{order ? 'Review price & submit changes' : 'Confirm order'}</Button>
      </div>
      <ActionError mutation={write} />
      {write.isSuccess && <Feedback variant="success">Order saved.</Feedback>}
    </form>
  );
}
