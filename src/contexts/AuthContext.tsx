"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState, ReactNode } from 'react';
import { api, FACILITY_STORAGE_KEY } from '@/lib/api';

export type Role = 'ADMIN' | 'DOCTOR' | 'RECEPTIONIST' | 'PHARMACIST';

export type Permission =
  | 'dashboard:read' | 'org:manage'
  | 'patient:read' | 'patient:write'
  | 'appointment:read' | 'appointment:write' | 'appointment:status' | 'appointment:reassign'
  | 'emr:read' | 'emr:write'
  | 'prescription:read' | 'prescription:write' | 'prescription:dispense'
  | 'inventory:read' | 'inventory:write'
  | 'billing:read' | 'billing:write'
  | 'finance:read' | 'finance:write'
  | 'panchakarma:read' | 'panchakarma:write'
  | 'staff:read' | 'staff:manage' | 'schedule:manage'
  | 'facility:read' | 'facility:manage'
  | 'booking-request:read' | 'booking-request:write'
  | 'audit:read';

export interface User {
  id: string;
  name: string;
  email: string;
  role: Role;
  isClinician: boolean;
  organizationId: string;
}

export interface Organization {
  id: string;
  name: string;
  address?: string | null;
  slug: string;
  timezone: string;
}

export interface Membership {
  organizationId: string;
  organizationName: string;
  role: Role;
}

export interface FacilitySummary {
  id: string;
  name: string;
  type?: string;
  address?: string | null;
  isPrimary?: boolean;
  /** Listed on the public booking page. */
  onlineBooking?: boolean;
}

/** Shape returned by /auth/me, /auth/login, /auth/signup, /auth/switch-organization. */
export interface Me {
  user: User;
  organization: Organization;
  role: Role;
  isClinician: boolean;
  permissions: Permission[];
  memberships: Membership[];
  facilities: FacilitySummary[];
  allFacilities: boolean;
}

interface AuthContextType {
  me: Me | null;
  user: User | null;
  organization: Organization | null;
  role: Role | null;
  facilities: FacilitySummary[];
  /** Branch selected in the sidebar; null = all branches the user can access. */
  activeFacilityId: string | null;
  setActiveFacility: (facilityId: string | null) => Promise<void>;
  can: (permission: Permission) => boolean;
  login: (me: Me) => void;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
  switchOrganization: (organizationId: string) => Promise<void>;
  isAuthenticated: boolean;
  isLoading: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

function readStoredFacility(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem(FACILITY_STORAGE_KEY);
}

/** Pick the branch to use: keep the stored one if still allowed, else the only/primary branch, else all. */
function reconcileFacility(me: Me): string | null {
  const stored = readStoredFacility();
  const ids = me.facilities.map((f) => f.id);
  let next: string | null = stored && ids.includes(stored) ? stored : null;
  if (!next && ids.length === 1) next = ids[0];
  if (!next && !stored) next = me.facilities.find((f) => f.isPrimary)?.id ?? null;
  if (next) localStorage.setItem(FACILITY_STORAGE_KEY, next);
  else localStorage.removeItem(FACILITY_STORAGE_KEY);
  return next;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [me, setMe] = useState<Me | null>(null);
  const [activeFacilityId, setActiveFacilityId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const apply = useCallback((next: Me | null) => {
    setMe(next);
    setActiveFacilityId(next ? reconcileFacility(next) : null);
  }, []);

  const refresh = useCallback(async () => {
    try {
      // Source of truth is the server session, never localStorage.
      const res = await api.get<Me>('/auth/me');
      apply(res.data);
    } catch {
      apply(null);
    }
  }, [apply]);

  useEffect(() => {
    // Remove data cached by older versions of the app.
    localStorage.removeItem('vaidyaos_user');
    localStorage.removeItem('vaidyaos_org');
    // Fetch-on-mount: the session is the source of truth. State is set when the request settles.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    refresh().finally(() => setIsLoading(false));
  }, [refresh]);

  const login = useCallback((next: Me) => apply(next), [apply]);

  const logout = useCallback(async () => {
    try {
      await api.post('/auth/logout');
    } catch {
      /* the cookie is cleared server-side either way */
    }
    localStorage.removeItem(FACILITY_STORAGE_KEY);
    setMe(null);
    window.location.href = '/login';
  }, []);

  const switchOrganization = useCallback(async (organizationId: string) => {
    const res = await api.post<Me>('/auth/switch-organization', { organizationId });
    localStorage.removeItem(FACILITY_STORAGE_KEY);
    apply(res.data);
    window.location.href = '/dashboard';
  }, [apply]);

  const setActiveFacility = useCallback(async (facilityId: string | null) => {
    if (facilityId) {
      await api.post('/facilities/switch', { facilityId }); // validates access + remembers it as primary
      localStorage.setItem(FACILITY_STORAGE_KEY, facilityId);
    } else {
      localStorage.removeItem(FACILITY_STORAGE_KEY);
    }
    setActiveFacilityId(facilityId);
    window.location.reload(); // every list is branch-scoped; reload to refetch cleanly
  }, []);

  const value = useMemo<AuthContextType>(() => {
    const permissions = new Set(me?.permissions ?? []);
    return {
      me,
      user: me?.user ?? null,
      organization: me?.organization ?? null,
      role: me?.role ?? null,
      facilities: me?.facilities ?? [],
      activeFacilityId,
      setActiveFacility,
      can: (p: Permission) => permissions.has(p),
      login,
      logout,
      refresh,
      switchOrganization,
      isAuthenticated: Boolean(me),
      isLoading,
    };
  }, [me, activeFacilityId, setActiveFacility, login, logout, refresh, switchOrganization, isLoading]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) throw new Error('useAuth must be used within an AuthProvider');
  return context;
}

export const ROLE_LABELS: Record<Role, string> = {
  ADMIN: 'Admin',
  DOCTOR: 'Doctor',
  RECEPTIONIST: 'Receptionist',
  PHARMACIST: 'Pharmacist',
};
