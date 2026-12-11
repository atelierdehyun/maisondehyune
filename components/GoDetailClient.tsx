"use client";

import React, { useEffect, useRef, useState } from "react";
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
  Sparkles,
  Receipt,
  Layers,
} from "lucide-react";

const LOGISTIC_STEPS = [
  { key: "Abierto", title: "GO abierto", desc: "Puedes unirte y reclamar slots." },
  { key: "Cerrado", title: "Cierre de claims", desc: "Consolidando lista final." },
  { key: "Comprado en Corea", title: "Comprado en Corea", desc: "Pedido realizado en tienda oficial." },
  { key: "En camino a Ecuador", title: "En camino a Ecuador", desc: "Envío internacional en tránsito." },
  { key: "En bodega Ecuador", title: "Recibido en bodega EC", desc: "Listo para entrega o envío nacional." },
];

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

  const [activeTab, setActiveTab] = useState<"participacion" | "detalles" | "joiners" | "updates">(
    "participacion"
  );
  const [claimingItemId, setClaimingItemId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState("");

  const [updateText, setUpdateText] = useState("");
  const [updateImage, setUpdateImage] = useState("");
  const [postingUpdate, setPostingUpdate] = useState(false);

  useEffect(() => {
    let active = true;

    void loadGoData(null);

    const unsub = onAuthStateChanged(firebaseAuth, (user) => {
      if (!active) return;
      setAuthUser(user);
      setProfile(null);

      if (!user) {
        return;
      }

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

  const handleClaimSlot = async (itemId: string) => {
    if (!authUser) {
      setFeedback("Inicia sesión en Joiner Desk para reclamar un slot.");
      return;
    }
    setClaimingItemId(itemId);
    setFeedback("");
    try {
      const token = await authUser.getIdToken();
      const res = await fetch("/api/gos/claim", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ goId, variantId: itemId }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback(`Error: ${data.error}`);
      } else {
        setFeedback("¡Slot reclamado! Ya aparece en tu tarjeta 'Mi claim' y en tu Joiner Desk.");
        await loadGoData();
      }
    } finally {
      setClaimingItemId(null);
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
          className="inline-flex items-center justify-center border border-[#e5e5e5] px-5 py-2 text-xs font-bold"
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

  // Resumen por etapas de los claims de la joiner en este GO
  const stageBreakdown = myClaims.reduce(
    (acc, c) => {
      const ps = c.paymentStages;
      if (!ps) {
        acc.s1Amount += Number(c.totalPrice || 0);
        acc.s1Paid += Number(c.amountPaid || 0);
        return acc;
      }
      acc.s1Amount += Number(ps.stage1?.amount ?? c.totalPrice ?? 0);
      acc.s1Paid += Number(
        ps.stage1?.paid ?? Math.min(Number(ps.stage1?.amount ?? c.totalPrice ?? 0), Number(c.amountPaid || 0))
      );
      if (ps.stage2?.enabled) {
        acc.s2Enabled = true;
        acc.s2Label = ps.stage2.label || acc.s2Label;
        acc.s2Amount += Number(ps.stage2.amount || 0);
        acc.s2Paid += Number(ps.stage2.paid || 0);
      }
      if (ps.stage3?.enabled) {
        acc.s3Enabled = true;
        acc.s3Label = ps.stage3.label || acc.s3Label;
        acc.s3Amount += Number(ps.stage3.amount || 0);
        acc.s3Paid += Number(ps.stage3.paid || 0);
      }
      return acc;
    },
    {
      s1Label: "P1 - Inicial",
      s1Amount: 0,
      s1Paid: 0,
      s2Enabled: Boolean(go.paymentStages?.stage2?.enabled),
      s2Label: go.paymentStages?.stage2?.label || "P2 - Traída y Fees/Impuestos",
      s2Amount: 0,
      s2Paid: 0,
      s3Enabled: Boolean(go.paymentStages?.stage3?.enabled),
      s3Label: go.paymentStages?.stage3?.label || "P3 - Ruta EE. UU. -> Ecuador",
      s3Amount: 0,
      s3Paid: 0,
    }
  );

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
    <div className="max-w-7xl mx-auto px-4 sm:px-8 py-6 space-y-6">
      <div className="flex items-center justify-between">
        <Link
          href="/gos"
          className="inline-flex items-center gap-1.5 text-xs font-bold text-[#555555] hover:text-[#141414]"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Todos los GOs</span>
        </Link>

        {isAdmin && (
          <span className="badge-pink text-[10px] font-extrabold uppercase px-3 py-1 rounded-full">
            Vista Admin Activa
          </span>
        )}
      </div>

      <div className="border border-[#eaeaea] bg-gradient-to-r from-[#f9d8e6]/35 via-white to-[#d8ecfa]/35 p-5 sm:p-7 flex flex-col md:flex-row items-center gap-6">
        <div className="w-full md:w-64 h-44 bg-white border border-[#eaeaea] flex items-center justify-center p-2 flex-shrink-0">
          <img
            src={go.coverImage}
            alt={go.title}
            className="w-full h-full object-contain"
          />
        </div>

        <div className="flex-1 space-y-3 text-center md:text-left">
          <div className="flex flex-wrap items-center justify-center md:justify-start gap-2">
            <span className="bg-[#f9d8e6] text-[#7a2648] text-[10px] font-extrabold uppercase tracking-wider px-3 py-1 rounded-full">
              Group Order · {go.group}
            </span>
            <span className="badge-mint text-[10px] font-extrabold uppercase tracking-wider px-3 py-1 rounded-full">
              {go.status}
            </span>
          </div>

          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#141414]">
            {go.title}
          </h1>

          <p className="text-xs sm:text-sm text-[#555555] max-w-2xl leading-relaxed">
            {go.description}
          </p>

          <div className="flex flex-wrap items-center justify-center md:justify-start gap-4 pt-1 text-xs font-bold text-[#444444]">
            <span className="flex items-center gap-1.5 bg-white border border-[#eaeaea] px-3 py-1.5">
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

            <span className="flex items-center gap-1.5 bg-white border border-[#eaeaea] px-3 py-1.5">
              <Users className="w-3.5 h-3.5 text-[#6ba5d6]" />
              <span>{goClaims.length} slots reclamados</span>
            </span>
          </div>
        </div>
      </div>

      <div className="flex items-center gap-2 overflow-x-auto border-b border-[#eaeaea] pb-2 text-xs">
        {[
          { id: "participacion", label: "Mi participación & Slots", icon: Sparkles },
          { id: "detalles", label: "Detalles del GO", icon: FileText },
          { id: "joiners", label: `Joiners (${goClaims.length})`, icon: Users },
          { id: "updates", label: `Actualizaciones (${go.updates?.length || 0})`, icon: Send },
        ].map((t) => {
          const Icon = t.icon;
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id as any)}
              className={`px-4 py-2 font-bold whitespace-nowrap flex items-center gap-1.5 border-b-2 transition-colors ${
                active
                  ? "border-[#e89bb9] bg-[#f9d8e6]/30 text-[#7a2648]"
                  : "border-transparent text-[#666666] hover:text-[#141414]"
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {feedback && (
        <div className="bg-[#d7f3ea] border border-[#68b89e] text-[#1c5946] px-4 py-3 text-xs font-bold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" />
          <span>{feedback}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 space-y-6">
          {activeTab === "participacion" && (
            <>
              {myClaims.length > 0 && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="border border-[#eaeaea] bg-white p-5 space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-extrabold">Mi claim ♡ ({myClaims.length})</h3>
                      <span className="badge-mint text-[10px] font-bold px-2.5 py-0.5 rounded-full">
                        ✓ Confirmado
                      </span>
                    </div>
                    <div className="space-y-2 max-h-40 overflow-y-auto">
                      {myClaims.map((mc) => {
                        const { total: mcTotal } = getClaimTotalPaid(mc);
                        return (
                          <div key={mc.id} className="flex items-center justify-between text-xs">
                            <span className="font-bold truncate pr-2">{mc.itemTitle}</span>
                            <span className="font-extrabold flex-shrink-0">
                              ${mcTotal.toFixed(2)} USD
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <div className="border border-[#eaeaea] bg-white p-5 space-y-3 flex flex-col justify-between">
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
                      <div className="w-full h-2 bg-[#f0f0f0] overflow-hidden">
                        <div
                          className="h-full bg-[#e89bb9]"
                          style={{ width: `${myPct}%` }}
                        />
                      </div>

                      {(stageBreakdown.s2Enabled || stageBreakdown.s3Enabled) && (
                        <div className="pt-1.5 space-y-1 text-[11px]">
                          <div className="flex items-center justify-between text-[#555555]">
                            <span>{stageBreakdown.s1Label}</span>
                            <span className="font-bold text-[#141414]">
                              ${stageBreakdown.s1Paid.toFixed(2)} / ${stageBreakdown.s1Amount.toFixed(2)}
                            </span>
                          </div>
                          {stageBreakdown.s2Enabled && (
                            <div className="flex items-center justify-between text-[#555555]">
                              <span>{stageBreakdown.s2Label}</span>
                              <span className="font-bold text-[#1e4e79]">
                                ${stageBreakdown.s2Paid.toFixed(2)} / ${stageBreakdown.s2Amount.toFixed(2)}
                              </span>
                            </div>
                          )}
                          {stageBreakdown.s3Enabled && (
                            <div className="flex items-center justify-between text-[#555555]">
                              <span>{stageBreakdown.s3Label}</span>
                              <span className="font-bold text-[#1c5946]">
                                ${stageBreakdown.s3Paid.toFixed(2)} / ${stageBreakdown.s3Amount.toFixed(2)}
                              </span>
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="flex gap-2 pt-2">
                      <Link
                        href="/cuenta"
                        className="flex-1 bg-[#e89bb9] hover:bg-[#dc84a7] text-white text-xs font-extrabold py-2 text-center flex items-center justify-center gap-1.5"
                      >
                        <Receipt className="w-3.5 h-3.5" />
                        <span>Registrar pago</span>
                      </Link>
                      <Link
                        href="/cuenta"
                        className="border border-[#dcdcdc] hover:border-[#141414] text-xs font-bold px-3 py-2 text-center"
                      >
                        Ver mis pagos
                      </Link>
                    </div>
                  </div>
                </div>
              )}

              <div className="border border-[#eaeaea] bg-white p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-extrabold">
                    Artículos y Slots del GO ({go.items?.length || 0})
                  </h3>
                  <span className="text-[11px] text-[#777777]">
                    Reclama tu opción en un toque
                  </span>
                </div>

                {!go.items || go.items.length === 0 ? (
                  <p className="text-xs text-[#777777] py-6 text-center">
                    Este GO no tiene variantes individuales configuradas.
                  </p>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                    {go.items.map((item) => {
                      const soldOut = item.stock <= 0 || isClosed;
                      return (
                        <div
                          key={item.id}
                          className={`border border-[#eaeaea] bg-white flex flex-col justify-between ${
                            item.stock <= 0 ? "opacity-55" : ""
                          }`}
                        >
                          <div className="relative aspect-[3/4] bg-[#fafafa] border-b border-[#eaeaea] flex items-center justify-center p-2">
                            <img
                              src={item.image || go.coverImage}
                              alt={item.label}
                              className="w-full h-full object-contain"
                            />
                            <span
                              className={`absolute top-2 left-2 text-[9px] font-extrabold uppercase px-2 py-0.5 ${
                                item.stock <= 0 ? "bg-[#141414] text-white" : "badge-sky"
                              }`}
                            >
                              {item.stock <= 0 ? "AGOTADO" : `${item.stock} DISP.`}
                            </span>
                          </div>

                          <div className="p-3 space-y-2 flex-1 flex flex-col justify-between">
                            <div>
                              <h4 className="text-xs font-extrabold leading-snug line-clamp-2">
                                {item.label}
                              </h4>
                              <p className="text-sm font-black mt-1">
                                ${item.price.toFixed(2)} USD
                              </p>
                            </div>
                            <button
                              disabled={soldOut || claimingItemId === item.id}
                              onClick={() => handleClaimSlot(item.id)}
                              className={`w-full py-2 text-[11px] font-bold uppercase tracking-wider flex items-center justify-center gap-1.5 ${
                                soldOut
                                  ? "bg-[#f0f0f0] text-[#999999] cursor-not-allowed"
                                  : "bg-[#141414] text-white hover:bg-[#333333]"
                              }`}
                            >
                              <ShoppingBag className="w-3.5 h-3.5" />
                              <span>
                                {item.stock <= 0
                                  ? "Sin stock"
                                  : isClosed
                                  ? "Cerrado"
                                  : "Reclamar"}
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
            <div className="border border-[#eaeaea] bg-white p-6 space-y-4 text-xs leading-relaxed">
              <h3 className="text-base font-extrabold">Información y Condiciones del GO</h3>
              <p className="text-[#444444] whitespace-pre-line">{go.description}</p>
              <div className="border-t border-[#f0f0f0] pt-3 space-y-1.5 text-[#666666]">
                <p>• Al reclamar un slot adquieres un compromiso formal de compra.</p>
                <p>• Recuerda registrar tu comprobante en tu Joiner Desk antes de la fecha límite.</p>
                <p>• Una vez llegado a bodega Ecuador tienes 30 días de almacenamiento gratuito.</p>
              </div>
            </div>
          )}

          {activeTab === "joiners" && (
            <div className="border border-[#eaeaea] bg-white p-6 space-y-4">
              <h3 className="text-base font-extrabold">
                Joiners Participantes ({goClaims.length})
              </h3>
              {!isJoined ? (
                <div className="bg-[#fafafa] border border-[#eaeaea] p-8 text-center space-y-2">
                  <Lock className="w-6 h-6 mx-auto text-[#888888]" />
                  <p className="text-xs font-bold">Sala Privada de Participantes</p>
                  <p className="text-xs text-[#666666]">
                    Únete a este GO reclamando un slot para ver la lista de participantes.
                  </p>
                </div>
              ) : goClaims.length === 0 ? (
                <p className="text-xs text-[#777777]">Aún no hay joiners registradas.</p>
              ) : (
                <div className="divide-y divide-[#f0f0f0] border border-[#eaeaea]">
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
                            <span className="text-[#888888] font-normal">({c.joinerCode})</span>
                          </p>
                          <p className="text-[#555555] mt-0.5">{c.itemTitle}</p>
                        </div>
                        <span
                          className={`text-[10px] font-bold px-2.5 py-1 rounded-full ${
                            pending <= 0.001 ? "badge-mint" : "badge-pink"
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
            <div className="border border-[#eaeaea] bg-white p-6 space-y-5">
              <h3 className="text-base font-extrabold">Actualizaciones y Proofs del GO</h3>

              {isAdmin && (
                <form
                  onSubmit={handlePostUpdate}
                  className="bg-[#fafafa] border border-[#eaeaea] p-4 space-y-3 text-xs"
                >
                  <p className="font-extrabold uppercase text-[#7a2648]">
                    Publicar nueva actualización o foto de compra / llegada
                  </p>
                  <textarea
                    rows={2}
                    required
                    placeholder="Ej: ¡Comprado en Weverse Shop! Aquí está el comprobante..."
                    value={updateText}
                    onChange={(e) => setUpdateText(e.target.value)}
                    className="w-full bg-white border border-[#dcdcdc] px-3 py-2"
                  />
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <PhotoUploader
                      label="Subir foto de proof desde galería"
                      onUploaded={(url) => setUpdateImage(url)}
                    />
                    <button
                      type="submit"
                      disabled={postingUpdate}
                      className="bg-[#141414] text-white font-bold uppercase px-5 py-2 flex items-center gap-1.5"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>{postingUpdate ? "Publicando..." : "Publicar Proof"}</span>
                    </button>
                  </div>
                  {updateImage && (
                    <img
                      src={updateImage}
                      alt="Preview proof"
                      className="h-24 object-contain border border-[#eaeaea] bg-white p-1"
                    />
                  )}
                </form>
              )}

              {!isJoined ? (
                <div className="bg-[#fafafa] border border-[#eaeaea] p-8 text-center space-y-2">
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
                    <div key={u.id} className="border border-[#eaeaea] p-4 space-y-2 text-xs">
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
          <div className="border border-[#eaeaea] bg-white p-5 space-y-4">
            <h3 className="text-sm font-extrabold">Estado del GO</h3>
            <div className="space-y-3.5">
              {LOGISTIC_STEPS.map((st, idx) => {
                const isCurrent = go.status === st.key;
                const currentIdx = LOGISTIC_STEPS.findIndex((s) => s.key === go.status);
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

          <div className="border border-[#eaeaea] bg-white p-5 space-y-3">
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

          <div className="border border-[#eaeaea] bg-white p-5 space-y-3">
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
  );
}
