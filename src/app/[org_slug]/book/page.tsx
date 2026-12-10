"use client";

import { useMemo, useState } from "react";
import useSWR from "swr";
import { useParams } from "next/navigation";
import { motion } from "framer-motion";
import { Calendar as CalendarIcon, Clock, User, Phone, CheckCircle, Loader2, MapPin, CalendarX } from "lucide-react";
import { api, apiErrorCode, apiErrorMessage } from "@/lib/api";

interface BranchBooking {
  /** true = the clinic set online hours: the patient picks one of the free slots. */
  fixedHours: boolean;
  slotMinutes: number;
  openDates: string[] | null;
  closed: { startDate: string; endDate: string }[];
}

interface PublicBranch {
  id: string;
  name: string;
  address: string | null;
  phone: string | null;
  booking: BranchBooking;
}

interface PublicClinic {
  name: string;
  address: string | null;
  slug: string;
  timezone: string;
  today: string;
  lastDate: string;
  bookingOpen: boolean;
  facilities: PublicBranch[];
}

const DATES_PER_PAGE = 14;

/** "2026-12-11" → { weekday: "Thu", day: "11", month: "Dec", long: "Thursday, 11 December" } (calendar date, no time zone shift). */
function dayLabel(date: string) {
  const d = new Date(`${date}T00:00:00Z`);
  const f = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-IN", { timeZone: "UTC", ...o }).format(d);
  return { weekday: f({ weekday: "short" }), day: f({ day: "numeric" }), month: f({ month: "short" }), long: f({ weekday: "long", day: "numeric", month: "long" }) };
}

