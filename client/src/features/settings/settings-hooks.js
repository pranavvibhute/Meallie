import { useApiQuery, useApiMutation } from '@/api/query-hooks';

export const useBusinessSettings = () => useApiQuery('/business/settings');
export const useConfiguration = (type, options) => useApiQuery('/' + type, options);
export const useSaveBusinessSettings = () => useApiMutation(body => ({
  path: '/business/settings', method: 'PATCH', body,
}));
export const useSaveConfiguration = (type, id) => useApiMutation(body => ({
  path: '/' + type + (id ? '/' + id : ''),
  method: id ? 'PATCH' : 'POST',
  body,
}));
