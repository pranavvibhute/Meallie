import { localDate, toTime, zonedInstant } from '@/lib/date';

export const OFFERING_TYPES = [
  { value: 'COMBO', label: 'Fixed combination' },
  { value: 'DISH', label: 'Dish with variants' },
];
export const ORDERING_TIME_FIELDS = [['opens', 'Ordering opens'], ['cutoff', 'Order cutoff'], ['closes', 'Session closes']];

export function newOffering() {
  return { name: '', description: '', kind: 'COMBO', pricePaise: 0, variants: [] };
}

export function initialMenuValues(menu, copy, sessions, timezone) {
  const existing = menu || copy;
  const first = sessions.find(session => session._id === existing?.mealSessionId) || sessions.find(session => session.active);
  return {
    serviceDate: menu?.serviceDate || localDate(timezone),
    mealSessionId: first?._id || '',
    opens: menu ? toTime(menu.opensAt, timezone) : first?.startTime || '08:00',
    cutoff: menu ? toTime(menu.cutoffAt, timezone) : first?.defaultCutoffTime || '11:00',
    closes: menu ? toTime(menu.closesAt, timezone) : first?.endTime || '14:00',
    offerings: existing ? existing.offerings.map(offering => ({
      offeringId: offering.offeringId,
      name: offering.name,
      description: offering.description,
      kind: offering.kind,
      pricePaise: offering.pricePaise ?? 0,
      variants: offering.allowedVariants?.map(variant => ({ variantId: variant.variantId, adjustmentPaise: variant.adjustmentPaise })) || [],
    })) : [newOffering()],
  };
}

export function menuPayload(form, menu, timezone) {
  return {
    serviceDate: form.serviceDate,
    mealSessionId: form.mealSessionId,
    opensAt: zonedInstant(form.serviceDate, form.opens, timezone),
    cutoffAt: zonedInstant(form.serviceDate, form.cutoff, timezone),
    closesAt: zonedInstant(form.serviceDate, form.closes, timezone),
    offerings: form.offerings,
    ...(menu ? { revision: menu.revision } : {}),
  };
}
