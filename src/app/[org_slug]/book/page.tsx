"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { motion } from "framer-motion";
import { Calendar as CalendarIcon, Clock, User, Phone, CheckCircle, Loader2, MapPin } from "lucide-react";
import { api, apiErrorMessage } from "@/lib/api";
import { addDaysToDateString } from "@/lib/clinicTime";

interface PublicClinic {
  name: string;
  address: string | null;
  slug: string;
  timezone: string;
  today: string;
  facilities: { id: string; name: string; address: string | null; phone: string | null }[];
}

const MAX_DAYS_AHEAD = 180;

/**
 * Public page: a patient sends a booking REQUEST. Nothing is booked until the
 * clinic confirms it from its inbox, so the page never claims a confirmed slot.
 */
export default function PublicBookingPage() {
  const params = useParams<{ org_slug: string }>();
  const slug = (params?.org_slug ?? "").toLowerCase();

  const [clinic, setClinic] = useState<PublicClinic | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [step, setStep] = useState(1);
  const [submitting, setSubmitting] = useState(false);
  const [doneMessage, setDoneMessage] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [formData, setFormData] = useState({ name: "", phone: "", date: "", time: "", facilityId: "", message: "", website: "" });

  useEffect(() => {
    if (!slug) return;
    api
      .get<PublicClinic>(`/public/clinics/${encodeURIComponent(slug)}`)
      .then((r) => {
        setClinic(r.data);
        if (r.data.facilities.length === 1) setFormData((f) => ({ ...f, facilityId: r.data.facilities[0].id }));
      })
      .catch((err) => setLoadError(err?.response?.status === 404 ? "This booking link is not valid." : "The booking page could not be loaded. Please try again."));
  }, [slug]);

  const phoneOk = /^\+?[0-9][0-9\s-]{6,18}[0-9]$/.test(formData.phone.trim());

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (step === 1) {
      if (!formData.name.trim() || !phoneOk) return;
      setStep(2);
      return;
    }
    setSubmitting(true);
    setSubmitError(null);
    try {
      const res = await api.post(`/public/clinics/${encodeURIComponent(slug)}/booking-requests`, {
        name: formData.name.trim(),
        phone: formData.phone.trim(),
        ...(formData.date ? { preferredDate: formData.date } : {}),
        ...(formData.time ? { preferredTime: formData.time } : {}),
        ...(formData.facilityId ? { facilityId: formData.facilityId } : {}),
        ...(formData.message.trim() ? { message: formData.message.trim() } : {}),
        // Honeypot: hidden from people, filled in by bots.
        ...(formData.website ? { website: formData.website } : {}),
      });
      setDoneMessage(res.data?.message ?? "Request received. The clinic will contact you to confirm a time.");
    } catch (err) {
      setSubmitError(apiErrorMessage(err, "Your request could not be sent. Please try again or call the clinic."));
    } finally {
      setSubmitting(false);
    }
  };

  if (loadError) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4 text-center text-muted-foreground">{loadError}</div>
    );
  }

  if (!clinic) {
    return (
      <div className="min-h-screen flex items-center justify-center"><Loader2 className="animate-spin text-primary" /></div>
    );
  }

  if (doneMessage) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-4 text-foreground">
        <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="premium-card p-8 rounded-2xl text-center max-w-md w-full">
          <div className="w-16 h-16 bg-emerald-500/10 text-emerald-500 rounded-full flex items-center justify-center mx-auto mb-6"><CheckCircle size={32} /></div>
          <h2 className="text-2xl font-bold mb-2 tracking-tight">Request sent</h2>
          <p className="text-muted-foreground mb-2 text-sm">{doneMessage}</p>
          <p className="text-muted-foreground mb-6 text-xs">Your appointment is not confirmed until {clinic.name} contacts you.</p>
        </motion.div>
      </div>
    );
  }

  const input = "w-full pl-10 pr-4 py-2.5 bg-background border border-border rounded-lg focus:outline-none focus:border-primary text-sm";

  return (
    <div className="min-h-screen bg-background flex flex-col items-center justify-center p-4 relative overflow-hidden text-foreground">
      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="premium-card w-full max-w-md p-8 sm:p-10 z-10">
        <div className="text-center mb-8">
          <div className="w-16 h-16 bg-muted rounded-2xl flex items-center justify-center mx-auto mb-4 font-bold text-2xl border border-border">
            {clinic.name.substring(0, 1).toUpperCase()}
          </div>
          <h2 className="text-2xl font-bold mb-1 tracking-tight">{clinic.name}</h2>
          {clinic.address && <p className="text-muted-foreground text-xs flex items-center justify-center gap-1"><MapPin size={12} /> {clinic.address}</p>}
          <p className="text-muted-foreground text-sm mt-2">Request a consultation</p>
        </div>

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
            <div className="space-y-4">
              {clinic.facilities.length > 1 && (
                <div className="space-y-1.5">
                  <label className="text-sm font-semibold" htmlFor="branch">Branch</label>
                  <select id="branch" value={formData.facilityId} onChange={(e) => setFormData({ ...formData, facilityId: e.target.value })} className="w-full px-3 py-2.5 bg-background border border-border rounded-lg text-sm">
                    <option value="">No preference</option>
                    {clinic.facilities.map((f) => <option key={f.id} value={f.id}>{f.name}{f.address ? ` — ${f.address}` : ""}</option>)}
                  </select>
                </div>
              )}
              <div className="space-y-1.5">
                <label className="text-sm font-semibold" htmlFor="date">Preferred date (optional)</label>
                <div className="relative">
                  <CalendarIcon size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                  <input id="date" type="date" min={clinic.today} max={addDaysToDateString(clinic.today, MAX_DAYS_AHEAD)} value={formData.date} onChange={(e) => setFormData({ ...formData, date: e.target.value })} className={input} />
                </div>
              </div>
              <div className="space-y-1.5">
                <label className="text-sm font-semibold" htmlFor="time">Preferred time (optional)</label>
                <div className="relative">
                  <Clock size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                  <input id="time" type="time" value={formData.time} onChange={(e) => setFormData({ ...formData, time: e.target.value })} className={input} />
                </div>
              </div>
              <div className="space-y-1.5">
                <label className="text-sm font-semibold" htmlFor="message">Reason for visit (optional)</label>
                <textarea id="message" maxLength={1000} value={formData.message} onChange={(e) => setFormData({ ...formData, message: e.target.value })} className="w-full px-3 py-2.5 bg-background border border-border rounded-lg text-sm h-20 resize-none" />
              </div>
            </div>
          )}

          {submitError && <p className="text-sm text-red-500">{submitError}</p>}

          <div className="flex gap-3 pt-2">
            {step === 2 && (
              <button type="button" onClick={() => setStep(1)} className="flex-1 px-4 py-3 rounded-lg border border-border font-semibold hover:bg-muted transition-colors text-sm">Back</button>
            )}
            <button type="submit" disabled={submitting || (step === 1 && (!formData.name.trim() || !phoneOk))} className="flex-1 bg-primary text-primary-foreground py-3 rounded-lg font-semibold shadow-sm disabled:opacity-50 text-sm flex items-center justify-center gap-2">
              {submitting && <Loader2 size={16} className="animate-spin" />}
              {step === 1 ? "Continue" : "Send request"}
            </button>
          </div>
          <p className="text-[11px] text-muted-foreground text-center">Your name and phone number are shared only with {clinic.name} to arrange your visit.</p>
        </form>
      </motion.div>
    </div>
  );
}
