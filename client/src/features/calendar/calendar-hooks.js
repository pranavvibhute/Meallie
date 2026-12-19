import { useApiQuery } from '@/api/query-hooks';

export const useCalendar = (year, month, customerId) =>
  useApiQuery('/orders/calendar?year=' + year + '&month=' + month + (customerId ? '&customerId=' + customerId : ''));
