import { useApiQuery, useApiMutation } from '@/api/query-hooks';

export const useCustomers = options => useApiQuery('/customers', options);
export const useCustomerDirectory = owner => useApiQuery(owner ? '/customers' : '/auth/me');
export const useRotateInvite = () => useApiMutation(() => ({ path: '/business/invite/rotate' }));
export const useUpdateCustomer = () => useApiMutation(({ id, active }) => ({
  path: '/customers/' + id, method: 'PATCH', body: { active },
}));
