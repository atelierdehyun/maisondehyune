"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { onAuthStateChanged, User } from "firebase/auth";
import { doc, getDoc } from "firebase/firestore";
import { firebaseAuth, firebaseDb } from "@/lib/firebaseClient";
import type { GroupOrder, ClaimRecord, JoinerProfile } from "@/lib/types";
import PhotoUploader from "@/components/PhotoUploader";
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Clock,
  Lock,
  Send,
  ShoppingBag,
  Users,
  FileText,
  Receipt,
  Layers,
  ChevronDown,
  ChevronUp,
  Gift,
  Truck,
  HelpCircle,
  Image as ImageIcon,
  Check,
} from "lucide-react";

const LOGISTIC_STEPS = [
  { key: "Abierto", title: "GO abierto", desc: "Puedes unirte y reclamar slots." },
  { key: "Cerrado", title: "Cierre de claims", desc: "Consolidando lista final." },
  { key: "Comprado en Corea", title: "Comprado en Corea", desc: "Pedido realizado en tienda oficial." },
  { key: "En camino a Ecuador", title: "En camino a Ecuador", desc: "Envío internacional en tránsito." },
  { key: "En bodega Ecuador", title: "Recibido en bodega EC", desc: "Listo para entrega o envío nacional." },
];

interface ProductGroup {
  key: string;
  baseTitle: string;
  optionLabel: string;
  image: string;
  variants: Array<{
    id: string;
    label: string;
    optionText: string;
    price: number;
    stock: number;
  }>;
}

function splitVariantLabel(rawLabel: string): {
  baseTitle: string;
  optionText: string;
} {
  const clean = String(rawLabel || "").trim();
  const parenMatch = clean.match(/^(.+?)\s*\(([^)]+)\)\s*$/);
  if (parenMatch) {
    const left = parenMatch[1].trim();
    const inside = parenMatch[2].trim();
    if (/^(photo set|set|pob|keyring|plush|acrylic|ver\.?|version)$/i.test(inside)) {
      return { baseTitle: inside.toUpperCase(), optionText: left };
    }
    return { baseTitle: inside, optionText: left };
  }

  for (const sep of [" — ", " - ", " / ", " | "]) {
    if (clean.includes(sep)) {
      const parts = clean.split(sep).map((p) => p.trim()).filter(Boolean);
      if (parts.length >= 2) {
        return {
          baseTitle: parts.slice(0, -1).join(sep),
          optionText: parts[parts.length - 1],
        };
      }
    }
  }

  return { baseTitle: clean || "Artículo", optionText: clean || "Estándar" };
}

function getClaimTotalPaid(c: ClaimRecord): { total: number; paid: number } {
  const ps = c.paymentStages;
  if (!ps) {
    return {
      total: Number(c.totalPrice || 0),
      paid: Number(c.amountPaid || 0),
    };
  }
  const s1A = Number(ps.stage1?.amount ?? c.totalPrice ?? 0);
  const s1P = Number(ps.stage1?.paid ?? Math.min(s1A, Number(c.amountPaid || 0)));
  const s2A = ps.stage2?.enabled ? Number(ps.stage2.amount || 0) : 0;
  const s2P = ps.stage2?.enabled ? Number(ps.stage2.paid || 0) : 0;
  const s3A = ps.stage3?.enabled ? Number(ps.stage3.amount || 0) : 0;
  const s3P = ps.stage3?.enabled ? Number(ps.stage3.paid || 0) : 0;

  return {
    total: Number((s1A + s2A + s3A).toFixed(2)),
    paid: Number((s1P + s2P + s3P).toFixed(2)),
  };
}

