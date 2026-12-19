import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/shared/panels';
import { DataRow, Items } from '@/components/shared/data-rows';
import { Status } from '@/components/shared/status';
import { money } from '@/lib/format';
import { PaymentForm } from './payment-form';

function BillAmounts({ bill }) {
  return <>
    <DataRow><span>Charges</span><strong>{money(bill.chargeTotalPaise)}</strong></DataRow>
    <DataRow><span>Prior outstanding at generation</span><span>{money(bill.openingOutstandingPaise)}</span></DataRow>
    <DataRow><span>Corrections</span><strong>{money(bill.correctionPaise)}</strong></DataRow>
    <DataRow><span>Verified payments</span><strong>{money(bill.paidPaise)}</strong></DataRow>
    <DataRow><strong>Outstanding for this bill</strong><strong>{money(bill.outstandingPaise)}</strong></DataRow>
  </>;
}

function BillLines({ lines }) {
  return lines.map(line => (
    <div className="subpanel" key={line.orderId}>
      <strong>{line.serviceDate} · {line.sessionName}</strong>
      {line.priorPeriod && <p className="muted">Prior-period meal</p>}
      <Items items={line.items} />
      <p className="text-right font-semibold">{money(line.orderTotalPaise)}</p>
    </div>
  ));
}

export function BillCard({ bill, owner, customer, timezone }) {
  const [expanded, setExpanded] = useState(false);
  const [pay, setPay] = useState(false);
  return (
    <Card>
      <div className="card-heading">
        <div>
          <h2>{bill.periodStart} – {bill.periodEndExclusive} (exclusive)</h2>
          {customer && <p className="muted">{customer}</p>}
        </div>
        <Status value="FINALIZED" />
      </div>
      <BillAmounts bill={bill} />
      <div className="actions mt-3">
        <Button variant="outline" onClick={() => setExpanded(!expanded)}>{expanded ? 'Hide items' : 'View itemized bill'}</Button>
        {bill.outstandingPaise > 0 && <Button onClick={() => setPay(!pay)}>{pay ? 'Close' : owner ? 'Record payment' : 'Submit payment'}</Button>}
      </div>
      {expanded && <BillLines lines={bill.orderLines} />}
      {pay && <PaymentForm bill={bill} owner={owner} timezone={timezone} />}
    </Card>
  );
}
