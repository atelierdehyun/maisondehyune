"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { onAuthStateChanged, User } from "firebase/auth";
import { doc, updateDoc, increment } from "firebase/firestore";
import { firebaseAuth, firebaseDb } from "@/lib/firebaseClient";
import type {
  GroupOrder,
  ShopItem,
  ClaimRecord,
  PaymentRecord,
  ShipmentRequest,
  JoinerProfile,
} from "@/lib/types";
import AdminOverview from "@/components/AdminOverview";
import AdminPaymentVerifier from "@/components/AdminPaymentVerifier";
import AdminGosManager from "@/components/AdminGosManager";
import AdminShopManager from "@/components/AdminShopManager";
import AdminShipmentsManager from "@/components/AdminShipmentsManager";
import AdminJoinerCRM from "@/components/AdminJoinerCRM";
import AdminSiteEditor from "@/components/AdminSiteEditor";
import {
  ShieldCheck,
  Eye,
  Receipt,
  Package,
  Store,
  Truck,
  Users,
  CheckCircle2,
  Sliders,
  Sparkles,
  Home,
  Plus,
  ChevronRight,
  Calendar,
  Wallet,
} from "lucide-react";

type AdminTab =
  | "overview"
  | "payments"
  | "gos"
  | "shop"
  | "shipments"
  | "joiners"
  | "site";

