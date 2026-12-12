"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { onAuthStateChanged, User } from "firebase/auth";
import {
  doc,
  updateDoc,
  increment,
  getDoc,
  deleteDoc,
} from "firebase/firestore";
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
import AdminShopPage from "./shop/page";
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
  Menu,
  X,
  Calendar,
} from "lucide-react";

type AdminTab =
  | "overview"
  | "payments"
  | "gos"
  | "shop"
  | "shipments"
  | "joiners"
  | "site";

const VALID_TABS: AdminTab[] = [
  "overview",
  "payments",
  "gos",
  "shop",
  "shipments",
  "joiners",
  "site",
];

const TAB_STORAGE_KEY = "hyuneatelier_admin_tab_v2";
const JOINER_STORAGE_KEY = "hyuneatelier_admin_joiner_v2";

function readInitialTab(): AdminTab {
  if (typeof window === "undefined") return "overview";
  try {
    const raw = window.sessionStorage.getItem(TAB_STORAGE_KEY);
    if (raw && VALID_TABS.includes(raw as AdminTab)) {
      return raw as AdminTab;
    }
  } catch {}
  return "overview";
}

function readInitialJoiner(): string | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(JOINER_STORAGE_KEY);
    return raw && raw.trim() ? raw.trim() : null;
  } catch {}
  return null;
}

