import { useApiQuery, useApiMutation } from '@/api/query-hooks';

export const useMenus = (owner = true) => useApiQuery(owner ? '/menus' : '/menus/current', { live: !owner });
export const useSaveMenu = id => useApiMutation(body => ({
  path: id ? '/menus/' + id : '/menus', method: id ? 'PATCH' : 'POST', body,
}));
export const useMenuAction = () => useApiMutation(({ id, action, revision }) => ({
  path: '/menus/' + id + '/' + action, body: { revision },
}));
