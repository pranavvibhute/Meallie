import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from './request';

const LIVE_REFRESH_MS = 10_000;

export function useApiPages(path, { live = false } = {}) {
  const query = useInfiniteQuery({
    queryKey: [path, 'pages'], initialPageParam: null,
    queryFn: ({ pageParam, signal }) => apiRequest(path + (pageParam ? (path.includes('?') ? '&' : '?') + 'cursor=' + encodeURIComponent(pageParam) : ''), { signal }),
    getNextPageParam: last => last.meta?.nextCursor ?? undefined,
    retry: false,
    ...(live ? { refetchInterval: LIVE_REFRESH_MS, refetchOnWindowFocus: 'always', refetchOnMount: 'always' } : {}),
  });
  return { ...query, data: query.data?.pages.flatMap(page => page.data) };
}

export function useApiQuery(path, { live = false, enabled = true } = {}) {
  return useQuery({
    queryKey: [path],
    queryFn: async ({ signal }) => (await apiRequest(path, {
      signal, ...(live ? { cache: 'no-store' } : {}),
    })).data,
    enabled,
    retry: false,
    ...(live ? {
      refetchInterval: LIVE_REFRESH_MS,
      refetchOnWindowFocus: 'always',
      refetchOnMount: 'always',
    } : {}),
  });
}

export function useApiMutation(requestFor) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: variables => {
      const { path, body, method = 'POST' } = requestFor(variables);
      return apiRequest(path, { method, body });
    },
    onSuccess: () => client.invalidateQueries(),
  });
}
