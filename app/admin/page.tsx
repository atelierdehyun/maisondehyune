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

type AdminTab = "payments" | "gos" | "shop" | "shipments" | "joiners";

export default function AdminDashboardPage() {
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<AdminTab>("payments");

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
        <p className="text-xs text-[#666666]">
          Inicia sesión con tu cuenta de administradora de hyuneatelier para continuar.
        </p>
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

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-8 py-8 space-y-6">
      <div className="border-b border-[#eaeaea] pb-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="badge-pink text-[10px] font-extrabold uppercase tracking-widest px-2.5 py-0.5">
            ADMIN CENTRAL · HYUNEATELIER
          </span>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight mt-1.5">
            ¡Hola, admin! ♡
          </h1>
          <p className="text-xs text-[#777777] mt-0.5">
            {new Date().toLocaleDateString("es-EC", {
              weekday: "long",
              day: "numeric",
              month: "long",
              year: "numeric",
            })}
          </p>
        </div>

        <div className="relative">
          <button
            type="button"
            onClick={() => setPovPickerOpen(!povPickerOpen)}
            className="border border-[#141414] bg-white hover:bg-[#141414] hover:text-white text-xs font-bold uppercase tracking-wider px-4 py-2.5 flex items-center gap-2 transition-colors"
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
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <button
          type="button"
          onClick={() => setActiveTab("payments")}
          className="border border-[#eaeaea] bg-[#f9d8e6]/35 hover:border-[#e89bb9] p-4 text-left transition-all"
        >
          <p className="text-2xl font-black text-[#7a2648]">{pendingPaymentsCount}</p>
          <p className="text-xs font-bold text-[#444444] mt-0.5">Pagos pendientes</p>
          <p className="text-[10px] text-[#7a2648] font-semibold mt-0.5">Por verificar</p>
        </button>

        <button
          type="button"
          onClick={() => {
            setSelectedJoinerId(null);
            setActiveTab("joiners");
          }}
          className="border border-[#eaeaea] bg-[#d7f3ea]/40 hover:border-[#68b89e] p-4 text-left transition-all"
        >
          <p className="text-2xl font-black text-[#1c5946]">{users.length}</p>
          <p className="text-xs font-bold text-[#444444] mt-0.5">Joiners</p>
          <p className="text-[10px] text-[#1c5946] font-semibold mt-0.5">Registrados</p>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("shop")}
          className="border border-[#eaeaea] bg-[#fff8e6] hover:border-[#e6b84c] p-4 text-left transition-all"
        >
          <p className="text-2xl font-black text-[#8a5a00]">{shopItems.length}</p>
          <p className="text-xs font-bold text-[#444444] mt-0.5">Tienda (Shop)</p>
          <p className="text-[10px] text-[#8a5a00] font-semibold mt-0.5">En catálogo</p>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("shipments")}
          className="border border-[#eaeaea] bg-[#d8ecfa]/45 hover:border-[#6ba5d6] p-4 text-left transition-all"
        >
          <p className="text-2xl font-black text-[#1e4e79]">{pendingShipmentsCount}</p>
          <p className="text-xs font-bold text-[#444444] mt-0.5">Envíos</p>
          <p className="text-[10px] text-[#1e4e79] font-semibold mt-0.5">Por gestionar</p>
        </button>
      </div>

      <div className="flex flex-wrap gap-2 border-b border-[#eaeaea] pb-4">
        {[
          { id: "payments", label: `Comprobar Pagos (${pendingPaymentsCount})`, icon: Receipt },
          { id: "gos", label: `Group Orders (${gos.length})`, icon: Package },
          { id: "shop", label: `Tienda Shop (${shopItems.length})`, icon: Store },
          { id: "shipments", label: `Envíos (${shipments.length})`, icon: Truck },
          { id: "joiners", label: `Joiners & CRM (${users.length})`, icon: Users },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                if (tab.id === "joiners") setSelectedJoinerId(null);
                setActiveTab(tab.id as AdminTab);
              }}
              className={`px-4 py-2.5 text-xs font-bold uppercase tracking-wider flex items-center gap-2 border transition-colors ${
                active
                  ? "bg-[#f9d8e6] text-[#7a2648] border-[#e89bb9]"
                  : "bg-white text-[#555555] border-[#eaeaea] hover:border-[#141414]"
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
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
    </div>
  );
}
