import useSWR from 'swr';
import { toast } from 'sonner';
import { api, apiErrorMessage } from '@/lib/api';
import type { DoctorSchedule, ScheduleBlock, StaffMember } from '@/types';

const fetcher = (url: string) => api.get(url).then((res) => res.data);

export interface NewStaffInput {
  name: string;
  email: string;
  password: string;
  role: StaffMember['role'];
  facilityIds?: string[];
  isClinician?: boolean;
  registrationNumber?: string;
  specialization?: string;
  consultationFee?: number;
}

export type StaffPatch = Partial<Pick<StaffMember, 'role' | 'status' | 'isClinician' | 'registrationNumber' | 'specialization' | 'consultationFee'>>;

export function useStaff(enabled = true) {
  const { data: staff, error, isLoading, mutate } = useSWR<StaffMember[]>(enabled ? '/users' : null, fetcher);

  const addStaff = async (payload: NewStaffInput) => {
    try {
      const res = await api.post('/users', payload);
      mutate();
      toast.success(res.data.existingUser ? 'Existing account added to this clinic' : 'Staff member added');
      return true;
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Failed to add staff'));
      return false;
    }
  };

  const updateStaff = async (userId: string, patch: StaffPatch) => {
    try {
      await api.patch(`/users/${userId}`, patch);
      toast.success('Staff member updated');
      return true;
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Failed to update staff member'));
      return false;
    } finally {
      mutate();
    }
  };

  const toggleFacilityAccess = async (userId: string, facilityId: string, hasAccess: boolean) => {
    const previous = staff;
    mutate(
      staff?.map((u) =>
        u.id === userId
          ? { ...u, facilityAccess: hasAccess ? [...u.facilityAccess, { facilityId }] : u.facilityAccess.filter((f) => f.facilityId !== facilityId) }
          : u,
      ),
      false,
    );
    try {
      if (hasAccess) await api.post(`/users/${userId}/facilities/${facilityId}`);
      else await api.delete(`/users/${userId}/facilities/${facilityId}`);
      toast.success('Branch access updated');
    } catch (err) {
      mutate(previous, false);
      toast.error(apiErrorMessage(err, 'Failed to update branch access'));
    } finally {
      mutate();
    }
  };

  return { staff: staff || [], isLoading, isError: error, addStaff, updateStaff, toggleFacilityAccess };
}

export function useSchedule(userId: string | null) {
  const { data, error, isLoading, mutate } = useSWR<DoctorSchedule>(userId ? `/users/${userId}/schedule` : null, fetcher);

  const saveSchedule = async (facilityId: string, blocks: ScheduleBlock[]) => {
    try {
      await api.put(`/users/${userId}/schedule`, { facilityId, blocks });
      toast.success('Working hours saved');
      mutate();
      return true;
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Failed to save working hours'));
      return false;
    }
  };

  const addLeave = async (input: { startDate: string; endDate: string; reason?: string }) => {
    try {
      const res = await api.post(`/users/${userId}/leaves`, input);
      mutate();
      const conflicts: { id: string }[] = res.data.conflictingAppointments ?? [];
      if (conflicts.length) {
        toast.warning(`Leave saved. ${conflicts.length} existing appointment(s) fall in this period and need another doctor.`);
      } else {
        toast.success('Leave saved');
      }
      return true;
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Failed to save leave'));
      return false;
    }
  };

  const deleteLeave = async (leaveId: string) => {
    try {
      await api.delete(`/users/${userId}/leaves/${leaveId}`);
      mutate();
      toast.success('Leave removed');
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Failed to remove leave'));
    }
  };

  return { schedule: data, isLoading, isError: error, saveSchedule, addLeave, deleteLeave };
}
