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
import {
  ShieldCheck,
  Eye,
  Receipt,
  Package,
  Store,
  Truck,
  Users,
  CheckCircle2,
} from "lucide-react";

type AdminTab = "overview" | "payments" | "gos" | "shop" | "shipments" | "joiners";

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
        a.createdAt.localeCompare(b.createdAt)
      )
    );
    setPayments(
      (data.payments || []).sort((a: PaymentRecord, b: PaymentRecord) =>
        b.createdAt.localeCompare(a.createdAt)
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
      <div className="max-w-7xl mx-auto px-6 py-24 text-center text-xs uppercase tracking-widest text-[#888888]">
        Verificando credenciales de administración...
      </div>
    );
  }

  if (!authUser || !isAdmin) {
    return (
      <div className="max-w-md mx-auto px-6 py-24 text-center space-y-4">
        <ShieldCheck className="w-10 h-10 mx-auto text-[#e89bb9]" />
        <h1 className="text-2xl font-extrabold">Acceso Exclusivo Admin</h1>
        <Link
          href="/cuenta"
          className="inline-block bg-[#141414] text-white text-xs font-bold uppercase px-6 py-3"
        >
          Ir a Iniciar Sesión
        </Link>
      </div>
    );
  }

  const pendingPaymentsCount = payments.filter((p) => p.status === "Pendiente").length;
  const pendingShipmentsCount = shipments.filter((s: any) => s.status !== "Enviado").length;

  const navItems: Array<{ id: AdminTab; label: string; icon: any; badge?: number }> = [
    { id: "overview", label: "Inicio", icon: Eye },
    { id: "joiners", label: "Joiners", icon: Users, badge: users.length },
    { id: "gos", label: "Group Orders", icon: Package, badge: gos.length },
    { id: "shop", label: "Tienda (Shop)", icon: Store, badge: shopItems.length },
    { id: "payments", label: "Pagos", icon: Receipt, badge: pendingPaymentsCount },
    { id: "shipments", label: "Envíos", icon: Truck, badge: pendingShipmentsCount },
  ];

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <aside className="lg:col-span-2 border border-[#eaeaea] bg-[#fafafa] p-4 flex flex-col justify-between min-h-[82vh] space-y-6">
          <div className="space-y-5">
            <div className="border-b border-[#eaeaea] pb-3 px-2">
              <p className="text-base font-extrabold tracking-tight">hyuneatelier ♡</p>
              <p className="text-[10px] font-extrabold uppercase tracking-widest text-[#7a2648]">
                ADMIN PANEL
              </p>
            </div>

            <nav className="space-y-1 text-xs">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      if (item.id === "joiners") setSelectedJoinerId(null);
                      setActiveTab(item.id);
                    }}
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
                      <span
                        className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full ${
                          item.id === "payments"
                            ? "bg-[#e89bb9] text-white"
                            : "bg-white border border-[#eaeaea] text-[#555555]"
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
          </div>

          <div className="border-t border-[#eaeaea] pt-3">
            <Link
              href="/"
              className="w-full px-3 py-2 text-xs font-bold text-[#555555] hover:text-[#141414] flex items-center gap-2"
            >
              <span>← Ver sitio</span>
            </Link>
          </div>
        </aside>
        <main className="lg:col-span-10 space-y-6">
          <div className="border-b border-[#eaeaea] pb-4 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
                ¡Hola, admin! ♡
              </h1>
              <p className="text-xs text-[#777777] mt-0.5">
                Bienvenida al panel de administración de hyuneatelier ·{" "}
                {new Date().toLocaleDateString("es-EC", {
                  weekday: "short",
                  day: "numeric",
                  month: "short",
                  year: "numeric",
                })}
              </p>
            </div>

            <div className="relative">
              <button
                type="button"
                onClick={() => setPovPickerOpen(!povPickerOpen)}
                className="border border-[#141414] bg-white hover:bg-[#141414] hover:text-white text-xs font-bold uppercase tracking-wider px-4 py-2 flex items-center gap-2 transition-colors"
              >
                <Eye className="w-4 h-4" />
                <span>Ver POV Joiner ▾</span>
              </button>

              {povPickerOpen && (
                <div className="absolute right-0 mt-2 w-72 bg-white border border-[#eaeaea] shadow-xl p-3 z-40 space-y-2">
                  <p className="text-[10px] font-extrabold uppercase text-[#7a2648]">
                    Elige qué Joiner quieres simular:
                  </p>
                  <div className="max-h-60 overflow-y-auto divide-y divide-[#f2f2f2]">
                    {users.map((u) => (
                      <Link
                        key={u.uid}
                        href={`/cuenta?pov=${encodeURIComponent(u.uid)}`}
                        className="block py-2 px-2 hover:bg-[#f9d8e6]/30 text-xs"
                      >
                        <p className="font-extrabold text-[#141414]">{u.name || u.email}</p>
                        <p className="text-[10px] text-[#777777]">{u.joinerCode}</p>
                      </Link>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          {feedback && (
            <div className="bg-[#d7f3ea] border border-[#68b89e] text-[#1c5946] px-4 py-3 text-xs font-bold flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4" />
              <span>{feedback}</span>
            </div>
          )}

          {activeTab === "overview" && (
            <AdminOverview
              gos={gos}
              shopItems={shopItems}
              claims={claims}
              payments={payments}
              shipments={shipments}
              users={users}
              onNavigateTab={(t) => setActiveTab(t)}
              onOpenJoiner={openJoinerCard}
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

          {activeTab === "gos" && (
            <AdminGosManager
              gos={gos}
              claims={claims}
              onRefresh={refreshAllData}
              onOpenJoiner={openJoinerCard}
            />
          )}

          {activeTab === "shop" && (
            <AdminShopManager
              shopItems={shopItems}
              claims={claims}
              onRefresh={refreshAllData}
              onOpenJoiner={openJoinerCard}
            />
          )}

          {activeTab === "shipments" && (
            <AdminShipmentsManager
              shipments={shipments}
              claims={claims}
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
              selectedUserId={selectedJoinerId}
              onSelectUser={setSelectedJoinerId}
              onAddLateFee={handleAddLateFee}
            />
          )}
        </main>
      </div>
    </div>
  );
}
