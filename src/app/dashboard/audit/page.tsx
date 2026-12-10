"use client";

import { useMemo, useState } from "react";
import useSWR from "swr";
import { ShieldCheck, Loader2, ChevronDown, ChevronRight } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useStaff } from "@/hooks/useStaff";
import { api } from "@/lib/api";
import { formatClinicDateTime } from "@/lib/clinicTime";
import { Button } from "@/components/ui/Button";
import type { Paginated } from "@/types";

interface AuditRow {
  id: string;
  userId: string | null;
  facilityId: string | null;
  action: string;
  entityType: string | null;
  entityId: string | null;
  changes: unknown;
  metadata: unknown;
  ip: string | null;
  requestId: string | null;
  createdAt: string;
}

const ACTION_GROUPS: { value: string; label: string }[] = [
  { value: "", label: "All activity" },
  { value: "auth.", label: "Sign-ins & passwords" },
  { value: "patient.", label: "Patient records (incl. views)" },
  { value: "visit.", label: "Visit status & doctor changes" },
  { value: "modernEMR.", label: "Clinical notes (modern EMR)" },
  { value: "ayurvedicEMR.", label: "Clinical notes (Ayurvedic EMR)" },
  { value: "diagnosis.", label: "Diagnoses" },
  { value: "appointment.", label: "Appointments" },
  { value: "prescription.", label: "Prescriptions" },
  { value: "invoice.", label: "Invoices & payments" },
  { value: "inventory.", label: "Inventory" },
  { value: "finance.", label: "Expenses & income" },
  { value: "staff.", label: "Staff" },
  { value: "schedule.", label: "Schedules" },
  { value: "leave.", label: "Leave" },
  { value: "panchakarma.", label: "Panchakarma" },
  { value: "facility.", label: "Branches" },
  { value: "organization.", label: "Clinic settings" },
  { value: "booking-request.", label: "Online requests" },
  { value: "online-booking.", label: "Online booking hours" },
];