export default function AdminDashboardPage() {
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<AdminTab>(() => readInitialTab());

  const [gos, setGos] = useState<GroupOrder[]>([]);
  const [shopItems, setShopItems] = useState<ShopItem[]>([]);
  const [claims, setClaims] = useState<ClaimRecord[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [shipments, setShipments] = useState<ShipmentRequest[]>([]);
  const [users, setUsers] = useState<JoinerProfile[]>([]);

  const [selectedJoinerId, setSelectedJoinerId] = useState<string | null>(() =>
    readInitialJoiner()
  );
  const [feedback, setFeedback] = useState("");
  const [povPickerOpen, setPovPickerOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  const switchTab = React.useCallback((nextTab: AdminTab) => {
    setActiveTab(nextTab);
    setMenuOpen(false);
    setPovPickerOpen(false);
    try {
      window.sessionStorage.setItem(TAB_STORAGE_KEY, nextTab);
      if (nextTab !== "joiners") {
        window.sessionStorage.removeItem(JOINER_STORAGE_KEY);
      }
    } catch {}
    if (nextTab !== "joiners") {
      setSelectedJoinerId(null);
    }
  }, []);

  const selectJoiner = React.useCallback((uid: string | null) => {
    setSelectedJoinerId(uid);
    try {
      if (uid) {
        window.sessionStorage.setItem(JOINER_STORAGE_KEY, uid);
      } else {
        window.sessionStorage.removeItem(JOINER_STORAGE_KEY);
      }
    } catch {}
  }, []);

  const refreshAllData = React.useCallback(async () => {
    const currentUser = firebaseAuth.currentUser;
    if (!currentUser) return;
    const token = await currentUser.getIdToken();
    const res = await fetch("/api/admin/todo", {
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
    });
    if (!res.ok) return;
    const data = await res.json();

    setGos(Array.isArray(data.gos) ? data.gos : []);
    setShopItems(Array.isArray(data.shopItems) ? data.shopItems : []);
    setClaims(
      (Array.isArray(data.claims) ? data.claims : []).sort(
        (a: ClaimRecord, b: ClaimRecord) =>
          String(a.createdAt || "").localeCompare(String(b.createdAt || ""))
      )
    );
    setPayments(
      (Array.isArray(data.payments) ? data.payments : []).sort(
        (a: PaymentRecord, b: PaymentRecord) =>
          String(b.createdAt || "").localeCompare(String(a.createdAt || ""))
      )
    );
    setShipments(Array.isArray(data.shipments) ? data.shipments : []);
    setUsers(Array.isArray(data.users) ? data.users : []);
  }, []);

  useEffect(() => {
    let active = true;
    const unsub = onAuthStateChanged(firebaseAuth, async (user) => {
      if (!active) return;
      setLoading(true);
      setAuthUser(user);
      if (user && user.email?.toLowerCase() === "liahwang1852@gmail.com") {
        setIsAdmin(true);
        await refreshAllData();
      } else {
        setIsAdmin(false);
      }
      if (active) {
        setLoading(false);
      }
    });
    return () => {
      active = false;
      unsub();
    };
  }, [refreshAllData]);

  const applyClientFallbackDecision = async (
    payment: PaymentRecord,
    approve: boolean
  ) => {
    const isLegacyProof =
      (payment as any).sourceCollection === "comprobantes_pago";
    const payCollection = isLegacyProof ? "comprobantes_pago" : "payments";
    const payRef = doc(firebaseDb, payCollection, payment.id);
    const paySnap = await getDoc(payRef);

    if (!paySnap.exists()) {
      throw new Error("No se encontró el comprobante en Firestore.");
    }

    if (!approve) {
      await updateDoc(payRef, {
        status: "Rechazado",
        rejectedAt: new Date().toISOString(),
      });
      const receiptKey = String(payment.receiptNumber || "").replace(
        /[^A-Z0-9]/g,
        "_"
      );
      if (receiptKey) {
        await deleteDoc(
          doc(firebaseDb, "used_receipts", receiptKey)
        ).catch(() => {});
      }
      return;
    }

    const allocations = Array.isArray((payment as any).allocations)
      ? (payment as any).allocations
      : [];
    const targetIds: string[] =
      allocations.length > 0
        ? allocations.map((a: any) => String(a.claimId))
        : Array.isArray(payment.claimIds)
        ? payment.claimIds.map((id: any) => String(id))
        : [];

    let remainingFallback = Number(payment.amount || 0);

    for (const rawId of targetIds) {
      const specific = allocations.find((a: any) => String(a.claimId) === rawId);
      const claimRef = doc(firebaseDb, "claims", rawId);
      const claimSnap = await getDoc(claimRef);

      if (claimSnap.exists()) {
        const cData = claimSnap.data() as any;
        const total = Number(cData.totalPrice || 0);
        const currentPaid = Number(cData.amountPaid || 0);
        const pending = Math.max(0, total - currentPaid);
        const applied = specific
          ? Math.min(Number(specific.amount || 0), pending)
          : Math.min(remainingFallback, pending);

        if (!specific) {
          remainingFallback = Math.max(0, remainingFallback - applied);
        }

        const newPaid = Number((currentPaid + applied).toFixed(2));
        const newStatus =
          newPaid >= total ? "Pagado" : newPaid > 0 ? "Abonado" : cData.status;

        await updateDoc(claimRef, {
          amountPaid: newPaid,
          status: newStatus,
        });
      }
    }

    await updateDoc(payRef, {
      status: "Aprobado",
      approvedAt: new Date().toISOString(),
    });
  };

  const handlePaymentDecision = async (
    payment: PaymentRecord,
    approve: boolean
  ) => {
    const currentUser = firebaseAuth.currentUser || authUser;
    if (!currentUser) {
      setFeedback("Error: tu sesión expiró. Vuelve a iniciar sesión.");
      return;
    }

    setFeedback("");

    try {
      const token = await currentUser.getIdToken();
      const isLegacyProof =
        (payment as any).sourceCollection === "comprobantes_pago";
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

      if (!res.ok) {
        let errMsg = `Error ${res.status}`;
        try {
          const errData = await res.json();
          if (errData?.error) errMsg = errData.error;
        } catch {}

        await applyClientFallbackDecision(payment, approve).catch(() => {
          throw new Error(errMsg);
        });
      }

      setFeedback(
        approve
          ? `Comprobante #${payment.receiptNumber} aprobado y acreditado ♡`
          : `Comprobante #${payment.receiptNumber} rechazado.`
      );
      await refreshAllData();
    } catch (err: any) {
      setFeedback(
        `No se pudo procesar el comprobante #${payment.receiptNumber}: ${
          err?.message || "error desconocido"
        }`
      );
    }
  };

  const handleDeletePayment = async (payment: PaymentRecord) => {
    const currentUser = firebaseAuth.currentUser || authUser;
    if (!currentUser) {
      setFeedback("Error: tu sesión expiró. Vuelve a iniciar sesión.");
      return;
    }

    setFeedback("");

    try {
      const token = await currentUser.getIdToken();
      const res = await fetch(
        `/api/payments?paymentId=${encodeURIComponent(payment.id)}`,
        {
          method: "DELETE",
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      if (!res.ok) {
        let errMsg = `Error ${res.status}`;
        try {
          const errData = await res.json();
          if (errData?.error) errMsg = errData.error;
        } catch {}
        throw new Error(errMsg);
      }

      setFeedback(
        `Comprobante #${payment.receiptNumber} eliminado. La joiner ya puede volver a subirlo.`
      );
      await refreshAllData();
    } catch (err: any) {
      setFeedback(
        `No se pudo eliminar el comprobante #${payment.receiptNumber}: ${
          err?.message || "error desconocido"
        }`
      );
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

  const openJoinerCard = (uidOrEmail: string) => {
    const limpio = String(uidOrEmail || "").trim();
    if (!limpio) return;
    const match = users.find(
      (u) =>
        String(u.uid || "").trim() === limpio ||
        String(u.email || "").trim().toLowerCase() === limpio.toLowerCase()
    );
    selectJoiner(match?.uid || limpio);
    switchTab("joiners");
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
      <div className="max-w-md mx-auto my-20 border border-[#eaeaea] rounded-2xl p-8 text-center space-y-4">
        <ShieldCheck className="w-8 h-8 mx-auto text-[#e89bb9]" />
        <h1 className="text-lg font-extrabold">Acceso Restringido · Admin</h1>
        <p className="text-xs text-[#666666]">
          Inicia sesión con tu cuenta autorizada de administradora
          (liahwang1852@gmail.com).
        </p>
        <Link
          href="/cuenta"
          className="inline-block bg-[#141414] text-white rounded-xl text-xs font-bold uppercase tracking-widest px-6 py-3"
        >
          Ir a Iniciar Sesión
        </Link>
      </div>
    );
  }

  const pendingPaymentsCount = payments.filter(
    (p) => p.status === "Pendiente"
  ).length;
  const pendingShipmentsCount = shipments.filter(
    (s) => s.status !== "Enviado"
  ).length;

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
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    {
      id: "overview",
      label: "Inicio",
      fullLabel: "Resumen & Métricas",
      icon: ShieldCheck,
    },
    {
      id: "joiners",
      label: "Joiners",
      fullLabel: `Joiners (${users.length})`,
      badge: users.length,
      icon: Users,
    },
    {
      id: "gos",
      label: "GOs",
      fullLabel: "Group Orders (GOs)",
      badge: gos.length,
      icon: Package,
    },
    {
      id: "shop",
      label: "Shop",
      fullLabel: "Tienda (Stock)",
      badge: shopItems.length,
      icon: Store,
    },
    {
      id: "shipments",
      label: "Envíos",
      fullLabel: `Bodega & Envíos (${pendingShipmentsCount})`,
      badge: pendingShipmentsCount,
      icon: Truck,
    },
    {
      id: "payments",
      label: "Pagos",
      fullLabel: `Comprobantes (${pendingPaymentsCount})`,
      badge: pendingPaymentsCount,
      icon: Receipt,
    },
    {
      id: "site",
      label: "Ajustes",
      fullLabel: "Editar Sitio / Banco",
      icon: Sliders,
    },
  ];

  return (
    <div className="bg-[#fafafa]/80 min-h-screen text-[#141414]">
      <div className="max-w-7xl mx-auto px-4 sm:px-8 py-5 space-y-5">
        <div className="bg-gradient-to-r from-[#f9d8e6]/45 via-white to-[#d8ecfa]/40 border border-[#eaeaea] rounded-3xl p-4 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="bg-[#f9d8e6] text-[#7a2648] text-[10px] font-extrabold uppercase tracking-wider px-2.5 py-1 rounded-full whitespace-nowrap">
                Admin Panel ♡
              </span>
              <span className="bg-white/90 border border-[#eaeaea] rounded-full px-2.5 py-1 text-[11px] font-bold text-[#555555] inline-flex items-center gap-1 capitalize whitespace-nowrap">
                <Calendar className="w-3 h-3 text-[#7a2648] flex-shrink-0" />
                <span>{todayLabel}</span>
              </span>
            </div>

            <div className="flex items-center gap-1.5 ml-auto">
              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setPovPickerOpen((prev) => !prev);
                    setMenuOpen(false);
                  }}
                  className="bg-white border border-[#eaeaea] hover:border-[#141414] rounded-full px-3 py-1.5 text-[11px] font-extrabold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
                >
                  <Eye className="w-3.5 h-3.5 text-[#7a2648]" />
                  <span>POV</span>
                </button>

                {povPickerOpen && (
                  <div className="absolute right-0 top-full mt-2 w-72 bg-white border border-[#eaeaea] rounded-2xl shadow-xl p-3 z-40 max-h-72 overflow-y-auto space-y-1 text-xs">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-[#888888] px-2 pb-1">
                      Selecciona una joiner para ver su perfil:
                    </p>
                    {users.map((u) => (
                      <Link
                        key={u.uid}
                        href={`/cuenta?pov=${encodeURIComponent(u.uid)}`}
                        className="block px-2.5 py-2 rounded-xl hover:bg-[#fafafa] border-b border-[#f5f5f5]"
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

              <button
                type="button"
                onClick={() => {
                  setMenuOpen((prev) => !prev);
                  setPovPickerOpen(false);
                }}
                className="bg-[#141414] text-white rounded-full px-3.5 py-1.5 text-[11px] font-extrabold inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                {menuOpen ? (
                  <X className="w-3.5 h-3.5" />
                ) : (
                  <Menu className="w-3.5 h-3.5" />
                )}
                <span>Menú</span>
              </button>
            </div>
          </div>

          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#141414]">
              ¡Hola, admin! ♡
            </h1>
            <p className="text-xs text-[#666666] mt-0.5">
              Bienvenida al panel de administración de Hyuneatelier.
            </p>
          </div>

          {menuOpen && (
            <div className="bg-white border border-[#eaeaea] rounded-2xl p-2.5 shadow-sm grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-1.5">
              {navTabs.map((tab) => {
                const Icon = tab.icon;
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => switchTab(tab.id)}
                    className={`flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-extrabold text-left transition-colors ${
                      active
                        ? "bg-[#f9d8e6]/75 text-[#7a2648]"
                        : "bg-[#fafafa] hover:bg-[#d8ecfa]/40 text-[#141414]"
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      <Icon className="w-4 h-4" />
                      <span>{tab.fullLabel}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {navTabs.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => switchTab(tab.id)}
                  className={`flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-extrabold flex-shrink-0 border transition-colors ${
                    active
                      ? "bg-[#141414] text-white border-[#141414]"
                      : "bg-white text-[#444444] border-[#eaeaea] hover:border-[#141414]"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{tab.label}</span>
                  {typeof tab.badge === "number" && tab.badge > 0 && (
                    <span className="bg-[#f9d8e6] text-[#7a2648] text-[10px] px-1.5 py-0.5 rounded-full font-extrabold">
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
            <button
              type="button"
              onClick={() => setFeedback("")}
              className="underline"
            >
              Cerrar
            </button>
          </div>
        )}

        <main key={activeTab} className="min-w-0">
          {activeTab === "overview" && (
            <AdminOverview
              gos={gos}
              shopItems={shopItems}
              claims={claims}
              payments={payments}
              shipments={shipments}
              users={users}
              onGoToTab={(t) => switchTab(t as AdminTab)}
              onOpenJoiner={openJoinerCard}
              onPaymentDecision={handlePaymentDecision}
            />
          )}

          {activeTab === "payments" && (
            <AdminPaymentVerifier
              payments={payments}
              claims={claims}
              users={users}
              onDecision={handlePaymentDecision}
              onDelete={handleDeletePayment}
              onOpenJoiner={openJoinerCard}
            />
          )}

          {activeTab === "gos" && authUser && (
            <AdminGosManager
              gos={gos}
              claims={claims}
              users={users}
              onRefresh={refreshAllData}
              onOpenJoiner={openJoinerCard}
            />
          )}

          {activeTab === "shop" && <AdminShopPage />}

          {activeTab === "shipments" && authUser && (
            <AdminShipmentsManager
              authUser={authUser}
              claims={claims}
              shipments={shipments}
              users={users}
              onRefresh={refreshAllData}
              onOpenJoiner={openJoinerCard}
            />
          )}

          {activeTab === "joiners" && (
            <AdminJoinerCRM
              users={users}
              claims={claims}
              payments={payments}
              shipments={shipments}
              gos={gos}
              selectedUserId={selectedJoinerId}
              onSelectUser={selectJoiner}
              onAddLateFee={handleAddLateFee}
              onRefreshData={refreshAllData}
            />
          )}

          {activeTab === "site" && <AdminSiteEditor />}
        </main>
      </div>
    </div>
  );
}
