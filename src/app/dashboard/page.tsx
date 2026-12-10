"use client";

import { motion } from "framer-motion";
import Link from "next/link";
import { Users, IndianRupee, Calendar as CalendarIcon, Clock, Loader2, FileText, Inbox, AlertCircle, Stethoscope } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useAppointmentsToday } from "@/hooks/useAppointments";
import { useDashboardStats } from "@/hooks/useDashboard";
import { formatClinicTime, formatDateString, formatMoney } from "@/lib/clinicTime";

interface Card {
  title: string;
  value: string;
  icon: LucideIcon;
  href?: string;
  note?: string;
}

export default function DashboardOverview() {
  const { user, can, organization } = useAuth();
  const tz = organization?.timezone ?? "Asia/Kolkata";
  const { stats, isLoading: isStatsLoading } = useDashboardStats();
  const { appointments, isLoading } = useAppointmentsToday();
  const waiting = appointments.filter((a) => a.status === "Waiting" || a.status === "In Consultation");

  // Only real figures from the server; a figure the role may not see (null) is not shown at all.
  const cards: Card[] = [];
  if (stats) {
    cards.push({ title: "Appointments today", value: String(stats.appointmentsToday), icon: CalendarIcon, href: "/dashboard/appointments", note: `${stats.activeAppointments} waiting or in consultation` });
    if (stats.myAppointmentsToday !== null) cards.push({ title: "My patients today", value: String(stats.myAppointmentsToday), icon: Stethoscope, href: "/dashboard/appointments?mine=1" });
    cards.push({ title: "Patients", value: stats.totalPatients.toLocaleString("en-IN"), icon: Users, href: "/dashboard/patients" });
    if (stats.revenueToday !== null) cards.push({ title: "Collected today", value: formatMoney(stats.revenueToday), icon: IndianRupee, href: can("billing:read") ? "/dashboard/billing" : undefined, note: "Paid invoices" });
    cards.push({ title: "Prescriptions", value: stats.totalPrescriptions.toLocaleString("en-IN"), icon: FileText, href: "/dashboard/prescriptions" });
    if (stats.newBookingRequests !== null) cards.push({ title: "Online requests", value: String(stats.newBookingRequests), icon: Inbox, href: "/dashboard/online-requests", note: "Waiting to be booked" });
    if (stats.lowStockItems !== null) cards.push({ title: "Low stock", value: String(stats.lowStockItems), icon: AlertCircle, href: "/dashboard/inventory", note: "Items below 20 units" });
  }

  return (
    <div className="space-y-8 mt-2 text-foreground">
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold mb-1 tracking-tight">Overview</h1>
          <p className="text-muted-foreground text-sm font-medium">
            Welcome back{user?.name ? `, ${user.name}` : ""}. {stats ? formatDateString(stats.date) : ""}
          </p>
        </div>
        {can("appointment:write") && (
          <Link href="/dashboard/appointments/new" className="px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-semibold hover:shadow-md transition-all">
            + New Booking
          </Link>
        )}
      </motion.div>

      {isStatsLoading && !stats ? (
        <div className="flex justify-center p-8"><Loader2 className="animate-spin text-primary" /></div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
          {cards.map((card, i) => {
            const body = (
              <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }} className="premium-card p-5 h-full hover:border-primary/40 transition-colors">
                <div className="p-2.5 rounded-xl bg-muted border border-border w-fit mb-4"><card.icon size={18} /></div>
                <p className="text-muted-foreground text-xs font-semibold uppercase tracking-wider mb-1">{card.title}</p>
                <h3 className="text-3xl font-bold tracking-tight">{card.value}</h3>
                {card.note && <p className="text-xs text-muted-foreground mt-2">{card.note}</p>}
              </motion.div>
            );
            return card.href ? <Link key={card.title} href={card.href}>{body}</Link> : <div key={card.title}>{body}</div>;
          })}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="premium-card lg:col-span-2 flex flex-col overflow-hidden">
          <div className="p-6 border-b border-border flex justify-between items-center bg-muted/30">
            <div className="flex items-center gap-3">
              <h2 className="text-lg font-bold tracking-tight">Waiting room</h2>
              {isLoading && <Loader2 size={14} className="animate-spin text-muted-foreground" />}
            </div>
            <Link href="/dashboard/appointments" className="text-sm text-primary font-semibold hover:underline">View board</Link>
          </div>
          <div className="p-2 flex-1 overflow-y-auto max-h-[320px]">
            {waiting.length === 0 && !isLoading && <div className="p-6 text-center text-muted-foreground text-sm font-medium">No patients waiting right now.</div>}
            {waiting.map((a) => (
              <Link key={a.id} href={`/dashboard/patients/${a.patientId}?visit=${a.id}`} className="flex items-center justify-between p-4 rounded-xl hover:bg-muted/50 transition-colors">
                <div>
                  <p className="font-semibold text-sm">{a.patient?.name ?? "Patient"}</p>
                  <p className="text-xs text-muted-foreground">{a.reason}{a.doctor ? ` • ${a.doctor}` : ""}</p>
                </div>
                <div className="flex items-center gap-4">
                  <span className="hidden sm:flex items-center gap-1 text-xs"><Clock size={12} /> {formatClinicTime(a.date, tz)}</span>
                  <span className={`text-xs px-2.5 py-1 rounded-full font-semibold min-w-[120px] text-center border ${a.status === "In Consultation" ? "bg-blue-500/10 text-blue-600 border-blue-500/20" : "bg-amber-500/10 text-amber-600 border-amber-500/20"}`}>{a.status}</span>
                </div>
              </Link>
            ))}
          </div>
        </div>

        <div className="premium-card flex flex-col overflow-hidden">
          <div className="p-6 border-b border-border bg-muted/30"><h2 className="text-lg font-bold tracking-tight">Quick actions</h2></div>
          <div className="p-6 flex flex-col gap-3">
            {can("appointment:write") && (
              <Link href="/dashboard/appointments/new" className="w-full bg-primary text-primary-foreground py-3 rounded-xl font-semibold flex items-center justify-center gap-2 text-sm"><CalendarIcon size={16} /> New appointment</Link>
            )}
            {can("patient:read") && (
              <Link href="/dashboard/patients" className="w-full bg-card border border-border py-3 rounded-xl font-semibold hover:bg-muted flex items-center justify-center gap-2 text-sm"><Users size={16} /> Patients</Link>
            )}
            {can("prescription:dispense") && (
              <Link href="/dashboard/prescriptions" className="w-full bg-card border border-border py-3 rounded-xl font-semibold hover:bg-muted flex items-center justify-center gap-2 text-sm"><FileText size={16} /> Dispense prescriptions</Link>
            )}
            {can("billing:write") && (
              <Link href="/dashboard/billing" className="w-full bg-card border border-border py-3 rounded-xl font-semibold hover:bg-muted flex items-center justify-center gap-2 text-sm"><IndianRupee size={16} /> Collect payment</Link>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
