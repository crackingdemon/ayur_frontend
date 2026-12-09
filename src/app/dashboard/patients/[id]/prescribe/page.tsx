"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { motion } from "framer-motion";
import { ArrowLeft, Save, Plus, Trash2, Search, Loader2, Printer, Lock, Receipt } from "lucide-react";
import { toast } from "sonner";
import { usePatient, pickDefaultVisit } from "@/hooks/usePatient";
import { usePrescription } from "@/hooks/usePrescription";
import { useInventorySearch } from "@/hooks/useInventory";
import { useDoctors } from "@/hooks/useDoctors";
import { useAuth } from "@/contexts/AuthContext";
import { api, apiErrorBody, apiErrorMessage, newIdempotencyKey } from "@/lib/api";
import { clinicNow, formatClinicDate, formatMoney } from "@/lib/clinicTime";
import { VisitContextBar, visitLock } from "@/components/VisitContextBar";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import type { Prescription, PrescriptionItem } from "@/types";
import type { PatientProfileData, PatientVisit } from "@/hooks/usePatient";

/** One editable medicine row. `key` is a client-only row id. */
interface Row {
  key: string;
  inventoryId: string | null;
  name: string;
  dosage: string;
  frequency: string;
  kala: string;
  anupana: string;
  duration: string;
  quantity: string; // kept as text while typing; validated on save
  instructions: string;
}

const newKey = () => newIdempotencyKey();

const emptyRow = (): Row => ({
  key: newKey(),
  inventoryId: null,
  name: "",
  dosage: "",
  frequency: "",
  kala: "",
  anupana: "",
  duration: "",
  quantity: "",
  instructions: "",
});

function rowFromItem(item: PrescriptionItem): Row {
  return {
    key: item.id ?? newKey(),
    inventoryId: item.inventoryId ?? null,
    name: item.inventory?.name ?? item.customMedicineName ?? "",
    dosage: item.dosage ?? "",
    frequency: item.frequency ?? "",
    kala: item.kala ?? "",
    anupana: item.anupana ?? "",
    duration: item.duration ?? "",
    quantity: item.quantity ? String(item.quantity) : "",
    instructions: item.instructions ?? "",
  };
}

const isBlankRow = (r: Row) => !r.name.trim() && !r.inventoryId;

