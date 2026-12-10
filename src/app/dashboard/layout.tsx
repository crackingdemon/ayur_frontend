"use client";

import { ReactNode, useEffect } from "react";
import { Activity, Calendar, Inbox, LayoutDashboard, Package, Settings, Users, LogOut, Loader2, CreditCard, Pill, ScrollText } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { toast } from "sonner";
import { useAuth, ROLE_LABELS, type Permission } from "@/contexts/AuthContext";
import { apiErrorMessage } from "@/lib/api";
import { useNewRequestCount } from "@/hooks/useNewRequestCount";

const sidebarLinks: { name: string; href: string; icon: typeof LayoutDashboard; permission?: Permission }[] = [
  { name: "Overview", href: "/dashboard", icon: LayoutDashboard, permission: "dashboard:read" },
  { name: "Appointments", href: "/dashboard/appointments", icon: Calendar, permission: "appointment:read" },
  { name: "Online Requests", href: "/dashboard/online-requests", icon: Inbox, permission: "booking-request:read" },
  { name: "Patients", href: "/dashboard/patients", icon: Users, permission: "patient:read" },
  { name: "Panchakarma", href: "/dashboard/panchakarma", icon: Activity, permission: "panchakarma:read" },
  { name: "Prescriptions", href: "/dashboard/prescriptions", icon: Pill, permission: "prescription:read" },
  { name: "Inventory", href: "/dashboard/inventory", icon: Package, permission: "inventory:read" },
  { name: "Billing", href: "/dashboard/billing", icon: CreditCard, permission: "billing:read" },
  { name: "Audit Log", href: "/dashboard/audit", icon: ScrollText, permission: "audit:read" },
  { name: "Settings", href: "/dashboard/settings", icon: Settings },
];

export default function DashboardLayout({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { me, user, organization, role, facilities, activeFacilityId, setActiveFacility, switchOrganization, can, logout, isAuthenticated, isLoading } =
    useAuth();
  const newRequests = useNewRequestCount(isAuthenticated && can("booking-request:read"));

  useEffect(() => {
    if (!isLoading && !isAuthenticated) router.push("/login");
  }, [isLoading, isAuthenticated, router]);

  if (isLoading || !isAuthenticated) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  const links = sidebarLinks.filter((l) => !l.permission || can(l.permission));
  const memberships = me?.memberships ?? [];

  const onBranchChange = async (value: string) => {
    try {
      await setActiveFacility(value === "all" ? null : value);
    } catch (err) {
      toast.error(apiErrorMessage(err, "Could not switch branch."));
    }
  };

  const onClinicChange = async (organizationId: string) => {
    if (organizationId === organization?.id) return;
    try {
      await switchOrganization(organizationId);
    } catch (err) {
      toast.error(apiErrorMessage(err, "Could not switch clinic."));
    }
  };

  return (
    <div className="min-h-screen bg-background flex text-foreground">
      <aside className="w-64 border-r border-border bg-card flex flex-col fixed h-full z-20">
        <div className="p-6">
          <Link href="/dashboard">
            <h2 className="text-xl font-bold text-foreground cursor-pointer flex items-center gap-2">
              <div className="w-6 h-6 rounded bg-primary text-primary-foreground flex items-center justify-center text-xs">
                {organization?.name?.charAt(0).toUpperCase()}
              </div>
              <span className="truncate">{organization?.name}</span>
            </h2>
          </Link>

          {memberships.length > 1 && (
            <div className="mt-2 text-xs">
              <label className="sr-only" htmlFor="clinic-switch">Clinic</label>
              <select
                id="clinic-switch"
                value={organization?.id}
                onChange={(e) => onClinicChange(e.target.value)}
                className="w-full bg-muted/50 border border-border rounded p-1 text-muted-foreground outline-none focus:ring-1 focus:ring-primary"
              >
                {memberships.map((m) => (
                  <option key={m.organizationId} value={m.organizationId}>
                    {m.organizationName} ({ROLE_LABELS[m.role]})
                  </option>
                ))}
              </select>
            </div>
          )}

          {facilities.length > 1 ? (
            <div className="mt-2 text-xs">
              <label className="sr-only" htmlFor="branch-switch">Branch</label>
              <select
                id="branch-switch"
                value={activeFacilityId ?? "all"}
                onChange={(e) => onBranchChange(e.target.value)}
                className="w-full bg-muted/50 border border-border rounded p-1 text-muted-foreground outline-none focus:ring-1 focus:ring-primary"
              >
                <option value="all">All my branches</option>
                {facilities.map((f) => (
                  <option key={f.id} value={f.id}>{f.name}</option>
                ))}
              </select>
            </div>
          ) : facilities.length === 1 ? (
            <p className="mt-2 text-xs text-muted-foreground truncate">Branch: {facilities[0].name}</p>
          ) : (
            <p className="mt-2 text-xs text-amber-600">No branch assigned. Ask your admin for access.</p>
          )}
        </div>

        <nav className="flex-1 px-4 space-y-1 overflow-y-auto mt-4">
          {links.map((link) => {
            const isActive = link.href === "/dashboard" ? pathname === link.href : pathname.startsWith(link.href);
            return (
              <Link key={link.name} href={link.href}>
                <div
                  className={`flex items-center gap-3 px-3 py-2.5 rounded-lg transition-colors text-sm font-medium ${
                    isActive ? "bg-primary text-primary-foreground shadow-sm" : "text-muted-foreground hover:bg-muted hover:text-foreground"
                  }`}
                >
                  <link.icon size={18} />
                  <span>{link.name}</span>
                  {link.href === "/dashboard/online-requests" && newRequests > 0 && (
                    <span
                      aria-label={`${newRequests} new`}
                      className={`ml-auto min-w-5 px-1.5 py-0.5 rounded-full text-[11px] font-bold text-center tabular-nums ${
                        isActive ? "bg-primary-foreground text-primary" : "bg-primary text-primary-foreground"
                      }`}
                    >
                      {newRequests > 99 ? "99+" : newRequests}
                    </span>
                  )}
                </div>
              </Link>
            );
          })}
        </nav>

        <div className="p-4 mt-auto border-t border-border">
          <button
            onClick={logout}
            className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground transition-colors text-sm font-medium cursor-pointer mb-2"
          >
            <LogOut size={18} />
            <span>Sign Out</span>
          </button>
          <div className="p-3 rounded-lg bg-muted border border-border flex items-center gap-3">
            <div className="w-8 h-8 rounded-full bg-primary flex items-center justify-center text-primary-foreground font-bold text-xs">
              {user?.name.charAt(0).toUpperCase()}
            </div>
            <div className="overflow-hidden">
              <p className="text-sm font-semibold text-foreground truncate">{user?.name}</p>
              <p className="text-xs text-muted-foreground">
                {role ? ROLE_LABELS[role] : ""}
                {me?.isClinician && role !== "DOCTOR" ? " · Clinician" : ""}
              </p>
            </div>
          </div>
        </div>
      </aside>

      <main className="flex-1 ml-64 p-8 relative min-h-screen bg-background">
        <div className="max-w-6xl mx-auto pb-12">{children}</div>
      </main>
    </div>
  );
}
