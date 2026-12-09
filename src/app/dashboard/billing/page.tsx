"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Search, Plus, CreditCard, ShoppingCart, Loader2, Trash2, Receipt, Ban } from "lucide-react";
import { toast } from "sonner";
import { usePatients } from "@/hooks/usePatients";
import { usePendingBills, type PendingBills } from "@/hooks/useBilling";
import { useAuth } from "@/contexts/AuthContext";
import { api, apiErrorBody, apiErrorMessage, newIdempotencyKey } from "@/lib/api";
import { formatClinicDate, formatMoney } from "@/lib/clinicTime";
import { EmptyState } from "@/components/ui/EmptyState";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { PAYMENT_METHODS } from "@/types";

type PaymentMethod = (typeof PAYMENT_METHODS)[number];
type UnpaidInvoice = PendingBills["unpaidInvoices"][number];
type UnbilledRx = PendingBills["unbilledPrescriptions"][number];

interface CartLine {
  key: string;
  description: string;
  quantity: number;
  /** Rupees. For inventory lines this is the displayed stock price; the server re-prices it. */
  unitPrice: number;
  discount: number;
  inventoryId?: string;
}

interface SelectedPatient {
  id: string;
  name: string;
  phone: string;
}

/** Money is compared in paise, exactly like the server, so float drift can never cause a mismatch. */
const paise = (rupees: number) => Math.round(rupees * 100);
const lineTotalPaise = (l: CartLine) => paise(l.unitPrice) * l.quantity - paise(l.discount);