export default function PrescribePage() {
  const params = useParams();
  const router = useRouter();
  const patientId = params.id as string;
  const { user } = useAuth();
  const { patient, isLoading: isPatientLoading, refetch } = usePatient(patientId);

  // The visit being prescribed for comes from the URL (?visit=…), never "the first visit in the list".
  const visitParam = useSearchParams().get("visit");

  const visits = useMemo(() => patient?.visits ?? [], [patient]);
  const selectedVisit = useMemo(
    () => (visitParam ? visits.find((v) => v.id === visitParam) ?? null : pickDefaultVisit(visits, user?.id)),
    [visits, visitParam, user?.id],
  );

  const selectVisit = (visitId: string) => {
    router.replace(`/dashboard/patients/${patientId}/prescribe?visit=${visitId}`, { scroll: false });
  };

  const { prescription, isLoading: isRxLoading, savePrescription } = usePrescription(selectedVisit?.id);

  if (isPatientLoading) {
    return (
      <div className="flex items-center justify-center h-[calc(100vh-10rem)]">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!patient) {
    return <div className="flex items-center justify-center h-[calc(100vh-10rem)] text-red-500">Patient not found</div>;
  }

  return (
    <div className="flex flex-col h-[calc(100vh-6rem)] mt-2 text-foreground overflow-y-auto pb-20">
      <div className="no-print">
        <Link href={`/dashboard/patients/${patient.id}${selectedVisit ? `?visit=${selectedVisit.id}` : ""}`} className="inline-flex items-center gap-2 text-sm font-semibold text-muted-foreground hover:text-primary transition-colors mb-4 cursor-pointer">
          <ArrowLeft size={16} /> Back to Profile
        </Link>
        <h1 className="text-3xl font-bold tracking-tight">Prescription Builder</h1>
        <p className="text-muted-foreground font-medium mt-1 mb-4">For {patient.name}</p>
        <VisitContextBar visits={visits} selected={selectedVisit} onSelect={selectVisit} onChanged={() => refetch()} />
      </div>

      {selectedVisit && (isRxLoading ? (
        <div className="flex items-center justify-center py-20"><Loader2 className="w-6 h-6 animate-spin text-primary" /></div>
      ) : (
        // Keyed per visit so switching visits never carries one visit's medicines into another.
        <PrescriptionEditor
          key={selectedVisit.id}
          patient={patient}
          visit={selectedVisit}
          prescription={prescription}
          savePrescription={savePrescription}
          onSaved={() => refetch()}
        />
      ))}
    </div>
  );
}

function PrescriptionEditor({
  patient,
  visit,
  prescription,
  savePrescription,
  onSaved,
}: {
  patient: PatientProfileData;
  visit: PatientVisit;
  prescription: Prescription | null;
  savePrescription: ReturnType<typeof usePrescription>["savePrescription"];
  onSaved: () => void;
}) {
  const { user, role, can, organization } = useAuth();
  const tz = organization?.timezone ?? "Asia/Kolkata";
  const { doctors } = useDoctors();

  const lock = visitLock(visit, user?.id, role);
  const dispensed = prescription?.status === "Dispensed";
  const canWrite = can("prescription:write");
  const readOnly = !canWrite || lock !== null || dispensed;

  const [rows, setRows] = useState<Row[]>(() => (prescription?.items?.length ? prescription.items.map(rowFromItem) : [emptyRow()]));
  const [pathya, setPathya] = useState(prescription?.pathya ?? "");
  const [apathya, setApathya] = useState(prescription?.apathya ?? "");
  const [vihara, setVihara] = useState(prescription?.vihara ?? "");
  const [notes, setNotes] = useState(prescription?.notes ?? "");
  const [followUpDate, setFollowUpDate] = useState(prescription?.followUpDate ? prescription.followUpDate.slice(0, 10) : "");
  const [activeSearchKey, setActiveSearchKey] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);

  // Panchakarma (created once; after that it is managed from the patient's Panchakarma tab)
  const canPk = can("panchakarma:write");
  const [pkEnabled, setPkEnabled] = useState(false);
  const [pkCreated, setPkCreated] = useState(false);
  const [pkName, setPkName] = useState("");
  const [pkStartDate, setPkStartDate] = useState(() => clinicNow(tz).date);
  const [pkDays, setPkDays] = useState<{ dayNumber: number; notes: string }[]>(() =>
    Array.from({ length: 7 }, (_, i) => ({ dayNumber: i + 1, notes: "" })),
  );

  // Consultation fee: recorded as a real invoice (never just printed), only by users who can bill.
  const canBill = can("billing:write");
  const visitDoctor = doctors.find((d) => d.id === visit.doctorId);
  const [billFee, setBillFee] = useState(false);
  const [feeInput, setFeeAmount] = useState<string | null>(null);
  // Until the user types, the fee defaults to the visit doctor's configured fee.
  const feeAmount = feeInput ?? (visitDoctor?.consultationFee != null ? String(visitDoctor.consultationFee) : "");
  const [feeInvoice, setFeeInvoice] = useState<{ invoiceNumber: string | null; totalAmount: number } | null>(null);
  const feeKey = useRef<{ amount: string; key: string } | null>(null);

  const updateRow = (key: string, patch: Partial<Row>) => setRows((prev) => prev.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  const addRow = () => setRows((prev) => [...prev, emptyRow()]);
  const removeRow = (key: string) => setRows((prev) => prev.filter((r) => r.key !== key));

  const filledRows = rows.filter((r) => !isBlankRow(r));

  /** Client-side checks mirror the server schema so the doctor sees which row is wrong. */
  const validate = (): string | null => {
    for (const [i, r] of filledRows.entries()) {
      const label = r.name.trim() || `Row ${i + 1}`;
      if (!r.dosage.trim()) return `${label}: enter the dosage.`;
      if (!r.duration.trim()) return `${label}: enter the duration.`;
      if (r.quantity.trim()) {
        const q = Number(r.quantity);
        if (!Number.isInteger(q) || q < 1) return `${label}: quantity must be a whole number of at least 1.`;
      }
      if (r.inventoryId && !r.quantity.trim()) return `${label}: enter the total quantity to dispense from stock.`;
    }
    if (filledRows.length === 0 && !pathya.trim() && !apathya.trim() && !vihara.trim() && !notes.trim() && !pkEnabled) {
      return "Add at least one medicine or advice before saving.";
    }
    if (pkEnabled && !pkCreated) {
      if (!pkName.trim()) return "Enter a name for the Panchakarma treatment.";
      if (pkDays.length < 1 || pkDays.length > 90) return "Panchakarma length must be 1–90 days.";
    }
    if (billFee && !feeInvoice) {
      const amt = Number(feeAmount);
      if (!Number.isFinite(amt) || amt <= 0) return "Enter a consultation fee greater than ₹0, or untick billing.";
    }
    return null;
  };

  const openConfirm = () => {
    if (readOnly) {
      toast.error("This prescription is read-only for you.");
      return;
    }
    const problem = validate();
    if (problem) {
      toast.error(problem);
      return;
    }
    setConfirmOpen(true);
  };

  const executeSave = async (print: boolean) => {
    setIsSaving(true);
    try {
      await savePrescription({
        pathya: pathya.trim() || undefined,
        apathya: apathya.trim() || undefined,
        vihara: vihara.trim() || undefined,
        notes: notes.trim() || undefined,
        followUpDate: followUpDate || null,
        items: filledRows.map((r) => ({
          id: r.key.slice(0, 64),
          inventoryId: r.inventoryId || undefined,
          customMedicineName: r.inventoryId ? undefined : r.name.trim(),
          dosage: r.dosage.trim(),
          frequency: r.frequency.trim() || undefined,
          kala: r.kala.trim() || undefined,
          anupana: r.anupana.trim() || undefined,
          duration: r.duration.trim(),
          quantity: r.quantity.trim() ? Number(r.quantity) : null,
          instructions: r.instructions.trim() || undefined,
        })),
      });
    } catch (err) {
      toast.error(apiErrorMessage(err, "Could not save the prescription"));
      setIsSaving(false);
      return;
    }
    toast.success("Prescription saved");

    // Follow-on steps are separate requests: report each one, never claim success for a step that failed.
    if (pkEnabled && !pkCreated) {
      try {
        await api.post("/panchakarma", {
          patientId: patient.id,
          visitId: visit.id,
          name: pkName.trim(),
          startDate: pkStartDate,
          totalDays: pkDays.length,
          days: pkDays.map((d) => ({ dayNumber: d.dayNumber, notes: d.notes.trim() || undefined })),
        });
        setPkCreated(true);
        toast.success("Panchakarma treatment created");
      } catch (err) {
        toast.error(apiErrorMessage(err, "Prescription saved, but the Panchakarma treatment could not be created"));
      }
    }

    if (canBill && billFee && !feeInvoice) {
      const amount = Number(feeAmount);
      // One key per amount: a double click never bills twice; changing the amount is a new request.
      if (!feeKey.current || feeKey.current.amount !== feeAmount) feeKey.current = { amount: feeAmount, key: newIdempotencyKey() };
      try {
        const res = await api.post(
          `/billing/patients/${patient.id}/invoice`,
          { items: [{ description: `Consultation${visit.doctor ? ` — ${visit.doctor}` : ""}`, quantity: 1, unitPrice: amount }] },
          { headers: { "Idempotency-Key": feeKey.current.key } },
        );
        setFeeInvoice({ invoiceNumber: res.data?.invoiceNumber ?? null, totalAmount: Number(res.data?.totalAmount ?? amount) });
        toast.success(`Consultation billed${res.data?.invoiceNumber ? ` (${res.data.invoiceNumber})` : ""}. Collect payment from Billing.`);
      } catch (err) {
        const code = apiErrorBody(err).code;
        toast.error(code === "IDEMPOTENCY_IN_PROGRESS" ? "Billing is still processing — check Billing before retrying." : apiErrorMessage(err, "Prescription saved, but the consultation fee could not be billed"));
      }
    }

    setIsSaving(false);
    setConfirmOpen(false);
    onSaved();
    if (print) setTimeout(() => window.print(), 300);
  };

  return (
    <>
      <style jsx global>{`
        @media print {
          body * { visibility: hidden; }
          .print-section, .print-section * { visibility: visible; }
          .print-section { position: absolute; left: 0; top: 0; width: 100%; }
          .no-print { display: none !important; }
        }
      `}</style>

      <div className="no-print">
        {dispensed && (
          <div className="mb-4 p-3 rounded-lg border border-emerald-500/30 bg-emerald-500/5 text-sm text-emerald-700 dark:text-emerald-400 flex items-center gap-2">
            <Lock size={16} /> Already dispensed{prescription?.invoice?.invoiceNumber ? ` (invoice ${prescription.invoice.invoiceNumber}, ${prescription.invoice.status})` : ""}. It can no longer be edited — you can still print it.
          </div>
        )}
        {!canWrite && !dispensed && (
          <div className="mb-4 p-3 rounded-lg border border-border bg-muted/30 text-sm text-muted-foreground flex items-center gap-2">
            <Lock size={16} /> Your role can view prescriptions but not write them.
          </div>
        )}

        <div className="flex justify-end gap-2 mb-6">
          {readOnly ? (
            <Button variant="outline" onClick={() => window.print()} disabled={!prescription}>
              <Printer size={16} className="mr-2" /> Print
            </Button>
          ) : (
            <Button onClick={openConfirm} disabled={isSaving}>
              {isSaving ? <Loader2 size={16} className="animate-spin mr-2" /> : <Save size={16} className="mr-2" />}
              Save prescription
            </Button>
          )}
        </div>

        <fieldset disabled={readOnly} className="contents">
          <div className="space-y-6 max-w-5xl">
            {/* Medicines */}
            <div className="premium-card p-6">
              <div className="flex justify-between items-center mb-6">
                <h2 className="text-xl font-bold">Medicines</h2>
                {!readOnly && (
                  <button type="button" onClick={addRow} className="text-sm bg-primary/10 text-primary px-3 py-1.5 rounded-lg font-bold flex items-center gap-2 hover:bg-primary hover:text-primary-foreground transition-colors cursor-pointer">
                    <Plus size={14} /> Add Medicine
                  </button>
                )}
              </div>
              <div className="space-y-4">
                {rows.map((row) => (
                  <MedicineRow
                    key={row.key}
                    row={row}
                    readOnly={readOnly}
                    onChange={(patch) => updateRow(row.key, patch)}
                    onRemove={() => removeRow(row.key)}
                    isActiveSearch={activeSearchKey === row.key}
                    setActiveSearch={() => setActiveSearchKey(row.key)}
                    clearActiveSearch={() => setActiveSearchKey(null)}
                  />
                ))}
                {rows.length === 0 && (
                  <div className="text-center py-8 text-muted-foreground border-2 border-dashed border-border rounded-xl font-medium">No medicines added.</div>
                )}
              </div>
            </div>

            {/* Panchakarma designer */}
            {canPk && !readOnly && (
              <div className="premium-card p-6">
                <div className="flex justify-between items-center mb-6">
                  <div>
                    <h2 className="text-xl font-bold">Panchakarma Treatment</h2>
                    <p className="text-sm text-muted-foreground mt-1">
                      {pkCreated ? "Created — manage daily progress from the patient's Panchakarma tab." : "Design a multi-day treatment plan, linked to this visit."}
                    </p>
                  </div>
                  {!pkCreated && (
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input type="checkbox" checked={pkEnabled} onChange={(e) => setPkEnabled(e.target.checked)} className="w-5 h-5 rounded border-border cursor-pointer" />
                      <span className="font-semibold text-sm">Add</span>
                    </label>
                  )}
                </div>

                {pkEnabled && !pkCreated && (
                  <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} className="space-y-6">
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-6 p-5 border border-primary/20 bg-primary/5 rounded-xl">
                      <div className="space-y-2">
                        <label className="text-sm font-bold">Treatment Name</label>
                        <input type="text" maxLength={200} placeholder="e.g. Vamana Karma, Basti" value={pkName} onChange={(e) => setPkName(e.target.value)} className="w-full p-3 bg-background border border-border rounded-lg outline-none focus:border-primary" />
                      </div>
                      <div className="space-y-2">
                        <label className="text-sm font-bold">Start Date</label>
                        <input type="date" value={pkStartDate} onChange={(e) => setPkStartDate(e.target.value)} className="w-full p-3 bg-background border border-border rounded-lg outline-none focus:border-primary" />
                      </div>
                      <div className="space-y-2">
                        <label className="text-sm font-bold">Total Days</label>
                        <input
                          type="number"
                          min={1}
                          max={90}
                          value={pkDays.length}
                          onChange={(e) => {
                            const n = Math.min(90, Math.max(1, parseInt(e.target.value, 10) || 1));
                            setPkDays((prev) => Array.from({ length: n }, (_, i) => ({ dayNumber: i + 1, notes: prev[i]?.notes ?? "" })));
                          }}
                          className="w-full p-3 bg-background border border-border rounded-lg outline-none focus:border-primary"
                        />
                      </div>
                    </div>
                    <div className="space-y-3">
                      <h3 className="font-bold text-sm text-muted-foreground uppercase tracking-wider">Daily Protocol</h3>
                      <div className="grid gap-3 max-h-96 overflow-y-auto pr-2">
                        {pkDays.map((day, idx) => (
                          <div key={day.dayNumber} className="flex items-start gap-4 p-3 bg-muted/20 border border-border rounded-lg">
                            <div className="shrink-0 w-16 text-center py-2 bg-secondary rounded text-secondary-foreground font-bold text-sm">Day {day.dayNumber}</div>
                            <input
                              type="text"
                              maxLength={2000}
                              placeholder="Daily instructions, oils to use, diet..."
                              value={day.notes}
                              onChange={(e) => setPkDays((prev) => prev.map((d, i) => (i === idx ? { ...d, notes: e.target.value } : d)))}
                              className="w-full p-2 bg-background border border-border rounded outline-none focus:border-primary text-sm"
                            />
                          </div>
                        ))}
                      </div>
                    </div>
                  </motion.div>
                )}
              </div>
            )}

            {/* Diet & lifestyle */}
            <div className="premium-card p-6">
              <h2 className="text-xl font-bold mb-6">Diet & Lifestyle (Pathya-Apathya)</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-2">
                  <label className="text-sm font-bold uppercase tracking-wider text-emerald-600">Pathya (Recommended Diet)</label>
                  <textarea maxLength={5000} value={pathya} onChange={(e) => setPathya(e.target.value)} placeholder="E.g., Warm water, Moong dal, Light food..." className="w-full h-24 p-4 bg-emerald-500/5 border border-emerald-500/20 rounded-xl focus:border-emerald-500 resize-none" />
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-bold uppercase tracking-wider text-red-600">Apathya (Restricted Diet)</label>
                  <textarea maxLength={5000} value={apathya} onChange={(e) => setApathya(e.target.value)} placeholder="E.g., Curd at night, Spicy food, Cold items..." className="w-full h-24 p-4 bg-red-500/5 border border-red-500/20 rounded-xl focus:border-red-500 resize-none" />
                </div>
              </div>
              <div className="mt-6 space-y-2">
                <label className="text-sm font-bold uppercase tracking-wider text-blue-600">Vihara (Lifestyle Advice)</label>
                <textarea maxLength={5000} value={vihara} onChange={(e) => setVihara(e.target.value)} placeholder="E.g., Wake up before sunrise, Yoga, Avoid day sleep..." className="w-full h-24 p-4 bg-blue-500/5 border border-blue-500/20 rounded-xl focus:border-blue-500 resize-none" />
              </div>
            </div>

            {/* Notes & follow-up */}
            <div className="premium-card p-6 mb-10 grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="md:col-span-2 space-y-2">
                <h2 className="text-xl font-bold">General Notes</h2>
                <textarea maxLength={5000} value={notes} onChange={(e) => setNotes(e.target.value)} className="w-full h-24 p-4 bg-background border border-border rounded-xl focus:border-primary resize-none" />
              </div>
              <div className="space-y-2">
                <h2 className="text-xl font-bold">Follow-up</h2>
                <input type="date" value={followUpDate} min={clinicNow(tz).date} onChange={(e) => setFollowUpDate(e.target.value)} className="w-full p-3 bg-background border border-border rounded-lg outline-none focus:border-primary" />
                {followUpDate && !readOnly && (
                  <button type="button" className="text-xs text-muted-foreground underline" onClick={() => setFollowUpDate("")}>Clear</button>
                )}
              </div>
            </div>
          </div>
        </fieldset>
      </div>

      {/* Confirm save */}
      <Modal
        open={confirmOpen}
        title="Save prescription"
        onClose={() => !isSaving && setConfirmOpen(false)}
        footer={
          <div className="flex gap-3 w-full">
            <Button variant="outline" className="flex-1" onClick={() => executeSave(false)} disabled={isSaving}>
              {isSaving ? <Loader2 size={16} className="animate-spin mr-2" /> : <Save size={16} className="mr-2" />} Save
            </Button>
            <Button className="flex-1" onClick={() => executeSave(true)} disabled={isSaving}>
              {isSaving ? <Loader2 size={16} className="animate-spin mr-2" /> : <Printer size={16} className="mr-2" />} Save & Print
            </Button>
          </div>
        }
      >
        <div className="space-y-4 text-sm">
          <ul className="list-disc pl-5 space-y-1 text-muted-foreground">
            <li>Patient: {patient.name}</li>
            <li>Visit: {formatClinicDate(visit.date, tz)} — {visit.doctor || "Unassigned"}</li>
            <li>Medicines: {filledRows.length}</li>
            {pkEnabled && !pkCreated && <li>Panchakarma: {pkName.trim()} ({pkDays.length} days)</li>}
            {followUpDate && <li>Follow-up: {formatClinicDate(`${followUpDate}T12:00:00Z`, "UTC")}</li>}
          </ul>
          {canBill && (
            <div className="p-4 bg-muted/30 border border-border rounded-xl space-y-3">
              {feeInvoice ? (
                <p className="flex items-center gap-2 font-medium"><Receipt size={16} /> Consultation already billed{feeInvoice.invoiceNumber ? ` (${feeInvoice.invoiceNumber})` : ""}: {formatMoney(feeInvoice.totalAmount)}</p>
              ) : (
                <>
                  <label className="flex items-center gap-2 font-semibold cursor-pointer">
                    <input type="checkbox" checked={billFee} onChange={(e) => setBillFee(e.target.checked)} className="w-4 h-4" />
                    Bill a consultation fee now
                  </label>
                  {billFee && (
                    <div className="flex items-center gap-2">
                      <span className="font-bold">₹</span>
                      <input type="number" min={1} step="0.01" value={feeAmount} onChange={(e) => setFeeAmount(e.target.value)} className="w-32 p-2 bg-background border border-border rounded-lg font-bold outline-none focus:border-primary" />
                      <span className="text-xs text-muted-foreground">Creates an unpaid invoice; collect it from Billing.</span>
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </div>
      </Modal>

      {/* Print layout — hidden on screen */}
      <div className="print-section hidden print:block bg-white text-black p-8 max-w-4xl mx-auto">
        <div className="text-center border-b-2 border-black pb-4 mb-6">
          <h1 className="text-3xl font-bold uppercase tracking-widest">{organization?.name ?? "Clinic"}</h1>
          {organization?.address && <p className="text-sm">{organization.address}</p>}
        </div>
        <div className="flex justify-between mb-8 text-sm">
          <div>
            <p><span className="font-bold">Patient:</span> {patient.name}</p>
            <p><span className="font-bold">Age/Gender:</span> {patient.age} / {patient.gender}</p>
            <p><span className="font-bold">Phone:</span> {patient.phone}</p>
          </div>
          <div className="text-right">
            <p><span className="font-bold">Visit date:</span> {formatClinicDate(visit.date, tz)}</p>
            <p><span className="font-bold">Doctor:</span> {visit.doctor || "—"}</p>
            {visitDoctor?.registrationNumber && <p><span className="font-bold">Reg. No:</span> {visitDoctor.registrationNumber}</p>}
          </div>
        </div>
        <div className="mb-8">
          <h2 className="text-xl font-bold border-b border-black mb-4 uppercase">Prescription (Rx)</h2>
          <table className="w-full text-left text-sm mb-4">
            <thead>
              <tr className="border-b border-black">
                <th className="py-2">Medicine</th>
                <th className="py-2">Dosage</th>
                <th className="py-2">Time</th>
                <th className="py-2">Anupana</th>
                <th className="py-2">Duration</th>
                <th className="py-2">Qty</th>
              </tr>
            </thead>
            <tbody>
              {filledRows.map((r) => (
                <tr key={r.key} className="border-b border-gray-300">
                  <td className="py-2 font-bold">{r.name}{r.instructions ? <span className="block font-normal text-xs">{r.instructions}</span> : null}</td>
                  <td className="py-2">{r.dosage}</td>
                  <td className="py-2">{r.kala}</td>
                  <td className="py-2">{r.anupana}</td>
                  <td className="py-2">{r.duration}</td>
                  <td className="py-2">{r.quantity}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {(pathya || apathya || vihara) && (
          <div className="mb-8 text-sm">
            <h2 className="text-lg font-bold border-b border-black mb-2 uppercase">Diet & Lifestyle</h2>
            {pathya && <p className="mb-1"><span className="font-bold">Pathya (Recommended):</span> {pathya}</p>}
            {apathya && <p className="mb-1"><span className="font-bold">Apathya (Avoid):</span> {apathya}</p>}
            {vihara && <p className="mb-1"><span className="font-bold">Vihara:</span> {vihara}</p>}
          </div>
        )}
        {notes && <p className="mb-6 text-sm"><span className="font-bold">Notes:</span> {notes}</p>}
        <div className="mt-12 flex justify-between items-end border-t-2 border-black pt-4">
          <div className="text-sm">
            {followUpDate && <p><span className="font-bold">Follow-up:</span> {formatClinicDate(`${followUpDate}T12:00:00Z`, "UTC")}</p>}
          </div>
          <div className="text-center">
            <div className="w-40 border-b border-black mb-1"></div>
            <p className="text-xs uppercase">Doctor&apos;s Signature</p>
          </div>
        </div>
      </div>
    </>
  );
}

interface InventoryHit {
  id: string;
  name: string;
  type?: string;
  unit?: string;
  stockCount?: number;
}

function MedicineRow({
  row,
  readOnly,
  onChange,
  onRemove,
  isActiveSearch,
  setActiveSearch,
  clearActiveSearch,
}: {
  row: Row;
  readOnly: boolean;
  onChange: (patch: Partial<Row>) => void;
  onRemove: () => void;
  isActiveSearch: boolean;
  setActiveSearch: () => void;
  clearActiveSearch: () => void;
}) {
  const [searchQuery, setSearchQuery] = useState(row.name);
  const { results, isLoading } = useInventorySearch(isActiveSearch && !readOnly ? searchQuery.trim() : "");
  const hits = results as InventoryHit[];

  const field = (key: keyof Row, label: string, placeholder: string, required = false) => (
    <div className="space-y-1">
      <label className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">
        {label}{required && <span className="text-red-500"> *</span>}
      </label>
      <input
        type="text"
        placeholder={placeholder}
        maxLength={key === "instructions" ? 1000 : key === "duration" ? 100 : 200}
        value={row[key] as string}
        onChange={(e) => onChange({ [key]: e.target.value } as Partial<Row>)}
        className="w-full p-2 bg-background border border-border rounded text-sm outline-none focus:border-primary"
      />
    </div>
  );

  return (
    <div className="p-4 border border-border rounded-xl bg-muted/20 flex flex-col gap-4 relative">
      <div className="flex items-start justify-between gap-4">
        <div className="flex-1 relative">
          <label className="text-xs font-semibold text-muted-foreground uppercase mb-1 block">
            Medicine {row.inventoryId ? <span className="ml-1 normal-case text-emerald-600">• from inventory</span> : row.name ? <span className="ml-1 normal-case text-amber-600">• custom (not stocked)</span> : null}
          </label>
          <div className="relative">
            <Search className="absolute left-3 top-2.5 text-muted-foreground" size={16} />
            <input
              type="text"
              placeholder="Search inventory or type a custom name"
              maxLength={200}
              value={searchQuery}
              onFocus={setActiveSearch}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                // Typing breaks the link to an inventory item: it is now a custom medicine until one is picked.
                onChange({ name: e.target.value, inventoryId: null });
              }}
              className="w-full pl-9 pr-4 py-2 bg-background border border-border rounded-lg text-sm font-medium outline-none focus:border-primary"
            />
          </div>
          {isActiveSearch && !readOnly && searchQuery.trim().length > 0 && (
            <div className="absolute z-50 top-full left-0 right-0 mt-1 bg-card border border-border rounded-lg shadow-xl max-h-48 overflow-y-auto">
              {isLoading && <div className="p-3 text-center text-xs text-muted-foreground">Searching...</div>}
              {!isLoading && (
                <div className="p-3 text-sm cursor-pointer hover:bg-muted font-medium text-primary border-b border-border" onClick={clearActiveSearch}>
                  Use &quot;{searchQuery.trim()}&quot; as a custom medicine
                </div>
              )}
              {hits.map((res) => (
                <div
                  key={res.id}
                  className="p-3 text-sm cursor-pointer hover:bg-muted font-medium flex justify-between items-center border-b border-border last:border-0"
                  onClick={() => {
                    setSearchQuery(res.name);
                    onChange({ name: res.name, inventoryId: res.id });
                    clearActiveSearch();
                  }}
                >
                  <span>{res.name}</span>
                  <span className="text-xs text-muted-foreground">
                    {res.type}
                    {res.stockCount !== undefined && ` • ${res.stockCount} ${res.unit ?? ""} in stock`}
                  </span>
                </div>
              ))}
            </div>
          )}
          {isActiveSearch && <div className="fixed inset-0 z-40" onClick={clearActiveSearch} />}
        </div>
        {!readOnly && (
          <button type="button" onClick={onRemove} aria-label="Remove medicine" className="mt-6 text-red-500 hover:bg-red-500/10 p-2 rounded-lg transition-colors cursor-pointer">
            <Trash2 size={18} />
          </button>
        )}
      </div>

      <div className="grid grid-cols-2 md:grid-cols-6 gap-3">
        {field("dosage", "Dosage", "1-0-1", true)}
        {field("kala", "Kala (Time)", "Before food")}
        {field("anupana", "Anupana (Vehicle)", "Warm water")}
        {field("duration", "Duration", "7 days", true)}
        <div className="space-y-1">
          <label className="text-[10px] font-bold text-primary uppercase tracking-wider" title="Total units to dispense from stock">
            Total Qty{row.inventoryId && <span className="text-red-500"> *</span>}
          </label>
          <input
            type="number"
            min={1}
            step={1}
            placeholder="14"
            value={row.quantity}
            onChange={(e) => onChange({ quantity: e.target.value })}
            className="w-full p-2 bg-primary/5 border border-primary/20 rounded text-sm outline-none focus:border-primary font-bold"
          />
        </div>
        {field("instructions", "Instructions", "Chew well")}
      </div>
    </div>
  );
}
