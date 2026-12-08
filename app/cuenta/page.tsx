"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { onAuthStateChanged, signInWithPopup, signOut, User } from "firebase/auth";
import { firebaseAuth, googleProvider } from "@/lib/firebaseClient";
import type { JoinerProfile, ClaimRecord, ShipmentRequest } from "@/lib/types";
import JoinerClaimsGrouped from "@/components/JoinerClaimsGrouped";
import JoinerPaymentModal from "@/components/JoinerPaymentModal";
import JoinerWarehouseShipments from "@/components/JoinerWarehouseShipments";
import JoinerGoProposals from "@/components/JoinerGoProposals";
import {
  LayoutGrid,
  ShoppingBag,
  Package,
  Sparkles,
  User as UserIcon,
  Receipt,
  Repeat,
  LogOut,
  Copy,
  Check,
  AlertCircle,
  Eye,
} from "lucide-react";

type JoinerTab = "inicio" | "compras" | "bodega" | "propuestas" | "datos";

export default function JoinerDeskPage() {
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<JoinerProfile | null>(null);
  const [claims, setClaims] = useState<ClaimRecord[]>([]);
  const [shipments, setShipments] = useState<ShipmentRequest[]>([]);
  const [loading, setLoading] = useState(true);

  const [activeTab, setActiveTab] = useState<JoinerTab>("inicio");
  const [povUid, setPovUid] = useState<string | null>(null);

  // Registro inicial si es joiner nueva
  const [regName, setRegName] = useState("");
  const [regWhatsapp, setRegWhatsapp] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);

  // Modales
  const [showPayModal, setShowPayModal] = useState(false);
  const [transferClaimId, setTransferClaimId] = useState<string | null>(null);
  const [targetJoinerCode, setTargetJoinerCode] = useState("");
  const [transferring, setTransferring] = useState(false);

  const [copiedCode, setCopiedCode] = useState(false);
  const [bannerMsg, setBannerMsg] = useState("");

  useEffect(() => {
    const paramPov =
      typeof window !== "undefined"
        ? new URLSearchParams(window.location.search).get("pov")
        : null;
    setPovUid(paramPov);

    const unsub = onAuthStateChanged(firebaseAuth, async (user) => {
      setAuthUser(user);
      if (user) {
        setRegName(user.displayName || "");
        await loadJoinerData(user, paramPov);
      } else {
        setProfile(null);
        setClaims([]);
        setShipments([]);
      }
      setLoading(false);
    });
    return () => unsub();
  }, []);

  const loadJoinerData = async (user: User, customPov?: string | null) => {
    const token = await user.getIdToken();
    const url = customPov
      ? `/api/joiner?povUid=${encodeURIComponent(customPov)}`
      : "/api/joiner";

    const [resJoiner, resShip] = await Promise.all([
      fetch(url, { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" }),
      fetch("/api/shipments", {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
      }),
    ]);

    if (resJoiner.ok) {
      const data = await resJoiner.json();
      setProfile(data.profile || null);
      setClaims(data.claims || []);
    }
    if (resShip.ok) {
      const sData = await resShip.json();
      setShipments(sData.shipments || []);
    }
  };

  const handleCompleteProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authUser) return;
    setSavingProfile(true);
    try {
      const token = await authUser.getIdToken();
      const res = await fetch("/api/joiner", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ name: regName.trim(), whatsapp: regWhatsapp.trim() }),
      });
      if (res.ok) {
        const data = await res.json();
        setProfile(data.profile);
      }
    } finally {
      setSavingProfile(false);
    }
  };

  const handleTransferClaim = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authUser || !transferClaimId || !targetJoinerCode.trim()) return;
    setTransferring(true);
    try {
      const token = await authUser.getIdToken();
      const res = await fetch("/api/claims/transfer", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          claimId: transferClaimId,
          targetJoinerCode: targetJoinerCode.trim().toUpperCase(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setBannerMsg(data.error || "No se pudo transferir el ítem.");
      } else {
        setBannerMsg("¡Ítem cedido correctamente! ♡");
        setTransferClaimId(null);
        setTargetJoinerCode("");
        await loadJoinerData(authUser, povUid);
      }
    } finally {
      setTransferring(false);
    }
  };
  if (loading) {
    return (
      <div className="max-w-6xl mx-auto px-6 py-24 text-center text-xs uppercase tracking-widest text-[#888888]">
        Cargando tu Joiner Desk...
      </div>
    );
  }

  if (!authUser) {
    return (
      <div className="max-w-md mx-auto px-6 py-24 text-center space-y-5">
        <span className="badge-pink text-[10px] font-extrabold uppercase px-3 py-1">
          JOINER DESK · HYUNEATELIER
        </span>
        <h1 className="text-3xl font-extrabold tracking-tight">Tu cuenta de Joiner ♡</h1>
        <p className="text-xs text-[#666666] leading-relaxed">
          Inicia sesión con Google para revisar tus Group Orders, compras en Tienda, registrar
          comprobantes y consolidar tus envíos en bodega.
        </p>
        <button
          type="button"
          onClick={() => signInWithPopup(firebaseAuth, googleProvider)}
          className="w-full bg-[#141414] hover:bg-[#333333] text-white text-xs font-extrabold uppercase tracking-wider py-3.5"
        >
          Continuar con Google
        </button>
      </div>
    );
  }

  if (!profile && !povUid) {
    return (
      <div className="max-w-md mx-auto px-6 py-16 space-y-5">
        <div className="border border-[#eaeaea] bg-white p-6 space-y-4">
          <span className="badge-mint text-[10px] font-extrabold uppercase px-2.5 py-0.5">
            PASO ÚNICO DE BIENVENIDA
          </span>
          <h1 className="text-2xl font-extrabold">Activa tu código HYU ♡</h1>
          <p className="text-xs text-[#666666]">
            Registra tu nombre y WhatsApp para generar tu código único de joiner y vincular tus
            pedidos.
          </p>
          <form onSubmit={handleCompleteProfile} className="space-y-3 text-xs">
            <div>
              <label className="block font-bold mb-1">Tu nombre completo</label>
              <input
                type="text"
                required
                value={regName}
                onChange={(e) => setRegName(e.target.value)}
                className="w-full border border-[#dcdcdc] px-3 py-2.5"
              />
            </div>
            <div>
              <label className="block font-bold mb-1">Número de WhatsApp</label>
              <input
                type="tel"
                required
                placeholder="Ej: 0991234567"
                value={regWhatsapp}
                onChange={(e) => setRegWhatsapp(e.target.value)}
                className="w-full border border-[#dcdcdc] px-3 py-2.5"
              />
            </div>
            <button
              type="submit"
              disabled={savingProfile}
              className="w-full bg-[#141414] text-white font-extrabold uppercase py-3"
            >
              {savingProfile ? "Creando código..." : "Generar mi código HYU ♡"}
            </button>
          </form>
        </div>
      </div>
    );
  }

  const totalPending = claims.reduce(
    (acc, c) => acc + Math.max(0, c.totalPrice - c.amountPaid),
    0
  );
  const warehouseCount = claims.filter(
    (c) =>
      c.status !== "Enviado" &&
      (c.amountPaid >= c.totalPrice || c.status.toLowerCase() === "pagado")
  ).length;
  const urgentItems = claims.filter((c) => c.totalPrice - c.amountPaid > 0);
  const transferItem = claims.find((c) => c.id === transferClaimId) || null;

  const navItems: Array<{ id: JoinerTab; label: string; icon: any; badge?: number }> = [
    { id: "inicio", label: "Inicio", icon: LayoutGrid },
    { id: "compras", label: "Mis Compras y GOs", icon: ShoppingBag, badge: claims.length },
    { id: "bodega", label: "Bodega & Envíos", icon: Package, badge: warehouseCount },
    { id: "propuestas", label: "Propuestas de GO", icon: Sparkles },
    { id: "datos", label: "Mis Datos", icon: UserIcon },
  ];
  return (
    <div className="max-w-[1400px] mx-auto px-4 sm:px-6 py-6 space-y-5">
      {povUid && (
        <div className="bg-[#141414] text-white px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="flex items-center gap-2">
            <Eye className="w-4 h-4 text-[#f9d8e6]" />
            <span>
              <strong>MODO POV ADMIN:</strong> Viendo el Joiner Desk de{" "}
              <strong className="text-[#f9d8e6]">{profile?.name || povUid}</strong>
            </span>
          </span>
          <Link href="/admin" className="bg-[#f9d8e6] text-[#7a2648] font-extrabold px-3 py-1">
            ← Volver a mi Panel Admin
          </Link>
        </div>
      )}

      {bannerMsg && (
        <div className="bg-[#d7f3ea] border border-[#68b89e] text-[#1c5946] px-4 py-3 text-xs font-bold">
          {bannerMsg}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <aside className="lg:col-span-3 border border-[#eaeaea] bg-[#fafafa] p-5 space-y-5">
          <div className="flex items-center gap-3 border-b border-[#eaeaea] pb-4">
            <div className="w-12 h-12 rounded-full bg-[#f9d8e6] border border-[#e89bb9] text-[#7a2648] font-black text-lg flex items-center justify-center flex-shrink-0">
              {(profile?.name || authUser.email || "J").charAt(0).toUpperCase()}
            </div>
            <div className="min-w-0">
              <p className="text-sm font-extrabold truncate">
                {profile?.name || authUser.displayName || "Joiner"} ♡
              </p>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(profile?.joinerCode || "");
                  setCopiedCode(true);
                  setTimeout(() => setCopiedCode(false), 1800);
                }}
                className="text-[11px] font-bold text-[#7a2648] flex items-center gap-1 mt-0.5"
              >
                <span>{profile?.joinerCode || "HYU"}</span>
                {copiedCode ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
              </button>
            </div>
          </div>

          <nav className="space-y-1 text-xs">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`w-full px-3 py-2.5 flex items-center justify-between transition-colors ${
                    active
                      ? "bg-[#f9d8e6] text-[#7a2648] font-extrabold"
                      : "text-[#444444] hover:bg-white font-semibold"
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className="w-4 h-4" />
                    <span>{item.label}</span>
                  </span>
                  {typeof item.badge === "number" && item.badge > 0 && (
                    <span className="bg-white border border-[#eaeaea] text-[10px] font-extrabold px-2 py-0.5 rounded-full">
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          <div className="border-t border-[#eaeaea] pt-3 space-y-2 text-xs">
            <button
              type="button"
              onClick={() => setShowPayModal(true)}
              className="w-full bg-[#141414] hover:bg-[#333333] text-white font-extrabold uppercase py-2.5 flex items-center justify-center gap-1.5"
            >
              <Receipt className="w-3.5 h-3.5" />
              <span>Registrar Pago</span>
            </button>

            {!povUid && (
              <button
                type="button"
                onClick={() => signOut(firebaseAuth)}
                className="w-full text-[#777777] hover:text-[#141414] py-2 font-bold flex items-center justify-center gap-1.5"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Cerrar sesión</span>
              </button>
            )}
          </div>
        </aside>

        <main className="lg:col-span-9 space-y-6">
          {activeTab === "inicio" && (
            <div className="space-y-6">
              <div className="border border-[#eaeaea] bg-white p-6 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <span className="badge-pink text-[10px] font-extrabold uppercase px-2.5 py-0.5">
                    JOINER DESK · HYUNEATELIER
                  </span>
                  <h1 className="text-2xl font-extrabold mt-1">
                    ¡Hola, {profile?.name || "Joiner"}! ♡
                  </h1>
                  <p className="text-xs text-[#666666]">
                    Aquí tienes el resumen de tus artículos, saldo pendiente y bodega lista para
                    enviar.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setShowPayModal(true)}
                  className="bg-[#e89bb9] hover:bg-[#dc83a6] text-white text-xs font-extrabold uppercase px-5 py-3 flex items-center gap-2"
                >
                  <Receipt className="w-4 h-4" />
                  <span>Registrar Pago / Abono</span>
                </button>
              </div>

              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
                <div className="border border-[#eaeaea] bg-[#f9d8e6]/30 p-4">
                  <p className="text-[11px] font-bold text-[#7a2648]">Saldo pendiente</p>
                  <p className="text-2xl font-black text-[#7a2648] mt-1">
                    ${totalPending.toFixed(2)}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setActiveTab("compras")}
                  className="border border-[#eaeaea] bg-white p-4 text-left hover:border-[#141414]"
                >
                  <p className="text-[11px] font-bold text-[#555555]">Artículos totales</p>
                  <p className="text-2xl font-black mt-1">{claims.length}</p>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab("bodega")}
                  className="border border-[#eaeaea] bg-[#d7f3ea]/35 p-4 text-left hover:border-[#68b89e]"
                >
                  <p className="text-[11px] font-bold text-[#1c5946]">Listos en Bodega</p>
                  <p className="text-2xl font-black text-[#1c5946] mt-1">{warehouseCount}</p>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab("bodega")}
                  className="border border-[#eaeaea] bg-[#d8ecfa]/35 p-4 text-left hover:border-[#6ba5d6]"
                >
                  <p className="text-[11px] font-bold text-[#1e4e79]">Envíos solicitados</p>
                  <p className="text-2xl font-black text-[#1e4e79] mt-1">{shipments.length}</p>
                </button>
              </div>

              {urgentItems.length > 0 && (
                <div className="border border-[#f9d8e6] bg-[#f9d8e6]/20 p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-extrabold uppercase text-[#7a2648] flex items-center gap-1.5">
                      <AlertCircle className="w-4 h-4" />
                      <span>Tienes {urgentItems.length} ítem(s) con saldo pendiente</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowPayModal(true)}
                      className="text-xs font-extrabold underline text-[#7a2648]"
                    >
                      Pagar ahora →
                    </button>
                  </div>
                </div>
              )}

              <JoinerClaimsGrouped
                claims={claims}
                onOpenTransfer={(id) => setTransferClaimId(id)}
                onOpenPayment={() => setShowPayModal(true)}
              />
            </div>
          )}
          {activeTab === "compras" && (
            <div className="space-y-4">
              <div className="flex items-center justify-between border-b border-[#eaeaea] pb-3">
                <h2 className="text-xl font-extrabold">
                  Mis Compras y Group Orders ({claims.length})
                </h2>
                <div className="flex gap-3 text-xs font-bold">
                  <Link href="/gos" className="text-[#7a2648] hover:underline">
                    + Unirme a un GO
                  </Link>
                  <Link href="/tienda" className="text-[#1c5946] hover:underline">
                    + Ir a Tienda
                  </Link>
                </div>
              </div>

              <JoinerClaimsGrouped
                claims={claims}
                onOpenTransfer={(id) => setTransferClaimId(id)}
                onOpenPayment={() => setShowPayModal(true)}
              />
            </div>
          )}

          {activeTab === "bodega" && (
            <JoinerWarehouseShipments
              claims={claims}
              shipments={shipments}
              onSuccess={async () => {
                if (authUser) await loadJoinerData(authUser, povUid);
              }}
            />
          )}

          {activeTab === "propuestas" && (
            <JoinerGoProposals
              joinerName={profile?.name || "Joiner"}
              joinerCode={profile?.joinerCode || "HYU"}
            />
          )}

          {activeTab === "datos" && (
            <div className="border border-[#eaeaea] bg-white p-6 space-y-3 text-xs">
              <h2 className="text-lg font-extrabold">Mis Datos de Joiner</h2>
              <p><strong>Nombre:</strong> {profile?.name}</p>
              <p><strong>Código único:</strong> {profile?.joinerCode}</p>
              <p><strong>Correo:</strong> {profile?.email || authUser.email}</p>
              <p><strong>WhatsApp:</strong> {profile?.whatsapp || "No registrado"}</p>
            </div>
          )}
        </main>
      </div>

      {showPayModal && (
        <JoinerPaymentModal
          claims={claims}
          onClose={() => setShowPayModal(false)}
          onSuccess={async () => {
            if (authUser) await loadJoinerData(authUser, povUid);
          }}
        />
      )}

      {transferItem && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white border border-[#eaeaea] max-w-md w-full p-6 space-y-4 text-xs">
            <div className="flex items-center justify-between border-b border-[#eaeaea] pb-3">
              <h3 className="text-sm font-extrabold uppercase flex items-center gap-1.5">
                <Repeat className="w-4 h-4 text-[#e89bb9]" />
                <span>Ceder Ítem a otra Joiner</span>
              </h3>
              <button
                type="button"
                onClick={() => setTransferClaimId(null)}
                className="font-bold text-[#888888]"
              >
                ✕
              </button>
            </div>

            <div className="bg-[#fafafa] border border-[#eaeaea] p-3 flex items-center justify-between text-center">
              <div>
                <p className="font-extrabold">{profile?.name}</p>
                <p className="text-[10px] text-[#777777]">Cedente</p>
              </div>
              <span className="text-base font-black text-[#e89bb9]">⇄</span>
              <div>
                <p className="font-extrabold text-[#7a2648]">
                  {targetJoinerCode || "Receptora"}
                </p>
                <p className="text-[10px] text-[#777777]">Código HYU</p>
              </div>
            </div>

            <div className="border border-[#eaeaea] p-3 flex items-center gap-3">
              <img
                src={transferItem.itemImage}
                alt={transferItem.itemTitle}
                className="w-10 h-12 object-contain"
              />
              <div>
                <p className="font-bold">{transferItem.itemTitle}</p>
                <p className="text-[#7a2648] font-extrabold">
                  ${transferItem.totalPrice.toFixed(2)} USD
                </p>
              </div>
            </div>

            <form onSubmit={handleTransferClaim} className="space-y-3">
              <div>
                <label className="block font-bold mb-1">
                  Código HYU de la joiner que recibe este ítem:
                </label>
                <input
                  type="text"
                  required
                  placeholder="Ej: HYU-012"
                  value={targetJoinerCode}
                  onChange={(e) => setTargetJoinerCode(e.target.value)}
                  className="w-full border border-[#dcdcdc] px-3 py-2 uppercase font-bold"
                />
              </div>
              <button
                type="submit"
                disabled={transferring}
                className="w-full bg-[#141414] text-white font-extrabold uppercase py-3"
              >
                {transferring ? "Transfiriendo..." : "Confirmar cesión ♡"}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
