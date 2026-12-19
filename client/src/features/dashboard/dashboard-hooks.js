import { useApiQuery } from '@/api/query-hooks';

export const useDashboard = () => useApiQuery('/dashboard');
export const useDashboardActivity = owner => useApiQuery('/dashboard/activity', { enabled: !owner, live: true });