export default function BillingPage() {
  const { can, organization } = useAuth();
  const tz = organization?.timezone ?? "Asia/Kolkata";
  const canWrite = can("billing:write");

  const [searchQuery, setSearchQuery] = useState("");
  const { patients, isLoading: isLoadingPatients } = usePatients(searchQuery);
  const [selected, setSelected] = useState<SelectedPatient | null>(null);
  const { bills, isLoading: isLoadingBills, mutate } = usePendingBills(selected?.id ?? null);

  // Deep link: /dashboard/billing?patient=<id>
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("patient");
    if (!id) return;
    api
      .get(`/patients/${id}`)
      .then((r) => setSelected({ id: r.data.id, name: r.data.name, phone: r.data.phone }))
      .catch(() => toast.error("That patient could not be opened."));
  }, []);

  const [cart, setCart] = useState<CartLine[]>([]);
  const [cartRxId, setCartRxId] = useState<string | null>(null);
  const [method, setMethod] = useState<PaymentMethod>("Cash");
  const [isProcessing, setIsProcessing] = useState(false);
  const checkoutKey = useRef<{ body: string; key: string } | null>(null);

  const [customDesc, setCustomDesc] = useState("");
  const [customPrice, setCustomPrice] = useState("");
  const [customQty, setCustomQty] = useState("1");

  const resetCart = () => {
    setCart([]);
    setCartRxId(null);
    checkoutKey.current = null;
  };

  const choosePatient = (p: SelectedPatient | null) => {
    setSelected(p);
    resetCart();
  };

  const addCustomItem = () => {
    const price = Number(customPrice);
    const qty = Number(customQty);
    if (!customDesc.trim()) return toast.error("Enter a description");
    if (!Number.isFinite(price) || price < 0) return toast.error("Enter a valid price");
    if (!Number.isInteger(qty) || qty < 1) return toast.error("Quantity must be a whole number of at least 1");
    setCart((c) => [...c, { key: newIdempotencyKey(), description: customDesc.trim().slice(0, 200), unitPrice: price, quantity: qty, discount: 0 }]);
    setCustomDesc("");
    setCustomPrice("");
    setCustomQty("1");
  };

  const updateLine = (key: string, patch: Partial<CartLine>) => setCart((c) => c.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  const removeLine = (key: string) => setCart((c) => c.filter((l) => l.key !== key));

  /** Legacy: prescriptions dispensed before automatic invoicing. One prescription per invoice. */
  const loadPrescription = (rx: UnbilledRx) => {
    if (cartRxId && cartRxId !== rx.id) return toast.error("Finish or clear the current bill first — one prescription per invoice.");
    const lines: CartLine[] = rx.items
      .filter((item) => (item.quantity ?? 0) > 0)
      .map((item) => ({
        key: newIdempotencyKey(),
        description: (item.inventory?.name ?? item.customMedicineName ?? "Medicine").slice(0, 200),
        quantity: item.quantity ?? 1,
        unitPrice: Number(item.inventoryId ? item.inventory?.price ?? 0 : item.unitPrice ?? 0),
        discount: 0,
        ...(item.inventoryId ? { inventoryId: item.inventoryId } : {}),
      }));
    if (lines.length === 0) return toast.error("This prescription has no dispensed quantities to bill.");
    setCart(lines);
    setCartRxId(rx.id);
  };

  const subTotalPaise = cart.reduce((s, l) => s + paise(l.unitPrice) * l.quantity, 0);
  const discountPaise = cart.reduce((s, l) => s + paise(l.discount), 0);
  const totalPaise = subTotalPaise - discountPaise;
  const badLine = cart.find((l) => lineTotalPaise(l) < 0);

  const payInvoice = async (invoiceId: string, paymentMethod: PaymentMethod, key: string) => {
    await api.post(`/billing/invoice/${invoiceId}/pay`, { paymentMethod }, { headers: { "Idempotency-Key": key } });
  };

  const handleCheckout = async (collectNow: boolean) => {
    if (!selected || cart.length === 0) return;
    if (badLine) return toast.error(`Discount on "${badLine.description}" is larger than its price.`);

    const body = {
      ...(cartRxId ? { prescriptionId: cartRxId } : {}),
      items: cart.map((l) => ({
        description: l.description,
        quantity: l.quantity,
        discount: l.discount,
        ...(l.inventoryId ? { inventoryId: l.inventoryId } : { unitPrice: l.unitPrice }),
      })),
      // The total the cashier is looking at; the server refuses if it computes another one.
      subTotal: subTotalPaise / 100,
      discount: discountPaise / 100,
      totalAmount: totalPaise / 100,
    };
    const bodyText = JSON.stringify(body);
    if (!checkoutKey.current || checkoutKey.current.body !== bodyText) checkoutKey.current = { body: bodyText, key: newIdempotencyKey() };

    setIsProcessing(true);
    try {
      const res = await api.post(`/billing/patients/${selected.id}/invoice`, body, { headers: { "Idempotency-Key": checkoutKey.current.key } });
      const invoice = res.data as { id: string; invoiceNumber: string | null; status: string };
      if (collectNow && invoice.status === "Unpaid") {
        try {
          await payInvoice(invoice.id, method, newIdempotencyKey());
          toast.success(`Invoice ${invoice.invoiceNumber ?? ""} paid by ${method}`);
        } catch (err) {
          toast.error(apiErrorMessage(err, "Invoice created, but the payment could not be recorded. Collect it from Unpaid invoices."));
        }
      } else {
        toast.success(`Invoice ${invoice.invoiceNumber ?? ""} created${invoice.status === "Paid" ? " (no charge)" : ""}`);
      }
      resetCart();
      mutate();
    } catch (err) {
      const body = apiErrorBody(err);
      if (body.code === "PRICE_MISMATCH") {
        const d = (body.details ?? {}) as { totalAmount?: number };
        toast.error(`Prices have changed — the server total is ${formatMoney(d.totalAmount)}. Clear the bill and add the items again.`);
      } else {
        toast.error(apiErrorMessage(err, "Could not create the invoice"));
      }
    } finally {
      setIsProcessing(false);
    }
  };

  const unpaid = bills?.unpaidInvoices ?? [];
  const unbilled = bills?.unbilledPrescriptions ?? [];

  return (
    <div className="p-8 max-w-7xl mx-auto space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight text-foreground">Billing</h1>
        <p className="text-muted-foreground mt-1">Collect payments for invoices and bill consultations or other services</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          {/* Patient selector */}
          <div className="premium-card p-6">
            <h2 className="text-xl font-bold mb-4">1. Select Patient</h2>
            {!selected ? (
              <div className="space-y-4">
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" size={18} />
                  <input type="text" placeholder="Search patients by name or phone..." className="premium-input pl-10 w-full" value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} />
                </div>
                {isLoadingPatients ? (
                  <div className="flex justify-center p-4"><Loader2 className="animate-spin text-primary" /></div>
                ) : (
                  <div className="border border-border rounded-xl divide-y divide-border max-h-60 overflow-y-auto">
                    {patients.map((p) => (
                      <button type="button" key={p.id} className="w-full text-left p-3 hover:bg-muted/50 cursor-pointer flex justify-between items-center transition-colors" onClick={() => choosePatient({ id: p.id, name: p.name, phone: p.phone })}>
                        <div>
                          <p className="font-semibold">{p.name}</p>
                          <p className="text-sm text-muted-foreground">{p.phone}</p>
                        </div>
                        <span className="text-xs font-semibold text-primary">Select</span>
                      </button>
                    ))}
                    {patients.length === 0 && <div className="p-4 text-center text-muted-foreground">No patients found.</div>}
                  </div>
                )}
              </div>
            ) : (
              <div className="flex justify-between items-center p-4 bg-primary/5 border border-primary/20 rounded-xl">
                <div>
                  <p className="font-bold text-lg">{selected.name}</p>
                  <p className="text-sm text-muted-foreground">{selected.phone}</p>
                </div>
                <Button variant="outline" onClick={() => choosePatient(null)}>Change Patient</Button>
              </div>
            )}
          </div>

          {selected && (
            <div className="premium-card p-6 space-y-6">
              <h2 className="text-xl font-bold">2. Unpaid Invoices</h2>
              {isLoadingBills ? (
                <div className="flex justify-center p-8"><Loader2 className="animate-spin text-primary" /></div>
              ) : unpaid.length === 0 ? (
                <EmptyState icon={Receipt} title="Nothing to collect" description="This patient has no unpaid invoices." />
              ) : (
                <div className="space-y-4">
                  {unpaid.map((inv) => (
                    <UnpaidInvoiceCard key={inv.id} invoice={inv} tz={tz} canWrite={canWrite} onPay={payInvoice} onChanged={() => mutate()} />
                  ))}
                </div>
              )}

              {unbilled.length > 0 && (
                <div className="space-y-3 border-t border-border pt-6">
                  <h3 className="font-bold">Dispensed but never billed</h3>
                  <p className="text-xs text-muted-foreground">Prescriptions dispensed before automatic invoicing. Load one into the bill to invoice it.</p>
                  {unbilled.map((rx) => (
                    <div key={rx.id} className="border border-border rounded-xl p-4 flex justify-between items-start">
                      <div>
                        <span className="inline-block px-2 py-1 bg-amber-500/10 text-amber-600 rounded text-xs font-bold mb-2">Unbilled prescription</span>
                        <p className="font-semibold">Visit on {rx.visit?.date ? formatClinicDate(rx.visit.date, tz) : "—"}</p>
                        <p className="text-sm text-muted-foreground">{rx.items.length} medicine(s)</p>
                      </div>
                      {canWrite && (
                        <Button onClick={() => loadPrescription(rx)} variant="secondary" disabled={cartRxId === rx.id}>
                          <Plus size={16} className="mr-1" /> {cartRxId === rx.id ? "In bill" : "Load into bill"}
                        </Button>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {canWrite && (
                <div className="border-t border-border pt-6">
                  <h3 className="font-bold mb-4 flex items-center gap-2"><Plus size={18} /> Add a line (consultation, therapy, …)</h3>
                  <div className="flex gap-4 items-end flex-wrap">
                    <div className="flex-1 min-w-[200px]">
                      <label className="block text-xs font-medium text-muted-foreground mb-1">Description</label>
                      <input type="text" maxLength={200} className="premium-input w-full" value={customDesc} onChange={(e) => setCustomDesc(e.target.value)} placeholder="Consultation" />
                    </div>
                    <div className="w-24">
                      <label className="block text-xs font-medium text-muted-foreground mb-1">Qty</label>
                      <input type="number" min={1} step={1} className="premium-input w-full" value={customQty} onChange={(e) => setCustomQty(e.target.value)} />
                    </div>
                    <div className="w-32">
                      <label className="block text-xs font-medium text-muted-foreground mb-1">Unit Price (₹)</label>
                      <input type="number" min={0} step="0.01" className="premium-input w-full" value={customPrice} onChange={(e) => setCustomPrice(e.target.value)} />
                    </div>
                    <Button onClick={addCustomItem}>Add</Button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* New invoice */}
        {canWrite && (
          <div className="space-y-6">
            <div className="premium-card p-0 overflow-hidden sticky top-6">
              <div className="bg-muted/50 p-4 border-b border-border flex items-center justify-between">
                <h2 className="text-xl font-bold flex items-center gap-2"><ShoppingCart size={20} /> New Invoice</h2>
                {cart.length > 0 && <button type="button" className="text-xs text-muted-foreground underline" onClick={resetCart}>Clear</button>}
              </div>
              <div className="p-4 min-h-[300px] flex flex-col">
                {cart.length === 0 ? (
                  <div className="flex-1 flex flex-col items-center justify-center text-muted-foreground opacity-50 my-8">
                    <ShoppingCart size={48} className="mb-4" />
                    <p>No lines yet</p>
                  </div>
                ) : (
                  <div className="flex-1 space-y-3">
                    {cart.map((l) => (
                      <div key={l.key} className="text-sm border-b border-border/50 pb-2">
                        <div className="flex justify-between items-start">
                          <p className="font-medium text-foreground flex-1 pr-2">{l.description}</p>
                          <button type="button" aria-label="Remove line" onClick={() => removeLine(l.key)} className="text-red-500"><Trash2 size={14} /></button>
                        </div>
                        <div className="flex items-center gap-2 mt-1 text-xs text-muted-foreground">
                          <span>{l.quantity} × {formatMoney(l.unitPrice)}{l.inventoryId && " (stock price)"}</span>
                          <span className="ml-auto">Disc ₹</span>
                          <input
                            type="number"
                            min={0}
                            step="0.01"
                            value={l.discount || ""}
                            onChange={(e) => updateLine(l.key, { discount: Math.max(0, Number(e.target.value) || 0) })}
                            className="w-20 p-1 bg-background border border-border rounded text-right"
                          />
                          <span className={`font-semibold w-20 text-right ${lineTotalPaise(l) < 0 ? "text-red-500" : "text-foreground"}`}>{formatMoney(lineTotalPaise(l) / 100)}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="border-t border-border mt-6 pt-4 space-y-2">
                  <div className="flex justify-between text-sm text-muted-foreground"><span>Subtotal</span><span>{formatMoney(subTotalPaise / 100)}</span></div>
                  <div className="flex justify-between text-sm text-emerald-600"><span>Discount</span><span>-{formatMoney(discountPaise / 100)}</span></div>
                  <div className="flex justify-between text-lg font-bold text-foreground mt-2 pt-2 border-t border-border/50"><span>Total</span><span>{formatMoney(totalPaise / 100)}</span></div>
                </div>

                <label className="block text-xs font-medium text-muted-foreground mt-4 mb-1">Payment method</label>
                <select value={method} onChange={(e) => setMethod(e.target.value as PaymentMethod)} className="premium-input w-full">
                  {PAYMENT_METHODS.map((m) => <option key={m} value={m}>{m}</option>)}
                </select>

                <Button onClick={() => handleCheckout(true)} isLoading={isProcessing} disabled={cart.length === 0 || !selected || Boolean(badLine)} className="w-full mt-4 h-12 text-base">
                  <CreditCard className="mr-2" size={18} /> Create & collect {formatMoney(totalPaise / 100)}
                </Button>
                <Button variant="outline" onClick={() => handleCheckout(false)} disabled={isProcessing || cart.length === 0 || !selected || Boolean(badLine)} className="w-full mt-2">
                  Create invoice, collect later
                </Button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function UnpaidInvoiceCard({
  invoice,
  tz,
  canWrite,
  onPay,
  onChanged,
}: {
  invoice: UnpaidInvoice;
  tz: string;
  canWrite: boolean;
  onPay: (invoiceId: string, method: PaymentMethod, key: string) => Promise<void>;
  onChanged: () => void;
}) {
  const [method, setMethod] = useState<PaymentMethod>("Cash");
  const [busy, setBusy] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [reason, setReason] = useState("");
  // One key per (invoice, method): a double click or retry never records the payment twice.
  const keys = useRef<Map<string, string>>(new Map());
  const keyFor = (m: string) => {
    if (!keys.current.has(m)) keys.current.set(m, newIdempotencyKey());
    return keys.current.get(m)!;
  };

  const collect = async () => {
    setBusy(true);
    try {
      await onPay(invoice.id, method, keyFor(method));
      toast.success(`${invoice.invoiceNumber ?? "Invoice"} paid by ${method}`);
      onChanged();
    } catch (err) {
      const code = apiErrorBody(err).code;
      if (code === "ALREADY_PAID" || code === "INVOICE_CANCELLED") onChanged();
      toast.error(apiErrorMessage(err, "Could not record the payment"));
    } finally {
      setBusy(false);
    }
  };

  const cancel = async () => {
    setBusy(true);
    try {
      await api.post(`/billing/invoice/${invoice.id}/cancel`, { reason: reason.trim() });
      toast.success(`${invoice.invoiceNumber ?? "Invoice"} cancelled`);
      setCancelOpen(false);
      onChanged();
    } catch (err) {
      toast.error(apiErrorMessage(err, "Could not cancel the invoice"));
    } finally {
      setBusy(false);
    }
  };

  const lines = useMemo(() => invoice.items ?? [], [invoice.items]);

  return (
    <div className="border border-border rounded-xl p-4">
      <div className="flex justify-between items-start gap-4">
        <div>
          <p className="font-bold">{invoice.invoiceNumber ?? "Invoice"}</p>
          <p className="text-xs text-muted-foreground">{formatClinicDate(invoice.date, tz)}{invoice.prescription ? " • from prescription" : ""}</p>
        </div>
        <p className="text-lg font-bold">{formatMoney(invoice.totalAmount)}</p>
      </div>
      <ul className="mt-3 text-sm text-muted-foreground space-y-1">
        {lines.map((l) => (
          <li key={l.id} className="flex justify-between">
            <span>{l.description} × {l.quantity}</span>
            <span>{formatMoney(l.totalPrice)}</span>
          </li>
        ))}
      </ul>
      {canWrite && (
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <select value={method} onChange={(e) => setMethod(e.target.value as PaymentMethod)} className="premium-input h-9 py-1">
            {PAYMENT_METHODS.map((m) => <option key={m} value={m}>{m}</option>)}
          </select>
          <Button size="sm" onClick={collect} isLoading={busy}>
            <CreditCard size={14} className="mr-1" /> Collect {formatMoney(invoice.totalAmount)}
          </Button>
          <Button size="sm" variant="outline" onClick={() => setCancelOpen(true)} disabled={busy} className="ml-auto text-red-600">
            <Ban size={14} className="mr-1" /> Cancel
          </Button>
        </div>
      )}

      <Modal
        open={cancelOpen}
        title={`Cancel ${invoice.invoiceNumber ?? "invoice"}`}
        onClose={() => !busy && setCancelOpen(false)}
        width="sm"
        footer={
          <div className="flex gap-2 w-full">
            <Button variant="outline" className="flex-1" onClick={() => setCancelOpen(false)} disabled={busy}>Keep</Button>
            <Button variant="danger" className="flex-1" onClick={cancel} isLoading={busy} disabled={reason.trim().length < 3}>Cancel invoice</Button>
          </div>
        }
      >
        <p className="text-sm text-muted-foreground mb-3">The invoice number is kept (marked cancelled) so the sequence has no gaps. Stock already dispensed is not returned automatically.</p>
        <label className="block text-xs font-medium text-muted-foreground mb-1">Reason (required)</label>
        <textarea value={reason} maxLength={500} onChange={(e) => setReason(e.target.value)} className="premium-input w-full h-20" />
      </Modal>
    </div>
  );
}
