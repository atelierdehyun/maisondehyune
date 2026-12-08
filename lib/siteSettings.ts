import { firebaseAuth } from "@/lib/firebaseClient";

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
  featuredGoIds: string[];
  featuredShopIds: string[];
  bankAccounts: BankAccountConfig[];
  infoPageTitle: string;
  infoPageSubtitle: string;
  infoBankNote: string;
  infoRulesList: string[];
  infoQuitoPrice: string;
  infoQuitoDesc: string;
  infoProvinciaPrice: string;
  infoProvinciaDesc: string;
  infoSelvaPrice: string;
  infoSelvaDesc: string;
  infoWarehouseRuleTitle: string;
  infoWarehouseRuleText: string;
}

export const DEFAULT_SITE_SETTINGS: SiteSettings = {
  topBarText:
    "Envíos seguros a todo Ecuador (Quito $3.50 · Provincia $6.50 · Selva $7.50) ♡ Compras 100% originales en Corea",
  heroSlides: [
    {
      tag: "GO ABIERTO · CIERRA PRONTO",
      image: "",
      title: "Group Orders Oficiales & Preórdenes Corea ♡",
      subtitle: "Preorden directa desde Weverse, JYP Shop y Makestar · Cupos limitados",
      href: "/gos",
    },
    {
      tag: "EN STOCK ECUADOR · ENTREGA INMEDIATA",
      image: "",
      title: "Photocards POBs y Lucky Draws listos para envío ♡",
      subtitle: "Disponibles hoy mismo en bodega Ecuador · Despacho rápido",
      href: "/tienda",
    },
    {
      tag: "PROXY EN COREA · PEDIDOS A MEDIDA",
      image: "",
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
  featuredGoIds: [],
  featuredShopIds: [],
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
  infoPageTitle: "Reglas, Envíos y Cuentas Bancarias ♡",
  infoPageSubtitle:
    "Lee atentamente nuestras condiciones antes de unirte a un Group Order (GO) o realizar un pedido en tienda. Al hacer un claim, aceptas automáticamente estas reglas.",
  infoBankNote:
    "Regla de Comprobantes Únicos: Todos los pagos deben registrarse desde tu Joiner Desk ingresando el número exacto de comprobante y la foto legible. El sistema rechazará automáticamente comprobantes duplicados o alterados.",
  infoRulesList: [
    "Claims sin cancelación: Una vez reclamado un ítem en un GO o en tienda, no se aceptan cancelaciones ni devoluciones de dinero.",
    "Abonos y plazos: Puedes realizar abonos parciales desde tu perfil, pero el saldo total debe cubrirse antes de la fecha límite indicada en cada GO. Los pagos tardíos generan recargo acumulado.",
    "Cesión de ítems (Transfers): Si ya no deseas un ítem, puedes cederlo a otra joiner registrada desde tu perfil. La cesión solo se hace efectiva cuando la otra persona la acepta en su cuenta.",
    "Sala privada del GO: Al unirte a un GO tendrás acceso a su sala privada con actualizaciones en tiempo real, pruebas de compra en Corea (proofs) y llegadas.",
  ],
  infoQuitoPrice: "$3.50",
  infoQuitoDesc: "Entrega local / courier Quito",
  infoProvinciaPrice: "$6.50",
  infoProvinciaDesc: "Servientrega / Courier nacional",
  infoSelvaPrice: "$7.50",
  infoSelvaDesc: "Destinos amazónicos y especiales",
  infoWarehouseRuleTitle: "Regla estricta de Bodega (Máximo 30 días)",
  infoWarehouseRuleText:
    "Puedes esperar a que lleguen todos tus pedidos para consolidarlos en un solo paquete (o solicitar envío compartido con otra joiner). Sin embargo, si un ítem permanece en bodega más de 1 mes (30 días) desde su llegada sin solicitud de envío, pasará automáticamente a estado Abandonado y perderás el derecho de reclamo sin reembolso.",
};

export async function fetchSiteSettings(): Promise<SiteSettings> {
  try {
    const res = await fetch("/api/site-settings", { cache: "no-store" });
    if (!res.ok) return DEFAULT_SITE_SETTINGS;
    const data = await res.json();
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
      infoRulesList:
        Array.isArray(data.infoRulesList) && data.infoRulesList.length > 0
          ? data.infoRulesList
          : DEFAULT_SITE_SETTINGS.infoRulesList,
      featuredGoIds: Array.isArray(data.featuredGoIds) ? data.featuredGoIds : [],
      featuredShopIds: Array.isArray(data.featuredShopIds) ? data.featuredShopIds : [],
    };
  } catch {
    return DEFAULT_SITE_SETTINGS;
  }
}

export async function saveSiteSettings(settings: SiteSettings): Promise<boolean> {
  const user = firebaseAuth.currentUser;
  if (!user) return false;
  const token = await user.getIdToken();
  const res = await fetch("/api/site-settings", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(settings),
  });
  return res.ok;
}
