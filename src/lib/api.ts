import axios, { AxiosError } from 'axios';
import { toast } from 'sonner';

export const FACILITY_STORAGE_KEY = 'vaidyaos_facility';

export const api = axios.create({
  baseURL: process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:5001/api',
  headers: { 'Content-Type': 'application/json' },
  withCredentials: true,
});

api.interceptors.request.use((config) => {
  if (typeof window !== 'undefined') {
    const facilityId = localStorage.getItem(FACILITY_STORAGE_KEY);
    if (facilityId) config.headers['x-facility-id'] = facilityId;
  }
  return config;
});

/** Paths that answer 401 as a normal outcome (not "your session expired"). */
const NO_REDIRECT_ON_401 = ['/auth/me', '/auth/login', '/auth/signup', '/auth/logout', '/auth/change-password'];
/** Background checks run on every page (including public ones): failures are handled by the caller, never toasted. */
const SILENT_PROBES = ['/auth/me'];

api.interceptors.response.use(
  (response) => response,
  (error: AxiosError<{ error?: string; code?: string }>) => {
    const status = error.response?.status;
    const code = error.response?.data?.code;
    const url = error.config?.url ?? '';

    if (typeof window !== 'undefined') {
      if (status === 401 && !NO_REDIRECT_ON_401.some((p) => url.startsWith(p))) {
        // Session expired / revoked: go to login (only from inside the app, to avoid loops).
        if (window.location.pathname.startsWith('/dashboard')) {
          window.location.href = '/login?expired=1';
        }
      } else if (status === 403 && code === 'FACILITY_FORBIDDEN' && localStorage.getItem(FACILITY_STORAGE_KEY)) {
        // The remembered branch is no longer accessible (access removed): fall back to all branches.
        localStorage.removeItem(FACILITY_STORAGE_KEY);
        toast.error('You no longer have access to that branch. Showing all your branches.');
        window.location.reload();
      } else if (SILENT_PROBES.some((p) => url.startsWith(p))) {
        // e.g. the session check on the public homepage while the API is briefly down
      } else if (status && status >= 500) {
        toast.error('Server error. Please try again later.');
      } else if (error.message === 'Network Error') {
        toast.error('Network error. Please check your connection.');
      }
    }
    return Promise.reject(error);
  },
);

/** A fresh key per user action; resend the SAME key when retrying that action. */
export function newIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;
}

export interface ApiErrorBody {
  error?: string;
  code?: string;
  details?: Record<string, unknown> & { issues?: { path: string; message: string }[] };
  requestId?: string;
}

export function apiErrorBody(err: unknown): ApiErrorBody {
  return ((err as AxiosError<ApiErrorBody>)?.response?.data ?? {}) as ApiErrorBody;
}

/** Human-readable message from an API error, with a fallback. */
export function apiErrorMessage(err: unknown, fallback = 'Something went wrong. Please try again.'): string {
  const body = apiErrorBody(err);
  return body.error || fallback;
}

export function apiErrorCode(err: unknown): string | undefined {
  return apiErrorBody(err).code;
}
