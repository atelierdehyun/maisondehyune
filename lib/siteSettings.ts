import { doc, getDoc, setDoc } from "firebase/firestore";
import { firebaseDb } from "@/lib/firebaseClient";

export interface HeroSlideConfig {
  tag: string;
  image: string;
  title: string;
  subtitle: string;
  href: string;
}

export interface BankAccountConfig {
  bankName: string;
  accountType: string;
  accountNumber: string;
  holderName: string;
  holderId: string;
  notes?: string;
}

export interface SiteSettings {
  topBarText: string;
  heroSlides: HeroSlideConfig[];
  proxyBannerBadge: string;
  proxyBannerTitle: string;
  proxyBannerSubtitle: string;
  proxyBannerCta: string;
  gosSectionTitle: string;
  shopSectionTitle: string;
  bankAccounts: BankAccountConfig[];
}

export const DEFAULT_SITE_SETTINGS: SiteSettings = {
  topBarText:
    "Envíos seguros a todo Ecuador (Quito $3.50 · Provincia $6.50 · Selva $7.50) ♡ Compras 100% originales en Corea",
  heroSlides: [
    {
      tag: "GO ABIERTO · CIERRA PRONTO",
      image: "https://postimg.cc",
      title: "Group Orders Oficiales & Preórdenes Corea ♡",
      subtitle: "Preorden directa desde Weverse, JYP Shop y Makestar · Cupos limitados",
      href: "/gos",
    },
    {
      tag: "EN STOCK ECUADOR · ENTREGA INMEDIATA",
      image: "https://postimg.cc",
      title: "Photocards POBs y Lucky Draws listos para envío ♡",
      subtitle: "Disponibles hoy mismo en bodega Ecuador · Despacho rápido",
      href: "/tienda",
    },
    {
      tag: "PROXY EN COREA · PEDIDOS A MEDIDA",
      image: "https://postimg.cc",
      title: "¿Buscas algo en Weverse, Bunjang o Musinsa? Lo traemos por ti",
      subtitle: "Cotización personalizada sin complicaciones · Consolidación en Corea",
      href: "/proxy",
    },
  ],
  proxyBannerBadge: "COTIZACIÓN RÁPIDA · PROXY COREA",
  proxyBannerTitle: "¿No encuentras el álbum, lightstick o merch que buscas?",
  proxyBannerSubtitle:
    "Pega el enlace de Weverse, Musinsa, Bunjang o sube una foto del producto. Te cotizamos el precio puesto en Ecuador sin compromisos.",
  proxyBannerCta: "Solicitar Cotización",
  gosSectionTitle: "Group Orders Abiertos ♡",
  shopSectionTitle: "Photocards y Merch en Stock ♡",
  bankAccounts: [
    {
      bankName: "Banco Pichincha",
      accountType: "Cuenta de Ahorros",
      accountNumber: "2200000000",
      holderName: "Hyune Atelier",
      holderId: "1700000000",
      notes: "Enviar comprobante con número de referencia único en tu Joiner Desk.",
    },
  ],
};

export async function fetchSiteSettings(): Promise<SiteSettings> {
  try {
    const snap = await getDoc(doc(firebaseDb, "settings", "site"));
    if (!snap.exists()) return DEFAULT_SITE_SETTINGS;
    const data = snap.data() as Partial<SiteSettings>;
    return {
      ...DEFAULT_SITE_SETTINGS,
      ...data,
      heroSlides:
        Array.isArray(data.heroSlides) && data.heroSlides.length > 0
          ? data.heroSlides
          : DEFAULT_SITE_SETTINGS.heroSlides,
      bankAccounts:
        Array.isArray(data.bankAccounts) && data.bankAccounts.length > 0
          ? data.bankAccounts
          : DEFAULT_SITE_SETTINGS.bankAccounts,
    };
  } catch {
    return DEFAULT_SITE_SETTINGS;
  }
}

export async function saveSiteSettings(settings: SiteSettings): Promise<void> {
  await setDoc(doc(firebaseDb, "settings", "site"), settings, { merge: true });
}
