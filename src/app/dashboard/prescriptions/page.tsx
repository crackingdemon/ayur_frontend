"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import { Search, FileText, X, Pill, Clock, Plus, ChevronRight, Loader2, User, FileOutput, CheckCircle2, Banknote, Receipt, AlertTriangle } from "lucide-react";
import { toast } from "sonner";
import { useAllPrescriptions, type PrescriptionListItem } from "@/hooks/useAllPrescriptions";
import { useAuth } from "@/contexts/AuthContext";
import { api, apiErrorBody, apiErrorMessage, newIdempotencyKey } from "@/lib/api";
import { formatClinicDate, formatClinicTime, formatMoney } from "@/lib/clinicTime";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";

type StatusFilter = "" | "Pending" | "Dispensed";

interface LineDraft {
  quantity: string;
  unitPrice: string; // custom medicines only
  discount: string;
  discountType: "flat" | "percent";
}

const paise = (rupees: number) => Math.round(rupees * 100);

export default function PrescriptionsDirectory() {
  const { can, organization } = useAuth();
  const tz = organization?.timezone ?? "Asia/Kolkata";
  const [searchTerm, setSearchTerm] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [status, setStatus] = useState<StatusFilter>("");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<PrescriptionListItem | null>(null);
  const [dispenseOpen, setDispenseOpen] = useState(false);

  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedSearch(searchTerm.trim());
      setPage(1);
    }, 400);
    return () => clearTimeout(handler);
  }, [searchTerm]);

  const { prescriptions, meta, isLoading, mutate } = useAllPrescriptions(page, 10, debouncedSearch, status);

  const statusBadge = (s: string) => (
    <span className={`px-2.5 py-1 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 w-fit border ${s === "Dispensed" ? "bg-emerald-500/10 text-emerald-600 border-emerald-500/20" : "bg-amber-500/10 text-amber-600 border-amber-500/20"}`}>
      {s === "Dispensed" ? <CheckCircle2 size={12} /> : <Clock size={12} />} {s}
    </span>
  );

  return (
    <div className="space-y-8 mt-2 text-foreground relative h-[calc(100vh-6rem)] flex flex-col">
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 shrink-0">
        <div>
          <h1 className="text-3xl font-bold mb-1 tracking-tight flex items-center gap-3">
            <FileText className="text-primary" size={28} /> Prescriptions
          </h1>
          <p className="text-muted-foreground text-sm font-medium mt-1">Dispense medicines and track what was issued.</p>
        </div>
        {can("prescription:write") && (
          <Link href="/dashboard/patients">
            <Button><Plus size={18} className="mr-2" /> New Prescription</Button>
          </Link>
        )}
      </motion.div>

      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }} className="premium-card p-0 flex flex-col flex-1 min-h-0 overflow-hidden">
        <div className="p-6 border-b border-border flex flex-col sm:flex-row gap-4">
          <div className="relative flex-1">
            <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <input type="text" value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} placeholder="Search by patient name..." maxLength={100} className="w-full pl-10 pr-4 py-2.5 bg-background border border-border rounded-lg focus:outline-none focus:border-primary text-sm" />
          </div>
          <div className="flex gap-1 bg-muted p-1 rounded-lg">
            {([["", "All"], ["Pending", "To dispense"], ["Dispensed", "Dispensed"]] as const).map(([value, label]) => (
              <button key={value || "all"} type="button" onClick={() => { setStatus(value); setPage(1); }} className={`px-3 py-1.5 text-sm font-semibold rounded-md ${status === value ? "bg-card shadow-sm" : "text-muted-foreground"}`}>
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto flex-1">
          <table className="w-full text-left border-collapse whitespace-nowrap">
            <thead className="sticky top-0 bg-muted/80 backdrop-blur-md z-10 border-b border-border text-muted-foreground text-xs uppercase tracking-wider">
              <tr>
                <th className="px-6 py-4 font-semibold">Patient</th>
                <th className="px-6 py-4 font-semibold">Visit</th>
                <th className="px-6 py-4 font-semibold">Medicines</th>
                <th className="px-6 py-4 font-semibold">Status</th>
                <th className="px-6 py-4 font-semibold">Bill</th>
                <th className="px-6 py-4 font-semibold text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {isLoading ? (
                <tr><td colSpan={6} className="py-16 text-center"><Loader2 className="w-8 h-8 animate-spin text-primary mx-auto" /></td></tr>
              ) : prescriptions.length === 0 ? (
                <tr><td colSpan={6} className="py-16 text-center text-muted-foreground">No prescriptions found.</td></tr>
              ) : (
                prescriptions.map((rx) => (
                  <tr key={rx.id} className="hover:bg-muted/30 transition-colors">
                    <td className="px-6 py-4">
                      <span className="font-bold block">{rx.visit.patient.name}</span>
                      <span className="text-xs text-muted-foreground">{rx.visit.patient.phone}</span>
                    </td>
                    <td className="px-6 py-4">
                      <span className="font-semibold block">{formatClinicDate(rx.visit.date, tz)}</span>
                      <span className="text-xs text-muted-foreground">{formatClinicTime(rx.visit.date, tz)} • {rx.visit.doctor || "Unassigned"}</span>
                    </td>
                    <td className="px-6 py-4 text-sm"><span className="font-bold text-primary bg-primary/10 px-2 py-0.5 rounded">{rx.items.length}</span> items</td>
                    <td className="px-6 py-4">{statusBadge(rx.status)}</td>
                    <td className="px-6 py-4 text-sm">
                      {rx.invoice ? (
                        <span>{rx.invoice.invoiceNumber} <span className={`text-xs font-semibold ${rx.invoice.status === "Paid" ? "text-emerald-600" : rx.invoice.status === "Unpaid" ? "text-amber-600" : "text-muted-foreground"}`}>({rx.invoice.status})</span></span>
                      ) : <span className="text-muted-foreground">—</span>}
                    </td>
                    <td className="px-6 py-4 text-right">
                      <button type="button" onClick={() => setSelected(rx)} className="px-4 py-2 text-xs font-bold bg-secondary text-secondary-foreground hover:bg-primary hover:text-primary-foreground rounded-lg transition-colors inline-flex items-center gap-1.5 border border-border">
                        Open <ChevronRight size={14} />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="border-t border-border p-4 flex items-center justify-between bg-muted/20 shrink-0">
          <span className="text-sm text-muted-foreground font-medium">{meta.total} prescriptions</span>
          <div className="flex gap-2">
            <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>Previous</Button>
            <span className="px-3 py-1.5 text-sm font-bold">{page} / {meta.totalPages || 1}</span>
            <Button size="sm" variant="outline" disabled={page >= meta.totalPages} onClick={() => setPage((p) => p + 1)}>Next</Button>
          </div>
        </div>
      </motion.div>

      {/* Details slide-over */}
      <AnimatePresence>
        {selected && (
          <>
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setSelected(null)} className="fixed inset-0 bg-background/80 backdrop-blur-sm z-40" />
            <motion.div initial={{ x: "100%" }} animate={{ x: 0 }} exit={{ x: "100%" }} transition={{ type: "spring", damping: 25, stiffness: 200 }} className="fixed inset-y-0 right-0 w-full md:w-[600px] bg-card border-l border-border shadow-2xl z-50 flex flex-col">
              <div className="p-6 border-b border-border flex justify-between items-center bg-muted/30">
                <div>
                  <div className="flex items-center gap-3 mb-1">
                    <h2 className="text-xl font-bold flex items-center gap-2"><FileText className="text-primary" size={20} /> Prescription</h2>
                    {statusBadge(selected.status)}
                  </div>
                  <p className="text-sm text-muted-foreground">Visit on {formatClinicDate(selected.visit.date, tz)}</p>
                </div>
                <button type="button" aria-label="Close" onClick={() => setSelected(null)} className="p-2 bg-background border border-border rounded-lg text-muted-foreground hover:text-foreground"><X size={20} /></button>
              </div>

              <div className="p-6 flex-1 overflow-y-auto space-y-6">
                <div className="grid grid-cols-2 gap-4">
                  <div className="p-4 rounded-xl border border-border bg-background">
                    <p className="text-xs text-muted-foreground font-semibold uppercase tracking-wider mb-1 flex items-center gap-1"><User size={12} /> Patient</p>
                    <p className="font-bold text-lg truncate">{selected.visit.patient.name}</p>
                    <Link href={`/dashboard/patients/${selected.visit.patient.id}?visit=${selected.visit.id}`} className="text-xs text-primary font-bold hover:underline inline-flex items-center gap-1 mt-1">View profile <ChevronRight size={12} /></Link>
                  </div>
                  <div className="p-4 rounded-xl border border-border bg-background">
                    <p className="text-xs text-muted-foreground font-semibold uppercase tracking-wider mb-1">Doctor</p>
                    <p className="font-bold text-lg">{selected.visit.doctor || "Unassigned"}</p>
                  </div>
                </div>

                {selected.invoice && (
                  <div className="p-4 rounded-xl border border-border bg-muted/30 flex items-center justify-between">
                    <div className="flex items-center gap-2 text-sm">
                      <Receipt size={16} /> {selected.invoice.invoiceNumber} • {formatMoney(selected.invoice.totalAmount)} • <span className="font-semibold">{selected.invoice.status}</span>
                    </div>
                    {selected.invoice.status === "Unpaid" && can("billing:read") && (
                      <Link href={`/dashboard/billing?patient=${selected.visit.patient.id}`} className="text-sm font-semibold text-primary underline">Collect payment</Link>
                    )}
                  </div>
                )}

                {selected.items.length > 0 && (
                  <div>
                    <h3 className="font-bold text-lg mb-3 flex items-center gap-2"><Pill className="text-primary" size={18} /> Medicines</h3>
                    <div className="space-y-3">
                      {selected.items.map((item, idx) => (
                        <div key={item.id ?? idx} className="p-4 rounded-xl border border-border bg-background flex flex-col gap-3">
                          <h4 className="font-bold flex items-center gap-2">
                            <span className="w-6 h-6 rounded-md bg-primary/10 text-primary flex items-center justify-center text-xs font-bold shrink-0">{idx + 1}</span>
                            {item.inventory?.name ?? item.customMedicineName}
                            {!item.inventoryId && <span className="text-[10px] bg-amber-500/20 text-amber-600 px-1.5 py-0.5 rounded font-bold uppercase">Custom</span>}
                          </h4>
                          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 bg-muted/30 p-3 rounded-lg text-sm">
                            <div><span className="block text-[10px] font-bold text-muted-foreground uppercase">Dosage</span>{item.dosage}</div>
                            <div><span className="block text-[10px] font-bold text-muted-foreground uppercase">Duration</span>{item.duration}</div>
                            <div><span className="block text-[10px] font-bold text-primary uppercase">Quantity</span><span className="font-bold">{item.quantity ?? "—"}</span></div>
                            <div><span className="block text-[10px] font-bold text-muted-foreground uppercase">Kala</span>{item.kala || "—"}</div>
                            <div><span className="block text-[10px] font-bold text-muted-foreground uppercase">Anupana</span>{item.anupana || "—"}</div>
                          </div>
                          {item.instructions && <p className="text-xs text-muted-foreground bg-amber-500/5 p-2 rounded border border-amber-500/10"><span className="font-bold">Inst:</span> {item.instructions}</p>}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {(selected.pathya || selected.apathya || selected.vihara) && (
                  <div className="space-y-3">
                    <h3 className="font-bold text-lg">Diet & Lifestyle</h3>
                    {selected.pathya && <p className="p-4 rounded-xl border border-emerald-500/20 bg-emerald-500/5 text-sm"><span className="block text-xs text-emerald-600 font-bold uppercase mb-1">Pathya</span>{selected.pathya}</p>}
                    {selected.apathya && <p className="p-4 rounded-xl border border-red-500/20 bg-red-500/5 text-sm"><span className="block text-xs text-red-600 font-bold uppercase mb-1">Apathya</span>{selected.apathya}</p>}
                    {selected.vihara && <p className="p-4 rounded-xl border border-blue-500/20 bg-blue-500/5 text-sm"><span className="block text-xs text-blue-600 font-bold uppercase mb-1">Vihara</span>{selected.vihara}</p>}
                  </div>
                )}
                {selected.notes && <p className="p-4 rounded-xl border border-border bg-muted/30 text-sm"><span className="block text-xs font-bold uppercase mb-1">Notes</span>{selected.notes}</p>}
              </div>

              <div className="p-6 border-t border-border bg-background flex gap-3 shrink-0">
                {selected.status === "Pending" && can("prescription:dispense") && (
                  <Button className="flex-1 h-12 bg-amber-500 hover:bg-amber-600" onClick={() => setDispenseOpen(true)}>
                    <Banknote size={18} className="mr-2" /> Dispense & Bill
                  </Button>
                )}
                <Link href={`/dashboard/patients/${selected.visit.patient.id}/prescribe?visit=${selected.visit.id}`} className="flex-1">
                  <Button variant="outline" className="w-full h-12">
                    <FileOutput size={16} className="mr-2" /> {selected.status === "Pending" && can("prescription:write") ? "Edit / Print" : "View / Print"}
                  </Button>
                </Link>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {dispenseOpen && selected && (
        <DispenseModal
          prescription={selected}
          onClose={() => setDispenseOpen(false)}
          onDone={(updated) => {
            setDispenseOpen(false);
            setSelected(updated ? { ...selected, ...updated, visit: selected.visit } : null);
            mutate();
          }}
        />
      )}
    </div>
  );
}

function DispenseModal({
  prescription,
  onClose,
  onDone,
}: {
  prescription: PrescriptionListItem;
  onClose: () => void;
  onDone: (updated: Partial<PrescriptionListItem> | null) => void;
}) {
  const [drafts, setDrafts] = useState<Record<string, LineDraft>>(() =>
    Object.fromEntries(
      prescription.items.map((item) => [
        item.id!,
        { quantity: String(item.quantity ?? 0), unitPrice: item.inventoryId ? "" : String(item.unitPrice ?? ""), discount: "", discountType: "flat" as const },
      ]),
    ),
  );
  const [busy, setBusy] = useState(false);
  const keyRef = useRef<{ body: string; key: string } | null>(null);

  const update = (id: string, patch: Partial<LineDraft>) => setDrafts((d) => ({ ...d, [id]: { ...d[id], ...patch } }));

  const lines = prescription.items.map((item) => {
    const d = drafts[item.id!];
    const qty = Number(d.quantity);
    const qtyOk = d.quantity.trim() !== "" && Number.isInteger(qty) && qty >= 0;
    const unit = item.inventoryId ? Number(item.inventory?.price ?? 0) : Number(d.unitPrice || 0);
    const unitOk = Number.isFinite(unit) && unit >= 0;
    const gross = qtyOk && unitOk ? paise(unit) * qty : 0;
    const rawDisc = Number(d.discount || 0);
    const discPaise = !Number.isFinite(rawDisc) || rawDisc < 0 ? -1 : d.discountType === "percent" ? Math.round((gross * Math.min(rawDisc, 100)) / 100) : paise(rawDisc);
    const stock = item.inventory?.stockCount;
    let problem: string | null = null;
    if (!qtyOk) problem = "Quantity must be a whole number (0 to skip)";
    else if (!unitOk) problem = "Enter a valid price";
    else if (discPaise < 0) problem = "Invalid discount";
    else if (discPaise > gross) problem = "Discount larger than price";
    else if (item.inventoryId && stock !== undefined && qty > stock) problem = `Only ${stock} ${item.inventory?.unit ?? ""} in stock`;
    return { item, qty: qtyOk ? qty : 0, unit, gross, discPaise: Math.max(0, discPaise), totalPaise: gross - Math.max(0, discPaise), problem };
  });

  const totalPaise = lines.reduce((s, l) => s + (l.qty > 0 ? l.totalPaise : 0), 0);
  const firstProblem = lines.find((l) => l.problem);

  const submit = async () => {
    if (firstProblem) return toast.error(`${firstProblem.item.inventory?.name ?? firstProblem.item.customMedicineName}: ${firstProblem.problem}`);
    const items = Object.fromEntries(
      lines.map((l) => [
        l.item.id!,
        {
          quantity: l.qty,
          ...(l.discPaise > 0 ? { discount: l.discPaise / 100 } : {}),
          ...(!l.item.inventoryId ? { unitPrice: paise(l.unit) / 100 } : {}),
        },
      ]),
    );
    const bodyText = JSON.stringify(items);
    if (!keyRef.current || keyRef.current.body !== bodyText) keyRef.current = { body: bodyText, key: newIdempotencyKey() };

    setBusy(true);
    try {
      const res = await api.post(`/prescriptions/${prescription.id}/dispense`, { items }, { headers: { "Idempotency-Key": keyRef.current.key } });
      const inv = res.data?.invoice;
      toast.success(inv ? `Dispensed. Invoice ${inv.invoiceNumber} for ${formatMoney(inv.totalAmount)}${inv.status === "Unpaid" ? " — collect it from Billing." : "."}` : "Dispensed (nothing to bill).");
      onDone(res.data?.prescription ?? null);
    } catch (err) {
      const body = apiErrorBody(err);
      if (body.code === "ALREADY_DISPENSED") {
        toast.error("Someone already dispensed this prescription.");
        onDone(null);
        return;
      }
      toast.error(apiErrorMessage(err, "Could not dispense"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open
      title="Dispense & bill"
      width="lg"
      onClose={() => !busy && onClose()}
      footer={
        <div className="flex items-center justify-between w-full gap-4">
          <div>
            <span className="text-xs font-semibold text-muted-foreground uppercase block">Total</span>
            <span className="text-2xl font-bold text-emerald-600">{formatMoney(totalPaise / 100)}</span>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" onClick={onClose} disabled={busy}>Cancel</Button>
            <Button onClick={submit} isLoading={busy} disabled={Boolean(firstProblem)}>
              <CheckCircle2 size={16} className="mr-2" /> Confirm
            </Button>
          </div>
        </div>
      }
    >
      <p className="text-xs text-muted-foreground mb-3">Stock is deducted and an invoice is raised in one step. Inventory prices come from stock and cannot be changed here.</p>
      <table className="w-full text-sm text-left">
        <thead className="text-xs text-muted-foreground uppercase bg-muted/50">
          <tr>
            <th className="px-3 py-2">Medicine</th>
            <th className="px-3 py-2">Qty</th>
            <th className="px-3 py-2">Unit ₹</th>
            <th className="px-3 py-2">Discount</th>
            <th className="px-3 py-2 text-right">Total</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {lines.map(({ item, totalPaise: t, problem, qty }) => {
            const d = drafts[item.id!];
            return (
              <tr key={item.id} className={problem ? "bg-red-500/5" : ""}>
                <td className="px-3 py-3 font-medium">
                  {item.inventory?.name ?? item.customMedicineName}
                  {item.inventoryId ? (
                    <span className="block text-[11px] text-muted-foreground">{item.inventory?.stockCount ?? "?"} {item.inventory?.unit} in stock</span>
                  ) : (
                    <span className="block text-[10px] text-amber-600 font-bold uppercase">Custom — not stocked</span>
                  )}
                  {problem && <span className="block text-[11px] text-red-600 flex items-center gap-1"><AlertTriangle size={11} /> {problem}</span>}
                </td>
                <td className="px-3 py-3">
                  <input type="number" min={0} step={1} value={d.quantity} onChange={(e) => update(item.id!, { quantity: e.target.value })} className="w-16 p-1.5 bg-background border border-border rounded font-bold" />
                </td>
                <td className="px-3 py-3">
                  {item.inventoryId ? (
                    <span className="font-semibold">{formatMoney(item.inventory?.price ?? 0)}</span>
                  ) : (
                    <input type="number" min={0} step="0.01" value={d.unitPrice} onChange={(e) => update(item.id!, { unitPrice: e.target.value })} className="w-20 p-1.5 bg-background border border-border rounded font-bold" />
                  )}
                </td>
                <td className="px-3 py-3">
                  <div className="flex items-center gap-1">
                    <input type="number" min={0} step="0.01" value={d.discount} onChange={(e) => update(item.id!, { discount: e.target.value })} className="w-16 p-1.5 bg-background border border-border rounded" />
                    <select value={d.discountType} onChange={(e) => update(item.id!, { discountType: e.target.value as "flat" | "percent" })} className="p-1.5 bg-background border border-border rounded text-xs">
                      <option value="flat">₹</option>
                      <option value="percent">%</option>
                    </select>
                  </div>
                </td>
                <td className="px-3 py-3 text-right font-bold">{qty > 0 ? formatMoney(t / 100) : <span className="text-muted-foreground font-normal">skipped</span>}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </Modal>
  );
}
