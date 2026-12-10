"use client";

import { useState } from "react";
import useSWR from "swr";
import { toast } from "sonner";
import { CalendarOff, ChevronLeft, ChevronRight, Eye, EyeOff, Loader2, Plus, Trash2, X } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { api, apiErrorMessage } from "@/lib/api";
import { formatDateString } from "@/lib/clinicTime";
import { Button } from "@/components/ui/Button";

interface Block {
  dayOfWeek: number;
  start: string;
  end: string;
}

interface Closure {
  id: string;
  startDate: string;
  endDate: string;
  reason: string | null;
}

interface BranchSettings {
  id: string;
  name: string;
  address: string | null;
  onlineBooking: boolean;
  slotMinutes: number;
  /** Patients one slot can hold. */
  capacity: number;
  hours: Block[];
  closures: Closure[];
  nextOpenDates: string[] | null;
}

interface Settings {
  slug: string;
  timezone: string;
  today: string;
  slotChoices: number[];
  maxCapacity: number;
  branches: BranchSettings[];
}

interface BoardSlot {
  start: string;
  end: string;
  requests: number;
  appointments: number;
  free: number;
  past: boolean;
}

interface DayBoard {
  date: string;
  slotMinutes: number;
  capacity: number;
  closed: boolean;
  slots: BoardSlot[];
}

const SETTINGS_KEY = "/online-booking";
/** Monday first, as clinics in India plan the week. 0 = Sunday. */
const WEEK = [
  [1, "Monday"],
  [2, "Tuesday"],
  [3, "Wednesday"],
  [4, "Thursday"],
  [5, "Friday"],
  [6, "Saturday"],
  [0, "Sunday"],
] as const;

const toMinutes = (t: string) => {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
};
const slotLabel = (m: number) => (m < 60 ? `${m} min` : m % 60 === 0 ? `${m / 60} hour${m > 60 ? "s" : ""}` : `${Math.floor(m / 60)} h ${m % 60} min`);
/** Calendar arithmetic on "YYYY-MM-DD" (no time zone involved). */
const shiftDay = (d: string, n: number) => {
  const t = new Date(`${d}T00:00:00Z`);
  t.setUTCDate(t.getUTCDate() + n);
  return t.toISOString().slice(0, 10);
};
/** "16:00", "16:15" → "4:00–4:15 pm", as patients see it on the booking page. */
function periodLabel(start: string, end: string) {
  const parts = (t: string) => t.split(":").map(Number);
  const [h, m] = parts(start);
  const [eh, em] = parts(end);
  const half = (x: number) => (x < 12 || x === 24 ? "am" : "pm");
  const clock = (hh: number, mm: number) => `${((hh + 11) % 12) + 1}:${String(mm).padStart(2, "0")}`;
  return half(h) === half(eh) ? `${clock(h, m)}–${clock(eh, em)} ${half(h)}` : `${clock(h, m)} ${half(h)}–${clock(eh, em)} ${half(eh)}`;
}
const shortDay = (d: string) => formatDateString(d, { weekday: "short", day: "numeric", month: "short" });
const range = (c: { startDate: string; endDate: string }) => (c.startDate === c.endDate ? shortDay(c.startDate) : `${shortDay(c.startDate)} – ${shortDay(c.endDate)}`);

/** Same rules as the server, so mistakes show before saving. */
function hoursProblem(blocks: Block[], slotMinutes: number): string | null {
  for (const b of blocks) {
    if (!b.start || !b.end) return "Fill in both times of every block.";
    if (toMinutes(b.start) >= toMinutes(b.end)) return "Each block must end after it starts.";
    if (toMinutes(b.end) - toMinutes(b.start) < slotMinutes) return `Each block must be at least one ${slotMinutes}-minute slot long.`;
  }
  for (const [day, name] of WEEK) {
    const same = blocks.filter((b) => b.dayOfWeek === day).sort((a, b) => toMinutes(a.start) - toMinutes(b.start));
    for (let i = 1; i < same.length; i++) {
      if (toMinutes(same[i].start) < toMinutes(same[i - 1].end)) return `Two blocks on ${name} overlap.`;
    }
  }
  return null;
}

