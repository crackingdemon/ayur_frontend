export type VisitStatus = 'Scheduled' | 'Waiting' | 'In Consultation' | 'Completed' | 'Cancelled';

export const VISIT_TRANSITIONS: Record<VisitStatus, VisitStatus[]> = {
  Scheduled: ['Waiting', 'In Consultation', 'Cancelled'],
  Waiting: ['Scheduled', 'In Consultation', 'Cancelled'],
  'In Consultation': ['Waiting', 'Completed'],
  Completed: ['In Consultation'],
  Cancelled: ['Scheduled'],
};

export interface Patient {
  id: string;
  organizationId?: string;
  name: string;
  age: number;
  gender: string;
  phone: string;
  visits?: Visit[];
}

export interface Visit {
  id: string;
  patientId: string;
  facilityId: string | null;
  date: string;
  duration: number;
  doctor: string;
  doctorId: string | null;
  reason: string;
  type?: string;
  status: VisitStatus;
  checkInTime?: string | null;
  checkoutTime?: string | null;
  patient?: Pick<Patient, 'id' | 'name' | 'age' | 'gender' | 'phone'>;
}

export interface InventoryItem {
  id: string;
  name: string;
  type: string;
  stockCount: number;
  unit: string;
  price: number;
  facilityId: string | null;
  facility?: { id: string; name: string } | null;
}

export interface PrescriptionItem {
  id?: string;
  inventoryId?: string | null;
  customMedicineName?: string | null;
  dosage: string;
  frequency?: string | null;
  kala?: string | null;
  anupana?: string | null;
  duration: string;
  quantity?: number | null;
  instructions?: string | null;
  unitPrice?: number | null;
  discount?: number | null;
  totalPrice?: number | null;
  inventory?: InventoryItem | null;
}

export interface InvoiceSummary {
  id: string;
  invoiceNumber: string | null;
  status: 'Unpaid' | 'Paid' | 'Cancelled';
  totalAmount: number;
}

export interface Prescription {
  id: string;
  visitId: string;
  facilityId?: string | null;
  pathya?: string | null;
  apathya?: string | null;
  vihara?: string | null;
  notes?: string | null;
  followUpDate?: string | null;
  status: 'Pending' | 'Dispensed';
  items: PrescriptionItem[];
  invoice?: InvoiceSummary | null;
  visit?: Visit & { patient?: Patient };
}

export interface Invoice extends InvoiceSummary {
  patientId: string;
  facilityId: string | null;
  prescriptionId: string | null;
  subTotal: number;
  discount: number;
  paymentMethod: string | null;
  paidAt: string | null;
  date: string;
  items: { id: string; description: string; quantity: number; unitPrice: number; discount: number; totalPrice: number }[];
}

export interface StaffMember {
  id: string;
  name: string;
  email: string;
  role: 'ADMIN' | 'DOCTOR' | 'RECEPTIONIST' | 'PHARMACIST';
  status: 'ACTIVE' | 'SUSPENDED';
  isClinician: boolean;
  registrationNumber: string | null;
  specialization: string | null;
  consultationFee: number | null;
  allFacilities: boolean;
  facilityAccess: { facilityId: string }[];
}

export interface ScheduleBlock {
  dayOfWeek: number; // 0 = Sunday
  start: string; // HH:mm
  end: string; // HH:mm
}

export interface DoctorSchedule {
  schedules: (ScheduleBlock & { id: string; facilityId: string })[];
  leaves: { id: string; startAt: string; endAt: string; reason: string | null }[];
}

export interface Paginated<T> {
  data: T[];
  meta: { total: number; page: number; limit: number; totalPages: number };
}

export const PAYMENT_METHODS = ['Cash', 'UPI', 'Card', 'Bank Transfer', 'Other'] as const;
