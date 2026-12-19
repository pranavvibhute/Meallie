import { label } from '@/lib/format';

export function Status({ value }) {
  return <span className={'status status-' + value?.toLowerCase()}>{label(value)}</span>;
}
