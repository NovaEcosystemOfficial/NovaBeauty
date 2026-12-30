import type { Timestamp } from "firebase/firestore";

export type BusinessType = "estetica";
export type AestheticBusinessMode = "centro_estetico" | "estetista_indipendente";
export type AestheticWorkLocation = "studio" | "domicilio" | "entrambi";

export type UserDocument = {
  email: string;
  displayName: string;
  apps: {
    novabeauty: boolean;
  };
  createdAt: Timestamp;
  updatedAt: Timestamp;
};

export type NovaBeautyUserDocument = {
  ownerId: string;
  email: string;
  displayName: string;
  onboardingCompleted: boolean;
  createdAt: Timestamp;
  updatedAt: Timestamp;
};

export type ProfileDocument = {
  ownerId: string;
  syncId: string;
  businessName: string;
  phone: string;
  address: string;
  email: string;
  ownerName: string;
  displayName: string;
  openingHours: string;
  description: string;
  businessType: BusinessType;
  aestheticMode?: AestheticBusinessMode | null;
  workLocation?: AestheticWorkLocation | null;
  openingTime?: string | null;
  closingTime?: string | null;
  defaultTravelBufferMinutes?: number | null;
  rooms?: string[];
  operators?: string[];
  onboardingSkippedAt?: Timestamp | null;
  imageUrl: string | null;
  onboardingCompleted: boolean;
  createdAt: Timestamp;
  updatedAt: Timestamp;
};

export type ClientDocument = {
  ownerId: string;
  syncId: string;
  name: string;
  surname: string;
  phone: string;
  email: string;
  birthDate: string | null;
  notes: string | null;
  allergies?: string | null;
  contraindications?: string | null;
  healthNotes?: string | null;
  preferences?: string | null;
  nextRecallDate?: string | null;
  photoUrl: string | null;
  lastVisit: Timestamp | null;
  appointmentsCount: number;
  totalSpent: number;
  favorite?: boolean;
  source: "manual" | "contacts" | "vcard";
  createdAt: Timestamp;
  updatedAt: Timestamp;
};

export const DIARIO_TAGS = ["PMU", "Viso", "Corpo", "Unghie", "Ciglia", "Altro"] as const;
export type DiarioTag = (typeof DIARIO_TAGS)[number];

export type DiarioPhotoPhase = "before" | "after";

export type DiarioPhoto = {
  id: string;
  storagePath: string;
  downloadUrl: string;
  phase?: DiarioPhotoPhase;
};

export type DiarioEntryDocument = {
  ownerId: string;
  syncId: string;
  clientId: string;
  occurredAt: Timestamp;
  title: string;
  text: string;
  tags: DiarioTag[];
  appointmentId: string | null;
  serviceNameSnapshot: string | null;
  operatorNameSnapshot: string | null;
  photosBefore: DiarioPhoto[];
  photosAfter: DiarioPhoto[];
  /** @deprecated Legacy single-gallery photos kept for backward compatibility. */
  photos?: DiarioPhoto[];
  createdAt: Timestamp;
  updatedAt: Timestamp;
};

export type ServiceConsumptionDocument = {
  productId: string;
  productNameSnapshot?: string | null;
  quantity: number;
  unit?: string | null;
};

export type ServiceDocument = {
  ownerId: string;
  syncId: string;
  name: string;
  category: string;
  price: number | null;
  durationMinutes: number | null;
  description: string | null;
  active: boolean;
  recallAfterDays?: number | null;
  consumptions?: ServiceConsumptionDocument[];
  source: "manual" | "template";
  templateId: string | null;
  createdAt: Timestamp;
  updatedAt: Timestamp;
};

export type ProductDocument = {
  ownerId: string;
  syncId: string;
  name: string;
  category: string;
  quantity: number;
  minimumThreshold: number;
  supplierLink: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
};

export type MagazzinoProductDocument = {
  ownerId: string;
  syncId: string;
  name: string;
  brand?: string | null;
  category?: string | null;
  supplierId?: string | null;
  supplierNameSnapshot?: string | null;
  quantity: number;
  minimumQuantity: number;
  targetQuantity?: number | null;
  unit?: string | null;
  purchasePrice?: number | null;
  salePrice?: number | null;
  batchNumber?: string | null;
  expiryDate?: string | null;
  internalCode?: string | null;
  barcode?: string | null;
  notes?: string | null;
  active?: boolean;
  createdAt: Timestamp;
  updatedAt: Timestamp;
};

