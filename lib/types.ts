export type ShippingZone = 'Quito' | 'Provincia' | 'Selva';

export const SHIPPING_RATES: Record<ShippingZone, number> = {
  Quito: 3.5,
  Provincia: 6.5,
  Selva: 7.5,
};

export type PaymentStageKey = 'stage1' | 'stage2' | 'stage3';

export type StagePaymentStatus =
  | 'No habilitado'
  | 'Pendiente de pago'
  | 'Pagado parcial'
  | 'Pagado completo';

export interface GoStageConfig {
  enabled: boolean;
  label: string;
  amountPerItem?: number;
  deadline?: string;
  notes?: string;
}

export interface GoPaymentStages {
  stage1: GoStageConfig;
  stage2: GoStageConfig;
  stage3: GoStageConfig;
}

export interface ClaimStageProgress {
  enabled: boolean;
  label: string;
  amount: number;
  paid: number;
  status: StagePaymentStatus;
}

export interface ClaimPaymentStages {
  stage1: ClaimStageProgress;
  stage2: ClaimStageProgress;
  stage3: ClaimStageProgress;
}

export interface WalletHistoryEntry {
  id: string;
  type: string;
  amount: number;
  goId?: string;
  goTitle?: string;
  paymentId?: string;
  description: string;
  createdAt: string;
}

export interface JoinerProfile {
  uid: string;
  joinerCode: string; // Ej: HYU-001
  name: string;
  email: string;
  whatsapp: string; // Formato 593999999999
  role: 'admin' | 'joiner';
  totalSpent: number;
  lateFees: number;
  creditBalance?: number;
  walletHistory?: WalletHistoryEntry[];
  wishlist: string[];
  createdAt: string;
}

export interface ShopItem {
  id: string;
  group: string;
  member: string;
  category: 'Photocard' | 'Álbum' | 'Merch' | 'Lightstick';
  title: string;
  price: number;
  stock: number;
  image: string;
  createdAt: string;
}

export interface GoVariant {
  id: string;
  label: string; // Integrante o tipo de ítem (ej: Bang Chan, Beanie, Set)
  price: number;
  stock: number;
  image?: string;
}

export interface GoUpdate {
  id: string;
  text: string;
  image?: string;
  createdAt: string;
}

export interface GroupOrder {
  id: string;
  group: string;
  title: string;
  coverImage: string;
  description: string;
  bonusEventText?: string;
  bonusImages?: string[];
  status: 'Abierto' | 'Cerrado' | 'Comprado en Corea' | 'En camino' | 'En bodega';
  deadline: string; // ISO date
  items: GoVariant[];
  updates: GoUpdate[];
  paymentStages?: GoPaymentStages;
  createdAt: string;
}

export interface ClaimRecord {
  id: string;
  userId: string;
  joinerCode: string;
  joinerName: string;
  source: 'shop' | 'go';
  goId?: string;
  goTitle?: string;
  itemId: string;
  itemTitle: string;
  itemImage: string;
  totalPrice: number;
  amountPaid: number;
  paymentStages?: ClaimPaymentStages;
  status:
    | 'Pendiente de pago'
    | 'Pagado parcial'
    | 'Pagado completo'
    | 'En bodega'
    | 'Listo para envío'
    | 'Enviado'
    | 'Abandonado';
  arrivedAtWarehouse?: string; // Para calcular límite de 30 días
  transferToCode?: string;
  transferToUid?: string;
  transferStatus?: 'pending' | 'accepted';
  createdAt: string;
}

export interface PaymentRecord {
  id: string;
  receiptNumber: string; // Único en toda la base de datos
  userId: string;
  joinerCode: string;
  joinerName: string;
  claimIds: string[];
  amount: number;
  creditUsed?: number;
  transferAmount?: number;
  stage?: PaymentStageKey;
  isInstallment: boolean;
  payerName: string;
  receiptImage: string;
  status: 'Pendiente' | 'Aprobado' | 'Rechazado';
  rejectionReason?: string;
  createdAt: string;
}

export interface ShipmentRequest {
  id: string;
  userId: string;
  joinerCode: string;
  joinerName: string;
  claimIds: string[];
  waitForAll: boolean;
  zone: ShippingZone;
  shippingCost: number;
  sharedWithCode?: string;
  sharedAccepted?: boolean;
  recipientName: string;
  cedula: string;
  phone: string;
  email: string;
  address: string;
  notes?: string;
  packingPhoto?: string;
  status: 'Solicitado' | 'Empacado' | 'Enviado';
  createdAt: string;
}

/** Calcula si un ítem en bodega superó los 30 días calendario */
export function getWarehouseDaysLeft(arrivedAt?: string): {
  daysPassed: number;
  daysLeft: number;
  isAbandoned: boolean;
} {
  if (!arrivedAt) return { daysPassed: 0, daysLeft: 30, isAbandoned: false };
  const arrived = new Date(arrivedAt).getTime();
  const now = Date.now();
  const daysPassed = Math.floor((now - arrived) / (1000 * 60 * 60 * 24));
  const daysLeft = Math.max(0, 30 - daysPassed);
  return {
    daysPassed,
    daysLeft,
    isAbandoned: daysPassed > 30,
  };
}

export const ADMIN_WHATSAPP = "593999530327";
export function buildWhatsAppUrl(phone: string, text?: string): string {
  const raw = String(phone || "");
  let digits = raw.includes("{") ? "" : raw.replace(/\D/g, "");

  if (digits.startsWith("09") && digits.length === 10) {
    digits = "593" + digits.slice(1);
  } else if (digits.startsWith("9") && digits.length === 9) {
    digits = "593" + digits;
  }

  const finalDigits = digits || ADMIN_WHATSAPP;
  const base = `https://wa.me/${finalDigits}`;
  return text ? `${base}?text=${encodeURIComponent(text)}` : base;
}
