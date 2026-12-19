import { label } from '@/lib/format';

export const ORDER_STATUS_OPTIONS = ['PLACED', 'CONFIRMED', 'FULFILLED', 'CANCELLED', 'REJECTED']
  .map(status => ({ value: status, label: label(status) }));

export const CONFIRM_ACTIONS = ['CANCEL', 'DECLINE', 'REJECT', 'FULFIL', 'APPROVE_CHANGE'];
export const PRIMARY_ACTIONS = ['CONFIRM', 'FULFIL', 'ACCEPT', 'APPROVE_CHANGE'];

export function orderPermissions(order, owner) {
  const active = ['PLACED', 'CONFIRMED'].includes(order.status);
  const openRequest = order.changeRequest?.state === 'OPEN';
  const permitted = ['NOT_REQUIRED', 'ACCEPTED'].includes(order.acknowledgement);
  const actions = [];
  if (owner && !openRequest && order.status === 'PLACED') actions.push(['CONFIRM', 'Confirm'], ['REJECT', 'Reject']);
  if (owner && !openRequest && order.status === 'CONFIRMED' && permitted) actions.push(['FULFIL', 'Mark fulfilled']);
  if (owner && openRequest && active) actions.push(['APPROVE_CHANGE', 'Approve change'], ['REJECT_CHANGE', 'Reject change']);
  if (!owner && active && order.acknowledgement === 'PENDING') actions.push(['ACCEPT', 'Acknowledge meal'], ['DECLINE', 'Decline meal']);
  if (active && !openRequest) actions.push(['CANCEL', 'Cancel order']);
  return {
    actions,
    canEdit: !owner && active && permitted && !openRequest,
    canDispute: !owner && order.status === 'FULFILLED' && permitted,
  };
}