export function BookingSettings() {
  const { can } = useAuth();
  const canEdit = can("facility:manage");
  const { data, error, mutate } = useSWR<Settings>(SETTINGS_KEY, (u: string) => api.get(u).then((r) => r.data));

  if (error) return <div className="p-8 text-center text-sm text-muted-foreground">Booking settings could not be loaded.</div>;
  if (!data) {
    return (
      <div className="p-10 flex justify-center">
        <Loader2 className="animate-spin text-muted-foreground" />
      </div>
    );
  }

  const visible = data.branches.filter((b) => b.onlineBooking).length;

  return (
    <div className="space-y-6">
      <div className="bg-primary/5 border border-primary/20 rounded-2xl p-5 text-sm space-y-1">
        <p className="font-semibold">How the public booking page works</p>
        <p className="text-muted-foreground">
          Only branches switched on below appear on the page. If a branch has online hours, patients pick one of its free slots; with no hours set,
          they suggest any day and time. Closed days are never offered. Every request still waits here until your team confirms it.
        </p>
        <p className="text-muted-foreground">
          A chosen slot is held for that patient: it disappears from the page until you dismiss the request or cancel the appointment. Appointments your
          team books at the branch hold their time too. &ldquo;Patients per slot&rdquo; sets how many people can take the same time, for example 2 when
          two doctors see patients at once.
        </p>
        {!canEdit && <p className="text-muted-foreground">Only a clinic admin can change these settings.</p>}
      </div>

      {visible === 0 && data.branches.length > 0 && (
        <div className="border border-amber-500/40 bg-amber-500/10 rounded-2xl p-4 text-sm">
          Every branch is hidden, so the public page tells patients that online requests are closed.
        </div>
      )}

      {data.branches.map((b) => (
        <BranchCard
          // Remount with fresh values after every save.
          key={`${b.id}:${b.slotMinutes}:${b.capacity}:${JSON.stringify(b.hours)}`}
          branch={b}
          today={data.today}
          slotChoices={data.slotChoices}
          maxCapacity={data.maxCapacity}
          canEdit={canEdit}
          lastVisible={b.onlineBooking && visible === 1}
          onSaved={() => mutate()}
        />
      ))}
    </div>
  );
}

