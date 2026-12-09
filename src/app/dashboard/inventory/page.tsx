"use client";

import { useEffect, useState } from "react";
import useSWR from "swr";
import { motion } from "framer-motion";
import { Package, Search, Plus, AlertCircle, Loader2, Filter, History, Pencil, ArrowUpDown } from "lucide-react";
import { toast } from "sonner";
import { useInventoryList } from "@/hooks/useInventoryList";
import { useAuth } from "@/contexts/AuthContext";
import { api, apiErrorMessage } from "@/lib/api";
import { formatClinicDateTime, formatMoney } from "@/lib/clinicTime";
import { AddMedicineModal } from "@/components/forms/AddMedicineModal";
import { EmptyState } from "@/components/ui/EmptyState";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import type { InventoryItem, Paginated } from "@/types";

const LOW_STOCK = 20;
const ADJUST_TYPES = [
  { value: "RESTOCK", label: "Restock (received)", sign: 1 },
  { value: "EXPIRED", label: "Expired / damaged (remove)", sign: -1 },
  { value: "ADJUSTMENT", label: "Stock count correction", sign: 0 },
] as const;

export default function InventoryPage() {
  const { can, organization } = useAuth();
  const canWrite = can("inventory:write");
  const [searchTerm, setSearchTerm] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [page, setPage] = useState(1);
  const [filterStatus, setFilterStatus] = useState("");
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [adjusting, setAdjusting] = useState<InventoryItem | null>(null);
  const [editing, setEditing] = useState<InventoryItem | null>(null);
  const [ledgerFor, setLedgerFor] = useState<InventoryItem | null>(null);

  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedSearch(searchTerm.trim());
      setPage(1);
    }, 400);
    return () => clearTimeout(handler);
  }, [searchTerm]);

  const { inventory, meta, isLoading, mutate } = useInventoryList(page, 15, debouncedSearch, filterStatus);
  // Server-side count, not "low items on this page".
  const { data: lowStock, mutate: mutateLow } = useSWR<Paginated<InventoryItem>>("/inventory?status=low_stock&limit=1", (url: string) => api.get(url).then((r) => r.data));
  const refresh = () => {
    mutate();
    mutateLow();
  };

  const statusBadge = (stock: number) => {
    if (stock === 0) return <span className="px-2.5 py-1 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 bg-red-500/10 text-red-600 border border-red-500/20"><AlertCircle size={12} /> Out of stock</span>;
    if (stock < LOW_STOCK) return <span className="px-2.5 py-1 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 bg-amber-500/10 text-amber-600 border border-amber-500/20"><AlertCircle size={12} /> Low</span>;
    return <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-500/10 text-emerald-600 border border-emerald-500/20">In stock</span>;
  };

  return (
    <div className="space-y-8 mt-2 text-foreground relative h-[calc(100vh-6rem)] flex flex-col">
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 shrink-0">
        <div>
          <h1 className="text-3xl font-bold mb-1 tracking-tight flex items-center gap-3"><Package className="text-primary" size={28} /> Pharmacy Inventory</h1>
          <p className="text-muted-foreground text-sm font-medium mt-1">Stock and prices for the branches you can access.</p>
        </div>
        {canWrite && (
          <Button onClick={() => setIsAddModalOpen(true)}><Plus size={18} className="mr-2" /> Add Medicine</Button>
        )}
      </motion.div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 shrink-0">
        <div className="premium-card p-5 border-l-4 border-l-primary flex items-center gap-4">
          <Package size={24} className="text-primary" />
          <div>
            <p className="text-sm font-bold text-muted-foreground uppercase tracking-wider">{debouncedSearch || filterStatus ? "Matching items" : "Total items"}</p>
            <p className="text-2xl font-black">{meta.total}</p>
          </div>
        </div>
        <button type="button" onClick={() => { setFilterStatus("low_stock"); setPage(1); }} className="premium-card p-5 border-l-4 border-l-amber-500 flex items-center gap-4 text-left">
          <AlertCircle size={24} className="text-amber-500" />
          <div>
            <p className="text-sm font-bold text-muted-foreground uppercase tracking-wider">Below {LOW_STOCK} units</p>
            <p className="text-2xl font-black">{lowStock?.meta.total ?? "—"}</p>
          </div>
        </button>
      </div>

      <div className="premium-card p-0 flex flex-col flex-1 min-h-0 overflow-hidden">
        <div className="p-6 border-b border-border flex flex-col sm:flex-row justify-between items-center gap-4">
          <div className="relative w-full sm:w-96">
            <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <input type="text" value={searchTerm} maxLength={100} onChange={(e) => setSearchTerm(e.target.value)} placeholder="Search medicines by name..." className="w-full pl-10 pr-4 py-2 bg-background border border-border rounded-lg focus:outline-none focus:border-primary text-sm font-medium" />
          </div>
          <button
            type="button"
            onClick={() => { setFilterStatus(filterStatus === "low_stock" ? "" : "low_stock"); setPage(1); }}
            className={`px-4 py-2 font-bold border rounded-lg text-sm flex items-center gap-2 ${filterStatus === "low_stock" ? "bg-amber-500/20 border-amber-500/30 text-amber-700" : "bg-muted border-border"}`}
          >
            <Filter size={16} /> Low stock only
          </button>
        </div>

        {inventory.length === 0 && !isLoading ? (
          <EmptyState
            icon={Package}
            title="No medicines found"
            description={debouncedSearch || filterStatus ? "No items match your filters." : "Add a medicine to get started."}
            action={canWrite && !debouncedSearch && !filterStatus ? <Button onClick={() => setIsAddModalOpen(true)}>Add first medicine</Button> : undefined}
          />
        ) : (
          <div className="overflow-x-auto flex-1">
            <table className="w-full text-left border-collapse whitespace-nowrap">
              <thead className="sticky top-0 bg-muted/80 backdrop-blur-md z-10 border-b border-border text-muted-foreground text-xs uppercase tracking-wider">
                <tr>
                  <th className="px-6 py-4 font-bold">Medicine</th>
                  <th className="px-6 py-4 font-bold">Type</th>
                  <th className="px-6 py-4 font-bold">Branch</th>
                  <th className="px-6 py-4 font-bold">Stock</th>
                  <th className="px-6 py-4 font-bold">Price</th>
                  <th className="px-6 py-4 font-bold">Status</th>
                  <th className="px-6 py-4 font-bold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {isLoading ? (
                  <tr><td colSpan={7} className="py-16 text-center"><Loader2 className="w-8 h-8 animate-spin text-primary mx-auto" /></td></tr>
                ) : (
                  (inventory as InventoryItem[]).map((item) => (
                    <tr key={item.id} className="hover:bg-muted/30 transition-colors">
                      <td className="px-6 py-4 font-bold">{item.name}</td>
                      <td className="px-6 py-4"><span className="text-xs font-semibold bg-secondary text-secondary-foreground px-2 py-1 rounded-md">{item.type}</span></td>
                      <td className="px-6 py-4 text-sm text-muted-foreground">{item.facility?.name ?? "All branches"}</td>
                      <td className="px-6 py-4">
                        <span className={`font-black text-lg ${item.stockCount < LOW_STOCK ? "text-amber-500" : ""}`}>{item.stockCount}</span>
                        <span className="text-xs text-muted-foreground ml-1">{item.unit}</span>
                      </td>
                      <td className="px-6 py-4 font-bold">{formatMoney(item.price)}</td>
                      <td className="px-6 py-4">{statusBadge(item.stockCount)}</td>
                      <td className="px-6 py-4 text-right space-x-1">
                        {canWrite && (
                          <>
                            <Button size="sm" variant="outline" onClick={() => setAdjusting(item)}><ArrowUpDown size={12} className="mr-1" /> Adjust</Button>
                            <Button size="sm" variant="outline" onClick={() => setEditing(item)} aria-label={`Edit ${item.name}`}><Pencil size={12} /></Button>
                          </>
                        )}
                        <Button size="sm" variant="outline" onClick={() => setLedgerFor(item)} aria-label={`Stock history of ${item.name}`}><History size={12} /></Button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        <div className="border-t border-border p-4 flex items-center justify-between bg-muted/20 shrink-0">
          <span className="text-sm text-muted-foreground font-medium">{meta.total} items</span>
          <div className="flex gap-2">
            <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>Previous</Button>
            <span className="px-3 py-1.5 text-sm font-bold">{page} / {meta.totalPages || 1}</span>
            <Button size="sm" variant="outline" disabled={page >= meta.totalPages} onClick={() => setPage((p) => p + 1)}>Next</Button>
          </div>
        </div>
      </div>

      <AddMedicineModal isOpen={isAddModalOpen} onClose={() => setIsAddModalOpen(false)} onAdd={() => { refresh(); setIsAddModalOpen(false); }} />
      {adjusting && <AdjustStockModal item={adjusting} onClose={() => setAdjusting(null)} onDone={() => { setAdjusting(null); refresh(); }} />}
      {editing && <EditItemModal item={editing} onClose={() => setEditing(null)} onDone={() => { setEditing(null); refresh(); }} />}
      {ledgerFor && <LedgerModal item={ledgerFor} tz={organization?.timezone ?? "Asia/Kolkata"} onClose={() => setLedgerFor(null)} />}
    </div>
  );
}

function AdjustStockModal({ item, onClose, onDone }: { item: InventoryItem; onClose: () => void; onDone: () => void }) {
  const [type, setType] = useState<(typeof ADJUST_TYPES)[number]["value"]>("RESTOCK");
  const [qty, setQty] = useState("");
  const [direction, setDirection] = useState<1 | -1>(1);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);

  const def = ADJUST_TYPES.find((t) => t.value === type)!;
  const sign = def.sign === 0 ? direction : def.sign;
  const n = Number(qty);
  const valid = Number.isInteger(n) && n > 0;
  const change = valid ? sign * n : 0;
  const after = item.stockCount + change;

  const submit = async () => {
    if (!valid) return toast.error("Enter a whole number greater than 0");
    if (after < 0) return toast.error(`Only ${item.stockCount} ${item.unit} in stock`);
    if (reason.trim().length < 3) return toast.error("Give a reason (at least 3 characters)");
    setBusy(true);
    try {
      await api.post(`/inventory/${item.id}/adjust`, { change, type, reason: reason.trim() });
      toast.success(`${item.name}: stock now ${after} ${item.unit}`);
      onDone();
    } catch (err) {
      toast.error(apiErrorMessage(err, "Could not adjust stock"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open
      title={`Adjust stock — ${item.name}`}
      width="sm"
      onClose={() => !busy && onClose()}
      footer={
        <div className="flex gap-2 w-full">
          <Button variant="outline" className="flex-1" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button className="flex-1" onClick={submit} isLoading={busy} disabled={!valid || after < 0 || reason.trim().length < 3}>Save</Button>
        </div>
      }
    >
      <div className="space-y-4 text-sm">
        <div>
          <label className="block text-xs font-semibold mb-1">What happened?</label>
          <select value={type} onChange={(e) => setType(e.target.value as typeof type)} className="premium-input w-full">
            {ADJUST_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
          </select>
        </div>
        {def.sign === 0 && (
          <div className="flex gap-2">
            <Button size="sm" variant={direction === 1 ? "primary" : "outline"} onClick={() => setDirection(1)}>Add</Button>
            <Button size="sm" variant={direction === -1 ? "primary" : "outline"} onClick={() => setDirection(-1)}>Remove</Button>
          </div>
        )}
        <div>
          <label className="block text-xs font-semibold mb-1">Quantity ({item.unit})</label>
          <input type="number" min={1} step={1} value={qty} onChange={(e) => setQty(e.target.value)} className="premium-input w-full" />
        </div>
        <div>
          <label className="block text-xs font-semibold mb-1">Reason (kept in the stock history)</label>
          <input type="text" maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} placeholder={type === "RESTOCK" ? "Supplier invoice no." : "Why the count changed"} className="premium-input w-full" />
        </div>
        <p className={after < 0 ? "text-red-600 font-semibold" : "text-muted-foreground"}>
          {item.stockCount} → <span className="font-bold">{valid ? after : "?"}</span> {item.unit}
        </p>
      </div>
    </Modal>
  );
}

function EditItemModal({ item, onClose, onDone }: { item: InventoryItem; onClose: () => void; onDone: () => void }) {
  const [name, setName] = useState(item.name);
  const [type, setType] = useState(item.type);
  const [unit, setUnit] = useState(item.unit);
  const [price, setPrice] = useState(String(item.price));
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    const p = Number(price);
    if (!name.trim() || !type.trim() || !unit.trim()) return toast.error("Name, type and unit are required");
    if (!Number.isFinite(p) || p < 0) return toast.error("Enter a valid price");
    const patch: Record<string, unknown> = {};
    if (name.trim() !== item.name) patch.name = name.trim();
    if (type.trim() !== item.type) patch.type = type.trim();
    if (unit.trim() !== item.unit) patch.unit = unit.trim();
    if (Math.round(p * 100) !== Math.round(Number(item.price) * 100)) patch.price = Math.round(p * 100) / 100;
    if (Object.keys(patch).length === 0) return onClose();
    setBusy(true);
    try {
      await api.patch(`/inventory/${item.id}`, patch);
      toast.success("Medicine updated");
      onDone();
    } catch (err) {
      toast.error(apiErrorMessage(err, "Could not update the medicine"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open
      title={`Edit — ${item.name}`}
      width="sm"
      onClose={() => !busy && onClose()}
      footer={
        <div className="flex gap-2 w-full">
          <Button variant="outline" className="flex-1" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button className="flex-1" onClick={submit} isLoading={busy}>Save</Button>
        </div>
      }
    >
      <div className="space-y-3 text-sm">
        <div><label className="block text-xs font-semibold mb-1">Name</label><input maxLength={200} value={name} onChange={(e) => setName(e.target.value)} className="premium-input w-full" /></div>
        <div><label className="block text-xs font-semibold mb-1">Type</label><input maxLength={60} value={type} onChange={(e) => setType(e.target.value)} className="premium-input w-full" /></div>
        <div><label className="block text-xs font-semibold mb-1">Unit</label><input maxLength={30} value={unit} onChange={(e) => setUnit(e.target.value)} className="premium-input w-full" /></div>
        <div><label className="block text-xs font-semibold mb-1">Price per unit (₹)</label><input type="number" min={0} step="0.01" value={price} onChange={(e) => setPrice(e.target.value)} className="premium-input w-full" /></div>
        <p className="text-xs text-muted-foreground">Price changes apply to future dispenses only; existing invoices keep their price. Stock is changed with “Adjust”.</p>
      </div>
    </Modal>
  );
}

interface LedgerRow {
  id: string;
  type: string;
  quantityChange: number;
  reason: string | null;
  createdAt: string;
  user: { id: string; name: string } | null;
}

function LedgerModal({ item, tz, onClose }: { item: InventoryItem; tz: string; onClose: () => void }) {
  const [page, setPage] = useState(1);
  const { data, isLoading } = useSWR<Paginated<LedgerRow>>(`/inventory/${item.id}/ledger?page=${page}&limit=20`, (url: string) => api.get(url).then((r) => r.data));
  return (
    <Modal open title={`Stock history — ${item.name}`} width="lg" onClose={onClose}>
      {isLoading || !data ? (
        <div className="flex justify-center p-8"><Loader2 className="animate-spin text-primary" /></div>
      ) : data.data.length === 0 ? (
        <p className="text-sm text-muted-foreground">No stock movements recorded.</p>
      ) : (
        <>
          <table className="w-full text-sm">
            <thead className="text-xs text-muted-foreground uppercase">
              <tr><th className="text-left py-2">When</th><th className="text-left">Type</th><th className="text-right">Change</th><th className="text-left pl-4">Reason</th><th className="text-left">By</th></tr>
            </thead>
            <tbody className="divide-y divide-border">
              {data.data.map((r) => (
                <tr key={r.id}>
                  <td className="py-2">{formatClinicDateTime(r.createdAt, tz)}</td>
                  <td>{r.type}</td>
                  <td className={`text-right font-bold ${r.quantityChange < 0 ? "text-red-600" : "text-emerald-600"}`}>{r.quantityChange > 0 ? "+" : ""}{r.quantityChange}</td>
                  <td className="pl-4 text-muted-foreground max-w-[220px] truncate" title={r.reason ?? ""}>{r.reason ?? "—"}</td>
                  <td>{r.user?.name ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="flex justify-end gap-2 mt-4">
            <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Newer</Button>
            <Button size="sm" variant="outline" disabled={page >= data.meta.totalPages} onClick={() => setPage((p) => p + 1)}>Older</Button>
          </div>
        </>
      )}
    </Modal>
  );
}
