import { useApiQuery, useApiMutation } from '@/api/query-hooks';

const customerFilter = id => id ? '?customerId=' + id : '';

export const useLedger = id => useApiQuery('/ledger' + customerFilter(id));
export const usePayments = id => useApiQuery('/payments' + customerFilter(id));
export const useDisputes = id => useApiQuery('/adjustments' + customerFilter(id));
export const useDisputedMeal = id => useApiQuery('/orders/' + id);
export const useGenerateBill = () => useApiMutation(body => ({ path: '/bills/generate', body }));
export const useRecordPayment = () => useApiMutation(body => ({ path: '/payments', body }));
export const usePaymentReview = id => useApiMutation(({ action, body }) => ({
  path: '/payments/' + id + '/' + action, body,
}));
export const useDisputeReview = id => useApiMutation(({ action, body }) => ({
  path: '/adjustments/' + id + '/' + action, body,
}));
