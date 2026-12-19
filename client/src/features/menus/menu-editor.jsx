import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/select';
import { ActionError } from '@/components/shared/feedback';
import { Field } from '@/components/shared/field';
import { Card } from '@/components/shared/panels';
import { useSaveMenu } from './menu-hooks';
import { initialMenuValues, menuPayload, newOffering, ORDERING_TIME_FIELDS } from './menu-form-utils';
import { OfferingEditor } from './offering-editor';

export function MenuEditor({ menu, copy, sessions, variants, business, onDone }) {
  const [form, setForm] = useState(() => initialMenuValues(menu, copy, sessions, business.timezone));
  const write = useSaveMenu(menu?._id);
  const set = (key, value) => setForm(old => ({ ...old, [key]: value }));

  function setItem(index, key, value) {
    setForm(old => ({
      ...old,
      offerings: old.offerings.map((offering, i) => i === index ? { ...offering, [key]: value } : offering),
    }));
  }

  function selectSession(id) {
    const session = sessions.find(item => item._id === id);
    if (!session) return;
    setForm(old => ({ ...old, mealSessionId: session._id, opens: session.startTime, cutoff: session.defaultCutoffTime, closes: session.endTime }));
  }

  function submit(event) {
    event.preventDefault();
    if (!form.mealSessionId) return;
    write.mutate(menuPayload(form, menu, business.timezone), { onSuccess: onDone });
  }

  return (
    <Card title={menu ? 'Edit menu' : copy ? 'Copy menu' : 'Create menu'}>
      <form onSubmit={submit}>
        <div className="form-grid">
          <Field label="Service date"><input type="date" required disabled={!!menu} value={form.serviceDate} onChange={e => set('serviceDate', e.target.value)} /></Field>
          <Select label="Meal session" required disabled={!!menu} placeholder="Select session" value={form.mealSessionId}
            onValueChange={selectSession} options={sessions.filter(session => session.active || session._id === form.mealSessionId)
              .map(session => ({ value: session._id, label: session.name }))} />
          {ORDERING_TIME_FIELDS.map(([key, title]) => (
            <Field key={key} label={title + ' (' + business.timezone + ')'}>
              <input required type="time" value={form[key]} onChange={e => set(key, e.target.value)} />
            </Field>
          ))}
        </div>
        {!form.mealSessionId && <p className="muted mt-2">Add an active meal session in settings before saving a menu.</p>}
        <h3 className="mt-5 mb-3 font-semibold">Offerings</h3>
        {form.offerings.map((offering, index) => (
          <OfferingEditor key={index} offering={offering} variants={variants} onChange={(key, value) => setItem(index, key, value)}
            removeDisabled={form.offerings.length === 1} onRemove={() => set('offerings', form.offerings.filter((_, i) => i !== index))} />
        ))}
        <div className="actions mt-4">
          <Button type="button" variant="outline" onClick={() => set('offerings', [...form.offerings, newOffering()])}>Add offering</Button>
          <Button type="submit" disabled={!form.mealSessionId || write.isPending}>Save menu</Button>
          <Button type="button" variant="outline" onClick={onDone}>Cancel</Button>
        </div>
        <ActionError mutation={write} />
      </form>
    </Card>
  );
}
