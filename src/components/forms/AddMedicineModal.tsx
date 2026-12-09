"use client";

import { useEffect } from "react";
import { Save } from "lucide-react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { toast } from "sonner";
import { api, apiErrorMessage } from "@/lib/api";
import { useAuth } from "@/contexts/AuthContext";
import { useFacilities } from "@/hooks/useFacilities";
import { Button } from "../ui/Button";
import { Modal } from "../ui/Modal";

const CLINIC_WIDE = "__clinic__";

const inventorySchema = z.object({
  name: z.string().trim().min(1, "Medicine name is required").max(200),
  type: z.string().trim().min(1, "Type is required").max(60),
  stockCount: z.coerce.number().int("Whole numbers only").min(0, "Stock cannot be negative").max(10_000_000),
  unit: z.string().trim().min(1, "Unit is required").max(30),
  price: z.coerce.number().min(0, "Price cannot be negative").max(10_000_000),
  facility: z.string().min(1, "Pick a branch"),
});

type InventoryFormValues = z.infer<typeof inventorySchema>;

interface AddMedicineModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAdd: () => void;
}

export function AddMedicineModal({ isOpen, onClose, onAdd }: AddMedicineModalProps) {
  const { activeFacilityId, me } = useAuth();
  const { facilities } = useFacilities();
  const seesAllBranches = me?.role === "ADMIN";

  const { register, handleSubmit, formState: { errors, isSubmitting }, reset, setValue, getValues } = useForm<InventoryFormValues>({
    resolver: zodResolver(inventorySchema),
    defaultValues: { name: "", type: "Vati", stockCount: 0, unit: "pills", price: 0, facility: "" },
  });

  // Default to the branch the user is working in.
  useEffect(() => {
    if (!getValues("facility")) {
      const fallback = activeFacilityId ?? facilities[0]?.id ?? (seesAllBranches ? CLINIC_WIDE : "");
      if (fallback) setValue("facility", fallback);
    }
  }, [activeFacilityId, facilities, seesAllBranches, getValues, setValue]);

  const onSubmit = async ({ facility, price, ...rest }: InventoryFormValues) => {
    try {
      await api.post("/inventory", {
        ...rest,
        price: Math.round(price * 100) / 100,
        facilityId: facility === CLINIC_WIDE ? null : facility,
      });
      toast.success("Medicine added to inventory");
      reset({ name: "", type: "Vati", stockCount: 0, unit: "pills", price: 0, facility });
      onAdd();
    } catch (err) {
      toast.error(apiErrorMessage(err, "Failed to add medicine"));
    }
  };

  const field = "w-full p-3 bg-background border border-border rounded-xl focus:border-primary transition-all font-medium";

  return (
    <Modal
      open={isOpen}
      title="Add medicine"
      onClose={onClose}
      footer={
        <Button type="submit" form="inventory-form" isLoading={isSubmitting} className="w-full">
          {!isSubmitting && <Save size={16} className="mr-2" />} Save medicine
        </Button>
      }
    >
      <form id="inventory-form" onSubmit={handleSubmit(onSubmit)} className="space-y-5">
        <div className="space-y-2">
          <label className="text-xs font-bold text-muted-foreground uppercase tracking-wider">Medicine Name</label>
          <input {...register("name")} maxLength={200} className={field} placeholder="e.g. Ashwagandha Churna" />
          {errors.name && <p className="text-red-500 text-xs">{errors.name.message}</p>}
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-2">
            <label className="text-xs font-bold text-muted-foreground uppercase tracking-wider">Ayurvedic Type</label>
            <select {...register("type")} className={field}>
              <option value="Vati">Vati (Tablets)</option>
              <option value="Churna">Churna (Powder)</option>
              <option value="Asava/Arishta">Asava / Arishta (Liquid)</option>
              <option value="Ghrita">Ghrita (Ghee)</option>
              <option value="Taila">Taila (Oil)</option>
              <option value="Bhasma">Bhasma</option>
              <option value="Other">Other</option>
            </select>
          </div>
          <div className="space-y-2">
            <label className="text-xs font-bold text-muted-foreground uppercase tracking-wider">Branch</label>
            <select {...register("facility")} className={field}>
              {facilities.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
              {seesAllBranches && <option value={CLINIC_WIDE}>All branches (shared stock)</option>}
            </select>
            {errors.facility && <p className="text-red-500 text-xs">{errors.facility.message}</p>}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-2">
            <label className="text-xs font-bold text-muted-foreground uppercase tracking-wider">Opening Stock</label>
            <input type="number" min={0} step={1} {...register("stockCount")} className={field} />
            {errors.stockCount && <p className="text-red-500 text-xs">{errors.stockCount.message}</p>}
          </div>
          <div className="space-y-2">
            <label className="text-xs font-bold text-muted-foreground uppercase tracking-wider">Unit</label>
            <input type="text" maxLength={30} {...register("unit")} className={field} placeholder="pills, grams, ml" />
            {errors.unit && <p className="text-red-500 text-xs">{errors.unit.message}</p>}
          </div>
        </div>

        <div className="space-y-2">
          <label className="text-xs font-bold text-muted-foreground uppercase tracking-wider">Selling price per unit (₹)</label>
          <input type="number" step="0.01" min={0} {...register("price")} className={field} />
          {errors.price && <p className="text-red-500 text-xs">{errors.price.message}</p>}
        </div>
        <p className="text-xs text-muted-foreground">Opening stock is recorded in the stock ledger. Later changes go through “Adjust stock”, which keeps a reason for every change.</p>
      </form>
    </Modal>
  );
}
