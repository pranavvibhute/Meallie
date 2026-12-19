import { useApiPages, useApiQuery, useApiMutation } from '@/api/query-hooks';

export const useOrders = (owner, { status, customerId } = {}) => {
  const params = new URLSearchParams();
  if (status) params.set('status', status);
  if (customerId) params.set('customerId', customerId);
  return useApiPages('/orders' + (params.size ? '?' + params : ''), { live: !owner });
};
export const useOrderMenu = id => useApiQuery('/orders/' + id + '/menu');
export const usePreparation = (serviceDate, sessionId) =>
  useApiQuery('/orders/preparation?serviceDate=' + serviceDate + (sessionId ? '&mealSessionId=' + sessionId : ''));
export const useSaveOrder = id => useApiMutation(body => ({
  path: id ? '/orders/' + id : '/orders', method: id ? 'PATCH' : 'POST', body,
}));

// Order actions and disputes share the card's pending/error state.
export const useOrderAction = id => useApiMutation(({ dispute, ...body }) => dispute
  ? { path: '/adjustments', body: { orderId: id, reason: body.reason } }
  : { path: '/orders/' + id + '/actions', body });
