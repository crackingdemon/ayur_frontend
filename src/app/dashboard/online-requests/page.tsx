"use client";

import { useState } from "react";
import Link from "next/link";
import useSWR from "swr";
import { toast } from "sonner";
import { CalendarCheck, Check, Copy, ExternalLink, Inbox, Loader2, MessageCircle, Phone, RotateCcw, Search, Settings2, X } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { api, apiErrorMessage } from "@/lib/api";
import { clinicNow, formatClinicDate, formatClinicTime, formatDateString } from "@/lib/clinicTime";
import { refreshNewRequestCount } from "@/hooks/useNewRequestCount";
import { Button } from "@/components/ui/Button";
import type { Paginated } from "@/types";
import { BookingSettings } from "./BookingSettings";

interface BookingRequest {
  id: string;
  name: string;
  phone: string;
  preferredDate: string | null;
  preferredTime: string | null;
  message: string | null;
  status: "New" | "Converted" | "Dismissed";
  createdAt: string;
  facilityId: string | null;
  facility: { id: string; name: string; onlineSlotMinutes: number } | null;
  visit: { id: string; date: string; doctor: string | null; status: string } | null;
}

type RequestPage = Paginated<BookingRequest> & { counts: Record<"New" | "Converted" | "Dismissed", number> };

const PAGE_SIZE = 20;
const STATUS_TABS = [
  { key: "New", label: "New" },
  { key: "Converted", label: "Booked" },
  { key: "Dismissed", label: "Dismissed" },
  { key: "", label: "All" },
] as const;

const STATUS_STYLE: Record<BookingRequest["status"], string> = {
  New: "bg-primary/10 text-primary",
  Converted: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
  Dismissed: "bg-muted text-muted-foreground",
};
const STATUS_LABEL: Record<BookingRequest["status"], string> = { New: "New", Converted: "Booked", Dismissed: "Dismissed" };

/** "16:30" → "4:30 pm" */
function timeLabel(hhmm: string) {
  const [h, m] = hhmm.split(":").map(Number);
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h < 12 ? "am" : "pm"}`;
}

/** WhatsApp link for an Indian or international number ("+91…", "98…"). */
function whatsappHref(phone: string) {
  const digits = phone.replace(/\D/g, "");
  return `https://wa.me/${digits.length === 10 ? `91${digits}` : digits}`;
}

