import useSWR from 'swr';
import { api } from '../lib/api';
import type { Paginated, Prescription } from '../types';

export type PrescriptionListItem = Prescription & {
  visit: { id: string; date: string; doctor: string; doctorId: string | null; status: string; patient: { id: string; name: string; phone: string; age: number; gender: string } };
};

export function useAllPrescriptions(page = 1, limit = 10, search = '', status: '' | 'Pending' | 'Dispensed' = '') {
  const params = new URLSearchParams({ page: String(page), limit: String(limit) });
  if (search) params.set('search', search);
  if (status) params.set('status', status);
  const { data, error, isLoading, mutate } = useSWR<Paginated<PrescriptionListItem>>(`/prescriptions?${params.toString()}`, (url: string) =>
    api.get(url).then((res) => res.data),
  );

  return {
    prescriptions: data?.data ?? [],
    meta: data?.meta ?? { total: 0, page: 1, limit, totalPages: 0 },
    isLoading,
    isError: error,
    mutate,
  };
}