/** "16:30" → "4:30 pm" */
function timeLabel(hhmm: string) {
  const [h, m] = hhmm.split(":").map(Number);
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h < 12 ? "am" : "pm"}`;
}

/** "09:00" + 15 → "9:00–9:15 am"; "11:45" + 30 → "11:45 am–12:15 pm" */
function periodLabel(hhmm: string, minutes: number) {
  const [h, m] = hhmm.split(":").map(Number);
  const end = h * 60 + m + minutes;
  const eh = Math.floor(end / 60) % 24;
  const em = end % 60;
  const half = (x: number) => (x < 12 ? "am" : "pm");
  const clock = (hh: number, mm: number) => `${((hh + 11) % 12) + 1}:${String(mm).padStart(2, "0")}`;
  return half(h) === half(eh) ? `${clock(h, m)}–${clock(eh, em)} ${half(h)}` : `${clock(h, m)} ${half(h)}–${clock(eh, em)} ${half(eh)}`;
}

const fetchJson = <T,>(url: string) => api.get<T>(url).then((r) => r.data);

const isClosed = (b: BranchBooking | undefined, date: string) => !!b && b.closed.some((c) => c.startDate <= date && date <= c.endDate);

/**
 * Public page: a patient sends a booking REQUEST. Nothing is booked until the
 * clinic confirms it from its inbox, so the page never claims a confirmed slot.
 * When the clinic set online hours for a branch, only its open days and free
 * slots are offered (a sent request holds its slot, so taken times disappear);
 * otherwise the patient may suggest any day and time.
 */
export default function PublicBookingPage() {
  const params = useParams<{ org_slug: string }>();
  const slug = (params?.org_slug ?? "").toLowerCase();

  const [step, setStep] = useState(1);
  const [submitting, setSubmitting] = useState(false);
  const [doneMessage, setDoneMessage] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [formData, setFormData] = useState({ name: "", phone: "", date: "", time: "", facilityId: "", message: "", website: "" });
  const [datePage, setDatePage] = useState(1);

  const base = `/public/clinics/${encodeURIComponent(slug)}`;
  const {
    data: clinic,
    error: clinicError,
    mutate: reloadClinic,
  } = useSWR<PublicClinic>(slug ? base : null, fetchJson, { revalidateOnFocus: false, shouldRetryOnError: false });

  // One listed branch: it is the branch. Several: the patient's choice, if it is still listed.
  const ids = clinic?.facilities.map((f) => f.id) ?? [];
  const facilityId = ids.length === 1 ? ids[0] : ids.includes(formData.facilityId) ? formData.facilityId : "";
  const branch = clinic?.facilities.find((f) => f.id === facilityId);
  const needsBranch = !!clinic && clinic.facilities.length > 1 && clinic.facilities.some((f) => f.booking.fixedHours);
  const fixedHours = !!branch?.booking.fixedHours;
  const openDates = useMemo(() => branch?.booking.openDates ?? [], [branch]);

  // Free slots of the chosen day (fixed hours only); the key changes with branch and day.
  // Refreshed every 30 s and on return to the tab, so times other patients take disappear.
  const slotsKey = fixedHours && facilityId && formData.date ? `${base}/slots?date=${formData.date}&facilityId=${facilityId}` : null;
  const {
    data: slotData,
    error: slotsError,
    isLoading: slotsLoading,
    mutate: reloadSlots,
  } = useSWR<{ slots: string[] }>(slotsKey, fetchJson, { refreshInterval: 30_000, keepPreviousData: false });
  const daySlots = slotData?.slots ?? null;
  const slotMinutes = branch?.booking.slotMinutes ?? 30;
  const freeDateClosed = !fixedHours && !!formData.date && isClosed(branch?.booking, formData.date);
  // The picked time was taken by someone else since it was chosen: it no longer counts as chosen.
  const pickedTaken = fixedHours && !!formData.time && !!daySlots && !daySlots.includes(formData.time);
  const chosenTime = pickedTaken ? "" : formData.time;

  const phoneOk = /^\+?[0-9][0-9\s-]{6,18}[0-9]$/.test(formData.phone.trim());
  const step2Ready = (!needsBranch || !!facilityId) && (fixedHours ? !!formData.date && !!chosenTime : !freeDateClosed);

  const chooseBranch = (id: string) => {
    setFormData((f) => ({ ...f, facilityId: id, date: "", time: "" }));
    setDatePage(1);
    setSubmitError(null);
  };

  const handleSubmit = async (e: React.SyntheticEvent) => {
    e.preventDefault();
    if (step === 1) {
      if (!formData.name.trim() || !phoneOk) return;
      setStep(2);
      return;
    }
    if (!step2Ready) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      const res = await api.post(`/public/clinics/${encodeURIComponent(slug)}/booking-requests`, {
        name: formData.name.trim(),
        phone: formData.phone.trim(),
        ...(formData.date ? { preferredDate: formData.date } : {}),
        ...(chosenTime ? { preferredTime: chosenTime } : {}),
        ...(facilityId ? { facilityId } : {}),
        ...(formData.message.trim() ? { message: formData.message.trim() } : {}),
        // Honeypot: hidden from people, filled in by bots.
        ...(formData.website ? { website: formData.website } : {}),
      });
      setDoneMessage(res.data?.message ?? "Request received. The clinic will contact you to confirm a time.");
    } catch (err) {
      setSubmitError(apiErrorMessage(err, "Your request could not be sent. Please try again or call the clinic."));
      const code = apiErrorCode(err);
      // Someone else took the time, or the clinic changed its hours while the page was open: show what is free now.
      const sameDay = code === "SLOT_TAKEN" || code === "SLOT_UNAVAILABLE";
      if (sameDay || code === "DAY_CLOSED" || code === "UNKNOWN_BRANCH" || code === "BOOKING_CLOSED") {
        setFormData((f) => ({ ...f, time: "", ...(sameDay ? {} : { date: "" }) }));
        await reloadClinic();
        if (sameDay) void reloadSlots();
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (clinicError) {
    const notFound = (clinicError as { response?: { status?: number } })?.response?.status === 404;
    return (
      <div className="min-h-screen flex items-center justify-center p-4 text-center text-muted-foreground">
        {notFound ? "This booking link is not valid." : "The booking page could not be loaded. Please try again."}
      </div>
    );
  }

  if (!clinic) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="animate-spin text-primary" />
      </div>
    );
  }

  if (doneMessage) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-4 text-foreground">
        <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="premium-card p-8 rounded-2xl text-center max-w-md w-full">
          <div className="w-16 h-16 bg-emerald-500/10 text-emerald-500 rounded-full flex items-center justify-center mx-auto mb-6">
            <CheckCircle size={32} />
          </div>
          <h2 className="text-2xl font-bold mb-2 tracking-tight">Request sent</h2>
          <p className="text-muted-foreground mb-2 text-sm">{doneMessage}</p>
          {formData.date && (
            <p className="text-sm mb-2">
              {branch ? `${branch.name} · ` : ""}
              {dayLabel(formData.date).long}
              {formData.time ? ` at ${fixedHours ? periodLabel(formData.time, slotMinutes) : timeLabel(formData.time)}` : ""}
            </p>
          )}
          <p className="text-muted-foreground mb-6 text-xs">Your appointment is not confirmed until {clinic.name} contacts you.</p>
        </motion.div>
      </div>
    );
  }

  const input = "w-full pl-10 pr-4 py-2.5 bg-background border border-border rounded-lg focus:outline-none focus:border-primary text-sm";
  const chip = (on: boolean) =>
    `rounded-lg border text-sm transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
      on ? "bg-primary text-primary-foreground border-primary" : "bg-background border-border hover:border-primary/60"
    }`;
  const single = clinic.facilities.length === 1 ? clinic.facilities[0] : null;
  const shownDates = openDates.slice(0, datePage * DATES_PER_PAGE);

  return (
    <div className="min-h-screen bg-background flex flex-col items-center justify-center p-4 relative overflow-hidden text-foreground">
      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="premium-card w-full max-w-md p-8 sm:p-10 z-10">
        <div className="text-center mb-8">
          <div className="w-16 h-16 bg-muted rounded-2xl flex items-center justify-center mx-auto mb-4 font-bold text-2xl border border-border">
            {clinic.name.substring(0, 1).toUpperCase()}
          </div>
          <h2 className="text-2xl font-bold mb-1 tracking-tight">{clinic.name}</h2>
          {single ? (
            <p className="text-muted-foreground text-xs flex items-center justify-center gap-1">
              <MapPin size={12} /> {single.name}
              {single.address ? `, ${single.address}` : ""}
            </p>
          ) : (
            clinic.address && (
              <p className="text-muted-foreground text-xs flex items-center justify-center gap-1">
                <MapPin size={12} /> {clinic.address}
              </p>
            )
          )}
          <p className="text-muted-foreground text-sm mt-2">Request a consultation</p>
        </div>

        {!clinic.bookingOpen ? (
          <div className="text-center py-6 space-y-3">
            <CalendarX size={28} className="mx-auto text-muted-foreground" />
            <p className="text-sm font-semibold">Online requests are closed right now.</p>
            <p className="text-sm text-muted-foreground">Please call {clinic.name} to arrange a visit.</p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-6">
            {/* Honeypot field: invisible to people and screen readers. */}
            <input
              type="text"
              name="website"
              tabIndex={-1}
              autoComplete="off"
              aria-hidden="true"
              value={formData.website}
              onChange={(e) => setFormData({ ...formData, website: e.target.value })}
              style={{ position: "absolute", left: "-10000px", width: 1, height: 1, opacity: 0 }}
            />

            {step === 1 ? (
              <div className="space-y-4">
                <div className="space-y-1.5">
                  <label className="text-sm font-semibold" htmlFor="name">Full Name</label>
                  <div className="relative">
                    <User size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                    <input id="name" type="text" required maxLength={120} value={formData.name} onChange={(e) => setFormData({ ...formData, name: e.target.value })} className={input} autoComplete="name" />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <label className="text-sm font-semibold" htmlFor="phone">Phone Number</label>
                  <div className="relative">
                    <Phone size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                    <input id="phone" type="tel" required maxLength={22} value={formData.phone} onChange={(e) => setFormData({ ...formData, phone: e.target.value })} className={input} placeholder="+91 98765 43210" autoComplete="tel" />
                  </div>
                  {formData.phone && !phoneOk && <p className="text-xs text-red-500">Enter a valid phone number.</p>}
                </div>
              </div>
            ) : (
              <div className="space-y-5">
                {clinic.facilities.length > 1 && (
                  <div className="space-y-1.5">
                    <label className="text-sm font-semibold" htmlFor="branch">Branch</label>
                    <select id="branch" value={facilityId} onChange={(e) => chooseBranch(e.target.value)} required={needsBranch} className="w-full px-3 py-2.5 bg-background border border-border rounded-lg text-sm">
                      <option value="">{needsBranch ? "Choose a branch" : "No preference"}</option>
                      {clinic.facilities.map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.name}
                          {f.address ? ` — ${f.address}` : ""}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {fixedHours ? (
                  <>
                    <fieldset className="space-y-2">
                      <legend className="text-sm font-semibold mb-1.5">Day</legend>
                      {openDates.length === 0 ? (
                        <p className="text-sm text-muted-foreground">No days are open for online requests at the moment. Please call the clinic.</p>
                      ) : (
                        <>
                          <div className="grid grid-cols-4 gap-2">
                            {shownDates.map((d) => {
                              const l = dayLabel(d);
                              const on = formData.date === d;
                              return (
                                <button
                                  key={d}
                                  type="button"
                                  aria-pressed={on}
                                  aria-label={l.long}
                                  onClick={() => setFormData((f) => ({ ...f, date: d, time: "" }))}
                                  className={`${chip(on)} py-2 flex flex-col items-center leading-tight`}
                                >
                                  <span className={`text-[11px] uppercase ${on ? "" : "text-muted-foreground"}`}>{d === clinic.today ? "Today" : l.weekday}</span>
                                  <span className="text-base font-semibold">{l.day}</span>
                                  <span className={`text-[11px] ${on ? "" : "text-muted-foreground"}`}>{l.month}</span>
                                </button>
                              );
                            })}
                          </div>
                          {shownDates.length < openDates.length && (
                            <button type="button" onClick={() => setDatePage((p) => p + 1)} className="text-sm font-semibold text-primary hover:underline">
                              More days
                            </button>
                          )}
                        </>
                      )}
                    </fieldset>

                    {formData.date && (
                      <fieldset className="space-y-2">
                        <legend className="text-sm font-semibold mb-1.5">Time on {dayLabel(formData.date).long}</legend>
                        <p className="text-xs text-muted-foreground -mt-1">Each slot is {slotMinutes} minutes. Times already taken are not shown.</p>
                        {pickedTaken && (
                          <p role="status" className="text-sm text-amber-600 dark:text-amber-400">
                            Someone has just taken {periodLabel(formData.time, slotMinutes)}. Please choose another time.
                          </p>
                        )}
                        {slotsLoading && !daySlots ? (
                          <Loader2 size={18} className="animate-spin text-muted-foreground" />
                        ) : slotsError ? (
                          <p className="text-sm text-muted-foreground">
                            Times could not be loaded.{" "}
                            <button type="button" onClick={() => void reloadSlots()} className="font-semibold text-primary hover:underline">
                              Try again
                            </button>
                          </p>
                        ) : daySlots && daySlots.length === 0 ? (
                          <p className="text-sm text-muted-foreground">No times left on this day. Please choose another day.</p>
                        ) : (
                          <div className="grid grid-cols-2 gap-2">
                            {(daySlots ?? []).map((t) => (
                              <button key={t} type="button" aria-pressed={chosenTime === t} onClick={() => setFormData((f) => ({ ...f, time: t }))} className={`${chip(chosenTime === t)} py-2 px-1 font-medium tabular-nums`}>
                                {periodLabel(t, slotMinutes)}
                              </button>
                            ))}
                          </div>
                        )}
                      </fieldset>
                    )}
                  </>
                ) : (
                  (!needsBranch || facilityId) && (
                    <>
                      <div className="space-y-1.5">
                        <label className="text-sm font-semibold" htmlFor="date">Preferred date (optional)</label>
                        <div className="relative">
                          <CalendarIcon size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                          <input id="date" type="date" min={clinic.today} max={clinic.lastDate} value={formData.date} onChange={(e) => setFormData({ ...formData, date: e.target.value })} className={input} />
                        </div>
                        {freeDateClosed && <p className="text-xs text-red-500">The clinic is not taking requests on this day. Please choose another day.</p>}
                      </div>
                      <div className="space-y-1.5">
                        <label className="text-sm font-semibold" htmlFor="time">Preferred time (optional)</label>
                        <div className="relative">
                          <Clock size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                          <input id="time" type="time" value={formData.time} onChange={(e) => setFormData({ ...formData, time: e.target.value })} className={input} />
                        </div>
                      </div>
                    </>
                  )
                )}

                <div className="space-y-1.5">
                  <label className="text-sm font-semibold" htmlFor="message">Reason for visit (optional)</label>
                  <textarea id="message" maxLength={1000} value={formData.message} onChange={(e) => setFormData({ ...formData, message: e.target.value })} className="w-full px-3 py-2.5 bg-background border border-border rounded-lg text-sm h-20 resize-none" />
                </div>
              </div>
            )}

            {submitError && (
              <p role="alert" className="text-sm text-red-500">
                {submitError}
              </p>
            )}

            <div className="flex gap-3 pt-2">
              {step === 2 && (
                <button type="button" onClick={() => setStep(1)} className="flex-1 px-4 py-3 rounded-lg border border-border font-semibold hover:bg-muted transition-colors text-sm">
                  Back
                </button>
              )}
              <button
                type="submit"
                disabled={submitting || (step === 1 ? !formData.name.trim() || !phoneOk : !step2Ready)}
                className="flex-1 bg-primary text-primary-foreground py-3 rounded-lg font-semibold shadow-sm disabled:opacity-50 text-sm flex items-center justify-center gap-2"
              >
                {submitting && <Loader2 size={16} className="animate-spin" />}
                {step === 1 ? "Continue" : "Send request"}
              </button>
            </div>
            <p className="text-[11px] text-muted-foreground text-center">Your name and phone number are shared only with {clinic.name} to arrange your visit.</p>
          </form>
        )}
      </motion.div>
    </div>
  );
}
