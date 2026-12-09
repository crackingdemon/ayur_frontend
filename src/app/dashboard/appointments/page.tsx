"use client";

import { useState, useEffect, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Calendar as CalendarIcon, Clock, Plus, LayoutGrid, List, AlignJustify, MoreVertical, ChevronLeft, ChevronRight, User, Loader2, CheckCircle, Inbox, UserCheck } from "lucide-react";
import Link from "next/link";
import useSWR from "swr";
import { toast } from "sonner";
import { DragDropContext, Droppable, Draggable, DropResult } from "@hello-pangea/dnd";
import { useAppointmentsToday, useAppointmentsPaginated, reassignDoctor } from "@/hooks/useAppointments";
import { useDoctors, doctorWorksAt } from "@/hooks/useDoctors";
import { useAuth } from "@/contexts/AuthContext";
import { api, apiErrorBody, apiErrorMessage } from "@/lib/api";
import { addDaysToDateString, clinicMinutesOfDay, clinicNow, formatClinicDate, formatClinicTime, formatDateString } from "@/lib/clinicTime";
import { EmptyState } from "@/components/ui/EmptyState";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { VISIT_TRANSITIONS, type Paginated, type Visit, type VisitStatus } from "@/types";

const STATUS_DOT: Record<string, string> = {
  Scheduled: "bg-zinc-400",
  Waiting: "bg-amber-500",
  "In Consultation": "bg-blue-500",
  Completed: "bg-emerald-500",
  Cancelled: "bg-red-500",
};

/** Links always carry the visit id, so notes/prescriptions go to THIS visit. */
const visitHref = (v: Visit, prescribe = false) => `/dashboard/patients/${v.patientId}${prescribe ? "/prescribe" : ""}?visit=${v.id}`;

interface BookingRequest {
  id: string;
  name: string;
  phone: string;
  preferredDate: string | null;
  preferredTime: string | null;
  message: string | null;
  status: string;
  createdAt: string;
  facilityId: string | null;
  facility?: { id: string; name: string } | null;
}

