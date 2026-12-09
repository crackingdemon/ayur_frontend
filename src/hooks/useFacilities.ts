import useSWR from 'swr';
import { useState } from 'react';
import { toast } from 'sonner';
import { api, apiErrorMessage } from '@/lib/api';
import { useAuth, type FacilitySummary } from '@/contexts/AuthContext';

export const fetcher = (url: string) => api.get(url).then((res) => res.data);

/** Branches this user can access (ADMINs: all branches of the clinic). */
export function useFacilities() {
  const { data: facilities, error, isLoading, mutate } = useSWR<FacilitySummary[]>('/facilities', fetcher);
  const { refresh, setActiveFacility } = useAuth();
  const [isCreating, setIsCreating] = useState(false);

  const createFacility = async (data: { name: string; type?: string; address?: string; phone?: string }) => {
    setIsCreating(true);
    try {
      await api.post('/facilities', data);
      toast.success('Branch created');
      await Promise.all([mutate(), refresh()]);
      return true;
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Failed to create branch'));
      return false;
    } finally {
      setIsCreating(false);
    }
  };

  const switchFacility = async (facilityId: string) => {
    try {
      await setActiveFacility(facilityId === 'all' ? null : facilityId);
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Failed to switch branch'));
    }
  };

  return { facilities: facilities || [], isLoading, isError: error, createFacility, isCreating, switchFacility };
}
