"use client";

import { useMemo, useState } from "react";
import { Plus, Trash2, Loader2 } from "lucide-react";
import { useSchedule } from "@/hooks/useStaff";
import { useFacilities } from "@/hooks/useFacilities";
import { useAuth } from "@/contexts/AuthContext";
import { formatClinicDate, clinicNow } from "@/lib/clinicTime";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import type { ScheduleBlock } from "@/types";

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const toMin = (t: string) => {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
};

/** Weekly working hours per branch + upcoming leave for one clinician. */
export function ScheduleModal({ userId, name, open, onClose }: { userId: string; name: string; open: boolean; onClose: () => void }) {
  const { organization } = useAuth();
  const tz = organization?.timezone ?? "Asia/Kolkata";
  const { facilities } = useFacilities();
  const { schedule, isLoading, saveSchedule, addLeave, deleteLeave } = useSchedule(open ? userId : null);

  const [pickedFacility, setFacilityId] = useState<string>("");
  const facilityId = pickedFacility || facilities[0]?.id || "";
  const [leaveStart, setLeaveStart] = useState("");
  const [leaveEnd, setLeaveEnd] = useState("");
  const [leaveReason, setLeaveReason] = useState("");

  // The saved blocks of the chosen branch. The editor below is keyed by them, so it
  // starts from the saved state whenever the branch changes or a save comes back.
  const savedBlocks = useMemo<ScheduleBlock[]>(
    () => (schedule && facilityId ? schedule.schedules.filter((s) => s.facilityId === facilityId).map(({ dayOfWeek, start, end }) => ({ dayOfWeek, start, end })) : []),
    [schedule, facilityId],
  );

  const submitLeave = async () => {
    if (!leaveStart || !leaveEnd) return;
    const ok = await addLeave({ startDate: leaveStart, endDate: leaveEnd, ...(leaveReason.trim() ? { reason: leaveReason.trim() } : {}) });
    if (ok) {
      setLeaveStart("");
      setLeaveEnd("");
      setLeaveReason("");
    }
  };

  return (
    <Modal open={open} title={`Working hours & leave — ${name}`} onClose={onClose} width="lg">
      {isLoading || !schedule ? (
        <div className="flex justify-center p-8"><Loader2 className="animate-spin text-primary" /></div>
      ) : (
        <div className="space-y-8">
          <section className="space-y-4">
            <div className="flex items-center gap-3 flex-wrap">
              <label className="text-sm font-semibold">Branch</label>
              <select value={facilityId} onChange={(e) => setFacilityId(e.target.value)} className="premium-input h-9 py-1">
                {facilities.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
              </select>
              <span className="text-xs text-muted-foreground">Times are clinic time ({tz}). A day with no block is a day off at this branch.</span>
            </div>
            <WeeklyEditor
              key={`${facilityId}:${JSON.stringify(savedBlocks)}`}
              initial={savedBlocks}
              disabled={!facilityId}
              onSave={(blocks) => saveSchedule(facilityId, blocks)}
            />
          </section>
          <section className="space-y-3 border-t border-border pt-6">
            <h3 className="font-bold">Leave</h3>
            {schedule.leaves.length === 0 ? (
              <p className="text-sm text-muted-foreground">No upcoming leave.</p>
            ) : (
              <ul className="space-y-2">
                {schedule.leaves.map((l) => (
                  <li key={l.id} className="flex items-center justify-between text-sm p-2 border border-border rounded-lg">
                    <span>
                      {formatClinicDate(l.startAt, tz)} – {formatClinicDate(new Date(new Date(l.endAt).getTime() - 1), tz)}
                      {l.reason && <span className="text-muted-foreground"> • {l.reason}</span>}
                    </span>
                    <button type="button" aria-label="Remove leave" onClick={() => deleteLeave(l.id)} className="text-red-500 p-1"><Trash2 size={14} /></button>
                  </li>
                ))}
              </ul>
            )}
            <div className="flex items-end gap-3 flex-wrap">
              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1">From</label>
                <input type="date" min={clinicNow(tz).date} value={leaveStart} onChange={(e) => setLeaveStart(e.target.value)} className="premium-input h-9 py-1" />
              </div>
              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1">To (inclusive)</label>
                <input type="date" min={leaveStart || clinicNow(tz).date} value={leaveEnd} onChange={(e) => setLeaveEnd(e.target.value)} className="premium-input h-9 py-1" />
              </div>
              <div className="flex-1 min-w-[160px]">
                <label className="block text-xs font-medium text-muted-foreground mb-1">Reason (optional)</label>
                <input type="text" maxLength={300} value={leaveReason} onChange={(e) => setLeaveReason(e.target.value)} className="premium-input h-9 py-1 w-full" />
              </div>
              <Button onClick={submitLeave} disabled={!leaveStart || !leaveEnd || leaveEnd < leaveStart}>Add leave</Button>
            </div>
            <p className="text-xs text-muted-foreground">Appointments already booked in a leave period are reported so they can be moved to another doctor.</p>
          </section>
        </div>
      )}
    </Modal>
  );
}

function WeeklyEditor({ initial, disabled, onSave }: { initial: ScheduleBlock[]; disabled: boolean; onSave: (blocks: ScheduleBlock[]) => Promise<boolean> }) {
  const [blocks, setBlocks] = useState<ScheduleBlock[]>(initial);
  const [saving, setSaving] = useState(false);

  const problem = useMemo(() => {
    for (const b of blocks) {
      if (!/^\d{2}:\d{2}$/.test(b.start) || !/^\d{2}:\d{2}$/.test(b.end)) return `${DAYS[b.dayOfWeek]}: enter both times.`;
      if (toMin(b.end) <= toMin(b.start)) return `${DAYS[b.dayOfWeek]}: end time must be after start time.`;
    }
    for (let d = 0; d < 7; d++) {
      const day = blocks.filter((b) => b.dayOfWeek === d).sort((a, b) => toMin(a.start) - toMin(b.start));
      for (let i = 1; i < day.length; i++) if (toMin(day[i].start) < toMin(day[i - 1].end)) return `${DAYS[d]}: time blocks overlap.`;
    }
    return null;
  }, [blocks]);

  const save = async () => {
    if (problem || disabled) return;
    setSaving(true);
    await onSave(blocks);
    setSaving(false);
  };

  return (
    <>
      <div className="divide-y divide-border border border-border rounded-xl">
        {DAYS.map((day, d) => {
          const dayBlocks = blocks.map((b, i) => ({ b, i })).filter(({ b }) => b.dayOfWeek === d);
          return (
            <div key={day} className="p-3 flex items-start gap-4">
              <span className="w-24 text-sm font-semibold pt-1.5">{day}</span>
              <div className="flex-1 space-y-2">
                {dayBlocks.length === 0 && <span className="text-xs text-muted-foreground">Off</span>}
                {dayBlocks.map(({ b, i }) => (
                  <div key={i} className="flex items-center gap-2">
                    <input type="time" value={b.start} onChange={(e) => setBlocks((prev) => prev.map((x, j) => (j === i ? { ...x, start: e.target.value } : x)))} className="premium-input h-8 py-0 w-32" />
                    <span className="text-xs">to</span>
                    <input type="time" value={b.end} onChange={(e) => setBlocks((prev) => prev.map((x, j) => (j === i ? { ...x, end: e.target.value } : x)))} className="premium-input h-8 py-0 w-32" />
                    <button type="button" aria-label="Remove block" onClick={() => setBlocks((prev) => prev.filter((_, j) => j !== i))} className="text-red-500 p-1"><Trash2 size={14} /></button>
                  </div>
                ))}
              </div>
              <button type="button" onClick={() => setBlocks((prev) => [...prev, { dayOfWeek: d, start: "09:00", end: "13:00" }])} className="text-xs text-primary font-semibold flex items-center gap-1 pt-1.5">
                <Plus size={12} /> Add
              </button>
            </div>
          );
        })}
      </div>
      {problem && <p className="text-sm text-red-500">{problem}</p>}
      <div className="flex justify-end">
        <Button onClick={save} isLoading={saving} disabled={Boolean(problem) || disabled}>Save working hours</Button>
      </div>
    </>
  );
}
