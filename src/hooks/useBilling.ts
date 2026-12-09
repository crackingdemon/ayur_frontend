import useSWR from 'swr';
import { api } from '../lib/api';
import type { Invoice, Prescription } from '../types';

export interface PendingBills {
  /** Dispensed before automatic invoicing existed and never billed. */
  unbilledPrescriptions: (Prescription & { visit?: { diagnosis?: unknown } })[];
  unpaidInvoices: (Invoice & { prescription?: { id: string; visitId: string } | null })[];
}

export function usePendingBills(patientId: string | null) {
  const { data, error, isLoading, mutate } = useSWR<PendingBills>(patientId ? `/billing/patients/${patientId}/pending` : null, (url: string) =>
    api.get(url).then((r) => r.data),
  );
  return { bills: data, isLoading, isError: error, mutate };
}
