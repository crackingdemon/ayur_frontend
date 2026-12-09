import useSWR from 'swr';
import { api } from '@/lib/api';
import type { StaffMember } from '@/types';

const fetcher = (url: string) => api.get(url).then((res) => res.data);

/** Active clinicians of this clinic (ADMIN founders included when they are clinicians). */
export function useDoctors() {
  const { data: doctors, error, isLoading } = useSWR<StaffMember[]>('/users/doctors', fetcher);
  return { doctors: doctors || [], isLoading, isError: error };
}

/** Can this clinician be booked at this branch? Mirrors the server rule (server still decides). */
export function doctorWorksAt(doctor: StaffMember, facilityId: string | null | undefined): boolean {
  if (!facilityId) return true;
  return doctor.allFacilities || doctor.facilityAccess.some((f) => f.facilityId === facilityId);
}
