import useSWR from 'swr';
import { api } from '../lib/api';
import type { Visit } from '../types';

export interface PatientVisit extends Visit {
  modernEMR?: Record<string, any> | null;
  ayurvedicEMR?: Record<string, any> | null;
  diagnosis?: Record<string, any> | null;
  prescription?: { id: string; status: string } | null;
}

export interface PatientProfileData {
  id: string;
  name: string;
  age: number;
  gender: string;
  phone: string;
  bloodGroup: string | null;
  allergies: string | null;
  pastHistory: string | null;
  drugHistory: string | null;
  personalHistory: string | null;
  familyHistory: string | null;
  /** Newest first. EMR fields are only present for roles with emr:read. */
  visits: PatientVisit[];
}

/** The API rejects with the server's error (locked visit, not assigned, …); callers show it. */
export function usePatient(patientId: string) {
  const { data, error, isLoading, mutate } = useSWR<PatientProfileData>(patientId ? `/patients/${patientId}` : null, (url: string) =>
    api.get(url).then((r) => r.data),
  );

  const put = async (path: string, body: unknown) => {
    await api.put(`/patients/${patientId}${path}`, body);
    await mutate();
  };

  return {
    patient: data ?? null,
    isLoading,
    error: error ? (error?.response?.status === 404 ? 'Patient not found' : 'Failed to load patient') : null,
    refetch: mutate,
    updateModernEMR: (visitId: string, body: Record<string, unknown>) => put(`/visits/${visitId}/modern-emr`, body),
    updateAyurvedicEMR: (visitId: string, body: Record<string, unknown>) => put(`/visits/${visitId}/ayurvedic-emr`, body),
    updateDiagnosis: (visitId: string, body: Record<string, unknown>) => put(`/visits/${visitId}/diagnosis`, body),
    updatePatientInfo: (body: Record<string, unknown>) => put('', body),
  };
}

export function usePatientHistory(patientId: string, page = 1, limit = 5) {
  const { data, error, isLoading } = useSWR(patientId ? `/patients/${patientId}/history?page=${page}&limit=${limit}` : null, (url: string) =>
    api.get(url).then((res) => res.data),
  );
  return {
    history: data?.data || [],
    meta: data?.meta || { total: 0, page: 1, limit, totalPages: 0 },
    isLoading,
    isError: error,
  };
}

/**
 * Which visit to open when the URL does not say: the visit in consultation
 * (mine first), else today's open visit, else the most recent PAST visit.
 * A future appointment is never picked by default.
 */
export function pickDefaultVisit<T extends Visit>(visits: T[], userId: string | undefined, now = Date.now()): T | null {
  const inConsult = visits.filter((v) => v.status === 'In Consultation');
  const mine = inConsult.find((v) => v.doctorId === userId);
  if (mine) return mine;
  if (inConsult[0]) return inConsult[0];
  const startOfToday = new Date(now);
  startOfToday.setHours(0, 0, 0, 0);
  const endOfToday = startOfToday.getTime() + 24 * 3600 * 1000;
  const today = visits.find((v) => ['Waiting', 'Scheduled'].includes(v.status) && new Date(v.date).getTime() >= startOfToday.getTime() && new Date(v.date).getTime() < endOfToday);
  if (today) return today;
  return visits.find((v) => new Date(v.date).getTime() <= now && v.status !== 'Cancelled') ?? null;
}
