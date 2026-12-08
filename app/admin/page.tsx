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
      <div className="min-h-[60vh] flex items-center justify-center text-xs uppercase tracking-widest text-[#888888]">
        Verificando credenciales de administradora...
      </div>
    );
  }

  if (!authUser || !isAdmin) {
    return (
      <div className="max-w-md mx-auto my-20 border border-[#eaeaea] p-8 text-center space-y-4">
        <ShieldCheck className="w-8 h-8 mx-auto text-[#e89bb9]" />
        <h1 className="text-lg font-extrabold">Acceso Restringido · Admin</h1>
        <p className="text-xs text-[#666666]">
          Inicia sesión con tu cuenta autorizada de administradora (liahwang1852@gmail.com).
        </p>
        <Link
          href="/cuenta"
          className="inline-block bg-[#141414] text-white text-xs font-bold uppercase tracking-widest px-6 py-3"
        >
          Ir a Iniciar Sesión
        </Link>
      </div>
    );
  }

  const pendingPaymentsCount = payments.filter((p) => p.status === "Pendiente").length;
  const pendingShipmentsCount = shipments.filter((s) => s.status !== "Enviado").length;

  return (
    <div className="bg-white text-[#141414] max-w-7xl mx-auto px-4 sm:px-8 py-10">
      <div className="border-b border-[#eaeaea] pb-6 mb-8 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <span className="badge-pink text-[10px] font-bold uppercase tracking-widest px-2.5 py-0.5">
            CENTRO DE OPERACIONES · HYUNEATELIER
          </span>
          <h1 className="text-2xl sm:text-3xl font-extrabold mt-2">
            Panel de Administración ♡
          </h1>
        </div>

        {/* SELECTOR POV JOINER */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setPovPickerOpen(!povPickerOpen)}
            className="border border-[#141414] hover:bg-[#141414] hover:text-white px-4 py-2.5 text-xs font-bold uppercase tracking-wider flex items-center gap-2 transition-colors"
          >
            <Eye className="w-4 h-4" />
            <span>Ver POV Joiner</span>
          </button>

          {povPickerOpen && (
            <div className="absolute right-0 top-full mt-2 w-72 bg-white border border-[#eaeaea] shadow-xl p-3 z-40 max-h-72 overflow-y-auto space-y-1 text-xs">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#888888] px-2 pb-1">
                Selecciona una joiner para ver su perfil:
              </p>
              {users.map((u) => (
                <Link
                  key={u.uid}
                  href={`/cuenta?pov=${encodeURIComponent(u.uid)}`}
                  className="block px-2.5 py-2 hover:bg-[#fafafa] border-b border-[#f5f5f5]"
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

      {feedback && (
        <div className="mb-6 bg-[#d7f3ea] border border-[#68b89e] px-4 py-3 text-xs font-bold text-[#1c5946] flex items-center justify-between">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4" />
            <span>{feedback}</span>
          </span>
          <button onClick={() => setFeedback("")} className="underline">
            Cerrar
          </button>
        </div>
      )}
      {/* MENÚ LATERAL Y CONTENIDO */}
      <div className="flex flex-col lg:flex-row gap-8">
        <aside className="lg:w-64 flex-shrink-0 space-y-1.5">
          {[
            { id: "overview", label: "Resumen & Métricas", icon: ShieldCheck },
            {
              id: "payments",
              label: `Comprobantes (${pendingPaymentsCount})`,
              icon: Receipt,
            },
            { id: "gos", label: "Group Orders (GOs)", icon: Package },
            { id: "shop", label: "Tienda (Stock)", icon: Store },
            {
              id: "shipments",
              label: `Bodega & Envíos (${pendingShipmentsCount})`,
              icon: Truck,
            },
            { id: "joiners", label: `Joiners (${users.length})`, icon: Users },
            { id: "site", label: "Editar Sitio / Banco", icon: Sliders },
          ].map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as AdminTab)}
                className={`w-full flex items-center gap-2.5 px-4 py-3 text-xs font-bold uppercase tracking-wider border text-left transition-colors ${
                  activeTab === tab.id
                    ? "bg-[#141414] text-white border-[#141414]"
                    : "bg-white text-[#444444] border-[#eaeaea] hover:border-[#141414]"
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </aside>

        <main className="flex-1 min-w-0">
          {activeTab === "overview" && (
            <AdminOverview
              gos={gos}
              shopItems={shopItems}
              claims={claims}
              payments={payments}
              shipments={shipments}
              users={users}
              onGoToTab={(t) => setActiveTab(t as AdminTab)}
            />
          )}

          {activeTab === "payments" && (
            <AdminPaymentVerifier
              payments={payments}
              claims={claims}
              onDecision={handlePaymentDecision}
              onOpenJoiner={openJoinerCard}
            />
          )}

          {activeTab === "gos" && authUser && (
            <AdminGosManager
              authUser={authUser}
              gos={gos}
              claims={claims}
              users={users}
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
              selectedUserId={selectedJoinerId}
              onSelectUser={setSelectedJoinerId}
              onAddLateFee={handleAddLateFee}
            />
          )}

          {activeTab === "site" && <AdminSiteEditor />}
        </main>
      </div>
    </div>
  );
}
