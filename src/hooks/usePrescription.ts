import useSWR from 'swr';
import { api } from '../lib/api';
import type { Prescription, PrescriptionItem } from '../types';

export interface SavePrescriptionInput {
  pathya?: string;
  apathya?: string;
  vihara?: string;
  notes?: string;
  followUpDate?: string | null;
  items: PrescriptionItem[];
}

/** Prescription of ONE visit. 404 (none yet) is a normal state, not an error. */
export function usePrescription(visitId: string | null | undefined) {
  const { data, error, isLoading, mutate } = useSWR<Prescription | null>(
    visitId ? `/prescriptions/visit/${visitId}` : null,
    (url: string) =>
      api
        .get(url)
        .then((res) => res.data)
        .catch((err) => {
          if (err?.response?.status === 404) return null;
          throw err;
        }),
    { shouldRetryOnError: false },
  );

  const savePrescription = async (input: SavePrescriptionInput) => {
    const res = await api.post<Prescription>(`/prescriptions/visit/${visitId}`, input);
    mutate(res.data, false);
    return res.data;
  };

  return { prescription: data ?? null, isLoading, isError: error, savePrescription, mutate };
}
