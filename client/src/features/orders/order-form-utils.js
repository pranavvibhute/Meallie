export const itemKey = item => item.offeringId + ':' + item.variantId;

export function menuChoices(menu) {
  return menu.offerings.flatMap(offering => offering.kind === 'COMBO' ? [{
    offeringId: offering.offeringId, variantId: null, name: offering.name,
    description: offering.description, unitPricePaise: offering.pricePaise,
  }] : offering.allowedVariants.map(variant => ({
    offeringId: offering.offeringId, variantId: variant.variantId,
    name: offering.name + ' · ' + variant.variantName,
    description: offering.description, unitPricePaise: variant.finalPricePaise,
  })));
}

export function initialItems(order) {
  return order ? order.items.map(item => ({
    offeringId: item.offeringId, variantId: item.variantId,
    quantity: item.quantity, unitPricePaise: item.unitPricePaise,
  })) : [];
}

export function choicesWithHistory(choices, _items, order) {
  const historical = initialItems(order).filter(item => !choices.some(choice => itemKey(choice) === itemKey(item)));
  return [...choices, ...historical.map(item => ({
    ...item, name: order.items.find(original => itemKey(original) === itemKey(item))?.dishNameSnapshot || 'Historical item',
  }))];
}

export function orderPayload({ menu, order, customerId, items, instructions, reason }) {
  return {
    items, instructions,
    ...(order ? { revision: order.revision, ...(reason ? { reason } : {}) } :
      { menuId: menu._id, ...(customerId ? { customerId } : {}) }),
  };
}