export default function GoDetailClient({ goId }: { goId: string }) {
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<JoinerProfile | null>(null);
  const [go, setGo] = useState<GroupOrder | null>(null);
  const [goClaims, setGoClaims] = useState<ClaimRecord[]>([]);
  const [serverIsMember, setServerIsMember] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const loadRequestId = useRef(0);

  const [activeTab, setActiveTab] = useState<
    "slots" | "detalles" | "envios" | "faqs" | "joiners" | "updates"
  >("slots");
  const [infoOpen, setInfoOpen] = useState(true);
  const [bonusPage, setBonusPage] = useState(0);
  const [selectedVariantByGroup, setSelectedVariantByGroup] = useState<Record<string, string>>({});
  const [openDropdownKey, setOpenDropdownKey] = useState<string | null>(null);
  const [claimingGroupKey, setClaimingGroupKey] = useState<string | null>(null);
  const [feedback, setFeedback] = useState("");

  const [updateText, setUpdateText] = useState("");
  const [updateImage, setUpdateImage] = useState("");
  const [postingUpdate, setPostingUpdate] = useState(false);

  useEffect(() => {
    if (!openDropdownKey) return;
    const handleOutsideClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target?.closest("[data-variant-dropdown]")) {
        setOpenDropdownKey(null);
      }
    };
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, [openDropdownKey]);

  useEffect(() => {
    let active = true;
    void loadGoData(null);

    const unsub = onAuthStateChanged(firebaseAuth, (user) => {
      if (!active) return;
      setAuthUser(user);
      setProfile(null);
      if (!user) return;

      void getDoc(doc(firebaseDb, "users", user.uid))
        .then((snap) => {
          if (active && snap.exists()) setProfile(snap.data() as JoinerProfile);
        })
        .catch(() => {});

      void loadGoData(user);
    });

    return () => {
      active = false;
      unsub();
    };
  }, [goId]);

  const loadGoData = async (user: User | null = authUser) => {
    const requestId = ++loadRequestId.current;
    setLoading(true);
    setLoadError("");
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);

    try {
      const headers: HeadersInit = {};
      if (user) {
        const token = await Promise.race([
          user.getIdToken(),
          new Promise<never>((_, reject) =>
            setTimeout(() => reject(new Error("La sesión tardó demasiado en responder.")), 10000)
          ),
        ]);
        headers.Authorization = `Bearer ${token}`;
      }

      const res = await fetch(`/api/gos/${encodeURIComponent(goId)}`, {
        cache: "no-store",
        headers,
        signal: controller.signal,
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || `No se pudo cargar el GO (${res.status}).`);
      }
      if (!data.go) {
        throw new Error("La respuesta del servidor no contiene los datos del GO.");
      }

      if (requestId !== loadRequestId.current) return;
      setGo(data.go);
      setGoClaims(Array.isArray(data.claims) ? data.claims : []);
      setServerIsMember(Boolean(data.isMember));
    } catch (error: any) {
      if (requestId !== loadRequestId.current) return;
      setGo(null);
      setGoClaims([]);
      setServerIsMember(false);
      setLoadError(
        error?.name === "AbortError"
          ? "La carga tardó demasiado. Comprueba tu conexión e inténtalo nuevamente."
          : String(error?.message || "No se pudo cargar el Group Order.")
      );
    } finally {
      clearTimeout(timeout);
      if (requestId === loadRequestId.current) setLoading(false);
    }
  };

  const productGroups = useMemo<ProductGroup[]>(() => {
    const items = Array.isArray(go?.items) ? go.items : [];
    if (items.length === 0) return [];

    const map = new Map<string, ProductGroup>();

    items.forEach((it, idx) => {
      const parsed = splitVariantLabel(it.label);
      const normKey =
        parsed.baseTitle.toLowerCase().replace(/[^a-z0-9]/g, "") ||
        `solo_${it.id || idx}`;

      if (!map.has(normKey)) {
        map.set(normKey, {
          key: normKey,
          baseTitle: parsed.baseTitle,
          optionLabel: "Seleccionar miembro / variante",
          image: it.image || go?.coverImage || "",
          variants: [],
        });
      }

      const group = map.get(normKey)!;
      if (!group.image && it.image) {
        group.image = it.image;
      }

      group.variants.push({
        id: it.id,
        label: it.label,
        optionText: parsed.optionText,
        price: Number(it.price || 0),
        stock: Number(it.stock || 0),
      });
    });

    return Array.from(map.values()).map((grp) => {
      if (grp.variants.length === 1) {
        const only = grp.variants[0];
        return {
          ...grp,
          baseTitle: only.label,
          optionLabel: "Opción única",
        };
      }
      return grp;
    });
  }, [go]);

  const handleClaimFromGroup = async (group: ProductGroup) => {
    const chosenId =
      selectedVariantByGroup[group.key] ||
      group.variants.find((v) => v.stock > 0)?.id ||
      group.variants[0]?.id;

    if (!chosenId) return;

    if (!authUser) {
      setFeedback("Inicia sesión en Joiner Desk para reclamar un slot.");
      return;
    }

    setOpenDropdownKey(null);
    setClaimingGroupKey(group.key);
    setFeedback("");
    try {
      const token = await authUser.getIdToken();
      const res = await fetch("/api/gos/claim", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ goId, variantId: chosenId }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback(`Error: ${data.error}`);
      } else {
        setFeedback(
          "¡Slot reclamado! Ya aparece en tu tarjeta 'Mi claim' y en tu Joiner Desk."
        );
        await loadGoData();
      }
    } finally {
      setClaimingGroupKey(null);
    }
  };

  const handlePostUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authUser || !updateText.trim()) return;
    setPostingUpdate(true);
    try {
      const token = await authUser.getIdToken();
      const res = await fetch(`/api/gos/${goId}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          text: updateText.trim(),
          image: updateImage.trim(),
        }),
      });
      if (res.ok) {
        setUpdateText("");
        setUpdateImage("");
        await loadGoData();
      }
    } finally {
      setPostingUpdate(false);
    }
  };

  if (loading) {
    return (
      <div className="max-w-6xl mx-auto px-6 py-24 text-center text-xs uppercase tracking-widest text-[#888888]">
        Cargando Group Order...
      </div>
    );
  }

  if (!go) {
    return (
      <div className="max-w-4xl mx-auto px-6 py-24 text-center space-y-4">
        <h1 className="text-2xl font-extrabold">
          {loadError ? "No se pudo cargar el Group Order" : "Group Order no encontrado"}
        </h1>
        {loadError && <p className="text-sm text-[#777777]">{loadError}</p>}
        <button
          type="button"
          onClick={() => void loadGoData()}
          className="inline-flex items-center justify-center border border-[#e5e5e5] rounded-full px-5 py-2 text-xs font-bold"
        >
          Intentar nuevamente
        </button>
        <Link href="/gos" className="block underline text-xs font-bold">
          ← Volver a Group Orders
        </Link>
      </div>
    );
  }

  const isAdmin =
    authUser?.email?.toLowerCase() === "liahwang1852@gmail.com" ||
    profile?.role === "admin";

  const myClaims = authUser
    ? goClaims.filter(
        (c) =>
          c.userId === authUser.uid ||
          (authUser.email &&
            (c.joinerCode?.toLowerCase() === authUser.email.toLowerCase() ||
              (c as any).email?.toLowerCase() === authUser.email.toLowerCase() ||
              (c as any).userEmail?.toLowerCase() === authUser.email.toLowerCase()))
      )
    : [];

  const isJoined = isAdmin || serverIsMember || myClaims.length > 0;
  const isClosed = go.status !== "Abierto";

  const myTotal = myClaims.reduce((s, c) => s + getClaimTotalPaid(c).total, 0);
  const myPaid = myClaims.reduce((s, c) => s + getClaimTotalPaid(c).paid, 0);
  const myRemaining = Math.max(0, Number((myTotal - myPaid).toFixed(2)));
  const myPct = myTotal > 0 ? Math.min(100, Math.round((myPaid / myTotal) * 100)) : 0;

  const rawAny = go as any;
  const bonusImages: string[] = Array.isArray(rawAny.bonusImages)
    ? rawAny.bonusImages.filter(Boolean)
    : Array.isArray(rawAny.regalitosImages)
    ? rawAny.regalitosImages.filter(Boolean)
    : [];

  const bonusTotalPages = Math.max(1, Math.ceil(Math.max(bonusImages.length, 8) / 8));
  const displayedBonusThumbs =
    bonusImages.length > 0
      ? bonusImages.slice(bonusPage * 8, bonusPage * 8 + 8)
      : Array.from({ length: 8 }, (_, idx) => `${go.coverImage || ""}#b${idx}`);

  const descriptionBullets = String(go.description || "")
    .split(/\r?\n|•/)
    .map((line) => line.trim())
    .filter(Boolean);

  const goStagesConfig = go.paymentStages;
  const activeGoStages = [
    {
      key: "stage1",
      label: goStagesConfig?.stage1?.label || "P1 - Inicial",
      desc: "Valor base del artículo / slot",
      pillClass: "bg-[#f9d8e6] text-[#7a2648]",
    },
    ...(goStagesConfig?.stage2?.enabled
      ? [
          {
            key: "stage2",
            label: goStagesConfig.stage2.label || "P2 - Traída y Fees/Impuestos",
            desc:
              Number(goStagesConfig.stage2.amount || 0) > 0
                ? `Monto estimado: $${Number(goStagesConfig.stage2.amount).toFixed(2)} USD`
                : "Envío internacional + fees/impuestos",
            pillClass: "bg-[#d8ecfa] text-[#1e4e79]",
          },
        ]
      : []),
    ...(goStagesConfig?.stage3?.enabled
      ? [
          {
            key: "stage3",
            label: goStagesConfig.stage3.label || "P3 - Ruta EE. UU. -> Ecuador",
            desc:
              Number(goStagesConfig.stage3.amount || 0) > 0
                ? `Monto estimado: $${Number(goStagesConfig.stage3.amount).toFixed(2)} USD`
                : "Tramo adicional EE. UU. → Ecuador",
            pillClass: "bg-[#d7f3ea] text-[#1c5946]",
          },
        ]
      : []),
  ];

  return (
    <div className="bg-white min-h-screen">
      {/* Franja superior de confianza */}
      <div className="bg-[#fdf2f7] border-b border-[#f5dce7] py-1.5 px-4 text-center text-[11px] font-bold text-[#7a2648]">
        ♡ Compras 100% originales en Corea ✦ Envíos seguros a Ecuador
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-8 py-5 space-y-5">
        {/* Barra superior: Volver + Badge de vista */}
        <div className="flex items-center justify-between gap-2">
          <Link
            href="/gos"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-[#444444] hover:text-[#141414]"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Todos los GOs</span>
          </Link>

          <span
            className={`text-[10px] font-extrabold uppercase tracking-wider px-3 py-1 rounded-full ${
              isAdmin
                ? "bg-[#f9d8e6] text-[#7a2648]"
                : "bg-[#f9d8e6] text-[#7a2648]"
            }`}
          >
            {isAdmin ? "VISTA ADMIN" : "VISTA PÚBLICA"}
          </span>
        </div>

        {/* Hero / Cabecera del GO */}
        <div className="border border-[#eaeaea] rounded-3xl bg-white p-4 sm:p-6 flex flex-col sm:flex-row items-start sm:items-center gap-4 sm:gap-6">
          <div className="w-24 h-24 sm:w-32 sm:h-32 rounded-2xl border border-[#eaeaea] bg-[#fafafa] flex items-center justify-center p-1.5 flex-shrink-0 overflow-hidden">
            <img
              src={go.coverImage}
              alt={go.title}
              className="w-full h-full object-cover rounded-xl"
            />
          </div>

          <div className="flex-1 min-w-0 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="bg-[#f9d8e6] text-[#7a2648] text-[10px] font-extrabold uppercase tracking-wider px-3 py-1 rounded-full">
                GROUP ORDER · {go.group}
              </span>
              <span className="bg-[#d7f3ea] text-[#1c5946] text-[10px] font-extrabold uppercase tracking-wider px-3 py-1 rounded-full">
                {go.status}
              </span>
            </div>

            <h1 className="text-xl sm:text-3xl font-black tracking-tight text-[#141414] leading-tight">
              {go.title}
            </h1>

            <p className="text-xs sm:text-sm text-[#666666]">
              Preorden oficial desde Corea.
            </p>

            <div className="flex flex-wrap items-center gap-2.5 pt-1 text-xs font-bold text-[#333333]">
              <span className="inline-flex items-center gap-1.5 bg-white border border-[#e5e5e5] rounded-full px-3.5 py-1.5">
                <Calendar className="w-3.5 h-3.5 text-[#7a2648]" />
                <span>
                  Cierre:{" "}
                  {new Date(go.deadline).toLocaleDateString("es-EC", {
                    day: "2-digit",
                    month: "short",
                    year: "numeric",
                  })}
                </span>
              </span>

              <span className="inline-flex items-center gap-1.5 bg-white border border-[#e5e5e5] rounded-full px-3.5 py-1.5">
                <Users className="w-3.5 h-3.5 text-[#555555]" />
                <span>{goClaims.length} slots reclamados</span>
              </span>
            </div>
          </div>
        </div>

        {/* Acordeón de Información general + Bonus Event / Regalitos con fotos */}
        <div className="border border-[#f3dce6] bg-[#fff9fb] rounded-3xl p-4 sm:p-5 space-y-4">
          <button
            type="button"
            onClick={() => setInfoOpen((prev) => !prev)}
            className="w-full flex items-center justify-between gap-3 text-left"
          >
            <span className="flex items-center gap-2 text-sm font-extrabold text-[#141414]">
              <FileText className="w-4 h-4 text-[#b84c78]" />
              <span>Información general</span>
            </span>
            {infoOpen ? (
              <ChevronUp className="w-4 h-4 text-[#666666]" />
            ) : (
              <ChevronDown className="w-4 h-4 text-[#666666]" />
            )}
          </button>

          {infoOpen && (
            <div className="space-y-4 text-xs">
              <ul className="space-y-1.5 pl-4 list-disc marker:text-[#d96b9a] text-[#333333]">
                {descriptionBullets.length > 0 ? (
                  descriptionBullets.map((b, i) => <li key={i}>{b}</li>)
                ) : (
                  <>
                    <li>Preorden oficial desde Corea.</li>
                    <li>Al reclamar un slot adquieres un compromiso formal de compra.</li>
                    <li>No backouts (cancelaciones) bajo ninguna circunstancia.</li>
                    <li>Registra tu comprobante en Joiner Desk y disfruta 30 días gratis en bodega Ecuador.</li>
                  </>
                )}
              </ul>

              {/* Sub-bloque Bonus Event / Regalitos por compra general con galería de fotos */}
              <div className="bg-white/80 border border-[#f5dce7] rounded-2xl p-4 space-y-3">
                <div className="flex items-center gap-2 text-xs font-extrabold text-[#b84c78]">
                  <Gift className="w-4 h-4 flex-shrink-0" />
                  <span>Bonus Event / Regalitos por compra general ♡</span>
                </div>

                <p className="text-xs text-[#333333] leading-relaxed">
                  {rawAny.bonusEventText ||
                    "Por compra general en el GO revisa los regalitos / bonus anunciados para este pedido (sujeto a disponibilidad del proveedor)."}
                </p>

                <div className="pt-1 space-y-2">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-bold text-[#444444] flex items-center gap-1.5">
                      <ImageIcon className="w-3.5 h-3.5 text-[#7a2648]" />
                      <span>Fotos del Bonus Event / Regalitos</span>
                    </span>
                    <span className="text-[#777777] font-semibold">
                      {bonusImages.length > 0
                        ? `${bonusImages.length} foto(s)`
                        : "Sin fotos cargadas aún"}
                    </span>
                  </div>

                  {bonusImages.length > 0 ? (
                    <>
                      <div className="grid grid-cols-4 sm:grid-cols-8 gap-2">
                        {displayedBonusThumbs.map((src, idx) => (
                          <div
                            key={`${src}_${idx}`}
                            className="aspect-[3/4] rounded-xl border border-[#eaeaea] bg-[#fafafa] overflow-hidden"
                          >
                            <img
                              src={src}
                              alt={`Regalito ${idx + 1}`}
                              className="w-full h-full object-cover"
                            />
                          </div>
                        ))}
                      </div>
                      {bonusTotalPages > 1 && (
                        <div className="flex items-center justify-center gap-1.5 pt-1">
                          {Array.from({ length: bonusTotalPages }).map((_, i) => (
                            <button
                              key={i}
                              type="button"
                              onClick={() => setBonusPage(i)}
                              aria-label={`Página ${i + 1} de regalitos`}
                              className={`h-1.5 rounded-full transition-all ${
                                bonusPage === i
                                  ? "w-4 bg-[#d96b9a]"
                                  : "w-1.5 bg-[#e5d5dc]"
                              }`}
                            />
                          ))}
                        </div>
                      )}
                    </>
                  ) : (
                    <div className="bg-[#fafafa] border border-dashed border-[#e5d5dc] rounded-xl p-3 text-[11px] text-[#777777]">
                      Puedes agregar fotos de regalitos / bonus event desde el editor del GO en Admin para mostrarlas aquí.
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Barra de pestañas inferior */}
        <div className="flex items-center gap-2 overflow-x-auto border-b border-[#eaeaea] pb-2.5 text-xs">
          {[
            { id: "slots", label: "Productos / Slots", icon: ShoppingBag },
            { id: "detalles", label: "Detalles del GO", icon: FileText },
            { id: "envios", label: "Envíos", icon: Truck },
            { id: "faqs", label: "FAQs", icon: HelpCircle },
            { id: "joiners", label: `Joiners (${goClaims.length})`, icon: Users },
            { id: "updates", label: `Proofs (${go.updates?.length || 0})`, icon: Send },
          ].map((t) => {
            const Icon = t.icon;
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id as any)}
                className={`px-3.5 py-2 font-bold whitespace-nowrap flex items-center gap-1.5 rounded-xl transition ${
                  active
                    ? "bg-[#fff4f8] border border-[#f3c8da] text-[#b84c78]"
                    : "text-[#555555] hover:text-[#141414] hover:bg-[#fafafa]"
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        {feedback && (
          <div className="bg-[#d7f3ea] border border-[#68b89e] text-[#1c5946] rounded-2xl px-4 py-3 text-xs font-bold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
            <span>{feedback}</span>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-8 space-y-6">
            {activeTab === "slots" && (
              <>
                {myClaims.length > 0 && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="border border-[#eaeaea] bg-white rounded-3xl p-5 space-y-3">
                      <div className="flex items-center justify-between">
                        <h3 className="text-sm font-extrabold">
                          Mi claim ♡ ({myClaims.length})
                        </h3>
                        <span className="bg-[#d7f3ea] text-[#1c5946] text-[10px] font-bold px-2.5 py-0.5 rounded-full">
                          ✓ Confirmado
                        </span>
                      </div>
                      <div className="space-y-2 max-h-40 overflow-y-auto">
                        {myClaims.map((mc) => {
                          const { total: mcTotal } = getClaimTotalPaid(mc);
                          return (
                            <div
                              key={mc.id}
                              className="flex items-center justify-between text-xs"
                            >
                              <span className="font-bold truncate pr-2">
                                {mc.itemTitle}
                              </span>
                              <span className="font-extrabold flex-shrink-0">
                                ${mcTotal.toFixed(2)} USD
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    <div className="border border-[#eaeaea] bg-white rounded-3xl p-5 space-y-3 flex flex-col justify-between">
                      <div className="space-y-2">
                        <h3 className="text-sm font-extrabold">Pago de mi claim</h3>
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-[#1c5946] font-bold">
                            Pagado: ${myPaid.toFixed(2)} USD
                          </span>
                          <span className="text-[#7a2648] font-bold">
                            Restante: ${myRemaining.toFixed(2)} USD
                          </span>
                        </div>
                        <div className="w-full h-2 bg-[#f0f0f0] rounded-full overflow-hidden">
                          <div
                            className="h-full bg-[#e89bb9] rounded-full"
                            style={{ width: `${myPct}%` }}
                          />
                        </div>
                      </div>

                      <div className="flex gap-2 pt-2">
                        <Link
                          href="/cuenta"
                          className="flex-1 bg-[#e89bb9] hover:bg-[#dc84a7] text-white rounded-full text-xs font-extrabold py-2 text-center flex items-center justify-center gap-1.5"
                        >
                          <Receipt className="w-3.5 h-3.5" />
                          <span>Registrar pago</span>
                        </Link>
                        <Link
                          href="/cuenta"
                          className="border border-[#dcdcdc] hover:border-[#141414] rounded-full text-xs font-bold px-3.5 py-2 text-center"
                        >
                          Ver mis pagos
                        </Link>
                      </div>
                    </div>
                  </div>
                )}

                <div className="border border-[#eaeaea] bg-white rounded-3xl p-4 sm:p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-base font-extrabold">
                      Artículos y Slots del GO ({productGroups.length})
                    </h3>
                    <span className="text-[11px] text-[#777777]">
                      Selecciona tu opción en el menú desplegable
                    </span>
                  </div>

                  {productGroups.length === 0 ? (
                    <p className="text-xs text-[#777777] py-6 text-center">
                      Este GO no tiene variantes individuales configuradas.
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      {productGroups.map((group) => {
                        const availableCount = group.variants.filter(
                          (v) => v.stock > 0
                        ).length;
                        const selectedId =
                          selectedVariantByGroup[group.key] ||
                          group.variants.find((v) => v.stock > 0)?.id ||
                          group.variants[0]?.id ||
                          "";
                        const activeVariant =
                          group.variants.find((v) => v.id === selectedId) ||
                          group.variants[0];
                        const isDropdownOpen = openDropdownKey === group.key;
                        const soldOut =
                          !activeVariant || activeVariant.stock <= 0 || isClosed;
                        const isSubmittingThis = claimingGroupKey === group.key;

                        return (
                          <div
                            key={group.key}
                            className="border border-[#eaeaea] bg-white rounded-3xl p-4 flex flex-col justify-between gap-3.5"
                          >
                            <div className="flex items-start gap-3.5">
                              <div className="w-20 h-24 bg-[#fafafa] border border-[#eaeaea] rounded-2xl flex items-center justify-center p-2 flex-shrink-0">
                                <img
                                  src={group.image || go.coverImage}
                                  alt={group.baseTitle}
                                  className="w-full h-full object-contain"
                                />
                              </div>

                              <div className="min-w-0 flex-1 space-y-1.5">
                                <span
                                  className={`text-[9px] font-extrabold uppercase px-2.5 py-0.5 rounded-full inline-block ${
                                    availableCount <= 0
                                      ? "bg-[#141414] text-white"
                                      : "bg-[#d8ecfa] text-[#1e4e79]"
                                  }`}
                                >
                                  {availableCount <= 0
                                    ? "AGOTADO"
                                    : `${availableCount} / ${group.variants.length} DISP.`}
                                </span>

                                <h4 className="text-sm font-extrabold text-[#141414] leading-snug">
                                  {group.baseTitle}
                                </h4>

                                <p className="text-base font-black text-[#141414]">
                                  ${(activeVariant?.price ?? 0).toFixed(2)} USD
                                </p>
                              </div>
                            </div>

                            <div className="space-y-2.5">
                              <div className="space-y-1 relative" data-variant-dropdown>
                                <label className="block text-[11px] font-bold text-[#555555]">
                                  {group.optionLabel}
                                </label>

                                <button
                                  type="button"
                                  disabled={isClosed}
                                  onClick={() =>
                                    setOpenDropdownKey((prev) =>
                                      prev === group.key ? null : group.key
                                    )
                                  }
                                  className={`w-full flex items-center justify-between gap-2 rounded-2xl px-3.5 py-2.5 text-xs font-bold transition text-left ${
                                    isClosed
                                      ? "bg-[#f5f5f5] border border-[#e5e5e5] text-[#999999] cursor-not-allowed"
                                      : isDropdownOpen
                                      ? "bg-white border border-[#e89bb9] ring-2 ring-[#f9d8e6] text-[#141414]"
                                      : "bg-[#fff9fb] hover:bg-[#fdf2f7] border border-[#f0c6d8] text-[#141414]"
                                  }`}
                                >
                                  <span className="truncate">
                                    {activeVariant
                                      ? `${activeVariant.optionText} — $${activeVariant.price.toFixed(2)} ${
                                          activeVariant.stock <= 0
                                            ? "(Agotado)"
                                            : `(${activeVariant.stock} disp.)`
                                        }`
                                      : "Seleccionar opción"}
                                  </span>
                                  <ChevronDown
                                    className={`w-4 h-4 text-[#b84c78] flex-shrink-0 transition-transform duration-150 ${
                                      isDropdownOpen ? "rotate-180" : ""
                                    }`}
                                  />
                                </button>

                                {isDropdownOpen && !isClosed && (
                                  <div className="absolute left-0 right-0 top-full mt-1.5 z-30 bg-white border border-[#f0c6d8] rounded-2xl shadow-lg p-1.5 max-h-56 overflow-y-auto space-y-1">
                                    {group.variants.map((v) => {
                                      const isSelected = v.id === activeVariant?.id;
                                      const isOut = v.stock <= 0;

                                      return (
                                        <button
                                          key={v.id}
                                          type="button"
                                          disabled={isOut}
                                          onClick={() => {
                                            setSelectedVariantByGroup((prev) => ({
                                              ...prev,
                                              [group.key]: v.id,
                                            }));
                                            setOpenDropdownKey(null);
                                          }}
                                          className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs text-left transition ${
                                            isOut
                                              ? "text-[#b0b0b0] cursor-not-allowed bg-[#fafafa]"
                                              : isSelected
                                              ? "bg-[#f9d8e6] text-[#7a2648] font-extrabold"
                                              : "text-[#222222] font-semibold hover:bg-[#fff4f8] hover:text-[#b84c78]"
                                          }`}
                                        >
                                          <span className="truncate flex items-center gap-1.5">
                                            {isSelected && !isOut && (
                                              <Check className="w-3.5 h-3.5 text-[#b84c78] flex-shrink-0" />
                                            )}
                                            <span className="truncate">
                                              {v.optionText} — ${v.price.toFixed(2)}
                                            </span>
                                          </span>

                                          <span
                                            className={`text-[10px] font-bold px-2 py-0.5 rounded-full flex-shrink-0 ${
                                              isOut
                                                ? "bg-[#efefef] text-[#999999]"
                                                : isSelected
                                                ? "bg-white/80 text-[#7a2648]"
                                                : "bg-[#f4f4f4] text-[#555555]"
                                            }`}
                                          >
                                            {isOut ? "Agotado" : `${v.stock} disp.`}
                                          </span>
                                        </button>
                                      );
                                    })}
                                  </div>
                                )}
                              </div>

                              <button
                                type="button"
                                disabled={soldOut || isSubmittingThis}
                                onClick={() => handleClaimFromGroup(group)}
                                className={`w-full py-2.5 rounded-full text-xs font-extrabold uppercase tracking-wider flex items-center justify-center gap-1.5 transition ${
                                  soldOut
                                    ? "bg-[#f0f0f0] text-[#999999] cursor-not-allowed"
                                    : "bg-[#141414] text-white hover:bg-[#333333]"
                                }`}
                              >
                                <ShoppingBag className="w-3.5 h-3.5" />
                                <span>
                                  {isSubmittingThis
                                    ? "Reclamando..."
                                    : !activeVariant || activeVariant.stock <= 0
                                    ? "Sin stock"
                                    : isClosed
                                    ? "Cerrado"
                                    : "Reclamar slot"}
                                </span>
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </>
            )}

            {activeTab === "detalles" && (
              <div className="border border-[#eaeaea] bg-white rounded-3xl p-6 space-y-4 text-xs leading-relaxed">
                <h3 className="text-base font-extrabold">
                  Información y Condiciones del GO
                </h3>
                <p className="text-[#444444] whitespace-pre-line">
                  {go.description}
                </p>
                <div className="border-t border-[#f0f0f0] pt-3 space-y-1.5 text-[#666666]">
                  <p>• Al reclamar un slot adquieres un compromiso formal de compra.</p>
                  <p>• Recuerda registrar tu comprobante en tu Joiner Desk antes de la fecha límite.</p>
                  <p>• Una vez llegado a bodega Ecuador tienes 30 días de almacenamiento gratuito.</p>
                </div>
              </div>
            )}

            {activeTab === "envios" && (
              <div className="border border-[#eaeaea] bg-white rounded-3xl p-6 space-y-3 text-xs leading-relaxed">
                <h3 className="text-base font-extrabold">Envíos y Logística</h3>
                <p className="text-[#444444]">
                  Los pedidos se consolidan desde Corea del Sur hacia bodega en Ecuador. Si el GO habilita etapas adicionales (P2 traída/fees o P3 ruta EE. UU. → Ecuador), se notificarán en tu Joiner Desk.
                </p>
              </div>
            )}

            {activeTab === "faqs" && (
              <div className="border border-[#eaeaea] bg-white rounded-3xl p-6 space-y-3 text-xs leading-relaxed">
                <h3 className="text-base font-extrabold">Preguntas frecuentes</h3>
                <p className="font-bold text-[#141414]">¿Puedo cancelar un slot reclamado?</p>
                <p className="text-[#555555]">
                  No hay backouts una vez reclamado el slot; si deseas transferir tu lugar, revisa la opción de cesión en tu cuenta.
                </p>
              </div>
            )}

            {activeTab === "joiners" && (
              <div className="border border-[#eaeaea] bg-white rounded-3xl p-6 space-y-4">
                <h3 className="text-base font-extrabold">
                  Joiners Participantes ({goClaims.length})
                </h3>
                {!isJoined ? (
                  <div className="bg-[#fafafa] border border-[#eaeaea] rounded-2xl p-8 text-center space-y-2">
                    <Lock className="w-6 h-6 mx-auto text-[#888888]" />
                    <p className="text-xs font-bold">Sala Privada de Participantes</p>
                    <p className="text-xs text-[#666666]">
                      Únete a este GO reclamando un slot para ver la lista de participantes.
                    </p>
                  </div>
                ) : goClaims.length === 0 ? (
                  <p className="text-xs text-[#777777]">Aún no hay joiners registradas.</p>
                ) : (
                  <div className="divide-y divide-[#f0f0f0] border border-[#eaeaea] rounded-2xl overflow-hidden">
                    {goClaims.map((c) => {
                      const { total: cTotal, paid: cPaid } = getClaimTotalPaid(c);
                      const pending = Math.max(0, Number((cTotal - cPaid).toFixed(2)));
                      return (
                        <div
                          key={c.id}
                          className="p-3.5 flex items-center justify-between gap-3 text-xs"
                        >
                          <div>
                            <p className="font-extrabold">
                              {c.joinerName}{" "}
                              <span className="text-[#888888] font-normal">
                                ({c.joinerCode})
                              </span>
                            </p>
                            <p className="text-[#555555] mt-0.5">{c.itemTitle}</p>
                          </div>
                          <span
                            className={`text-[10px] font-bold px-2.5 py-1 rounded-full ${
                              pending <= 0.001
                                ? "bg-[#d7f3ea] text-[#1c5946]"
                                : "bg-[#f9d8e6] text-[#7a2648]"
                            }`}
                          >
                            {pending <= 0.001 ? "Pagado" : `Debe $${pending.toFixed(2)}`}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {activeTab === "updates" && (
              <div className="border border-[#eaeaea] bg-white rounded-3xl p-6 space-y-5">
                <h3 className="text-base font-extrabold">Actualizaciones y Proofs del GO</h3>

                {isAdmin && (
                  <form
                    onSubmit={handlePostUpdate}
                    className="bg-[#fafafa] border border-[#eaeaea] rounded-2xl p-4 space-y-3 text-xs"
                  >
                    <p className="font-extrabold uppercase text-[#7a2648]">
                      Publicar nueva actualización o foto de compra / llegada
                    </p>
                    <textarea
                      rows={2}
                      required
                      placeholder="Ej: ¡Comprado en tienda oficial! Aquí está el comprobante..."
                      value={updateText}
                      onChange={(e) => setUpdateText(e.target.value)}
                      className="w-full bg-white border border-[#dcdcdc] rounded-xl px-3 py-2"
                    />
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <PhotoUploader
                        label="Subir foto de proof desde galería"
                        onUploaded={(url) => setUpdateImage(url)}
                      />
                      <button
                        type="submit"
                        disabled={postingUpdate}
                        className="bg-[#141414] text-white rounded-full font-bold uppercase px-5 py-2 flex items-center gap-1.5"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>{postingUpdate ? "Publicando..." : "Publicar Proof"}</span>
                      </button>
                    </div>
                  </form>
                )}

                {!isJoined ? (
                  <div className="bg-[#fafafa] border border-[#eaeaea] rounded-2xl p-8 text-center space-y-2">
                    <Lock className="w-6 h-6 mx-auto text-[#888888]" />
                    <p className="text-xs text-[#666666]">
                      Solo las joiners unidas a este GO pueden ver las fotos de proofs.
                    </p>
                  </div>
                ) : !go.updates || go.updates.length === 0 ? (
                  <p className="text-xs text-[#777777]">
                    Aún no hay proofs publicados para este GO.
                  </p>
                ) : (
                  <div className="space-y-4">
                    {go.updates.map((u) => (
                      <div
                        key={u.id}
                        className="border border-[#eaeaea] rounded-2xl p-4 space-y-2 text-xs"
                      >
                        <p className="text-[10px] font-bold text-[#888888]">
                          {new Date(u.createdAt).toLocaleString("es-EC")}
                        </p>
                        <p className="font-medium leading-relaxed">{u.text}</p>
                        {u.image && (
                          <img
                            src={u.image}
                            alt="Proof"
                            className="max-h-72 object-contain border border-[#eaeaea] bg-[#fafafa] p-1"
                          />
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="lg:col-span-4 space-y-5 text-xs">
            <div className="border border-[#eaeaea] bg-white rounded-3xl p-5 space-y-4">
              <h3 className="text-sm font-extrabold">Estado del GO</h3>
              <div className="space-y-3.5">
                {LOGISTIC_STEPS.map((st, idx) => {
                  const isCurrent = go.status === st.key;
                  const currentIdx = LOGISTIC_STEPS.findIndex(
                    (s) => s.key === go.status
                  );
                  const isDone = currentIdx >= idx;

                  return (
                    <div key={st.key} className="flex items-start gap-3">
                      <div
                        className={`w-6 h-6 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5 text-[10px] font-black ${
                          isCurrent
                            ? "bg-[#e89bb9] text-white"
                            : isDone
                            ? "bg-[#d7f3ea] text-[#1c5946]"
                            : "bg-[#f2f2f2] text-[#999999]"
                        }`}
                      >
                        {isDone ? "✓" : idx + 1}
                      </div>
                      <div>
                        <p
                          className={`font-extrabold ${
                            isCurrent ? "text-[#7a2648]" : "text-[#141414]"
                          }`}
                        >
                          {st.title}
                        </p>
                        <p className="text-[11px] text-[#777777]">{st.desc}</p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="border border-[#eaeaea] bg-white rounded-3xl p-5 space-y-3">
              <div className="flex items-center gap-1.5">
                <Layers className="w-4 h-4 text-[#7a2648]" />
                <h3 className="text-sm font-extrabold">Etapas de pago del GO</h3>
              </div>
              <div className="space-y-2.5">
                {activeGoStages.map((st) => (
                  <div
                    key={st.key}
                    className="bg-[#fafafa] border border-[#eaeaea] rounded-2xl p-3 space-y-1"
                  >
                    <span
                      className={`${st.pillClass} text-[10px] font-extrabold px-2.5 py-0.5 rounded-full inline-block`}
                    >
                      {st.label}
                    </span>
                    <p className="text-[11px] text-[#666666]">{st.desc}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="border border-[#eaeaea] bg-white rounded-3xl p-5 space-y-3">
              <h3 className="text-sm font-extrabold">Información rápida</h3>
              <div className="divide-y divide-[#f2f2f2]">
                <div className="py-2.5 flex justify-between">
                  <span className="text-[#666666] flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-[#888888]" />
                    <span>Cierre del GO</span>
                  </span>
                  <span className="font-bold">
                    {new Date(go.deadline).toLocaleDateString("es-EC", {
                      day: "2-digit",
                      month: "short",
                      year: "numeric",
                    })}
                  </span>
                </div>

                <div className="py-2.5 flex justify-between">
                  <span className="text-[#666666] flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-[#888888]" />
                    <span>Estado actual</span>
                  </span>
                  <span className="font-bold text-[#7a2648]">{go.status}</span>
                </div>

                <div className="py-2.5 flex justify-between">
                  <span className="text-[#666666] flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5 text-[#888888]" />
                    <span>Participantes</span>
                  </span>
                  <span className="font-bold">{goClaims.length} claims</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