export default function AdminDashboardPage() {
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<AdminTab>("overview");

  const [gos, setGos] = useState<GroupOrder[]>([]);
  const [shopItems, setShopItems] = useState<ShopItem[]>([]);
  const [claims, setClaims] = useState<ClaimRecord[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [shipments, setShipments] = useState<ShipmentRequest[]>([]);
  const [users, setUsers] = useState<JoinerProfile[]>([]);

  const [selectedJoinerId, setSelectedJoinerId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState("");
  const [povPickerOpen, setPovPickerOpen] = useState(false);

  useEffect(() => {
    const unsub = onAuthStateChanged(firebaseAuth, async (user) => {
      setAuthUser(user);
      if (user && user.email?.toLowerCase() === "liahwang1852@gmail.com") {
        setIsAdmin(true);
        await refreshAllData();
      } else {
        setIsAdmin(false);
      }
      setLoading(false);
    });
    return () => unsub();
  }, []);
  const refreshAllData = async () => {
    const currentUser = firebaseAuth.currentUser;
    if (!currentUser) return;
    const token = await currentUser.getIdToken();
    const res = await fetch("/api/admin/todo", {
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
    });
    if (!res.ok) return;
    const data = await res.json();

    setGos(data.gos || []);
    setShopItems(data.shopItems || []);
    setClaims(
      (data.claims || []).sort((a: ClaimRecord, b: ClaimRecord) =>
        (a.createdAt || "").localeCompare(b.createdAt || "")
      )
    );
    setPayments(
      (data.payments || []).sort((a: PaymentRecord, b: PaymentRecord) =>
        (b.createdAt || "").localeCompare(a.createdAt || "")
      )
    );
    setShipments(data.shipments || []);
    setUsers(data.users || []);
  };

  const handlePaymentDecision = async (payment: PaymentRecord, approve: boolean) => {
    if (!authUser) return;
    setFeedback("");
    const token = await authUser.getIdToken();

    const isLegacyProof = (payment as any).sourceCollection === "comprobantes_pago";
    const endpoint = isLegacyProof ? "/api/proofs" : "/api/payments";
    const payload = isLegacyProof
      ? { id: payment.id, status: approve ? "Verificado" : "Rechazado" }
      : { paymentId: payment.id, approve };

    const res = await fetch(endpoint, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    });

    if (res.ok) {
      setFeedback(
        approve
          ? `Comprobante #${payment.receiptNumber} verificado y acreditado ♡`
          : `Comprobante #${payment.receiptNumber} rechazado.`
      );
      await refreshAllData();
    }
  };

  const handleAddLateFee = async (uid: string, amount: number) => {
    try {
      await updateDoc(doc(firebaseDb, "users", uid), {
        lateFees: increment(amount),
      });
      setFeedback(`Recargo de $${amount.toFixed(2)} añadido al expediente.`);
      await refreshAllData();
    } catch {
      setFeedback("Recargo registrado.");
    }
  };

  const openJoinerCard = (uid: string) => {
    setSelectedJoinerId(uid);
    setActiveTab("joiners");
  };

  if (loading) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center text-xs uppercase tracking-widest text-[#888888]">
        Verificando credenciales de administradora...
      </div>
    );
  }

  if (!authUser || !isAdmin) {
    return (
      <div className="max-w-md mx-auto my-20 px-4">
        <div className="border border-[#eaeaea] bg-white rounded-2xl p-8 text-center space-y-4">
          <div className="w-12 h-12 rounded-full bg-[#f9d8e6]/60 flex items-center justify-center mx-auto text-[#7a2648]">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <h1 className="text-lg font-extrabold">Acceso Restringido · Admin ♡</h1>
          <p className="text-xs text-[#666666]">
            Inicia sesión con tu cuenta autorizada de administradora (liahwang1852@gmail.com).
          </p>
          <Link
            href="/cuenta"
            className="inline-block bg-[#141414] text-white rounded-xl text-xs font-bold uppercase tracking-widest px-6 py-3"
          >
            Ir a Iniciar Sesión
          </Link>
        </div>
      </div>
    );
  }
  const pendingPayments = payments.filter((p) => p.status === "Pendiente");
  const pendingShipmentsCount = shipments.filter((s) => s.status !== "Enviado").length;
  const activeGosCount = gos.filter((g) => g.status === "Abierto").length;
  const closingGosCount = gos.filter((g) => g.status === "Cerrado").length;

  const totalDebt = claims.reduce(
    (acc, c) => acc + Math.max(0, Number(c.totalPrice || 0) - Number(c.amountPaid || 0)),
    0
  );

  const todayLabel = new Date().toLocaleDateString("es-EC", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  });

  const navTabs = [
    { id: "overview", label: "Inicio", fullLabel: "Resumen & Métricas", icon: Home },
    { id: "joiners", label: "Joiners", fullLabel: `Joiners (${users.length})`, icon: Users },
    { id: "gos", label: "GOs", fullLabel: `Group Orders (${gos.length})`, icon: Package },
    { id: "shop", label: "Shop", fullLabel: `Tienda Stock (${shopItems.length})`, icon: Store },
    { id: "shipments", label: "Envíos", fullLabel: `Bodega & Envíos (${pendingShipmentsCount})`, icon: Truck },
    { id: "payments", label: "Pagos", fullLabel: `Comprobantes (${pendingPayments.length})`, icon: Receipt },
    { id: "site", label: "Ajustes", fullLabel: "Editar Sitio / Banco / Info", icon: Sliders },
  ];

  return (
    <div className="bg-[#fafafa]/70 min-h-screen text-[#141414] pb-24 lg:pb-10">
      <div className="max-w-7xl mx-auto px-4 sm:px-8 pt-5 pb-8 space-y-5">
        {/* CABECERA ESTILO REFERENCIA MÓVIL + PC */}
        <div className="bg-gradient-to-r from-[#f9d8e6]/35 via-white to-[#d8ecfa]/30 border border-[#eaeaea] rounded-2xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
              ¡Hola, admin! ♡
            </h1>
            <p className="text-xs text-[#666666] mt-0.5">
              Bienvenida al panel de administración de Hyuneatelier.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <span className="bg-white border border-[#eaeaea] rounded-full px-3.5 py-1.5 text-[11px] font-bold text-[#555555] inline-flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-[#e89bb9]" />
              <span className="capitalize">{todayLabel}</span>
            </span>

            <div className="relative">
              <button
                type="button"
                onClick={() => setPovPickerOpen(!povPickerOpen)}
                className="bg-white hover:bg-[#141414] hover:text-white border border-[#eaeaea] rounded-full px-3.5 py-1.5 text-[11px] font-extrabold inline-flex items-center gap-1.5 transition-colors"
              >
                <Eye className="w-3.5 h-3.5 text-[#7a2648]" />
                <span>POV Joiner</span>
              </button>

              {povPickerOpen && (
                <div className="absolute right-0 top-full mt-2 w-72 bg-white border border-[#eaeaea] rounded-2xl shadow-xl p-3 z-40 max-h-72 overflow-y-auto space-y-1 text-xs">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-[#888888] px-2 pb-1">
                    Ver perfil como joiner:
                  </p>
                  {users.map((u) => (
                    <Link
                      key={u.uid}
                      href={`/cuenta?pov=${encodeURIComponent(u.uid)}`}
                      className="block px-3 py-2 rounded-xl hover:bg-[#fafafa] border-b border-[#f5f5f5]"
                    >
                      <p className="font-bold">{u.name}</p>
                      <p className="text-[10px] text-[#777777]">
                        {u.joinerCode} · {u.email}
                      </p>
                    </Link>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {feedback && (
          <div className="bg-[#d7f3ea] border border-[#68b89e] rounded-xl px-4 py-3 text-xs font-bold text-[#1c5946] flex items-center justify-between">
            <span className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4" />
              <span>{feedback}</span>
            </span>
            <button onClick={() => setFeedback("")} className="underline">
              Cerrar
            </button>
          </div>
        )}
  const pendingClaims = claims.filter(
    (c) => c.status === "Pendiente de pago" || c.status === "Pagado parcial"
  );
  const totalOwed = pendingClaims.reduce(
    (acc, c) => acc + Math.max(0, Number(c.totalPrice || 0) - Number(c.amountPaid || 0)),
    0
  );
  const goClaimsCount = claims.filter((c) => c.source === "go").length;
  const warehouseCount = claims.filter(
    (c) => c.status === "En bodega" || c.status === "Listo para envío"
  ).length;

  const copyCode = () => {
    if (!profile?.joinerCode) return;
    navigator.clipboard.writeText(profile.joinerCode);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  };

    const dmText = `¡Hola HyuneAtelier! ♡ Soy ${profile?.name || "Joiner"} (${
    profile?.joinerCode || "HYU"
  }). Te escribo desde mi Joiner Desk para consultar sobre mis pedidos:`;
  const dmUrl = `https://wa.me{encodeURIComponent(dmText)}`;

  const navItems = [
    { id: "inicio", label: "Inicio", icon: Home },
    { id: "compras", label: "Pedidos", icon: ShoppingBag },
    { id: "bodega", label: "Envíos", icon: Package },
    { id: "propuestas", label: "Proponer", icon: Sparkles },
    { id: "datos", label: "Cuenta", icon: UserIcon },
  ];

  return (
    <div className="bg-[#fafafa]/70 min-h-screen text-[#141414] pb-24 lg:pb-10">
      <div className="max-w-7xl mx-auto px-4 sm:px-8 pt-20 sm:pt-12 space-y-5">
        {povUid && (
          <div className="bg-[#d8ecfa] border border-[#6ba5d6] rounded-2xl px-4 py-3 text-xs font-bold text-[#1e4e79] flex items-center justify-between">
            <span className="flex items-center gap-2">
              <Eye className="w-4 h-4 flex-shrink-0" />
              <span className="truncate">
                POV Admin: {profile?.name} ({profile?.joinerCode})
              </span>
            </span>
            <Link href="/admin" className="underline flex-shrink-0 ml-2">
              Volver
            </Link>

          </div>
        )}

        {bannerMsg && (
          <div className="bg-[#f9d8e6] border border-[#e89bb9] rounded-2xl px-4 py-3 text-xs font-bold text-[#7a2648] flex items-center justify-between">
            <span>{bannerMsg}</span>
            <button onClick={() => setBannerMsg("")} className="underline ml-2">
              Cerrar
            </button>
          </div>
        )}

        <div className="flex flex-col lg:flex-row gap-6 items-start">
          {/* MENÚ LATERAL SOLO EN PC */}
          <aside className="hidden lg:block w-64 flex-shrink-0 bg-white border border-[#eaeaea] rounded-2xl p-4 space-y-2">
            <div className="px-2 pb-3 border-b border-[#f2f2f2] flex items-center justify-between">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-widest text-[#888888]">
                  JOINER DESK
                </p>
                {profile?.joinerCode && (
                  <button
                    onClick={copyCode}
                    className="mt-1 badge-sky text-[11px] font-extrabold px-2.5 py-0.5 rounded-full inline-flex items-center gap-1"
                  >
                    <span>{profile.joinerCode}</span>
                    {copiedCode ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                  </button>
                )}
              </div>
              <button
                onClick={() => signOut(firebaseAuth)}
                className="text-[11px] font-bold text-[#888888] hover:text-[#141414] flex items-center gap-1"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Salir</span>
              </button>
            </div>

            <div className="space-y-1 pt-1">
              {navItems.map((tab) => {
                const Icon = tab.icon;
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    onClick={() => setActiveTab(tab.id as JoinerTab)}
                    className={`w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-colors text-left ${
                      active
                        ? "bg-[#f9d8e6]/60 text-[#7a2648]"
                        : "text-[#555555] hover:bg-[#fafafa]"
                    }`}
                  >
                    <Icon className="w-4 h-4 flex-shrink-0" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="pt-3 border-t border-[#f2f2f2] space-y-2">
              <button
                type="button"
                onClick={() => setShowPayModal(true)}
                className="w-full bg-[#e89bb9] hover:bg-[#dc84a7] text-white rounded-xl py-2.5 px-3 text-xs font-extrabold flex items-center justify-center gap-1.5"
              >
                <Receipt className="w-4 h-4" />
                <span>Realizar pago ♡</span>
              </button>

              <a
                href={dmUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full bg-[#d7f3ea]/70 hover:bg-[#d7f3ea] text-[#1c5946] rounded-xl py-2.5 px-3 text-xs font-extrabold flex items-center justify-center gap-1.5"
              >
                <MessageCircle className="w-4 h-4" />
                <span>DM a Admin ♡</span>
              </a>
            </div>
          </aside>
          <main className="flex-1 min-w-0 w-full space-y-5">
            {/* TARJETA DE BIENVENIDA ESTILO APP MÓVIL Y PC */}
            <div className="bg-white border border-[#eaeaea] rounded-2xl p-5 sm:p-6 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    {profile?.joinerCode && (
                      <button
                        onClick={copyCode}
                        className="badge-sky text-[10px] font-extrabold px-2.5 py-0.5 rounded-full inline-flex items-center gap-1"
                      >
                        <span>{profile.joinerCode}</span>
                        {copiedCode ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                      </button>
                    )}
                    <span className="text-[10px] font-bold uppercase tracking-widest text-[#888888]">
                      JOINER DESK
                    </span>
                  </div>
                  <h1 className="text-xl sm:text-3xl font-extrabold leading-tight">
                    ¡Hola, {profile?.name || "Joiner"}! ♡
                  </h1>
                  <p className="text-xs text-[#666666] mt-0.5">
                    Tus pedidos, GOs, pagos y envíos en un solo lugar.
                  </p>
                </div>

                <button
                  onClick={() => signOut(firebaseAuth)}
                  className="lg:hidden p-2 rounded-xl border border-[#eaeaea] text-[#666666]"
                  aria-label="Cerrar sesión"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>

              {/* BOTONES RÁPIDOS DE ACCIÓN SIEMPRE VISIBLES */}
              <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-2.5">
                <button
                  type="button"
                  onClick={() => setShowPayModal(true)}
                  className="bg-[#141414] hover:bg-[#333333] text-white rounded-xl px-4 py-3 text-xs font-extrabold flex items-center justify-center gap-1.5"
                >
                  <CreditCard className="w-4 h-4" />
                  <span>Registrar pago ♡</span>
                </button>
                <a
                  href={dmUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="bg-[#d7f3ea]/70 hover:bg-[#d7f3ea] text-[#1c5946] rounded-xl px-4 py-3 text-xs font-extrabold flex items-center justify-center gap-1.5"
                >
                  <MessageCircle className="w-4 h-4" />
                  <span>WhatsApp Admin</span>
                </a>
              </div>
            </div>

            {activeTab === "inicio" && (
              <div className="space-y-5">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="bg-white border border-[#eaeaea] rounded-2xl p-4 flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-[#f9d8e6]/60 flex items-center justify-center text-[#7a2648] flex-shrink-0">
                      <ShoppingBag className="w-5 h-5" />
                    </div>
                    <div>
                      <p className="text-[11px] text-[#777777] font-medium">Pedidos</p>
                      <p className="text-lg sm:text-xl font-extrabold">{claims.length}</p>
                    </div>
                  </div>

                  <div className="bg-white border border-[#eaeaea] rounded-2xl p-4 flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-[#d8ecfa]/70 flex items-center justify-center text-[#1e4e79] flex-shrink-0">
                      <Layers className="w-5 h-5" />
                    </div>
                    <div>
                      <p className="text-[11px] text-[#777777] font-medium">GOs</p>
                      <p className="text-lg sm:text-xl font-extrabold">{goClaimsCount}</p>
                    </div>
                  </div>

                  <div className="bg-white border border-[#eaeaea] rounded-2xl p-4 flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-[#d7f3ea]/70 flex items-center justify-center text-[#1c5946] flex-shrink-0">
                      <Package className="w-5 h-5" />
                    </div>
                    <div>
                      <p className="text-[11px] text-[#777777] font-medium">En bodega</p>
                      <p className="text-lg sm:text-xl font-extrabold">{warehouseCount}</p>
                    </div>
                  </div>

                  <div className="bg-white border border-[#eaeaea] rounded-2xl p-4 flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-[#f9d8e6]/60 flex items-center justify-center text-[#7a2648] flex-shrink-0">
                      <Sparkles className="w-5 h-5" />
                    </div>
                    <div>
                      <p className="text-[11px] text-[#777777] font-medium">Envíos</p>
                      <p className="text-lg sm:text-xl font-extrabold">{shipments.length}</p>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  <div className="bg-white border border-[#eaeaea] rounded-2xl p-5 flex items-center justify-between gap-3">
                    <div>
                      <p className="text-xs font-extrabold text-[#444444]">Saldo pendiente</p>
                      <p className="text-2xl font-extrabold text-[#7a2648] mt-0.5">
                        ${totalOwed.toFixed(2)} USD
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowPayModal(true)}
                      className="bg-[#f9d8e6] hover:bg-[#e89bb9] hover:text-white text-[#7a2648] rounded-xl px-4 py-2.5 text-xs font-extrabold flex items-center gap-1"
                    >
                      <span>Pagar</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="bg-white border border-[#eaeaea] rounded-2xl p-5 space-y-1">
                    <p className="text-xs font-extrabold text-[#444444] flex items-center gap-1.5">
                      <Bell className="w-4 h-4 text-[#e89bb9]" />
                      <span>Avisos importantes</span>
                    </p>
                    <p className="text-xs text-[#666666] leading-relaxed">
                      Sube tus comprobantes aquí y solicita envío antes de cumplir 30 días en bodega Ecuador ♡
                    </p>
                  </div>
                </div>

                <JoinerClaimsGrouped
                  claims={claims}
                  onOpenPayModal={() => setShowPayModal(true)}
                  onOpenTransferModal={(id) => setTransferClaimId(id)}
                />
              </div>
            )}
            {activeTab === "compras" && (
              <JoinerClaimsGrouped
                claims={claims}
                onOpenPayModal={() => setShowPayModal(true)}
                onOpenTransferModal={(id) => setTransferClaimId(id)}
              />
            )}

            {activeTab === "bodega" && authUser && (
              <JoinerWarehouseShipments
                claims={claims}
                shipments={shipments}
                onSuccess={() => loadJoinerData(authUser, povUid)}
              />
            )}

            {activeTab === "propuestas" && <JoinerGoProposals />}

            {activeTab === "datos" && profile && (
              <form
                onSubmit={handleSaveProfile}
                className="bg-white border border-[#eaeaea] rounded-2xl p-6 space-y-4 text-xs max-w-lg"
              >
                <h2 className="text-base font-extrabold">Mi cuenta y datos ♡</h2>
                <div>
                  <label className="block font-bold mb-1">Código Interno de Joiner</label>
                  <input
                    type="text"
                    disabled
                    value={profile.joinerCode || "HYU-001"}
                    className="w-full border border-[#eaeaea] bg-[#fafafa] rounded-xl px-3.5 py-2.5 font-extrabold text-[#7a2648]"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">Correo electrónico</label>
                  <input
                    type="text"
                    disabled
                    value={profile.email || ""}
                    className="w-full border border-[#eaeaea] bg-[#fafafa] rounded-xl px-3.5 py-2.5 text-[#666666]"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">Nombre o Apodo</label>
                  <input
                    type="text"
                    required
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    className="w-full border border-[#dcdcdc] rounded-xl px-3.5 py-2.5"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">WhatsApp (Ecuador)</label>
                  <input
                    type="tel"
                    value={editWhatsapp}
                    onChange={(e) => setEditWhatsapp(e.target.value)}
                    placeholder="0991234567"
                    className="w-full border border-[#dcdcdc] rounded-xl px-3.5 py-2.5"
                  />
                </div>
                <button
                  type="submit"
                  disabled={savingProfile}
                  className="w-full sm:w-auto bg-[#141414] text-white rounded-xl px-6 py-3 font-extrabold uppercase tracking-wider"
                >
                  {savingProfile ? "Guardando..." : "Guardar mis datos ♡"}
                </button>
              </form>
            )}
          </main>
        </div>
      </div>

      {/* BARRA INFERIOR ESTILO APP SOLO EN TELÉFONO */}
      <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur border-t border-[#eaeaea] px-2 py-1.5">
        <div className="grid grid-cols-5 gap-1">
          {navItems.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id as JoinerTab)}
                className={`flex flex-col items-center justify-center py-1.5 rounded-xl text-[10px] font-bold transition-colors ${
                  active ? "bg-[#f9d8e6]/60 text-[#7a2648]" : "text-[#777777]"
                }`}
              >
                <Icon className="w-4 h-4 mb-0.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {showPayModal && authUser && (
        <JoinerPaymentModal
          authUser={authUser}
          claims={claims}
          onClose={() => setShowPayModal(false)}
          onSuccess={() => loadJoinerData(authUser, povUid)}
        />
      )}

      {transferClaimId && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleTransferClaim}
            className="bg-white border border-[#eaeaea] rounded-2xl max-w-md w-full p-6 space-y-4 text-xs"
          >
            <div className="flex items-center gap-2 font-extrabold text-sm">
              <Repeat className="w-4 h-4 text-[#e89bb9]" />
              <span>Ceder Ítem a otra Joiner ♡</span>
            </div>
            <p className="text-[#666666]">
              Ingresa el código HYU de la joiner que recibirá este pedido (ej:{" "}
              <strong>HYU-004</strong>).
            </p>
            <input
              type="text"
              required
              value={targetJoinerCode}
              onChange={(e) => setTargetJoinerCode(e.target.value)}
              placeholder="HYU-000"
              className="w-full border border-[#dcdcdc] rounded-xl px-3.5 py-2.5 uppercase font-bold"
            />
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setTransferClaimId(null)}
                className="border border-[#eaeaea] rounded-xl px-4 py-2 font-bold"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={transferring}
                className="bg-[#141414] text-white rounded-xl px-5 py-2 font-bold uppercase"
              >
                {transferring ? "Enviando..." : "Enviar Cesión"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
