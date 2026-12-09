import useSWR from 'swr';
import { api } from '../lib/api';

/** GET /dashboard/stats. `null` means "your role cannot see this figure" — hide it, never show 0. */
export interface DashboardStats {
  date: string;
  timezone: string;
  appointmentsToday: number;
  myAppointmentsToday: number | null;
  totalPatients: number;
  totalPrescriptions: number;
  revenueToday: number | null;
  activeAppointments: number;
  newBookingRequests: number | null;
  lowStockItems: number | null;
}

export function useDashboardStats() {
  const { data, error, isLoading, mutate } = useSWR<DashboardStats>('/dashboard/stats', (url: string) => api.get(url).then((r) => r.data), {
    refreshInterval: 30000,
  });
  return { stats: data, isLoading, isError: error, mutate };
}