function BranchCard({
  branch,
  today,
  slotChoices,
  maxCapacity,
  canEdit,
  lastVisible,
  onSaved,
}: {
  branch: BranchSettings;
  today: string;
  slotChoices: number[];
  maxCapacity: number;
  canEdit: boolean;
  lastVisible: boolean;
  onSaved: () => Promise<unknown>;
}) {
  const [blocks, setBlocks] = useState<Block[]>(branch.hours);
  const [slotMinutes, setSlotMinutes] = useState(branch.slotMinutes);
  const [capacity, setCapacity] = useState(branch.capacity);
  const [saving, setSaving] = useState(false);
  const [toggling, setToggling] = useState(false);

  const dirty = slotMinutes !== branch.slotMinutes || capacity !== branch.capacity || JSON.stringify(sortBlocks(blocks)) !== JSON.stringify(sortBlocks(branch.hours));
  const problem = hoursProblem(blocks, slotMinutes);

  const setVisible = async (on: boolean) => {
    if (!on && lastVisible && !window.confirm(`${branch.name} is the only branch on the booking page. Hiding it closes online requests. Continue?`)) return;
    setToggling(true);
    try {
      await api.put(`/online-booking/branches/${branch.id}`, { onlineBooking: on });
      toast.success(on ? `${branch.name} is on the booking page` : `${branch.name} is hidden from the booking page`);
      await onSaved();
    } catch (err) {
      toast.error(apiErrorMessage(err, "Could not change the branch"));
    } finally {
      setToggling(false);
    }
  };

  const save = async () => {
    if (problem) return toast.error(problem);
    setSaving(true);
    try {
      await api.put(`/online-booking/branches/${branch.id}`, { slotMinutes, capacity, hours: sortBlocks(blocks) });
      toast.success(`Online hours saved for ${branch.name}`);
      await onSaved();
    } catch (err) {
      toast.error(apiErrorMessage(err, "Could not save the hours"));
    } finally {
      setSaving(false);
    }
  };

  const update = (i: number, patch: Partial<Block>) => setBlocks((list) => list.map((b, j) => (j === i ? { ...b, ...patch } : b)));
  const addBlock = (dayOfWeek: number) =>
    setBlocks((list) => {
      const last = list.filter((b) => b.dayOfWeek === dayOfWeek).at(-1);
      return [...list, last ? { dayOfWeek, start: last.end, end: last.end < "18:00" ? "18:00" : "20:00" } : { dayOfWeek, start: "09:00", end: "13:00" }];
    });
  const copyMonday = () =>
    setBlocks((list) => {
      const monday = list.filter((b) => b.dayOfWeek === 1);
      return [...list.filter((b) => b.dayOfWeek === 1 || b.dayOfWeek === 0), ...[2, 3, 4, 5, 6].flatMap((d) => monday.map((b) => ({ ...b, dayOfWeek: d })))];
    });

  return (
    <section aria-labelledby={`branch-${branch.id}`} className="bg-card border border-border rounded-2xl overflow-hidden">
      <div className="p-5 sm:p-6 border-b border-border flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 id={`branch-${branch.id}`} className="text-xl font-bold">
            {branch.name}
          </h2>
          {branch.address && <p className="text-sm text-muted-foreground">{branch.address}</p>}
        </div>
        <label className={`flex items-center gap-3 ${canEdit ? "cursor-pointer" : ""}`}>
          <span className="text-sm font-semibold flex items-center gap-1.5">
            {branch.onlineBooking ? <Eye size={16} className="text-emerald-500" /> : <EyeOff size={16} className="text-muted-foreground" />}
            {branch.onlineBooking ? "Shown on booking page" : "Hidden from booking page"}
          </span>
          <input
            type="checkbox"
            role="switch"
            aria-checked={branch.onlineBooking}
            checked={branch.onlineBooking}
            disabled={!canEdit || toggling}
            onChange={(e) => setVisible(e.target.checked)}
            className="peer sr-only"
          />
          <span
            aria-hidden="true"
            className={`relative h-6 w-11 rounded-full transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-primary peer-focus-visible:ring-offset-2 ${
              branch.onlineBooking ? "bg-emerald-500" : "bg-muted-foreground/30"
            } ${!canEdit ? "opacity-50" : ""}`}
          >
            <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${branch.onlineBooking ? "left-[22px]" : "left-0.5"}`} />
          </span>
        </label>
      </div>

      <div className={`grid lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] ${branch.onlineBooking ? "" : "opacity-60"}`}>
        <div className="p-5 sm:p-6 space-y-4 lg:border-r border-border">
          <h3 className="font-bold">Online booking hours</h3>
          <div className="grid grid-cols-2 gap-3 max-w-md">
            <label className="text-sm space-y-1">
              <span className="block font-semibold">Slot length</span>
              <select
                id={`slot-${branch.id}`}
                value={slotMinutes}
                disabled={!canEdit}
                onChange={(e) => setSlotMinutes(Number(e.target.value))}
                className="w-full px-2 py-1.5 bg-background border border-border rounded-lg text-sm"
              >
                {slotChoices.map((m) => (
                  <option key={m} value={m}>
                    {slotLabel(m)}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-sm space-y-1">
              <span className="block font-semibold">Patients per slot</span>
              <select
                value={capacity}
                disabled={!canEdit}
                onChange={(e) => setCapacity(Number(e.target.value))}
                className="w-full px-2 py-1.5 bg-background border border-border rounded-lg text-sm"
              >
                {Array.from({ length: maxCapacity }, (_, i) => i + 1).map((n) => (
                  <option key={n} value={n}>
                    {n === 1 ? "1 patient" : `${n} patients`}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <ul className="divide-y divide-border border-y border-border">
            {WEEK.map(([day, name]) => {
              const own = blocks.map((b, i) => ({ b, i })).filter(({ b }) => b.dayOfWeek === day);
              return (
                <li key={day} className="py-2.5 flex flex-col sm:flex-row sm:items-start gap-2">
                  <span className="w-28 shrink-0 text-sm font-semibold pt-1.5">{name}</span>
                  <div className="flex-1 space-y-2">
                    {own.length === 0 && <span className="inline-block text-sm text-muted-foreground pt-1.5">Not available</span>}
                    {own.map(({ b, i }) => (
                      <div key={i} className="flex items-center gap-2">
                        <input
                          type="time"
                          step={300}
                          value={b.start}
                          disabled={!canEdit}
                          aria-label={`${name} from`}
                          onChange={(e) => update(i, { start: e.target.value })}
                          className="px-2 py-1.5 bg-background border border-border rounded-lg text-sm"
                        />
                        <span className="text-muted-foreground text-sm">to</span>
                        <input
                          type="time"
                          step={300}
                          value={b.end}
                          disabled={!canEdit}
                          aria-label={`${name} until`}
                          onChange={(e) => update(i, { end: e.target.value })}
                          className="px-2 py-1.5 bg-background border border-border rounded-lg text-sm"
                        />
                        {canEdit && (
                          <button
                            type="button"
                            aria-label={`Remove ${name} ${b.start} to ${b.end}`}
                            onClick={() => setBlocks((list) => list.filter((_, j) => j !== i))}
                            className="p-1.5 rounded-md text-muted-foreground hover:text-red-500 hover:bg-muted cursor-pointer"
                          >
                            <X size={16} />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                  {canEdit && (
                    <button type="button" onClick={() => addBlock(day)} className="text-sm font-semibold text-primary hover:underline cursor-pointer self-start pt-1.5">
                      + Add time
                    </button>
                  )}
                </li>
              );
            })}
          </ul>

          {problem && blocks.length > 0 && <p className="text-sm text-red-500">{problem}</p>}

          {canEdit && (
            <div className="flex flex-wrap items-center gap-2">
              <Button size="sm" onClick={save} isLoading={saving} disabled={!dirty || !!problem}>
                Save hours
              </Button>
              {dirty && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setBlocks(branch.hours);
                    setSlotMinutes(branch.slotMinutes);
                    setCapacity(branch.capacity);
                  }}
                >
                  Undo changes
                </Button>
              )}
              <Button size="sm" variant="outline" onClick={copyMonday} disabled={!blocks.some((b) => b.dayOfWeek === 1)}>
                Copy Monday to Tue–Sat
              </Button>
              {blocks.length > 0 && (
                <Button size="sm" variant="outline" onClick={() => setBlocks([])}>
                  Clear all
                </Button>
              )}
            </div>
          )}

          <p className="text-xs text-muted-foreground">
            {branch.hours.length === 0
              ? "No hours set: patients can suggest any day and time (closed days excepted)."
              : branch.nextOpenDates && branch.nextOpenDates.length
                ? `Patients now see: ${branch.nextOpenDates.slice(0, 5).map(shortDay).join(", ")}${branch.nextOpenDates.length > 5 ? " …" : ""}`
                : "No free slots in the coming days. Check the hours and closed days."}
          </p>
        </div>

        <Closures branch={branch} today={today} canEdit={canEdit} onChanged={onSaved} />
      </div>

      {branch.hours.length > 0 && <SlotDay branch={branch} today={today} />}
    </section>
  );
}

/** One day of the branch, slot by slot: what patients can still pick and what is already held. */
function SlotDay({ branch, today }: { branch: BranchSettings; today: string }) {
  const [picked, setPicked] = useState<string | null>(null);
  const date = picked ?? branch.nextOpenDates?.[0] ?? today;
  const { data, error, isLoading } = useSWR<DayBoard>(`/online-booking/branches/${branch.id}/day?date=${date}`, (u: string) => api.get(u).then((r) => r.data), {
    refreshInterval: 60_000,
    keepPreviousData: true,
  });
  const open = data?.slots.filter((s) => s.free > 0).length ?? 0;

  return (
    <div className="p-5 sm:p-6 border-t border-border space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h3 className="font-bold">Slots on {formatDateString(date, { weekday: "long", day: "numeric", month: "long" })}</h3>
          <p className="text-sm text-muted-foreground">
            {data && !data.closed && data.slots.length > 0
              ? `${open} of ${data.slots.length} slots still open to patients${data.capacity > 1 ? ` (up to ${data.capacity} patients each)` : ""}.`
              : "What patients can pick on this day and what is already taken."}
          </p>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            aria-label="Previous day"
            disabled={date <= today}
            onClick={() => setPicked(shiftDay(date, -1))}
            className="p-2 rounded-lg border border-border hover:bg-muted disabled:opacity-40 cursor-pointer disabled:cursor-default"
          >
            <ChevronLeft size={16} />
          </button>
          <input
            type="date"
            aria-label="Day to show"
            min={today}
            value={date}
            onChange={(e) => e.target.value && setPicked(e.target.value)}
            className="px-2 py-1.5 bg-background border border-border rounded-lg text-sm"
          />
          <button type="button" aria-label="Next day" onClick={() => setPicked(shiftDay(date, 1))} className="p-2 rounded-lg border border-border hover:bg-muted cursor-pointer">
            <ChevronRight size={16} />
          </button>
        </div>
      </div>

      {error ? (
        <p className="text-sm text-muted-foreground">The slots could not be loaded.</p>
      ) : !data && isLoading ? (
        <Loader2 size={18} className="animate-spin text-muted-foreground" />
      ) : data?.closed ? (
        <p className="text-sm text-muted-foreground">Closed for online requests on this day.</p>
      ) : data && data.slots.length === 0 ? (
        <p className="text-sm text-muted-foreground">No online hours on this weekday.</p>
      ) : data ? (
        <>
          <ul className={`grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-6 gap-2 ${isLoading ? "opacity-60" : ""}`}>
            {data.slots.map((s) => {
              const held = s.requests + s.appointments;
              const state = s.past ? "past" : s.free === 0 ? "full" : held > 0 ? "part" : "free";
              const detail = [s.requests ? `${s.requests} online request${s.requests > 1 ? "s" : ""}` : "", s.appointments ? `${s.appointments} appointment${s.appointments > 1 ? "s" : ""}` : ""]
                .filter(Boolean)
                .join(", ");
              return (
                <li
                  key={s.start}
                  className={`rounded-lg border px-2.5 py-2 text-sm ${
                    state === "free"
                      ? "border-emerald-500/40 bg-emerald-500/5"
                      : state === "part"
                        ? "border-emerald-500/40 bg-amber-500/5"
                        : state === "full"
                          ? "border-amber-500/50 bg-amber-500/10"
                          : "border-border bg-muted/40 text-muted-foreground"
                  }`}
                >
                  <p className="font-semibold tabular-nums">{periodLabel(s.start, s.end)}</p>
                  <p className="text-xs">
                    {state === "past"
                      ? "Started"
                      : state === "free"
                        ? "Free"
                        : state === "part"
                          ? `${s.free} of ${data.capacity} free`
                          : "Taken"}
                  </p>
                  {detail && <p className="text-[11px] text-muted-foreground">{detail}</p>}
                </li>
              );
            })}
          </ul>
          <p className="text-xs text-muted-foreground">Taken slots are hidden on the public page. Dismissing a request or cancelling an appointment frees its slot again.</p>
        </>
      ) : null}
    </div>
  );
}

function Closures({ branch, today, canEdit, onChanged }: { branch: BranchSettings; today: string; canEdit: boolean; onChanged: () => Promise<unknown> }) {
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [reason, setReason] = useState("");
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState<string | null>(null);

  const add = async (e: React.SyntheticEvent) => {
    e.preventDefault();
    const end = to || from;
    if (!from) return;
    if (end < from) return toast.error("The last day is before the first day.");
    setAdding(true);
    try {
      await api.post(`/online-booking/branches/${branch.id}/closures`, { startDate: from, endDate: end, ...(reason.trim() ? { reason: reason.trim() } : {}) });
      toast.success(`${branch.name} closed for online requests: ${range({ startDate: from, endDate: end })}`);
      setFrom("");
      setTo("");
      setReason("");
      await onChanged();
    } catch (err) {
      toast.error(apiErrorMessage(err, "Could not add the closed days"));
    } finally {
      setAdding(false);
    }
  };

  const remove = async (c: Closure) => {
    setRemoving(c.id);
    try {
      await api.delete(`/online-booking/closures/${c.id}`);
      toast.success(`Reopened ${range(c)}`);
      await onChanged();
    } catch (err) {
      toast.error(apiErrorMessage(err, "Could not remove the closed days"));
    } finally {
      setRemoving(null);
    }
  };

  return (
    <div className="p-5 sm:p-6 space-y-4 border-t lg:border-t-0 border-border">
      <div>
        <h3 className="font-bold flex items-center gap-2">
          <CalendarOff size={16} /> Closed days
        </h3>
        <p className="text-sm text-muted-foreground">Holidays, retreats or leave. Patients cannot ask for these days. The reason stays private.</p>
      </div>

      {branch.closures.length === 0 ? (
        <p className="text-sm text-muted-foreground">No closed days coming up.</p>
      ) : (
        <ul className="space-y-2">
          {branch.closures.map((c) => (
            <li key={c.id} className="flex items-center justify-between gap-3 bg-muted/40 rounded-lg px-3 py-2">
              <div className="min-w-0">
                <p className="text-sm font-semibold">{range(c)}</p>
                {c.reason && <p className="text-xs text-muted-foreground truncate">{c.reason}</p>}
              </div>
              {canEdit && (
                <button
                  type="button"
                  aria-label={`Reopen ${range(c)}`}
                  disabled={removing === c.id}
                  onClick={() => remove(c)}
                  className="p-1.5 rounded-md text-muted-foreground hover:text-red-500 hover:bg-muted cursor-pointer disabled:opacity-50"
                >
                  {removing === c.id ? <Loader2 size={16} className="animate-spin" /> : <Trash2 size={16} />}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

      {canEdit && (
        <form onSubmit={add} className="space-y-2 pt-2 border-t border-border">
          <div className="grid grid-cols-2 gap-2">
            <label className="text-xs font-semibold space-y-1">
              <span className="block">First day</span>
              <input type="date" required min={today} value={from} onChange={(e) => setFrom(e.target.value)} className="w-full px-2 py-1.5 bg-background border border-border rounded-lg text-sm" />
            </label>
            <label className="text-xs font-semibold space-y-1">
              <span className="block">Last day (optional)</span>
              <input type="date" min={from || today} value={to} onChange={(e) => setTo(e.target.value)} className="w-full px-2 py-1.5 bg-background border border-border rounded-lg text-sm" />
            </label>
          </div>
          <input
            maxLength={200}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Reason (optional, private)"
            className="w-full px-2 py-1.5 bg-background border border-border rounded-lg text-sm"
          />
          <Button type="submit" size="sm" variant="outline" isLoading={adding} disabled={!from}>
            <Plus size={14} className="mr-1" /> Add closed days
          </Button>
        </form>
      )}
    </div>
  );
}

function sortBlocks(list: Block[]): Block[] {
  return [...list].sort((a, b) => a.dayOfWeek - b.dayOfWeek || toMinutes(a.start) - toMinutes(b.start));
}
