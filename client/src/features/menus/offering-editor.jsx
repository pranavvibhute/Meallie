import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/select';
import { Empty } from '@/components/shared/feedback';
import { Field } from '@/components/shared/field';
import { DataRow } from '@/components/shared/data-rows';
import { money } from '@/lib/format';
import { OFFERING_TYPES } from './menu-form-utils';

function VariantOptions({ offering, variants, onChange }) {
  const active = variants.filter(variant => variant.active);
  function toggle(variantId, checked) {
    onChange('variants', checked ? [...offering.variants, { variantId, adjustmentPaise: 0 }] :
      offering.variants.filter(variant => variant.variantId !== variantId));
  }
  function adjust(variantId, value) {
    onChange('variants', offering.variants.map(variant => variant.variantId === variantId
      ? { ...variant, adjustmentPaise: Math.round(Number(value) * 100) } : variant));
  }
  return <div className="mt-3">
    {active.map(variant => {
      const selected = offering.variants.find(item => item.variantId === variant._id);
      return (
        <DataRow key={variant._id}>
          <label className="check">
            <input type="checkbox" checked={!!selected} onChange={e => toggle(variant._id, e.target.checked)} />
            {variant.name} ({money(variant.basePricePaise)})
          </label>
          {selected && <Field label="Price adjustment (₹)">
            <input type="number" step="0.01" value={selected.adjustmentPaise / 100} onChange={e => adjust(variant._id, e.target.value)} />
          </Field>}
        </DataRow>
      );
    })}
    {!active.length && <Empty>Add active plate variants in settings.</Empty>}
  </div>;
}

export function OfferingEditor({ offering, variants, onChange, onRemove, removeDisabled }) {
  return (
    <div className="subpanel">
      <div className="form-grid">
        <Field label="Dish or combination name"><input required value={offering.name} onChange={e => onChange('name', e.target.value)} /></Field>
        <Select label="Offering type" value={offering.kind} onValueChange={value => onChange('kind', value)} options={OFFERING_TYPES} />
        <Field label="Description"><input value={offering.description} onChange={e => onChange('description', e.target.value)} /></Field>
        {offering.kind === 'COMBO' && <Field label="Price (₹)">
          <input type="number" min="0" step="0.01" required value={offering.pricePaise / 100} onChange={e => onChange('pricePaise', Math.round(Number(e.target.value) * 100))} />
        </Field>}
      </div>
      {offering.kind === 'DISH' && <VariantOptions offering={offering} variants={variants} onChange={onChange} />}
      <Button type="button" variant="outline" className="mt-2" disabled={removeDisabled} onClick={onRemove}>Remove offering</Button>
    </div>
  );
}