export default function AuditPage() {
  const { can, organization } = useAuth();
  const tz = organization?.timezone ?? "Asia/Kolkata";
  const allowed = can("audit:read");
  const { staff } = useStaff(allowed && can("staff:read"));
  const names = useMemo(() => new Map(staff.map((s) => [s.id, s.name])), [staff]);

  const [page, setPage] = useState(1);
  const [action, setAction] = useState("");
  const [userId, setUserId] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [open, setOpen] = useState<string | null>(null);

  const params = new URLSearchParams({ page: String(page), limit: "25" });
  if (action) params.set("action", action);
  if (userId) params.set("userId", userId);
  if (from) params.set("from", from);
  if (to) params.set("to", to);
  const { data, isLoading, error } = useSWR<Paginated<AuditRow>>(allowed ? `/audit?${params.toString()}` : null, (url: string) => api.get(url).then((r) => r.data));

  const resetPage = <T,>(setter: (v: T) => void) => (v: T) => {
    setter(v);
    setPage(1);
  };

  if (!allowed) {
    return <div className="p-8 text-center text-muted-foreground">Only clinic admins can view the audit log.</div>;
  }

  return (
    <div className="space-y-6 mt-2">
      <div>
        <h1 className="text-3xl font-bold tracking-tight flex items-center gap-3"><ShieldCheck className="text-primary" size={28} /> Audit Log</h1>
        <p className="text-muted-foreground text-sm mt-1">Who did what, and when. Entries cannot be edited or deleted.</p>
      </div>

      <div className="premium-card p-4 flex flex-wrap gap-3 items-end">
        <div>
          <label className="block text-xs font-semibold text-muted-foreground mb-1">Activity</label>
          <select value={action} onChange={(e) => resetPage(setAction)(e.target.value)} className="premium-input h-9 py-1">
            {ACTION_GROUPS.map((g) => <option key={g.value} value={g.value}>{g.label}</option>)}
          </select>
        </div>
        <div>
          <label className="block text-xs font-semibold text-muted-foreground mb-1">Person</label>
          <select value={userId} onChange={(e) => resetPage(setUserId)(e.target.value)} className="premium-input h-9 py-1">
            <option value="">Everyone</option>
            {staff.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </div>
        <div>
          <label className="block text-xs font-semibold text-muted-foreground mb-1">From</label>
          <input type="date" value={from} onChange={(e) => resetPage(setFrom)(e.target.value)} className="premium-input h-9 py-1" />
        </div>
        <div>
          <label className="block text-xs font-semibold text-muted-foreground mb-1">To</label>
          <input type="date" value={to} min={from || undefined} onChange={(e) => resetPage(setTo)(e.target.value)} className="premium-input h-9 py-1" />
        </div>
        {(action || userId || from || to) && (
          <Button size="sm" variant="outline" onClick={() => { setAction(""); setUserId(""); setFrom(""); setTo(""); setPage(1); }}>Clear</Button>
        )}
      </div>

      <div className="premium-card p-0 overflow-hidden">
        {isLoading ? (
          <div className="flex justify-center p-10"><Loader2 className="animate-spin text-primary" /></div>
        ) : error ? (
          <div className="p-8 text-center text-red-500">Could not load the audit log.</div>
        ) : !data || data.data.length === 0 ? (
          <div className="p-8 text-center text-muted-foreground">No entries for these filters.</div>
        ) : (
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-xs uppercase text-muted-foreground">
              <tr>
                <th className="text-left px-4 py-3 w-8"></th>
                <th className="text-left px-4 py-3">When</th>
                <th className="text-left px-4 py-3">Who</th>
                <th className="text-left px-4 py-3">Action</th>
                <th className="text-left px-4 py-3">Record</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {data.data.map((row) => {
                const expanded = open === row.id;
                return (
                  <FragmentRow
                    key={row.id}
                    row={row}
                    expanded={expanded}
                    who={row.userId ? names.get(row.userId) ?? `${row.userId.slice(0, 8)}…` : "System / anonymous"}
                    when={formatClinicDateTime(row.createdAt, tz)}
                    onToggle={() => setOpen(expanded ? null : row.id)}
                  />
                );
              })}
            </tbody>
          </table>
        )}
        {data && data.meta.total > 0 && (
          <div className="border-t border-border p-3 flex items-center justify-between">
            <span className="text-sm text-muted-foreground">{data.meta.total} entries</span>
            <div className="flex gap-2 items-center">
              <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Newer</Button>
              <span className="text-sm font-bold">{page} / {data.meta.totalPages}</span>
              <Button size="sm" variant="outline" disabled={page >= data.meta.totalPages} onClick={() => setPage((p) => p + 1)}>Older</Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function FragmentRow({ row, expanded, who, when, onToggle }: { row: AuditRow; expanded: boolean; who: string; when: string; onToggle: () => void }) {
  const hasDetail = row.changes != null || row.metadata != null;
  return (
    <>
      <tr className={`hover:bg-muted/30 ${hasDetail ? "cursor-pointer" : ""}`} onClick={hasDetail ? onToggle : undefined}>
        <td className="px-4 py-3 text-muted-foreground">{hasDetail && (expanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />)}</td>
        <td className="px-4 py-3 whitespace-nowrap">{when}</td>
        <td className="px-4 py-3">{who}</td>
        <td className="px-4 py-3 font-mono text-xs">{row.action}</td>
        <td className="px-4 py-3 text-xs text-muted-foreground">{row.entityType ? `${row.entityType}${row.entityId ? ` ${row.entityId.slice(0, 8)}…` : ""}` : "—"}</td>
      </tr>
      {expanded && (
        <tr className="bg-muted/20">
          <td></td>
          <td colSpan={4} className="px-4 py-3">
            {row.changes != null && (
              <div className="mb-2">
                <p className="text-xs font-bold uppercase text-muted-foreground mb-1">Changes</p>
                <pre className="text-xs whitespace-pre-wrap break-all bg-background border border-border rounded p-2 max-h-64 overflow-auto">{JSON.stringify(row.changes, null, 2)}</pre>
              </div>
            )}
            {row.metadata != null && (
              <div>
                <p className="text-xs font-bold uppercase text-muted-foreground mb-1">Details</p>
                <pre className="text-xs whitespace-pre-wrap break-all bg-background border border-border rounded p-2 max-h-48 overflow-auto">{JSON.stringify(row.metadata, null, 2)}</pre>
              </div>
            )}
            <p className="text-[11px] text-muted-foreground mt-2">{row.ip ? `IP ${row.ip}` : ""}{row.requestId ? ` • request ${row.requestId}` : ""}</p>
          </td>
        </tr>
      )}
    </>
  );
}
