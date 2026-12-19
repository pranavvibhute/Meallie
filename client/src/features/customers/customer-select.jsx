import { Select } from '@/components/ui/select';

export function CustomerSelect({ customers, value, onChange, all = false, label = 'Customer' }) {
  return <Select
    label={label}
    value={value}
    onValueChange={onChange}
    required={!all}
    emptyLabel={all ? 'All customers' : undefined}
    placeholder="Select customer"
    options={customers.map(c => ({ value: c.id, label: c.name + (c.active ? '' : ' (inactive)') }))}
  />;
}