export default function OnlineRequestsPage() {
  const { can, organization } = useAuth();
  const [tab, setTab] = useState<"requests" | "settings">("requests");
  const canSettings = can("facility:read");

  if (!can("booking-request:read")) {
    return <div className="p-8 text-center text-muted-foreground">You do not have access to online requests.</div>;
  }

  const publicLink = organization ? `${typeof window === "undefined" ? "" : window.location.origin}/${organization.slug}/book` : "";

  return (
    <div className="space-y-6 mt-2">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Online Requests</h1>
          <p className="text-muted-foreground mt-1">Visit requests from your public booking page. Nothing is booked until you confirm it.</p>
        </div>
        {publicLink && <PublicLink href={publicLink} />}
      </div>

      {canSettings && (
        <div role="tablist" aria-label="Online requests" className="inline-flex bg-card border border-border p-1 rounded-lg">
          {(
            [
              ["requests", "Requests", Inbox],
              ["settings", "Booking page", Settings2],
            ] as const
          ).map(([key, label, Icon]) => (
            <button
              key={key}
              role="tab"
              aria-selected={tab === key}
              onClick={() => setTab(key)}
              className={`px-4 py-1.5 rounded-md text-sm font-semibold flex items-center gap-2 cursor-pointer ${
                tab === key ? "bg-muted text-foreground" : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Icon size={16} /> {label}
            </button>
          ))}
        </div>
      )}

      {tab === "requests" || !canSettings ? <RequestsList /> : <BookingSettings />}
    </div>
  );
}

function PublicLink({ href }: { href: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(href);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      toast.error("Could not copy. Select the link and copy it.");
    }
  };
  return (
    <div className="flex items-center gap-2 bg-card border border-border rounded-lg pl-3 pr-1 py-1 max-w-full">
      <span className="text-xs text-muted-foreground shrink-0">Public link</span>
      <span className="text-sm font-medium truncate" title={href}>
        {href.replace(/^https?:\/\//, "")}
      </span>
      <button onClick={copy} aria-label="Copy public link" className="p-2 rounded-md hover:bg-muted cursor-pointer shrink-0">
        {copied ? <Check size={16} className="text-emerald-500" /> : <Copy size={16} />}
      </button>
      <a href={href} target="_blank" rel="noopener noreferrer" aria-label="Open public booking page" className="p-2 rounded-md hover:bg-muted shrink-0">
        <ExternalLink size={16} />
      </a>
    </div>
  );
}

function RequestsList() {
  const { can, organization } = useAuth();
  const tz = organization?.timezone ?? "Asia/Kolkata";
  const today = clinicNow(tz).date;
  const canWrite = can("booking-request:write");
  const canBook = can("appointment:write");

  const [status, setStatus] = useState<(typeof STATUS_TABS)[number]["key"]>("New");
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState<string | null>(null);

  const params = new URLSearchParams({ page: String(page), limit: String(PAGE_SIZE) });
  if (status) params.set("status", status);
  if (query) params.set("q", query);
  const { data, error, isLoading, mutate } = useSWR<RequestPage>(`/booking-requests?${params}`, (u: string) => api.get(u).then((r) => r.data), {
    keepPreviousData: true,
    refreshInterval: 60_000,
  });

  const counts = data?.counts;
  const total = data?.meta.total ?? 0;
  const totalPages = Math.max(1, data?.meta.totalPages ?? 1);

  const changeStatus = async (r: BookingRequest, next: "New" | "Dismissed") => {
    setBusy(r.id);
    try {
      await api.patch(`/booking-requests/${r.id}`, { status: next });
      toast.success(next === "Dismissed" ? `Dismissed ${r.name}'s request` : `${r.name}'s request is back in New`);
      await Promise.all([mutate(), refreshNewRequestCount()]);
    } catch (err) {
      toast.error(apiErrorMessage(err, "Could not update the request"));
      await mutate();
    } finally {
      setBusy(null);
    }
  };

  const bookHref = (r: BookingRequest) => {
    const q = new URLSearchParams({ request: r.id, name: r.name, phone: r.phone });
    if (r.preferredDate && r.preferredDate >= today) q.set("date", r.preferredDate);
    if (r.preferredTime) q.set("time", r.preferredTime);
    if (r.facilityId) q.set("facilityId", r.facilityId);
    // The appointment lasts one online slot, so it holds exactly the time the patient picked.
    if (r.preferredTime && r.facility) q.set("duration", String(r.facility.onlineSlotMinutes));
    if (r.message) q.set("message", r.message.slice(0, 200));
    return `/dashboard/appointments/new?${q}`;
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div role="tablist" aria-label="Request status" className="flex flex-wrap gap-2">
          {STATUS_TABS.map((t) => {
            const n = t.key ? counts?.[t.key] : counts ? counts.New + counts.Converted + counts.Dismissed : undefined;
            const on = status === t.key;
            return (
              <button
                key={t.label}
                role="tab"
                aria-selected={on}
                onClick={() => {
                  setStatus(t.key);
                  setPage(1);
                }}
                className={`px-3 py-1.5 rounded-full text-sm font-semibold border cursor-pointer flex items-center gap-2 ${
                  on ? "bg-primary text-primary-foreground border-primary" : "bg-card border-border text-muted-foreground hover:text-foreground"
                }`}
              >
                {t.label}
                {n !== undefined && (
                  <span className={`text-xs tabular-nums px-1.5 rounded-full ${on ? "bg-primary-foreground/20" : "bg-muted"}`}>{n}</span>
                )}
              </button>
            );
          })}
        </div>

        <form
          role="search"
          onSubmit={(e) => {
            e.preventDefault();
            setQuery(search.trim());
            setPage(1);
          }}
          className="flex items-center gap-2"
        >
          <div className="relative">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <input
              type="search"
              value={search}
              maxLength={100}
              onChange={(e) => {
                setSearch(e.target.value);
                if (!e.target.value) {
                  setQuery("");
                  setPage(1);
                }
              }}
              placeholder="Name or phone"
              aria-label="Search requests by name or phone"
              className="w-56 pl-9 pr-3 py-2 bg-card border border-border rounded-lg text-sm focus:outline-none focus:border-primary"
            />
          </div>
          <Button type="submit" size="sm" variant="outline" className="h-9">
            Search
          </Button>
        </form>
      </div>

      <div className="bg-card border border-border rounded-2xl overflow-hidden">
        {error ? (
          <div className="p-8 text-center text-sm text-muted-foreground">Requests could not be loaded. {apiErrorMessage(error, "")}</div>
        ) : !data && isLoading ? (
          <div className="p-10 flex justify-center">
            <Loader2 className="animate-spin text-muted-foreground" />
          </div>
        ) : data && data.data.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <Inbox size={28} className="mx-auto text-muted-foreground" />
            <p className="font-semibold">{query ? `Nothing matches “${query}”.` : status === "New" ? "No new requests." : "No requests here."}</p>
            <p className="text-sm text-muted-foreground">Share your public booking link so patients can ask for a visit.</p>
          </div>
        ) : (
          <ul className={`divide-y divide-border ${isLoading ? "opacity-60" : ""}`}>
            {data?.data.map((r) => {
              const passed = r.status === "New" && !!r.preferredDate && r.preferredDate < today;
              return (
                <li key={r.id} className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-start gap-4">
                  <div className="flex-1 min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-base">{r.name}</span>
                      <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold uppercase ${STATUS_STYLE[r.status]}`}>{STATUS_LABEL[r.status]}</span>
                      {r.facility && <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-muted">{r.facility.name}</span>}
                      {passed && <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-500/10 text-amber-600 dark:text-amber-400">Day has passed</span>}
                    </div>
                    <p className="text-sm">
                      <span className="text-muted-foreground">Wants </span>
                      {r.preferredDate ? formatDateString(r.preferredDate, { weekday: "short", day: "numeric", month: "short" }) : "any day"}
                      {r.preferredTime ? ` at ${timeLabel(r.preferredTime)}` : ""}
                    </p>
                    {r.message && <p className="text-sm text-muted-foreground whitespace-pre-line break-words line-clamp-3">{r.message}</p>}
                    {r.status === "Converted" && r.visit && (
                      <p className="text-sm text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
                        <CalendarCheck size={14} /> Booked for {formatClinicDate(r.visit.date, tz, { day: "numeric", month: "short" })} at {formatClinicTime(r.visit.date, tz)}
                        {r.visit.doctor ? ` with ${r.visit.doctor}` : ""}
                      </p>
                    )}
                    <p className="text-xs text-muted-foreground">
                      Received {formatClinicDate(r.createdAt, tz, { day: "numeric", month: "short" })}, {formatClinicTime(r.createdAt, tz)}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 lg:justify-end shrink-0">
                    <a href={`tel:${r.phone}`} className="h-8 px-3 inline-flex items-center gap-1.5 rounded-lg border border-border text-xs font-semibold hover:bg-muted">
                      <Phone size={14} /> {r.phone}
                    </a>
                    <a
                      href={whatsappHref(r.phone)}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`WhatsApp ${r.name}`}
                      className="h-8 px-3 inline-flex items-center gap-1.5 rounded-lg border border-border text-xs font-semibold hover:bg-muted"
                    >
                      <MessageCircle size={14} /> WhatsApp
                    </a>
                    {r.status === "New" && canWrite && (
                      <Button size="sm" variant="outline" isLoading={busy === r.id} onClick={() => changeStatus(r, "Dismissed")}>
                        <X size={14} className="mr-1" /> Dismiss
                      </Button>
                    )}
                    {r.status === "Dismissed" && canWrite && (
                      <Button size="sm" variant="outline" isLoading={busy === r.id} onClick={() => changeStatus(r, "New")}>
                        <RotateCcw size={14} className="mr-1" /> Restore
                      </Button>
                    )}
                    {r.status === "New" && canBook && (
                      <Link href={bookHref(r)} className="h-8 px-3 inline-flex items-center gap-1.5 rounded-lg bg-primary text-primary-foreground text-xs font-semibold hover:bg-primary/90">
                        <CalendarCheck size={14} /> Book
                      </Link>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {total > 0 && (
        <nav aria-label="Pages" className="flex flex-col sm:flex-row items-center justify-between gap-3 text-sm">
          <span className="text-muted-foreground tabular-nums">
            Showing {(page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, total)} of {total}
          </span>
          <div className="flex items-center gap-1">
            <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
              Previous
            </Button>
            {pageNumbers(page, totalPages).map((n, i) =>
              n === null ? (
                <span key={`gap-${i}`} className="px-2 text-muted-foreground">
                  …
                </span>
              ) : (
                <button
                  key={n}
                  onClick={() => setPage(n)}
                  aria-current={n === page ? "page" : undefined}
                  className={`h-8 min-w-8 px-2 rounded-lg text-xs font-semibold tabular-nums cursor-pointer ${n === page ? "bg-primary text-primary-foreground" : "hover:bg-muted"}`}
                >
                  {n}
                </button>
              ),
            )}
            <Button size="sm" variant="outline" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>
              Next
            </Button>
          </div>
        </nav>
      )}
    </div>
  );
}

/** 1 … 4 5 [6] 7 8 … 20 */
function pageNumbers(current: number, total: number): (number | null)[] {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const set = new Set([1, total, current - 1, current, current + 1].filter((n) => n >= 1 && n <= total));
  const sorted = [...set].sort((a, b) => a - b);
  const out: (number | null)[] = [];
  sorted.forEach((n, i) => {
    if (i > 0 && n - sorted[i - 1] > 1) out.push(null);
    out.push(n);
  });
  return out;
}
