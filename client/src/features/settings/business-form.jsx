import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/select';
import { ActionError, Feedback } from '@/components/shared/feedback';
import { Field } from '@/components/shared/field';
import { Card } from '@/components/shared/panels';
import { useSaveBusinessSettings } from './settings-hooks';
import { BILLING_CYCLES, CONFIRMATION_MODES, OPERATING_DAYS } from './settings-constants';

export function BusinessForm({ business }) {
  const [form, setForm] = useState({
    businessName: business.businessName,
    timezone: business.timezone,
    operatingDays: business.operatingDays,
    billingCycle: business.billingCycle,
    confirmationMode: business.confirmationMode,
  });
  const write = useSaveBusinessSettings();
  const set = (key, value) => setForm(old => ({ ...old, [key]: value }));

  function submit(event) {
    event.preventDefault();
    write.mutate(form);
  }
  return (
    <Card title="Business profile">
      <form className="form-grid" onSubmit={submit}>
        <Field label="Business name"><input required value={form.businessName} onChange={e => set('businessName', e.target.value)} /></Field>
        <Field label="Time zone (IANA)"><input required value={form.timezone} onChange={e => set('timezone', e.target.value)} /></Field>
        <Select label="Billing cycle" value={form.billingCycle} onValueChange={value => set('billingCycle', value)} options={BILLING_CYCLES} />
        <Select label="Order confirmation" value={form.confirmationMode} onValueChange={value => set('confirmationMode', value)} options={CONFIRMATION_MODES} />
        <fieldset className="col-span-full">
          <legend>Operating days</legend>
          <div className="day-checks">
            {OPERATING_DAYS.map((day, i) => (
              <label key={day}>
                <input type="checkbox" checked={form.operatingDays.includes(i)}
                  onChange={e => set('operatingDays', e.target.checked ? [...form.operatingDays, i] : form.operatingDays.filter(d => d !== i))} /> {day}
              </label>
            ))}
          </div>
        </fieldset>
        <ActionError mutation={write} />
        <Button type="submit" disabled={write.isPending}>Save settings</Button>
        {write.isSuccess && <Feedback variant="success">Settings saved.</Feedback>}
      </form>
    </Card>
  );
}
