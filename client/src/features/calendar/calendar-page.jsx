import { useState } from 'react';
import { Card, PageTitle } from '@/components/shared/panels';
import { Pending } from '@/components/shared/feedback';
import { localDate } from '@/lib/date';
import { CustomerSelect } from '@/features/customers/customer-select';
import { useCustomerDirectory } from '@/features/customers/customer-hooks';
import { useBusinessSettings } from '@/features/settings/settings-hooks';
import { useCalendar } from './calendar-hooks';
import { monthInfo, shiftMonth } from './calendar-utils';
import { MonthCalendar } from './month-calendar';
import { DayDetails } from './day-details';

export function CalendarPage({ owner = false }) {
  const business = useBusinessSettings();
  const customers = useCustomerDirectory(owner);
  const initial = localDate(business.data?.timezone);
  const [month, setMonth] = useState('');
  const [selected, setSelected] = useState('');
  const [customer, setCustomer] = useState('');
  const current = month || initial.slice(0, 7);
  const { year, number } = monthInfo(current);
  const query = useCalendar(year, number, customer);
  const selectedDate = selected || (initial.startsWith(current) ? initial : current + '-01');

  function move(delta) {
    setMonth(shiftMonth(current, delta));
    setSelected('');
  }
  return <>
    <PageTitle title="Meal history" description="Browse daily orders, historical prices and billable meals." />
    {owner && <Card><Pending query={customers}>{rows => <CustomerSelect customers={rows} value={customer} onChange={setCustomer} all />}</Pending></Card>}
    <MonthCalendar month={current} selectedDate={selectedDate} onSelect={setSelected} onMove={move} query={query} />
    {query.isSuccess && <DayDetails date={selectedDate} detail={query.data?.days?.[selectedDate]} owner={owner} customers={customers.data} />}
  </>;
}
