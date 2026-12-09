import useSWR from 'swr';
import { toast } from 'sonner';
import { api, apiErrorMessage } from '../lib/api';
import type { Paginated, Visit, VisitStatus } from '../types';

const fetcher = (url: string) => api.get(url).then((res) => res.data);

/**
 * Appointments for one clinic day. Without a date the SERVER decides "today"
 * in the clinic's timezone (the browser's clock/timezone is not trusted).
 */
export function useAppointmentsToday(opts: { date?: string; doctorId?: 'me' | string } = {}) {
  const params = new URLSearchParams();
  if (opts.date) params.set('date', opts.date);
  if (opts.doctorId) params.set('doctorId', opts.doctorId);
  const qs = params.toString();
  const key = `/appointments/today${qs ? `?${qs}` : ''}`;

  const { data, error, mutate, isLoading } = useSWR<Visit[]>(key, fetcher, { refreshInterval: 10000 });

  /** Returns true on success. Shows the server's reason on failure and restores the list. */
  const updateStatus = async (id: string, status: VisitStatus, reason?: string): Promise<boolean> => {
    const previous = data;
    mutate(previous?.map((a) => (a.id === id ? { ...a, status } : a)), false);
    try {
      await api.put(`/appointments/${id}/status`, { status, ...(reason ? { reason } : {}) });
      toast.success(`Moved to ${status}`);
      return true;
    } catch (err) {
      mutate(previous, false);
      toast.error(apiErrorMessage(err, 'Failed to update status'));
      return false;
    } finally {
      mutate();
    }
  };

  return { appointments: data || [], isLoading, error, updateStatus, mutate };
}

export function useAppointmentsPaginated(page = 1, limit = 10, filters: { doctorId?: 'me' | string; status?: VisitStatus } = {}) {
  const params = new URLSearchParams({ page: String(page), limit: String(limit) });
  if (filters.doctorId) params.set('doctorId', filters.doctorId);
  if (filters.status) params.set('status', filters.status);
  const { data, error, mutate, isLoading } = useSWR<Paginated<Visit>>(`/appointments?${params}`, fetcher);

  return {
    appointments: data?.data || [],
    meta: data?.meta || { total: 0, page, limit, totalPages: 1 },
    isLoading,
    error,
    mutate,
  };
}

/** Throws the API error so callers can offer "assign anyway" on a 409 slot conflict. */
export async function reassignDoctor(visitId: string, input: { doctorId: string; reason: string; force?: boolean }): Promise<Visit> {
  const res = await api.put<Visit>(`/appointments/${visitId}/doctor`, input);
  return res.data;
}
