"use client";

import { useState } from "react";
import { Lock, UserX, CalendarClock, Ban } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";
import { reassignDoctor } from "@/hooks/useAppointments";
import { apiErrorBody, apiErrorMessage } from "@/lib/api";
import { formatClinicDateTime } from "@/lib/clinicTime";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import type { Visit } from "@/types";

export type VisitLockReason = "completed" | "cancelled" | "not-assigned" | null;

/** Mirrors the server rule: open visit + (assigned doctor or ADMIN). The server still decides. */
export function visitLock(visit: Visit | null, userId: string | undefined, role: string | null): VisitLockReason {
  if (!visit) return null;
  if (visit.status === "Completed") return "completed";
  if (visit.status === "Cancelled") return "cancelled";
  if (role !== "ADMIN" && visit.doctorId !== userId) return "not-assigned";
  return null;
}

export function VisitContextBar({
  visits,
  selected,
  onSelect,
  onChanged,
}: {
  visits: Visit[];
  selected: Visit | null;
  onSelect: (visitId: string) => void;
  onChanged: () => void;
}) {
  const { user, role, me, can, organization } = useAuth();
  const tz = organization?.timezone ?? "Asia/Kolkata";
  const [takeOver, setTakeOver] = useState(false);
  const [reason, setReason] = useState("");
  const [force, setForce] = useState(false);
  const [busy, setBusy] = useState(false);
  const lock = visitLock(selected, user?.id, role);

  const doTakeOver = async () => {
    if (!selected || !user) return;
    setBusy(true);
    try {
      await reassignDoctor(selected.id, { doctorId: user.id, reason: reason.trim(), ...(force ? { force: true } : {}) });
      toast.success("You are now the doctor for this visit");
      setTakeOver(false);
      setReason("");
      setForce(false);
      onChanged();
    } catch (err) {
      const code = apiErrorBody(err).code;
      if (code === "DOCTOR_SLOT_CONFLICT" || code === "OUTSIDE_SCHEDULE") setForce(true);
      toast.error(apiErrorMessage(err, "Could not take over the visit"));
    } finally {
      setBusy(false);
    }
  };

  if (visits.length === 0) {
    return (
      <div className="mb-4 p-3 rounded-lg border border-amber-500/30 bg-amber-500/5 text-sm text-amber-700 dark:text-amber-400 flex items-center gap-2">
        <CalendarClock size={16} /> This patient has no visit yet. Book an appointment first to record notes or a prescription.
      </div>
    );
  }

  return (
    <div className="mb-4 space-y-2">
      <div className="flex items-center gap-3 flex-wrap">
        <label htmlFor="visit-picker" className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Visit</label>
        <select
          id="visit-picker"
          value={selected?.id ?? ""}
          onChange={(e) => onSelect(e.target.value)}
          className="px-3 py-1.5 bg-background border border-border rounded-lg text-sm font-medium min-w-[320px]"
        >
          {!selected && <option value="">Select a visit…</option>}
          {visits.map((v) => (
            <option key={v.id} value={v.id}>
              {formatClinicDateTime(v.date, tz)} · {v.doctorId === user?.id ? "You" : v.doctor || "Unassigned"} · {v.status}
            </option>
          ))}
        </select>
      </div>

      {lock === "completed" && (
        <p className="text-sm flex items-center gap-2 p-3 rounded-lg border border-border bg-muted/40">
          <Lock size={16} /> This visit is completed and its record is locked. Reopen it from the Appointments hub (a reason is required) to make changes.
        </p>
      )}
      {lock === "cancelled" && (
        <p className="text-sm flex items-center gap-2 p-3 rounded-lg border border-border bg-muted/40">
          <Ban size={16} /> This visit was cancelled. Clinical notes cannot be added to it.
        </p>
      )}
      {lock === "not-assigned" && (
        <div className="text-sm flex items-center justify-between gap-3 p-3 rounded-lg border border-amber-500/30 bg-amber-500/5">
          <span className="flex items-center gap-2">
            <UserX size={16} className="text-amber-600" /> Assigned to {selected?.doctor || "another doctor"}. Only the assigned doctor or an admin can write to this visit.
          </span>
          {me?.isClinician && can("appointment:reassign") && (
            <Button size="sm" variant="outline" onClick={() => setTakeOver(true)}>Take over</Button>
          )}
        </div>
      )}

      <Modal
        open={takeOver}
        title="Take over this visit"
        onClose={() => setTakeOver(false)}
        footer={
          <>
            <Button variant="outline" onClick={() => setTakeOver(false)}>Cancel</Button>
            <Button variant={force ? "danger" : "primary"} isLoading={busy} disabled={reason.trim().length < 3} onClick={doTakeOver}>
              {force ? "Take over anyway" : "Take over"}
            </Button>
          </>
        }
      >
        <p className="text-sm text-muted-foreground mb-3">The visit will be assigned to you. The change and your reason are recorded in the audit log.</p>
        <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Reason (e.g. Dr. Rao is on leave today)" className="w-full px-3 py-2 bg-background border border-border rounded-lg text-sm" />
      </Modal>
    </div>
  );
}