export default function AppointmentsHub() {
  const { organization, user, role, me, can } = useAuth();
  const tz = organization?.timezone ?? "Asia/Kolkata";
  const today = clinicNow(tz).date;
  const [view, setView] = useState<"timeline" | "kanban" | "list">("kanban");
  const [page, setPage] = useState(1);
  const [date, setDate] = useState(today);
  const [mineOnly, setMineOnly] = useState(false);
  useEffect(() => {
    // Deep link from the dashboard (?mine=1). Read after mount: this page is statically prerendered.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (new URLSearchParams(window.location.search).get("mine") === "1") setMineOnly(true);
  }, []);
  const doctorFilter = mineOnly ? ("me" as const) : undefined;

  const { appointments, isLoading, updateStatus, mutate } = useAppointmentsToday({ date: date === today ? undefined : date, doctorId: doctorFilter });
  const { appointments: paginatedApps, meta: paginatedMeta, isLoading: isListLoading, mutate: mutateList } = useAppointmentsPaginated(page, 10, { doctorId: doctorFilter });

  const [actionsFor, setActionsFor] = useState<Visit | null>(null);
  const [reopenFor, setReopenFor] = useState<Visit | null>(null);
  const [showInbox, setShowInbox] = useState(false);

  const canManage = can("appointment:status");
  const canClinical = can("emr:write");
  const isAssignedOrAdmin = (v: Visit) => role === "ADMIN" || v.doctorId === user?.id;

  const requestQuery = useSWR<Paginated<BookingRequest>>(can("booking-request:read") ? "/booking-requests?status=New&limit=50" : null, (u: string) => api.get(u).then((r) => r.data), {
    refreshInterval: 30000,
  });
  const newRequests = requestQuery.data?.data ?? [];

  const refreshAll = () => {
    mutate();
    mutateList();
  };

  const moveTo = async (visit: Visit, to: VisitStatus) => {
    if (visit.status === to) return;
    if (!VISIT_TRANSITIONS[visit.status]?.includes(to)) {
      toast.error(`A visit cannot move from "${visit.status}" to "${to}".`);
      return;
    }
    if (visit.status === "Completed") {
      setReopenFor(visit); // reopening needs a reason
      return;
    }
    await updateStatus(visit.id, to);
    mutateList();
  };

  const onDragEnd = (result: DropResult) => {
    const { destination, source, draggableId } = result;
    if (!destination) return;
    if (destination.droppableId === source.droppableId) return;
    const visit = appointments.find((a) => a.id === draggableId);
    if (visit) moveTo(visit, destination.droppableId as VisitStatus);
  };

  const renderCard = (app: Visit) => (
    <>
      <div className="flex justify-between items-start mb-2">
        <span className="text-xs font-semibold px-2 py-0.5 rounded bg-muted text-muted-foreground border border-border uppercase tracking-wider">
          {formatClinicTime(app.date, tz)}
        </span>
        {(can("appointment:reassign") || canManage) && (
          <button onClick={() => setActionsFor(app)} className="text-muted-foreground hover:text-foreground cursor-pointer" aria-label="Appointment actions">
            <MoreVertical size={16} />
          </button>
        )}
      </div>
      <h4 className="font-bold text-foreground text-lg mb-1">{app.patient?.name || "Unknown Patient"}</h4>
      <p className="text-sm text-muted-foreground font-medium mb-3">{app.reason}</p>
      <div className="flex items-center justify-between border-t border-border pt-3 gap-2">
        <div className="flex items-center gap-1.5 text-xs text-muted-foreground font-medium">
          <Clock size={12} /> {app.duration || 30}m
        </div>
        <div className={`flex items-center gap-1.5 text-xs font-bold px-2 py-0.5 rounded truncate ${app.doctorId === user?.id ? "bg-primary text-primary-foreground" : "text-primary bg-primary/10"}`}>
          <User size={12} /> {app.doctorId === user?.id ? "You" : app.doctor || "Unassigned"}
        </div>
      </div>
      {app.status === "In Consultation" && canClinical && (
        <div className="mt-4 flex gap-2 w-full pt-2 border-t border-border/50">
          {isAssignedOrAdmin(app) ? (
            <>
              <Link href={visitHref(app, true)} className="flex-1">
                <button className="w-full text-xs font-bold px-2 py-2 rounded-md bg-primary text-primary-foreground shadow-sm hover:opacity-90 cursor-pointer">Write Prescription</button>
              </Link>
              <Link href={visitHref(app)} className="flex-1">
                <button className="w-full text-xs font-bold px-2 py-2 rounded-md bg-secondary text-secondary-foreground border border-border hover:bg-muted cursor-pointer">Open EMR</button>
              </Link>
            </>
          ) : (
            <Link href={visitHref(app)} className="flex-1">
              <button className="w-full text-xs font-bold px-2 py-2 rounded-md bg-secondary text-secondary-foreground border border-border hover:bg-muted cursor-pointer">View record</button>
            </Link>
          )}
        </div>
      )}
    </>
  );

  // Timeline state lives here (not in an inner component) so the 10s refresh never remounts the views.
  const [nowMinutes, setNowMinutes] = useState(() => clinicMinutesOfDay(new Date(), tz));
  useEffect(() => {
    const interval = setInterval(() => setNowMinutes(clinicMinutesOfDay(new Date(), tz)), 60000);
    return () => clearInterval(interval);
  }, [tz]);
  const [hoveredApp, setHoveredApp] = useState<{ app: Visit; rect: DOMRect } | null>(null);

  // Render helpers (plain functions, not components): defining components inside a
  // component remounts them on every render, which resets scroll and breaks dragging.
  const renderKanbanColumn = (title: string, status: VisitStatus) => {
    const colApps = appointments.filter((a) => a.status === status);
    return (
      <div className="flex-1 min-w-[300px] bg-muted/30 rounded-xl p-4 border border-border flex flex-col">
        <div className="flex justify-between items-center mb-4">
          <h3 className="font-bold text-foreground flex items-center gap-2 tracking-tight">
            <span className={`w-2 h-2 rounded-full ${STATUS_DOT[status]}`} />
            {title}
          </h3>
          <span className="px-2 py-0.5 rounded-full bg-background border border-border text-xs font-semibold">{colApps.length}</span>
        </div>
        <Droppable droppableId={status} isDropDisabled={!canManage}>
          {(provided, snapshot) => (
            <div {...provided.droppableProps} ref={provided.innerRef} className={`space-y-3 flex-1 overflow-y-auto pr-1 ${snapshot.isDraggingOver ? "bg-muted/50 rounded-lg" : ""}`}>
              {colApps.map((app, index) => (
                <Draggable key={app.id} draggableId={app.id} index={index} isDragDisabled={!canManage}>
                  {(provided, snapshot) => (
                    <div
                      ref={provided.innerRef}
                      {...provided.draggableProps}
                      {...provided.dragHandleProps}
                      className={`premium-card p-4 hover:border-primary/30 transition-colors ${snapshot.isDragging ? "shadow-xl scale-[1.02] rotate-1" : "shadow-sm"}`}
                    >
                      {renderCard(app)}
                    </div>
                  )}
                </Draggable>
              ))}
              {provided.placeholder}
              {colApps.length === 0 && !snapshot.isDraggingOver && (
                <div className="h-24 flex items-center justify-center border-2 border-dashed border-border rounded-xl text-sm font-medium text-muted-foreground">Empty</div>
              )}
            </div>
          )}
        </Droppable>
      </div>
    );
  };

  const renderTimeline = () => {
    const hours = Array.from({ length: 24 }, (_, i) => i);

    // Greedy row packing so overlapping appointments never hide each other.
    const sortedApps = [...appointments].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
    const rowOf = new Map<string, number>();
    const rowEnds: number[] = [];
    for (const app of sortedApps) {
      const start = new Date(app.date).getTime();
      const end = start + (app.duration || 30) * 60000;
      let row = rowEnds.findIndex((lastEnd) => start >= lastEnd + 5 * 60000);
      if (row === -1) {
        row = rowEnds.length;
        rowEnds.push(end);
      } else rowEnds[row] = end;
      rowOf.set(app.id, row);
    }
    const containerHeight = Math.max(400, rowEnds.length * 70 + 40);

    return (
      <div className="premium-card p-6 overflow-auto h-full styled-scrollbar relative" onScroll={() => setHoveredApp(null)}>
        <div className="min-w-[2000px] relative">
          <div className="ml-20 border-b border-border flex">
            {hours.map((hour) => (
              <div key={hour} className="flex-1 border-l border-border/50 pl-2 pb-2">
                <span className="text-xs font-semibold text-muted-foreground">{hour === 0 ? "12 AM" : hour === 12 ? "12 PM" : hour > 12 ? `${hour - 12} PM` : `${hour} AM`}</span>
              </div>
            ))}
          </div>
          <div className="relative mt-4" style={{ height: `${containerHeight}px` }}>
            {date === today && (
              <div className="absolute top-[-16px] bottom-0 w-[2px] bg-red-500/80 z-20" style={{ left: `calc(5rem + ${(nowMinutes / 1440) * 100}%)` }}>
                <div className="absolute top-0 left-[-4px] w-2 h-2 rounded-full bg-red-500 shadow-[0_0_8px_rgba(239,68,68,0.8)]" />
              </div>
            )}
            <div className="absolute inset-0 ml-20 flex pointer-events-none">
              {hours.map((hour) => (
                <div key={`grid-${hour}`} className="flex-1 border-l border-border/20 h-full" />
              ))}
            </div>
            {sortedApps.map((app) => {
              const startOffset = (clinicMinutesOfDay(app.date, tz) / 1440) * 100;
              const width = ((app.duration || 30) / 1440) * 100;
              return (
                <div
                  key={app.id}
                  className="absolute h-14 rounded-lg flex flex-col justify-center cursor-pointer z-10 group"
                  style={{ left: `calc(5rem + ${startOffset}%)`, width: `${width}%`, top: `${(rowOf.get(app.id) ?? 0) * 70}px` }}
                  onMouseEnter={(e) => setHoveredApp({ app, rect: e.currentTarget.getBoundingClientRect() })}
                  onMouseLeave={() => setHoveredApp(null)}
                  onClick={() => (can("appointment:reassign") || canManage) && setActionsFor(app)}
                >
                  <div className="absolute inset-0 rounded-lg overflow-hidden hover:shadow-lg transition-all">
                    <div className={`absolute inset-0 opacity-20 group-hover:opacity-30 transition-opacity ${STATUS_DOT[app.status]}`} />
                    <div className="absolute inset-0 border border-border group-hover:border-primary transition-colors rounded-lg" />
                  </div>
                  <div className="relative z-10 truncate flex flex-col justify-center h-full px-3 pt-0.5 pointer-events-none">
                    <p className="font-bold text-[13px] text-foreground truncate leading-tight">{app.patient?.name}</p>
                    <p className="text-[11px] text-muted-foreground font-medium truncate flex items-center gap-1">
                      {formatClinicTime(app.date, tz)} <span className="opacity-50">•</span> {app.doctor}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
        {hoveredApp && (
          <div
            className="fixed z-[100] w-max max-w-[250px] p-3 bg-foreground text-background rounded-lg shadow-2xl pointer-events-none transform -translate-x-1/2 -translate-y-full mt-[-8px]"
            style={{ left: hoveredApp.rect.left + hoveredApp.rect.width / 2, top: hoveredApp.rect.top }}
          >
            <p className="font-bold text-sm mb-1">{hoveredApp.app.patient?.name || "Unknown Patient"}</p>
            <div className="flex flex-col gap-1 text-xs text-background/80 font-medium">
              <p className="flex items-center gap-1.5"><Clock size={12} /> {formatClinicTime(hoveredApp.app.date, tz)} ({hoveredApp.app.duration || 30} mins)</p>
              <p className="flex items-center gap-1.5"><User size={12} /> {hoveredApp.app.doctor}</p>
              <p className="flex items-center gap-1.5"><AlignJustify size={12} /> {hoveredApp.app.reason}</p>
              <p className="flex items-center gap-1.5"><CheckCircle size={12} /> {hoveredApp.app.status}</p>
            </div>
          </div>
        )}
      </div>
    );
  };

  const renderList = () => (
    <div className="premium-card flex flex-col h-full overflow-hidden">
      <div className="overflow-x-auto flex-1">
        <table className="w-full text-left text-sm whitespace-nowrap">
          <thead className="bg-muted/50 border-b border-border text-muted-foreground uppercase text-xs tracking-wider">
            <tr>
              <th className="px-6 py-4 font-semibold">Patient</th>
              <th className="px-6 py-4 font-semibold">Date & Time</th>
              <th className="px-6 py-4 font-semibold">Reason</th>
              <th className="px-6 py-4 font-semibold">Status</th>
              <th className="px-6 py-4 font-semibold">Source & Doctor</th>
              <th className="px-6 py-4 font-semibold text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {isListLoading ? (
              <tr><td colSpan={6} className="px-6 py-12 text-center"><Loader2 className="w-6 h-6 animate-spin text-primary mx-auto" /></td></tr>
            ) : paginatedApps.length === 0 ? (
              <tr>
                <td colSpan={6} className="p-0">
                  <EmptyState
                    icon={CalendarIcon}
                    title="No appointments found"
                    description="Nothing to show for this view."
                    action={can("appointment:write") ? <Link href="/dashboard/appointments/new"><button className="bg-primary text-primary-foreground px-4 py-2 rounded-lg font-semibold">New Booking</button></Link> : undefined}
                  />
                </td>
              </tr>
            ) : (
              paginatedApps.map((app) => (
                <tr key={app.id} className="hover:bg-muted/30 transition-colors">
                  <td className="px-6 py-4">
                    <div className="font-semibold text-foreground">{app.patient?.name || "Unknown"}</div>
                    <div className="text-xs text-muted-foreground">{app.patient?.phone || "No phone"}</div>
                  </td>
                  <td className="px-6 py-4">
                    <div className="font-medium text-foreground">{formatClinicDate(app.date, tz)}</div>
                    <div className="text-xs text-muted-foreground flex items-center gap-1 mt-0.5"><Clock size={10} /> {formatClinicTime(app.date, tz)} ({app.duration}m)</div>
                  </td>
                  <td className="px-6 py-4 text-foreground font-medium">{app.reason}</td>
                  <td className="px-6 py-4">
                    <span className="text-xs px-2.5 py-1 rounded-full font-semibold border border-border bg-muted">{app.status}</span>
                  </td>
                  <td className="px-6 py-4">
                    <div className="font-medium text-foreground">{app.type || "Walk-in"}</div>
                    <div className="text-xs text-primary font-bold mt-0.5">{app.doctorId === user?.id ? "You" : app.doctor || "Unassigned"}</div>
                  </td>
                  <td className="px-6 py-4 text-right">
                    <div className="flex items-center justify-end gap-3">
                      {app.status === "In Consultation" && canClinical && isAssignedOrAdmin(app) && (
                        <Link href={visitHref(app, true)}>
                          <button className="text-primary font-bold hover:underline text-xs bg-primary/10 px-3 py-1.5 rounded-md">Write Prescription</button>
                        </Link>
                      )}
                      {can("patient:read") && (
                        <Link href={visitHref(app)}>
                          <button className="text-foreground font-semibold hover:underline text-xs bg-muted px-3 py-1.5 rounded-md border border-border">Open</button>
                        </Link>
                      )}
                      {(can("appointment:reassign") || canManage) && (
                        <button onClick={() => setActionsFor(app)} className="text-muted-foreground hover:text-foreground cursor-pointer" aria-label="Appointment actions">
                          <MoreVertical size={16} />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      <div className="border-t border-border p-4 flex items-center justify-between bg-muted/20">
        <span className="text-sm text-muted-foreground font-medium">
          Showing <span className="text-foreground font-bold">{paginatedApps.length}</span> of <span className="text-foreground font-bold">{paginatedMeta.total}</span> appointments
        </span>
        <div className="flex gap-2">
          <button disabled={page === 1} onClick={() => setPage((p) => Math.max(1, p - 1))} className="px-3 py-1.5 rounded border border-border bg-card text-sm font-semibold disabled:opacity-50 hover:bg-muted cursor-pointer">Previous</button>
          <div className="px-3 py-1.5 text-sm font-bold border border-border rounded bg-muted">{page} / {Math.max(1, paginatedMeta.totalPages)}</div>
          <button disabled={page >= paginatedMeta.totalPages} onClick={() => setPage((p) => p + 1)} className="px-3 py-1.5 rounded border border-border bg-card text-sm font-semibold disabled:opacity-50 hover:bg-muted cursor-pointer">Next</button>
        </div>
      </div>
    </div>
  );

  if (isLoading && appointments.length === 0) {
    return (
      <div className="flex items-center justify-center h-[calc(100vh-6rem)]">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="space-y-6 mt-2 text-foreground h-[calc(100vh-6rem)] flex flex-col">
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 shrink-0">
        <div>
          <h1 className="text-3xl font-bold mb-1 tracking-tight flex items-center gap-3">
            <CalendarIcon className="text-primary" size={28} /> Appointments Hub
          </h1>
          <div className="flex items-center gap-3 mt-2 flex-wrap">
            <div className="flex items-center bg-card border border-border rounded-lg p-1 shadow-sm">
              <button onClick={() => setDate((d) => addDaysToDateString(d, -1))} className="p-1 text-muted-foreground hover:text-foreground hover:bg-muted rounded cursor-pointer" aria-label="Previous day"><ChevronLeft size={16} /></button>
              <span className="text-sm font-bold px-3">{formatDateString(date)}</span>
              <button onClick={() => setDate((d) => addDaysToDateString(d, 1))} className="p-1 text-muted-foreground hover:text-foreground hover:bg-muted rounded cursor-pointer" aria-label="Next day"><ChevronRight size={16} /></button>
            </div>
            {date !== today && (
              <button onClick={() => setDate(today)} className="text-sm font-semibold px-2.5 py-1 rounded-md bg-primary/10 text-primary border border-primary/20 hover:bg-primary/20 cursor-pointer">Today</button>
            )}
            {me?.isClinician && (
              <button
                onClick={() => { setMineOnly((v) => !v); setPage(1); }}
                className={`text-sm font-semibold px-2.5 py-1 rounded-md border flex items-center gap-1.5 cursor-pointer ${mineOnly ? "bg-primary text-primary-foreground border-primary" : "bg-card border-border text-muted-foreground hover:text-foreground"}`}
              >
                <UserCheck size={14} /> My patients
              </button>
            )}
            {isLoading && <Loader2 size={14} className="animate-spin text-muted-foreground ml-2" />}
          </div>
        </div>

        <div className="flex items-center gap-3 w-full md:w-auto">
          {can("booking-request:read") && (
            <button onClick={() => setShowInbox(true)} className="relative bg-card border border-border px-3 py-2 rounded-lg font-semibold text-sm flex items-center gap-2 hover:bg-muted cursor-pointer">
              <Inbox size={16} /> Online requests
              {newRequests.length > 0 && <span className="ml-1 px-1.5 py-0.5 rounded-full bg-primary text-primary-foreground text-xs">{newRequests.length}</span>}
            </button>
          )}
          <div className="bg-card border border-border p-1 rounded-lg flex shadow-sm">
            {([["kanban", LayoutGrid, "Board"], ["timeline", List, "Timeline"], ["list", AlignJustify, "List"]] as const).map(([v, Icon, label]) => (
              <button key={v} onClick={() => setView(v)} className={`px-3 py-1.5 rounded-md text-sm font-semibold flex items-center gap-2 cursor-pointer ${view === v ? "bg-muted text-foreground" : "text-muted-foreground hover:text-foreground"}`}>
                <Icon size={16} /> {label}
              </button>
            ))}
          </div>
          {can("appointment:write") && (
            <Link href="/dashboard/appointments/new">
              <button className="bg-primary text-primary-foreground px-4 py-2 rounded-lg font-semibold shadow-sm hover:shadow-md transition-all flex items-center gap-2 cursor-pointer">
                <Plus size={18} /> New Booking
              </button>
            </Link>
          )}
        </div>
      </motion.div>

      <div className="flex-1 min-h-0 overflow-hidden">
        <AnimatePresence mode="wait">
          <motion.div key={view} initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.98 }} transition={{ duration: 0.2 }} className="h-full flex flex-col">
            {view === "kanban" ? (
              <DragDropContext onDragEnd={onDragEnd}>
                <div className="flex gap-4 overflow-x-auto h-full pb-4">
                  {renderKanbanColumn("Scheduled", "Scheduled")}
                  {renderKanbanColumn("Waiting List", "Waiting")}
                  {renderKanbanColumn("In Consultation", "In Consultation")}
                  {renderKanbanColumn("Completed", "Completed")}
                </div>
              </DragDropContext>
            ) : view === "timeline" ? (
              renderTimeline()
            ) : (
              renderList()
            )}
          </motion.div>
        </AnimatePresence>
      </div>

      {/* Keyed by visit: switching visits starts with a clean form. */}
      <AppointmentActionsModal key={`actions-${actionsFor?.id ?? "none"}`} visit={actionsFor} onClose={() => setActionsFor(null)} onChanged={refreshAll} onMove={moveTo} />
      <ReopenModal
        key={`reopen-${reopenFor?.id ?? "none"}`}
        visit={reopenFor}
        onClose={() => setReopenFor(null)}
        onConfirm={async (reason) => {
          if (!reopenFor) return;
          const ok = await updateStatus(reopenFor.id, "In Consultation", reason);
          if (ok) {
            setReopenFor(null);
            mutateList();
          }
        }}
      />
      <RequestsInbox open={showInbox} onClose={() => setShowInbox(false)} requests={newRequests} onChanged={() => requestQuery.mutate()} canWrite={can("booking-request:write")} canBook={can("appointment:write")} tz={tz} />
    </div>
  );
}

function AppointmentActionsModal({
  visit,
  onClose,
  onChanged,
  onMove,
}: {
  visit: Visit | null;
  onClose: () => void;
  onChanged: () => void;
  onMove: (v: Visit, to: VisitStatus) => Promise<void>;
}) {
  const { user, me, role, can, organization } = useAuth();
  const tz = organization?.timezone ?? "Asia/Kolkata";
  const { doctors } = useDoctors();
  const [doctorId, setDoctorId] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [conflict, setConflict] = useState<string | null>(null);


  const eligible = useMemo(() => (visit ? doctors.filter((d) => d.id !== visit.doctorId && doctorWorksAt(d, visit.facilityId)) : []), [doctors, visit]);
  if (!visit) return null;

  const reassignable = ["Scheduled", "Waiting", "In Consultation"].includes(visit.status);
  // Doctors can only take a visit over (assign it to themselves); admins/reception can assign anyone.
  const doctorsMayPick = role === "DOCTOR" ? eligible.filter((d) => d.id === user?.id) : eligible;
  const canTakeOver = me?.isClinician && visit.doctorId !== user?.id && eligible.some((d) => d.id === user?.id);

  const submit = async (targetId: string, force = false) => {
    if (reason.trim().length < 3) {
      toast.error("Give a short reason for the change (at least 3 characters).");
      return;
    }
    setBusy(true);
    try {
      await reassignDoctor(visit.id, { doctorId: targetId, reason: reason.trim(), ...(force ? { force: true } : {}) });
      toast.success("Doctor changed");
      onChanged();
      onClose();
    } catch (err) {
      const body = apiErrorBody(err);
      if (body.code === "DOCTOR_SLOT_CONFLICT" || body.code === "OUTSIDE_SCHEDULE") setConflict(targetId);
      toast.error(apiErrorMessage(err, "Could not change the doctor"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open title={`${visit.patient?.name ?? "Appointment"} · ${formatClinicTime(visit.date, tz)}`} onClose={onClose}>
      <div className="space-y-5 text-sm">
        <p className="text-muted-foreground">
          Assigned to <span className="font-semibold text-foreground">{visit.doctorId === user?.id ? "you" : visit.doctor || "nobody"}</span> · {visit.status}
        </p>

        {can("appointment:reassign") && reassignable && (doctorsMayPick.length > 0 || canTakeOver) && (
          <div className="space-y-3 border border-border rounded-xl p-4">
            <h3 className="font-bold">{role === "DOCTOR" ? "Take over this visit" : "Change doctor"}</h3>
            <input
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Reason (e.g. Dr. Sharma is delayed)"
              className="w-full px-3 py-2 bg-background border border-border rounded-lg"
            />
            {role !== "DOCTOR" && (
              <select value={doctorId} onChange={(e) => { setDoctorId(e.target.value); setConflict(null); }} className="w-full px-3 py-2 bg-background border border-border rounded-lg">
                <option value="">Select doctor…</option>
                {doctorsMayPick.map((d) => (
                  <option key={d.id} value={d.id}>{d.name}{d.id === user?.id ? " (me)" : ""}</option>
                ))}
              </select>
            )}
            <div className="flex gap-2 justify-end">
              {canTakeOver && <Button variant="outline" size="sm" isLoading={busy} onClick={() => submit(user!.id, conflict === user!.id)}>{conflict === user?.id ? "Take over anyway" : "Take over"}</Button>}
              {role !== "DOCTOR" && (
                <Button size="sm" isLoading={busy} disabled={!doctorId} variant={conflict === doctorId ? "danger" : "primary"} onClick={() => submit(doctorId, conflict === doctorId)}>
                  {conflict === doctorId ? "Assign anyway" : "Assign"}
                </Button>
              )}
            </div>
          </div>
        )}

        {can("appointment:status") && (
          <div className="flex flex-wrap gap-2">
            {VISIT_TRANSITIONS[visit.status].map((to) => (
              <Button
                key={to}
                size="sm"
                variant={to === "Cancelled" ? "danger" : "outline"}
                onClick={async () => {
                  await onMove(visit, to);
                  onClose();
                }}
              >
                {to === "Cancelled" ? "Cancel appointment" : visit.status === "Completed" ? "Reopen" : visit.status === "Cancelled" ? "Restore" : `Move to ${to}`}
              </Button>
            ))}
          </div>
        )}
      </div>
    </Modal>
  );
}

function ReopenModal({ visit, onClose, onConfirm }: { visit: Visit | null; onClose: () => void; onConfirm: (reason: string) => Promise<void> }) {
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <Modal
      open={Boolean(visit)}
      title="Reopen completed visit"
      onClose={onClose}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>Keep completed</Button>
          <Button
            isLoading={busy}
            disabled={reason.trim().length < 3}
            onClick={async () => {
              setBusy(true);
              await onConfirm(reason.trim());
              setBusy(false);
            }}
          >
            Reopen
          </Button>
        </>
      }
    >
      <p className="text-sm text-muted-foreground mb-3">The record was locked when the visit was completed. Reopening is recorded in the audit log with your reason.</p>
      <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Reason (e.g. add lab result)" className="w-full px-3 py-2 bg-background border border-border rounded-lg text-sm" />
    </Modal>
  );
}

function RequestsInbox({
  open,
  onClose,
  requests,
  onChanged,
  canWrite,
  canBook,
  tz,
}: {
  open: boolean;
  onClose: () => void;
  requests: BookingRequest[];
  onChanged: () => void;
  canWrite: boolean;
  canBook: boolean;
  tz: string;
}) {
  const dismiss = async (id: string) => {
    try {
      await api.patch(`/booking-requests/${id}`, { status: "Dismissed" });
      toast.success("Request dismissed");
      onChanged();
    } catch (err) {
      toast.error(apiErrorMessage(err, "Could not dismiss the request"));
    }
  };

  return (
    <Modal open={open} title="Online booking requests" onClose={onClose} width="lg">
      {requests.length === 0 ? (
        <p className="text-sm text-muted-foreground py-6 text-center">No new requests. Patients can request a visit from your public booking page.</p>
      ) : (
        <ul className="divide-y divide-border">
          {requests.map((r) => {
            const params = new URLSearchParams({ request: r.id, name: r.name, phone: r.phone });
            if (r.preferredDate) params.set("date", r.preferredDate);
            if (r.preferredTime) params.set("time", r.preferredTime);
            if (r.facilityId) params.set("facilityId", r.facilityId);
            if (r.message) params.set("message", r.message.slice(0, 200));
            return (
              <li key={r.id} className="py-3 flex items-start justify-between gap-4 text-sm">
                <div>
                  <p className="font-semibold">{r.name} · <span className="text-muted-foreground">{r.phone}</span></p>
                  <p className="text-muted-foreground">
                    Wants {r.preferredDate ? formatDateString(r.preferredDate, { day: "numeric", month: "short" }) : "any day"}
                    {r.preferredTime ? ` at ${r.preferredTime}` : ""}{r.facility ? ` · ${r.facility.name}` : ""}
                  </p>
                  {r.message && <p className="mt-1">{r.message}</p>}
                  <p className="text-xs text-muted-foreground mt-1">Received {formatClinicDate(r.createdAt, tz)}, {formatClinicTime(r.createdAt, tz)}</p>
                </div>
                <div className="flex gap-2 shrink-0">
                  {canWrite && <Button size="sm" variant="outline" onClick={() => dismiss(r.id)}>Dismiss</Button>}
                  {canBook && (
                    <Link href={`/dashboard/appointments/new?${params}`}>
                      <Button size="sm">Book</Button>
                    </Link>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </Modal>
  );
}
