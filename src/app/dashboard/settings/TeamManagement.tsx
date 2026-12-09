"use client";

import { useState } from "react";
import { Users, UserPlus, Building2, CalendarClock, Pencil } from "lucide-react";
import { toast } from "sonner";
import { useStaff, type NewStaffInput } from "@/hooks/useStaff";
import { useFacilities } from "@/hooks/useFacilities";
import { useAuth, ROLE_LABELS } from "@/contexts/AuthContext";
import { formatMoney } from "@/lib/clinicTime";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { ScheduleModal } from "@/components/ScheduleModal";
import type { StaffMember } from "@/types";

type Role = StaffMember["role"];
const ROLES: Role[] = ["ADMIN", "DOCTOR", "RECEPTIONIST", "PHARMACIST"];

const blankStaff = (): NewStaffInput => ({ name: "", email: "", password: "", role: "DOCTOR", isClinician: true, facilityIds: [] });

export function TeamManagement() {
  const { user, can } = useAuth();
  const canManage = can("staff:manage");
  const canSchedule = can("schedule:manage");
  const { staff, isLoading, addStaff, updateStaff, toggleFacilityAccess } = useStaff();
  const { facilities } = useFacilities();

  const [showAdd, setShowAdd] = useState(false);
  const [newStaff, setNewStaff] = useState<NewStaffInput>(blankStaff);
  const [fee, setFee] = useState("");
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<StaffMember | null>(null);
  const [scheduleFor, setScheduleFor] = useState<StaffMember | null>(null);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newStaff.password.length < 8) return toast.error("Password must be at least 8 characters");
    const feeNum = fee.trim() ? Number(fee) : undefined;
    if (feeNum !== undefined && (!Number.isFinite(feeNum) || feeNum < 0)) return toast.error("Enter a valid consultation fee");
    setAdding(true);
    const ok = await addStaff({
      ...newStaff,
      name: newStaff.name.trim(),
      email: newStaff.email.trim(),
      registrationNumber: newStaff.registrationNumber?.trim() || undefined,
      specialization: newStaff.specialization?.trim() || undefined,
      ...(newStaff.role === "ADMIN" ? { facilityIds: undefined } : {}),
      ...(feeNum !== undefined ? { consultationFee: feeNum } : {}),
    } as NewStaffInput);
    setAdding(false);
    if (ok) {
      setShowAdd(false);
      setNewStaff(blankStaff());
      setFee("");
    }
  };

  const changeRole = async (m: StaffMember, role: Role) => {
    if (role === m.role) return;
    if (role === "ADMIN" && !confirm(`Make ${m.name} an admin? Admins can see and change everything in this clinic, including billing and staff.`)) return;
    await updateStaff(m.id, { role });
  };

  const toggleStatus = async (m: StaffMember) => {
    const suspend = m.status === "ACTIVE";
    if (suspend && !confirm(`Suspend ${m.name}? They are signed out everywhere immediately and cannot sign in to this clinic.`)) return;
    await updateStaff(m.id, { status: suspend ? "SUSPENDED" : "ACTIVE" });
  };

  return (
    <div className="bg-card rounded-2xl border border-border overflow-hidden shadow-sm mt-6">
      <div className="p-6 border-b border-border flex justify-between items-center bg-muted/30">
        <div className="flex items-center gap-4">
          <div className="h-16 w-16 rounded-full bg-indigo-500/10 flex items-center justify-center text-indigo-600 border border-indigo-500/20">
            <Users size={28} />
          </div>
          <div>
            <h2 className="text-xl font-bold">Team & Staff</h2>
            <p className="text-sm text-muted-foreground">Roles, branch access, working hours</p>
          </div>
        </div>
        {canManage && (
          <Button onClick={() => setShowAdd(true)}>
            <UserPlus size={16} className="mr-2" /> Add Staff
          </Button>
        )}
      </div>

      <div className="divide-y divide-border">
        {isLoading ? (
          <div className="p-8 text-center text-muted-foreground">Loading staff...</div>
        ) : staff.length === 0 ? (
          <div className="p-8 text-center text-muted-foreground">No staff members found.</div>
        ) : (
          staff.map((m) => {
            const isSelf = m.id === user?.id;
            const suspended = m.status === "SUSPENDED";
            return (
              <div key={m.id} className={`p-4 sm:p-6 space-y-4 ${suspended ? "opacity-60" : ""}`}>
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                  <div>
                    <h4 className="font-bold text-lg">
                      {m.name} {isSelf && <span className="text-xs font-medium text-muted-foreground">(you)</span>}
                    </h4>
                    <div className="flex items-center gap-2 mt-1 flex-wrap">
                      <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-primary/10 text-primary border border-primary/20">{ROLE_LABELS[m.role] ?? m.role}</span>
                      {m.isClinician && <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-700 border border-emerald-500/20">Clinician</span>}
                      {suspended && <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-red-500/10 text-red-600 border border-red-500/20">Suspended</span>}
                      <span className="text-sm text-muted-foreground">{m.email}</span>
                    </div>
                    {(m.specialization || m.registrationNumber || m.consultationFee != null) && (
                      <p className="text-xs text-muted-foreground mt-1">
                        {[m.specialization, m.registrationNumber && `Reg. ${m.registrationNumber}`, m.consultationFee != null && `Fee ${formatMoney(m.consultationFee)}`].filter(Boolean).join(" • ")}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-2 flex-wrap">
                    {canManage && (
                      <>
                        <select
                          aria-label={`Role of ${m.name}`}
                          value={m.role}
                          disabled={isSelf}
                          title={isSelf ? "You cannot change your own role" : undefined}
                          onChange={(e) => changeRole(m, e.target.value as Role)}
                          className="premium-input h-8 py-0 text-xs"
                        >
                          {ROLES.map((r) => <option key={r} value={r}>{ROLE_LABELS[r] ?? r}</option>)}
                        </select>
                        <Button size="sm" variant="outline" onClick={() => setEditing(m)}>
                          <Pencil size={12} className="mr-1" /> Profile
                        </Button>
                        {!isSelf && (
                          <Button size="sm" variant={suspended ? "secondary" : "outline"} onClick={() => toggleStatus(m)} className={suspended ? "" : "text-red-600"}>
                            {suspended ? "Reactivate" : "Suspend"}
                          </Button>
                        )}
                      </>
                    )}
                    {m.isClinician && (canSchedule || isSelf) && (
                      <Button size="sm" variant="outline" onClick={() => setScheduleFor(m)}>
                        <CalendarClock size={12} className="mr-1" /> Hours & leave
                      </Button>
                    )}
                  </div>
                </div>

                <div>
                  <p className="text-xs font-bold text-muted-foreground uppercase mb-2">Branch Access</p>
                  {m.allFacilities ? (
                    <span className="text-xs text-muted-foreground">All branches (admin)</span>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      {facilities.map((fac) => {
                        const has = m.facilityAccess.some((f) => f.facilityId === fac.id);
                        return (
                          <label
                            key={fac.id}
                            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors ${canManage ? "cursor-pointer" : "cursor-default"} ${has ? "bg-primary/10 border-primary/30 text-primary" : "bg-muted border-border text-muted-foreground"}`}
                          >
                            <input type="checkbox" className="hidden" checked={has} disabled={!canManage} onChange={(e) => toggleFacilityAccess(m.id, fac.id, e.target.checked)} />
                            <Building2 size={12} /> {fac.name}
                          </label>
                        );
                      })}
                      {m.facilityAccess.length === 0 && <span className="text-xs text-amber-600">No branch yet — this person cannot see any patients.</span>}
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Add staff */}
      <Modal
        open={showAdd}
        title="Add staff member"
        onClose={() => !adding && setShowAdd(false)}
        footer={
          <div className="flex gap-3 w-full">
            <Button variant="outline" className="flex-1" onClick={() => setShowAdd(false)} disabled={adding}>Cancel</Button>
            <Button className="flex-1" type="submit" form="add-staff-form" isLoading={adding}>Create account</Button>
          </div>
        }
      >
        <form id="add-staff-form" onSubmit={handleAdd} className="space-y-4">
          <p className="text-xs text-muted-foreground">If this email already has a VaidyaOS account, that account is added to your clinic and its password is not changed.</p>
          <div>
            <label className="text-sm font-semibold block mb-1">Full name</label>
            <input required maxLength={120} type="text" value={newStaff.name} onChange={(e) => setNewStaff({ ...newStaff, name: e.target.value })} className="premium-input w-full" />
          </div>
          <div>
            <label className="text-sm font-semibold block mb-1">Email</label>
            <input required maxLength={254} type="email" value={newStaff.email} onChange={(e) => setNewStaff({ ...newStaff, email: e.target.value })} className="premium-input w-full" />
          </div>
          <div>
            <label className="text-sm font-semibold block mb-1">Temporary password (min 8 characters)</label>
            <input required minLength={8} maxLength={128} type="password" autoComplete="new-password" value={newStaff.password} onChange={(e) => setNewStaff({ ...newStaff, password: e.target.value })} className="premium-input w-full" />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="text-sm font-semibold block mb-1">Role</label>
              <select
                value={newStaff.role}
                onChange={(e) => {
                  const role = e.target.value as Role;
                  setNewStaff({ ...newStaff, role, isClinician: role === "DOCTOR" ? true : newStaff.isClinician && role === "ADMIN" });
                }}
                className="premium-input w-full"
              >
                {ROLES.map((r) => <option key={r} value={r}>{ROLE_LABELS[r] ?? r}</option>)}
              </select>
            </div>
            <label className="flex items-center gap-2 text-sm font-semibold mt-6">
              <input type="checkbox" checked={Boolean(newStaff.isClinician)} onChange={(e) => setNewStaff({ ...newStaff, isClinician: e.target.checked })} />
              Sees patients (clinician)
            </label>
          </div>
          {newStaff.isClinician && (
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="text-xs font-semibold block mb-1">Reg. number</label>
                <input maxLength={60} value={newStaff.registrationNumber ?? ""} onChange={(e) => setNewStaff({ ...newStaff, registrationNumber: e.target.value })} className="premium-input w-full" />
              </div>
              <div>
                <label className="text-xs font-semibold block mb-1">Specialization</label>
                <input maxLength={120} value={newStaff.specialization ?? ""} onChange={(e) => setNewStaff({ ...newStaff, specialization: e.target.value })} className="premium-input w-full" />
              </div>
              <div>
                <label className="text-xs font-semibold block mb-1">Fee (₹)</label>
                <input type="number" min={0} step="0.01" value={fee} onChange={(e) => setFee(e.target.value)} className="premium-input w-full" />
              </div>
            </div>
          )}
          {newStaff.role !== "ADMIN" && (
            <div>
              <label className="text-sm font-semibold block mb-1">Branches</label>
              <div className="flex flex-wrap gap-2">
                {facilities.map((fac) => {
                  const on = newStaff.facilityIds?.includes(fac.id) ?? false;
                  return (
                    <label key={fac.id} className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer ${on ? "bg-primary/10 border-primary/30 text-primary" : "bg-muted border-border text-muted-foreground"}`}>
                      <input
                        type="checkbox"
                        className="hidden"
                        checked={on}
                        onChange={(e) =>
                          setNewStaff({
                            ...newStaff,
                            facilityIds: e.target.checked ? [...(newStaff.facilityIds ?? []), fac.id] : (newStaff.facilityIds ?? []).filter((id) => id !== fac.id),
                          })
                        }
                      />
                      <Building2 size={12} /> {fac.name}
                    </label>
                  );
                })}
              </div>
              {(newStaff.facilityIds?.length ?? 0) === 0 && <p className="text-xs text-amber-600 mt-1">Pick at least one branch, or this person will not see any patients.</p>}
            </div>
          )}
        </form>
      </Modal>

      {editing && <EditProfileModal member={editing} onClose={() => setEditing(null)} onSave={updateStaff} />}
      {scheduleFor && <ScheduleModal open userId={scheduleFor.id} name={scheduleFor.name} onClose={() => setScheduleFor(null)} />}
    </div>
  );
}

function EditProfileModal({
  member,
  onClose,
  onSave,
}: {
  member: StaffMember;
  onClose: () => void;
  onSave: ReturnType<typeof useStaff>["updateStaff"];
}) {
  const [isClinician, setIsClinician] = useState(member.isClinician);
  const [registrationNumber, setRegistrationNumber] = useState(member.registrationNumber ?? "");
  const [specialization, setSpecialization] = useState(member.specialization ?? "");
  const [fee, setFee] = useState(member.consultationFee != null ? String(member.consultationFee) : "");
  const [saving, setSaving] = useState(false);

  const save = async () => {
    const feeNum = fee.trim() ? Number(fee) : null;
    if (feeNum !== null && (!Number.isFinite(feeNum) || feeNum < 0)) return toast.error("Enter a valid consultation fee");
    if (!isClinician && member.isClinician && !confirm(`${member.name} will no longer be bookable for appointments. Continue?`)) return;
    setSaving(true);
    const ok = await onSave(member.id, {
      isClinician,
      registrationNumber: registrationNumber.trim() || null,
      specialization: specialization.trim() || null,
      consultationFee: feeNum,
    });
    setSaving(false);
    if (ok) onClose();
  };

  return (
    <Modal
      open
      title={`Profile — ${member.name}`}
      onClose={() => !saving && onClose()}
      width="sm"
      footer={
        <div className="flex gap-3 w-full">
          <Button variant="outline" className="flex-1" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button className="flex-1" onClick={save} isLoading={saving}>Save</Button>
        </div>
      }
    >
      <div className="space-y-4">
        <label className="flex items-center gap-2 text-sm font-semibold">
          <input type="checkbox" checked={isClinician} onChange={(e) => setIsClinician(e.target.checked)} />
          Sees patients (clinician)
        </label>
        <div>
          <label className="text-xs font-semibold block mb-1">Registration number</label>
          <input maxLength={60} value={registrationNumber} onChange={(e) => setRegistrationNumber(e.target.value)} className="premium-input w-full" />
        </div>
        <div>
          <label className="text-xs font-semibold block mb-1">Specialization</label>
          <input maxLength={120} value={specialization} onChange={(e) => setSpecialization(e.target.value)} className="premium-input w-full" />
        </div>
        <div>
          <label className="text-xs font-semibold block mb-1">Consultation fee (₹)</label>
          <input type="number" min={0} step="0.01" value={fee} onChange={(e) => setFee(e.target.value)} className="premium-input w-full" />
        </div>
      </div>
    </Modal>
  );
}
