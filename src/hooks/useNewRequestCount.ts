import useSWR, { mutate } from 'swr';
import { api } from '@/lib/api';

/** SWR key of the "new online requests" count shown in the side panel. */
export const NEW_REQUESTS_KEY = '/booking-requests?status=New&limit=1';

/** Number of online booking requests still waiting (refreshes every minute). */
export function useNewRequestCount(enabled: boolean): number {
  const { data } = useSWR<{ meta: { total: number } }>(enabled ? NEW_REQUESTS_KEY : null, (u: string) => api.get(u).then((r) => r.data), {
    refreshInterval: 60_000,
  });
  return data?.meta.total ?? 0;
}

export const refreshNewRequestCount = () => mutate(NEW_REQUESTS_KEY);
