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
  Home,
  Calendar,
  Menu,
  X,
  ChevronRight,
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
  const [menuOpen, setMenuOpen] = useState(false);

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
          <h1 className="text-lg font-extrabold text-[#141414]">Acceso Restringido · Admin ♡</h1>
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

  const todayLabel = new Date().toLocaleDateString("es-EC", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  });

  const navTabs: {
    id: AdminTab;
    label: string;
    fullLabel: string;
    badge?: number;
    icon: React.ElementType;
  }[] = [
    { id: "overview", label: "Inicio", fullLabel: "Resumen & Métricas", icon: Home },
    { id: "joiners", label: "Joiners", fullLabel: "Directorio Joiners", badge: users.length, icon: Users },
    { id: "gos", label: "GOs", fullLabel: "Group Orders (GOs)", badge: gos.length, icon: Package },
    { id: "shop", label: "Shop", fullLabel: "Tienda Stock", badge: shopItems.length, icon: Store },
    { id: "shipments", label: "Envíos", fullLabel: "Bodega & Envíos", badge: pendingShipmentsCount, icon: Truck },
    { id: "payments", label: "Pagos", fullLabel: "Comprobantes de Pago", badge: pendingPayments.length, icon: Receipt },
    { id: "site", label: "Ajustes", fullLabel: "Editar Sitio / Banco / Info", icon: Sliders },
  ];

    const currentTabInfo = navTabs.find((t) => t.id === activeTab) || navTabs[0];

  return (
    <div className="bg-[#fafafa]/80 min-h-screen text-[#141414] pb-12">
      <div className="max-w-7xl mx-auto px-4 sm:px-8 pt-5 pb-8 space-y-5">
        {/* CABECERA CON DISEÑO DE LAYOUT Y COLORES HYUNEATELIER */}
        <div className="bg-gradient-to-r from-[#f9d8e6]/45 via-white to-[#d8ecfa]/40 border border-[#eaeaea] rounded-3xl p-5 sm:p-6 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="inline-flex items-center gap-2 mb-1">
                <span className="bg-[#f9d8e6] text-[#7a2648] text-[10px] font-extrabold uppercase tracking-wider px-2.5 py-0.5 rounded-full">
                  Admin Panel ♡
                </span>
                <span className="text-[11px] font-bold text-[#666666] inline-flex items-center gap-1 capitalize">
                  <Calendar className="w-3 h-3 text-[#7a2648]" />
                  {todayLabel}
                </span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#141414]">
                ¡Hola, admin! ♡
              </h1>
              <p className="text-xs text-[#666666] mt-0.5">
                Bienvenida al panel de administración de Hyuneatelier.
              </p>
            </div>

            {/* BOTÓN DE MENÚ DESPLEGABLE (REEMPLAZA LA BARRA INFERIOR FIJA) */}
            <div className="flex items-center gap-2">
              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setPovPickerOpen(!povPickerOpen);
                    setMenuOpen(false);
                  }}
                  className="bg-white hover:bg-[#141414] hover:text-white border border-[#eaeaea] rounded-full px-3 py-2 text-[11px] font-extrabold inline-flex items-center gap-1.5 transition-colors"
                >
                  <Eye className="w-3.5 h-3.5 text-[#7a2648]" />
                  <span className="hidden sm:inline">POV Joiner</span>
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
                        <p className="font-bold text-[#141414]">{u.name}</p>
                        <p className="text-[10px] text-[#777777]">
                          {u.joinerCode} · {u.email}
                        </p>
                      </Link>
                    ))}
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => {
                  setMenuOpen(!menuOpen);
                  setPovPickerOpen(false);
                }}
                className="bg-[#141414] text-white rounded-full px-3.5 py-2 text-xs font-extrabold inline-flex items-center gap-1.5 shadow-sm"
                aria-label="Abrir menú de administración"
              >
                {menuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
                <span>Menú</span>
              </button>
            </div>
          </div>

          {/* MENÚ DESPLEGABLE DE SECCIONES */}
          {menuOpen && (
            <div className="bg-white border border-[#eaeaea] rounded-2xl p-2.5 shadow-sm space-y-1">
              <p className="text-[10px] font-extrabold uppercase tracking-widest text-[#888888] px-3 py-1">
                Secciones del Panel
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-1.5">
                {navTabs.map((tab) => {
                  const Icon = tab.icon;
                  const active = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => {
                        setActiveTab(tab.id);
                        setMenuOpen(false);
                      }}
                      className={`flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-extrabold transition-colors ${
                        active
                          ? "bg-[#f9d8e6]/75 text-[#7a2648]"
                          : "bg-[#fafafa] hover:bg-[#d8ecfa]/40 text-[#141414]"
                      }`}
                    >
                      <span className="flex items-center gap-2">
                        <Icon className="w-4 h-4" />
                        <span>{tab.fullLabel}</span>
                      </span>
                      <span className="flex items-center gap-1">
                        {typeof tab.badge === "number" && (
                          <span className="bg-white border border-[#eaeaea] text-[#141414] text-[10px] font-extrabold px-2 py-0.5 rounded-full">
                            {tab.badge}
                          </span>
                        )}
                        <ChevronRight className="w-3.5 h-3.5 opacity-60" />
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* TIRA COMPACTA DESLIZABLE DE PESTAÑAS */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {navTabs.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex items-center gap-1.5 px-3.5 py-2 rounded-2xl text-xs font-extrabold flex-shrink-0 border transition-colors ${
                    active
                      ? "bg-[#141414] border-[#141414] text-white"
                      : "bg-white border-[#eaeaea] text-[#555555] hover:border-[#f9d8e6]"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{tab.label}</span>
                  {typeof tab.badge === "number" && tab.badge > 0 && (
                    <span
                      className={`text-[10px] px-1.5 py-0.5 rounded-full font-extrabold ${
                        active
                          ? "bg-[#f9d8e6] text-[#7a2648]"
                          : "bg-[#f9d8e6]/60 text-[#7a2648]"
                      }`}
                    >
                      {tab.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {feedback && (
          <div className="bg-[#d7f3ea] border border-[#68b89e] rounded-2xl px-4 py-3 text-xs font-bold text-[#1c5946] flex items-center justify-between">
            <span className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4" />
              <span>{feedback}</span>
            </span>
            <button onClick={() => setFeedback("")} className="underline">
              Cerrar
            </button>
          </div>
        )}

        {/* INDICADOR DE SECCIÓN ACTUAL */}
        <div className="flex items-center justify-between px-1">
          <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#7a2648]">
            {currentTabInfo.fullLabel}
          </p>
          <button
            type="button"
            onClick={refreshAllData}
            className="text-[11px] font-bold text-[#666666] hover:text-[#141414] underline"
          >
            Actualizar datos
          </button>
        </div>

        {/* CONTENIDO DE CADA SECCIÓN */}
        {activeTab === "overview" && (
          <AdminOverview
            gos={gos}
            shopItems={shopItems}
            claims={claims}
            payments={payments}
            shipments={shipments}
            users={users}
            onNavigate={(tab: string) => setActiveTab(tab as AdminTab)}
            onSelectJoiner={openJoinerCard}
          />
        )}

        {activeTab === "joiners" && (
          <AdminJoinerCRM
            users={users}
            claims={claims}
            payments={payments}
            shipments={shipments}
            selectedJoinerId={selectedJoinerId}
            onSelectJoiner={setSelectedJoinerId}
            onAddLateFee={handleAddLateFee}
            onRefresh={refreshAllData}
          />
        )}

        {activeTab === "gos" && (
          <AdminGosManager gos={gos} claims={claims} onRefresh={refreshAllData} />
        )}

        {activeTab === "shop" && (
          <AdminShopManager items={shopItems} onRefresh={refreshAllData} />
        )}

        {activeTab === "shipments" && (
          <AdminShipmentsManager
            shipments={shipments}
            claims={claims}
            users={users}
            onRefresh={refreshAllData}
          />
        )}

        {activeTab === "payments" && (
          <AdminPaymentVerifier
            payments={payments}
            claims={claims}
            users={users}
            onDecision={handlePaymentDecision}
            onOpenJoiner={openJoinerCard}
          />
        )}

        {activeTab === "site" && <AdminSiteEditor />}
      </div>
    </div>
  );
}
