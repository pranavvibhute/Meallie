import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { ActionError, Empty, Pending } from '@/components/shared/feedback';
import { Field } from '@/components/shared/field';
import { Card } from '@/components/shared/panels';
import { DataRow } from '@/components/shared/data-rows';
import { money } from '@/lib/format';
import { useConfiguration, useSaveConfiguration } from './settings-hooks';
import { SESSION_FIELDS, SESSION_DEFAULTS, VARIANT_DEFAULTS } from './settings-constants';

function ConfigForm({ item, type, onDone }) {
  const isSession = type === 'meal-sessions';
  const defaults = isSession ? SESSION_DEFAULTS : VARIANT_DEFAULTS;
  const [form, setForm] = useState(item ? Object.fromEntries(Object.keys(defaults).map(key => [key, item[key]])) : defaults);
  const write = useSaveConfiguration(type, item?._id);
  const set = (key, value) => setForm(old => ({ ...old, [key]: value }));

  function submit(event) {
    event.preventDefault();
    write.mutate(form, { onSuccess: onDone });
  }
  return (
    <form className="form-grid config-form" onSubmit={submit}>
      <Field label="Name"><input required value={form.name} onChange={e => set('name', e.target.value)} /></Field>
      {isSession ? SESSION_FIELDS.map(([key, title]) => (
        <Field key={key} label={title}><input type="time" required value={form[key]} onChange={e => set(key, e.target.value)} /></Field>
      )) : (
        <Field label="Base price (₹)">
          <input required type="number" min="0" step="0.01" value={form.basePricePaise / 100}
            onChange={e => set('basePricePaise', Math.round(Number(e.target.value) * 100))} />
        </Field>
      )}
      <label className="check"><input type="checkbox" checked={form.active} onChange={e => set('active', e.target.checked)} /> Active</label>
      <div className="actions">
        <Button type="submit" disabled={write.isPending}>Save</Button>
        <Button type="button" variant="outline" onClick={onDone}>Cancel</Button>
      </div>
      <ActionError mutation={write} />
    </form>
  );
}

export function ConfigList({ type, title }) {
  const query = useConfiguration(type);
  const [editing, setEditing] = useState(null);
  const isSession = type === 'meal-sessions';

  return (
    <Card title={title}>
      <Pending query={query}>{rows => <>
        {rows.length === 0 && <Empty>No configurations yet.</Empty>}
        {rows.map(item => (
          <DataRow key={item._id}>
            <span>
              <strong>{item.name}</strong>
              <small>{item.active ? 'Active' : 'Archived'} · {isSession ? item.startTime + ' – ' + item.endTime + ' · cutoff ' + item.defaultCutoffTime : money(item.basePricePaise)}</small>
            </span>
            <Button variant="outline" onClick={() => setEditing(item)}>Edit</Button>
          </DataRow>
        ))}
        {editing ? <ConfigForm key={editing._id || 'new'} item={editing._id ? editing : null} type={type} onDone={() => setEditing(null)} /> :
          <Button className="mt-3" onClick={() => setEditing({})}>Add {isSession ? 'meal session' : 'plate variant'}</Button>}
      </>}</Pending>
    </Card>
  );
}
