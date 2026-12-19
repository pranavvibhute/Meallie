import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/shared/panels';
import { Pending } from '@/components/shared/feedback';
import { Status } from '@/components/shared/status';
import { label, money } from '@/lib/format';
import { monthInfo } from './calendar-utils';

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const LEGEND = ['FULFILLED', 'PLACED', 'CONFIRMED', 'CANCELLED', 'REJECTED'];
const compactMoney = paise => new Intl.NumberFormat('en-IN', {
  style: 'currency', currency: 'INR', notation: 'compact', maximumFractionDigits: 1,
}).format(paise / 100);

function CalendarDay({ day, number, record, selected, onSelect }) {
  const amount = record ? record.billablePaise + record.correctionPaise : 0;
  const accessibleLabel = day + (record ? ', ' + record.orders.length + ' orders, ' + money(amount) : ', no orders');
  return (
    <button className={'calendar-day ' + (selected ? 'selected' : '')} aria-pressed={selected} aria-label={accessibleLabel} onClick={() => onSelect(day)}>
      <span className="day-number">{number}</span>
      {record && <>
        <div className="dots">
          {[...new Set(record.orders.map(order => order.status))].map(status => (
            <span key={status} className={'dot status-' + status.toLowerCase()} title={label(status)} />
          ))}
        </div>
        <small>{record.orders.length} order{record.orders.length !== 1 ? 's' : ''}</small>
        <strong className="calendar-amount">{money(amount)}</strong>
        <strong className="calendar-compact" aria-hidden="true">{compactMoney(amount)}</strong>
      </>}
    </button>
  );
}

export function MonthCalendar({ month, selectedDate, onSelect, onMove, query }) {
  const { first, offset, last } = monthInfo(month);
  return (
    <Card>
      <div className="calendar-head">
        <Button variant="outline" size="icon" onClick={() => onMove(-1)} aria-label="Previous month"><ChevronLeft aria-hidden="true" /></Button>
        <h2>{first.toLocaleDateString('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' })}</h2>
        <Button variant="outline" size="icon" onClick={() => onMove(1)} aria-label="Next month"><ChevronRight aria-hidden="true" /></Button>
      </div>
      <Pending query={query}>{data => <>
        <div className="calendar-grid">
          {WEEKDAYS.map(day => <div className="weekday" key={day}>{day}</div>)}
          {Array.from({ length: offset }, (_, i) => <div key={'empty' + i} />)}
          {Array.from({ length: last }, (_, i) => {
            const day = month + '-' + String(i + 1).padStart(2, '0');
            return <CalendarDay key={day} day={day} number={i + 1} record={data.days?.[day]} selected={day === selectedDate} onSelect={onSelect} />;
          })}
        </div>
        <div className="legend">{LEGEND.map(value => <Status key={value} value={value} />)}</div>
      </>}</Pending>
    </Card>
  );
}