export type SupplierDocument = {
  ownerId: string;
  syncId: string;
  name: string;
  phone?: string | null;
  email?: string | null;
  whatsapp?: string | null;
  website?: string | null;
  catalogUrl?: string | null;
  address?: string | null;
  notes?: string | null;
  active?: boolean;
  createdAt: Timestamp;
  updatedAt: Timestamp;
};

export type StockMovementType =
  | "carico"
  | "scarico"
  | "correzione"
  | "carico_fornitore"
  | "consumo_servizio"
  | "correzione_inventario"
  | "rottura"
  | "scadenza"
  | "reso_fornitore"
  | "scarico_manuale";

export type StockMovementDocument = {
  ownerId: string;
  syncId: string;
  type: StockMovementType;
  date: Timestamp;
  productId: string;
  productNameSnapshot: string;
  quantity: number;
  quantityBefore?: number | null;
  quantityAfter?: number | null;
  unit?: string | null;
  reason?: string | null;
  referenceId?: string | null;
  operatorName?: string | null;
  notes?: string | null;
  createdAt: Timestamp;
  updatedAt: Timestamp;
};

export type AppointmentDocument = {
  ownerId: string;
  syncId: string;
  date: Timestamp;
  clientId: string;
  clientNameSnapshot: string;
  serviceName: string;
  serviceId: string | null;
  price: number;
  startTime: string;
  endTime: string;
  durationMinutes: number;
  notes: string | null;
  status: "Prenotato" | "Confermato" | "Completato" | "Annullato";
  reminderMinutes: number;
  locationType?: "centro" | "studio" | "domicilio" | null;
  room?: string | null;
  operatorId?: string | null;
  operatorName?: string | null;
  startedAt?: Timestamp | null;
  startedByOperatorId?: string | null;
  completedByOperatorId?: string | null;
  issueNote?: string | null;
  issueDelayMinutes?: number | null;
  issueReportedAt?: Timestamp | null;
  issueReportedByOperatorId?: string | null;
  address?: string | null;
  travelBufferMinutes?: number | null;
  packageId?: string | null;
  packageNameSnapshot?: string | null;
  packageRemainingAfter?: number | null;
  packageSessionDeductedAt?: Timestamp | null;
  stockDeductedAt?: Timestamp | null;
  productCostSnapshot?: number | null;
  notificationIdentifier: string | null;
  createdAt: Timestamp;
  updatedAt: Timestamp;
};

export type TreatmentPackageDocument = {
  ownerId: string;
  syncId: string;
  clientId: string;
  clientNameSnapshot?: string | null;
  serviceId: string;
  serviceNameSnapshot?: string | null;
  name: string;
  totalSessions: number;
  usedSessions: number;
  remainingSessions?: number;
  status?: "active" | "exhausted" | "expired";
  price: number;
  purchasedAt: Timestamp;
  expiresAt?: Timestamp | null;
  notes?: string | null;
  createdAt: Timestamp;
  updatedAt: Timestamp;
};

export type NotificationCategory = "appointment" | "client" | "finance" | "system" | "promotion";
export type NotificationPriority = "low" | "normal" | "high";

export type NotificationDocument = {
  ownerId: string;
  title: string;
  description: string;
  type: NotificationCategory;
  priority: NotificationPriority;
  date: Timestamp;
  read: boolean;
  action: string | null;
  createdAt: Timestamp;
  updatedAt: Timestamp;
};

export type MessagingTokenDocument = {
  ownerId: string;
  token: string;
  userAgent: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
};

export type SettingsDocument = {
  ownerId: string;
  email: string;
  displayName: string;
  theme: "estetica";
  locale: "it-IT";
  currency: "EUR";
  onboardingCompleted: boolean;
  /** Impostato alla prima semina dei servizi classici preimpostati. */
  defaultServicesSeededAt?: Timestamp | null;
  createdAt: Timestamp;
  updatedAt: Timestamp;
};

export type InventoryProductDocument = {
  ownerId: string;
  syncId?: string;
  name: string;
  brand?: string | null;
  category?: string | null;
  quantity?: number | null;
  minimumStock?: number | null;
  unit?: string | null;
  notes?: string | null;
  active?: boolean;
  createdAt: Timestamp;
  updatedAt: Timestamp;
};
