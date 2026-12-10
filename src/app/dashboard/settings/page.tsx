"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { Building2, User, Mail, ShieldCheck, KeyRound, CalendarClock, Pencil, Plus } from "lucide-react";
import { toast } from "sonner";
import { mutate as globalMutate } from "swr";
import { useAuth, ROLE_LABELS, type FacilitySummary } from "@/contexts/AuthContext";
import { useFacilities } from "@/hooks/useFacilities";
import { api, apiErrorMessage } from "@/lib/api";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { ScheduleModal } from "@/components/ScheduleModal";
import { TeamManagement } from "./TeamManagement";

function timeZones(): string[] {
  try {
    const intl = Intl as unknown as { supportedValuesOf?: (k: string) => string[] };
    const list = intl.supportedValuesOf?.("timeZone");
    if (list?.length) return list;
  } catch {
    /* older browsers */
  }
  return ["Asia/Kolkata", "Asia/Dubai", "Asia/Singapore", "Europe/London", "America/New_York", "UTC"];
}

export default function SettingsPage() {
  const { user, organization, role, can, activeFacilityId, refresh } = useAuth();
  const { facilities, createFacility, switchFacility, isLoading } = useFacilities();
  const [branchModal, setBranchModal] = useState<{ mode: "create" } | { mode: "edit"; facility: FacilitySummary } | null>(null);
  const [myHours, setMyHours] = useState(false);

  if (!user || !organization) return null; // layout shows the loading state

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Settings</h1>
        <p className="text-muted-foreground mt-1">Clinic profile, your account, branches and team.</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="md:col-span-2 space-y-6">
          <ClinicProfileCard canEdit={can("org:manage")} onSaved={refresh} />

          {/* My account */}
          <div className="bg-card rounded-2xl border border-border overflow-hidden shadow-sm">
            <div className="p-6 border-b border-border flex items-center gap-4 bg-muted/30">
              <div className="h-16 w-16 rounded-full bg-blue-500/10 flex items-center justify-center text-blue-500 border border-blue-500/20">
                <User size={28} />
              </div>
              <div>
                <h2 className="text-xl font-bold">My Account</h2>
                <p className="text-sm text-muted-foreground">{role ? ROLE_LABELS[role] : ""}{user.isClinician ? " • Clinician" : ""}</p>
              </div>
            </div>
            <div className="p-6 space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                <ReadOnlyField icon={User} label="Full Name" value={user.name} />
                <ReadOnlyField icon={Mail} label="Email Address" value={user.email} />
              </div>
              {user.isClinician && (
                <Button variant="outline" onClick={() => setMyHours(true)}>
                  <CalendarClock size={16} className="mr-2" /> My working hours & leave
                </Button>
              )}
              <ChangePasswordForm />
            </div>
          </div>

          {/* Branches */}
          <div className="bg-card rounded-2xl border border-border overflow-hidden shadow-sm">
            <div className="p-6 border-b border-border flex justify-between items-center bg-muted/30">
              <div className="flex items-center gap-4">
                <div className="h-16 w-16 rounded-full bg-emerald-500/10 flex items-center justify-center text-emerald-600 border border-emerald-500/20">
                  <Building2 size={28} />
                </div>
                <div>
                  <h2 className="text-xl font-bold">Branches</h2>
                  <p className="text-sm text-muted-foreground">Branches you can access</p>
                </div>
              </div>
              {can("facility:manage") && (
                <Button onClick={() => setBranchModal({ mode: "create" })}>
                  <Plus size={16} className="mr-1" /> Add Branch
                </Button>
              )}
            </div>
            <div className="divide-y divide-border">
              {isLoading ? (
                <div className="p-8 text-center text-muted-foreground">Loading branches...</div>
              ) : facilities.length === 0 ? (
                <div className="p-8 text-center text-muted-foreground">You do not have access to any branch yet. Ask your clinic admin.</div>
              ) : (
                facilities.map((fac) => (
                  <div key={fac.id} className="p-4 sm:p-6 flex items-center justify-between gap-4 hover:bg-muted/30 transition-colors">
                    <div>
                      <h4 className="font-bold text-lg flex items-center gap-2">
                        {fac.name}
                        {fac.onlineBooking === false && (
                          <Link href="/dashboard/online-requests" className="px-2 py-0.5 rounded-full bg-muted text-muted-foreground text-[11px] font-semibold hover:text-foreground">
                            Hidden from booking page
                          </Link>
                        )}
                      </h4>
                      <p className="text-sm text-muted-foreground">{[fac.type || "Clinic", fac.address].filter(Boolean).join(" • ")}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      {can("facility:manage") && (
                        <Button size="sm" variant="outline" onClick={() => setBranchModal({ mode: "edit", facility: fac })}>
                          <Pencil size={12} className="mr-1" /> Edit
                        </Button>
                      )}
                      {fac.id === activeFacilityId ? (
                        <span className="px-3 py-1 bg-primary/10 text-primary text-xs font-bold uppercase rounded-full">Active</span>
                      ) : (
                        <Button size="sm" variant="outline" onClick={() => switchFacility(fac.id)}>Switch</Button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {can("staff:read") && <TeamManagement />}
        </motion.div>

        <motion.div initial={{ opacity: 0, x: 10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.1 }} className="space-y-6">
          <div className="bg-primary/5 rounded-2xl border border-primary/20 p-6 space-y-3">
            <div className="flex items-center gap-3">
              <ShieldCheck className="text-primary" size={24} />
              <h3 className="font-bold text-lg text-primary">Data protection</h3>
            </div>
            <ul className="text-sm text-muted-foreground list-disc pl-5 space-y-1">
              <li>Every record belongs to this clinic only; the server checks it on each request.</li>
              <li>Staff see only the branches they are given.</li>
              <li>Changes to patients, prescriptions, bills and staff are recorded in the audit log.</li>
            </ul>
            {can("audit:read") && (
              <Link href="/dashboard/audit" className="inline-block text-sm font-semibold text-primary underline">Open audit log</Link>
            )}
          </div>
        </motion.div>
      </div>

      {branchModal && (
        <BranchModal
          initial={branchModal.mode === "edit" ? branchModal.facility : null}
          onClose={() => setBranchModal(null)}
          onCreate={createFacility}
          onUpdated={async () => {
            await Promise.all([globalMutate("/facilities"), refresh()]);
          }}
        />
      )}
      {myHours && <ScheduleModal open userId={user.id} name={user.name} onClose={() => setMyHours(false)} />}
    </div>
  );
}

function ReadOnlyField({ icon: Icon, label, value }: { icon: typeof User; label: string; value: string }) {
  return (
    <div className="space-y-1">
      <label className="text-xs font-bold text-muted-foreground uppercase tracking-wider">{label}</label>
      <div className="flex items-center gap-2 p-3 bg-muted/50 rounded-lg border border-border">
        <Icon size={16} className="text-muted-foreground" />
        <span className="font-medium">{value}</span>
      </div>
    </div>
  );
}

function ClinicProfileCard({ canEdit, onSaved }: { canEdit: boolean; onSaved: () => Promise<void> }) {
  const { organization } = useAuth();
  const zones = useMemo(() => timeZones(), []);
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(organization?.name ?? "");
  const [address, setAddress] = useState(organization?.address ?? "");
  const [timezone, setTimezone] = useState(organization?.timezone ?? "Asia/Kolkata");
  const [saving, setSaving] = useState(false);
  if (!organization) return null;

  const startEdit = () => {
    setName(organization.name);
    setAddress(organization.address ?? "");
    setTimezone(organization.timezone);
    setEditing(true);
  };

  const save = async () => {
    if (!name.trim()) return toast.error("Clinic name is required");
    if (timezone !== organization.timezone && !confirm("Changing the time zone changes what counts as 'today' for appointments, revenue and reports. Continue?")) return;
    setSaving(true);
    try {
      await api.patch("/organization", { name: name.trim(), address: address.trim() || null, timezone });
      await onSaved();
      toast.success("Clinic details saved");
      setEditing(false);
    } catch (err) {
      toast.error(apiErrorMessage(err, "Could not save clinic details"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="bg-card rounded-2xl border border-border overflow-hidden shadow-sm">
      <div className="p-6 border-b border-border flex items-center justify-between gap-4 bg-muted/30">
        <div className="flex items-center gap-4">
          <div className="h-16 w-16 rounded-full bg-primary/10 flex items-center justify-center text-primary border border-primary/20">
            <Building2 size={28} />
          </div>
          <div>
            <h2 className="text-xl font-bold">{organization.name}</h2>
            <p className="text-sm text-muted-foreground">Public booking link: <span className="font-mono text-xs">/{organization.slug}/book</span></p>
          </div>
        </div>
        {canEdit && !editing && (
          <Button size="sm" variant="outline" onClick={startEdit}><Pencil size={12} className="mr-1" /> Edit</Button>
        )}
      </div>
      <div className="p-6">
        {editing ? (
          <div className="space-y-4">
            <div>
              <label className="text-xs font-bold text-muted-foreground uppercase tracking-wider block mb-1">Clinic Name</label>
              <input maxLength={120} value={name} onChange={(e) => setName(e.target.value)} className="premium-input w-full" />
            </div>
            <div>
              <label className="text-xs font-bold text-muted-foreground uppercase tracking-wider block mb-1">Address</label>
              <input maxLength={300} value={address} onChange={(e) => setAddress(e.target.value)} className="premium-input w-full" />
            </div>
            <div>
              <label className="text-xs font-bold text-muted-foreground uppercase tracking-wider block mb-1">Time zone</label>
              <select value={timezone} onChange={(e) => setTimezone(e.target.value)} className="premium-input w-full">
                {!zones.includes(timezone) && <option value={timezone}>{timezone}</option>}
                {zones.map((z) => <option key={z} value={z}>{z}</option>)}
              </select>
            </div>
            <div className="flex gap-2 justify-end">
              <Button variant="outline" onClick={() => setEditing(false)} disabled={saving}>Cancel</Button>
              <Button onClick={save} isLoading={saving}>Save</Button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 text-sm">
            <div><p className="text-xs font-bold text-muted-foreground uppercase tracking-wider mb-1">Clinic Name</p><p className="font-medium">{organization.name}</p></div>
            <div><p className="text-xs font-bold text-muted-foreground uppercase tracking-wider mb-1">Address</p><p className="font-medium">{organization.address || "—"}</p></div>
            <div><p className="text-xs font-bold text-muted-foreground uppercase tracking-wider mb-1">Time zone</p><p className="font-medium">{organization.timezone}</p></div>
          </div>
        )}
      </div>
    </div>
  );
}

function ChangePasswordForm() {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirmPw, setConfirmPw] = useState("");
  const [saving, setSaving] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (next.length < 8) return toast.error("New password must be at least 8 characters");
    if (next !== confirmPw) return toast.error("The new passwords do not match");
    if (next === current) return toast.error("Choose a password different from the current one");
    setSaving(true);
    try {
      const res = await api.post("/auth/change-password", { currentPassword: current, newPassword: next });
      toast.success(res.data?.message ?? "Password changed");
      setCurrent("");
      setNext("");
      setConfirmPw("");
    } catch (err) {
      toast.error(apiErrorMessage(err, "Could not change the password"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={submit} className="border-t border-border pt-6 space-y-3">
      <h3 className="font-bold flex items-center gap-2"><KeyRound size={16} /> Change password</h3>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <input type="password" required autoComplete="current-password" placeholder="Current password" maxLength={128} value={current} onChange={(e) => setCurrent(e.target.value)} className="premium-input w-full" />
        <input type="password" required minLength={8} autoComplete="new-password" placeholder="New password (min 8)" maxLength={128} value={next} onChange={(e) => setNext(e.target.value)} className="premium-input w-full" />
        <input type="password" required minLength={8} autoComplete="new-password" placeholder="Repeat new password" maxLength={128} value={confirmPw} onChange={(e) => setConfirmPw(e.target.value)} className="premium-input w-full" />
      </div>
      <p className="text-xs text-muted-foreground">Other devices signed in to your account are signed out.</p>
      <Button type="submit" isLoading={saving} disabled={!current || !next || !confirmPw}>Change password</Button>
    </form>
  );
}

function BranchModal({
  initial,
  onClose,
  onCreate,
  onUpdated,
}: {
  initial: FacilitySummary | null;
  onClose: () => void;
  onCreate: ReturnType<typeof useFacilities>["createFacility"];
  onUpdated: () => Promise<void>;
}) {
  const [name, setName] = useState(initial?.name ?? "");
  const [type, setType] = useState(initial?.type ?? "");
  const [address, setAddress] = useState(initial?.address ?? "");
  const [phone, setPhone] = useState("");
  const [saving, setSaving] = useState(false);

  const save = async () => {
    if (!name.trim()) return toast.error("Branch name is required");
    const body = {
      name: name.trim(),
      ...(type.trim() ? { type: type.trim() } : {}),
      ...(address.trim() ? { address: address.trim() } : {}),
      ...(phone.trim() ? { phone: phone.trim() } : {}),
    };
    setSaving(true);
    try {
      if (initial) {
        await api.patch(`/facilities/${initial.id}`, body);
        await onUpdated();
        toast.success("Branch updated");
        onClose();
      } else if (await onCreate(body)) {
        onClose();
      }
    } catch (err) {
      toast.error(apiErrorMessage(err, "Could not save the branch"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open
      title={initial ? `Edit ${initial.name}` : "Add branch"}
      onClose={() => !saving && onClose()}
      width="sm"
      footer={
        <div className="flex gap-3 w-full">
          <Button variant="outline" className="flex-1" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button className="flex-1" onClick={save} isLoading={saving}>Save</Button>
        </div>
      }
    >
      <div className="space-y-3">
        <div>
          <label className="text-xs font-semibold block mb-1">Name</label>
          <input maxLength={120} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Panchakarma Centre" className="premium-input w-full" />
        </div>
        <div>
          <label className="text-xs font-semibold block mb-1">Type</label>
          <input maxLength={40} value={type} onChange={(e) => setType(e.target.value)} placeholder="Clinic" className="premium-input w-full" />
        </div>
        <div>
          <label className="text-xs font-semibold block mb-1">Address</label>
          <input maxLength={300} value={address} onChange={(e) => setAddress(e.target.value)} className="premium-input w-full" />
        </div>
        <div>
          <label className="text-xs font-semibold block mb-1">Phone{initial ? " (leave blank to keep)" : ""}</label>
          <input maxLength={30} value={phone} onChange={(e) => setPhone(e.target.value)} className="premium-input w-full" />
        </div>
        {!initial && <p className="text-xs text-muted-foreground">Admins see every branch. Give other staff access from Team & Staff.</p>}
      </div>
    </Modal>
  );
}
