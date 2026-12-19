import { useId } from 'react';
import * as SelectPrimitive from '@radix-ui/react-select';
import { Check, ChevronDown, ChevronUp } from 'lucide-react';

const emptyOption = '__meallie_empty__';

function SelectItem({ value, children, disabled }) {
  return (
    <SelectPrimitive.Item value={value} disabled={disabled} className="select-item">
      <SelectPrimitive.ItemText>{children}</SelectPrimitive.ItemText>
      <SelectPrimitive.ItemIndicator className="select-indicator">
        <Check aria-hidden="true" className="size-4" />
      </SelectPrimitive.ItemIndicator>
    </SelectPrimitive.Item>
  );
}

export function Select({ label, value, onValueChange, options, emptyLabel, placeholder, disabled, required }) {
  const id = useId();
  const labelId = id + '-label';

  return (
    <div className="field">
      <label className="field-label" htmlFor={id} id={labelId}>{label}</label>
      <SelectPrimitive.Root
        value={emptyLabel && value === '' ? emptyOption : value}
        onValueChange={next => onValueChange(next === emptyOption ? '' : next)}
        disabled={disabled}
        required={required}
      >
        <SelectPrimitive.Trigger
          id={id}
          aria-labelledby={labelId}
          className="select-trigger form-control"
        >
          <SelectPrimitive.Value placeholder={placeholder} />
          <SelectPrimitive.Icon asChild>
            <ChevronDown aria-hidden="true" className="size-4 shrink-0 select-chevron" />
          </SelectPrimitive.Icon>
        </SelectPrimitive.Trigger>
        <SelectPrimitive.Portal>
          <SelectPrimitive.Content
            position="popper"
            sideOffset={6}
            align="start"
            collisionPadding={12}
            className="select-content"
            aria-labelledby={labelId}
          >
            <SelectPrimitive.ScrollUpButton className="select-scroll-button">
              <ChevronUp aria-hidden="true" className="size-4" />
            </SelectPrimitive.ScrollUpButton>
            <SelectPrimitive.Viewport className="select-viewport">
              {emptyLabel && <SelectItem value={emptyOption}>{emptyLabel}</SelectItem>}
              {options.map(option => <SelectItem key={option.value} value={option.value} disabled={option.disabled}>{option.label}</SelectItem>)}
              {!options.length && !emptyLabel && <SelectItem value="__meallie_unavailable__" disabled>No options available</SelectItem>}
            </SelectPrimitive.Viewport>
            <SelectPrimitive.ScrollDownButton className="select-scroll-button">
              <ChevronDown aria-hidden="true" className="size-4" />
            </SelectPrimitive.ScrollDownButton>
          </SelectPrimitive.Content>
        </SelectPrimitive.Portal>
      </SelectPrimitive.Root>
    </div>
  );
}
