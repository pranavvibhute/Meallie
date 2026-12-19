import { Button } from '@/components/ui/button';
import { Card } from '@/components/shared/panels';
import { DataRow } from '@/components/shared/data-rows';
import { Status } from '@/components/shared/status';
import { money } from '@/lib/format';
import { toTime } from '@/lib/date';

const MENU_ACTIONS = {
  DRAFT: ['publish'],
  PUBLISHED: ['open', 'close', 'default'],
};

export function MenuCard({ menu, sessionName, business, write, onEdit }) {
  return (
    <Card>
      <div className="card-heading">
        <div><h2>{sessionName}</h2><p className="muted">{menu.serviceDate}</p></div>
        <Status value={menu.state} />
      </div>
      {menu.offerings.map(offering => (
        <DataRow key={offering.offeringId}>
          <span><strong>{offering.name}</strong><small>{offering.description}</small></span>
          <span>{offering.kind === 'COMBO' ? money(offering.pricePaise) : offering.allowedVariants.map(v => v.variantName + ' ' + money(v.finalPricePaise)).join(' · ')}</span>
        </DataRow>
      ))}
      {business && <p className="muted">Opens {toTime(menu.opensAt, business.timezone)} · Cutoff {toTime(menu.cutoffAt, business.timezone)} · Session closes {toTime(menu.closesAt, business.timezone)} ({business.timezone})</p>}
      <p className="muted">Ordering override: {menu.manualOrderingOverride}</p>
      <div className="actions mt-3">
        <Button variant="outline" onClick={() => onEdit({ menu })}>Edit</Button>
        <Button variant="outline" onClick={() => onEdit({ copy: menu })}>Copy</Button>
        {(MENU_ACTIONS[menu.state] || []).map(action => (
          <Button key={action} disabled={write.isPending} variant={action === 'publish' ? 'default' : 'outline'}
            onClick={() => write.mutate({ id: menu._id, action, revision: menu.revision })}>
            {action === 'default' ? 'Use cutoff' : action[0].toUpperCase() + action.slice(1)}
          </Button>
        ))}
      </div>
    </Card>
  );
}
