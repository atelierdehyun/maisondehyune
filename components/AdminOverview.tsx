"use client";

import React from "react";
import Link from "next/link";
import type {
  GroupOrder,
  ShopItem,
  ClaimRecord,
  PaymentRecord,
  ShipmentRequest,
  JoinerProfile,
} from "@/lib/types";
import {
  Wallet,
  Package,
  Store,
  Users,
  Truck,
  Receipt,
  Plus,
  ChevronRight,
  Eye,
} from "lucide-react";

interface Props {
  gos: GroupOrder[];
  shopItems: ShopItem[];
  claims: ClaimRecord[];
  payments: PaymentRecord[];
  shipments: ShipmentRequest[];
  users: JoinerProfile[];
  onNavigateTab: (tab: "payments" | "gos" | "shop" | "shipments" | "joiners") => void;
  onOpenJoiner: (uid: string) => void;
}

export default function AdminOverview({
  gos,
  shopItems,
  claims,
  payments,
  shipments,
  users,
  onNavigateTab,
  onOpenJoiner,
}: Props) {
  const pendingPayments = payments.filter((p) => p.status === "Pendiente");
  const pendingShipments = shipments.filter((s: any) => s.status !== "Enviado");
  const activeGos = gos.filter((g) => g.status === "Abierto");

  // Solo ganancias y cobros de Shop (excluyendo GOs)
  const shopClaims = claims.filter((c) => c.source === "shop");
  const shopTotalRevenue = shopClaims.reduce((acc, c) => acc + Number(c.totalPrice || 0), 0);
  const shopCollected = shopClaims.reduce((acc, c) => acc + Number(c.amountPaid || 0), 0);

  const joinersSummary = users
    .map((u) => {
      const uClaims = claims.filter(
        (c) =>
          c.userId === u.uid ||
          (u.email && c.joinerCode?.toLowerCase() === u.email.toLowerCase())
      );
      const goCount = uClaims.filter((c) => c.source === "go").length;
      const shopCount = uClaims.filter((c) => c.source === "shop").length;
      const debt = uClaims.reduce(
        (acc, c) => acc + Math.max(0, c.totalPrice - c.amountPaid),
        0
      );
      return { ...u, goCount, shopCount, debt };
    })
    .slice(0, 6);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
        <div className="border border-[#e89bb9] bg-[#f9d8e6]/35 p-4 flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-full bg-white flex items-center justify-center text-[#7a2648] flex-shrink-0">
            <Wallet className="w-4 h-4" />
          </div>
          <div>
            <p className="text-[11px] font-bold text-[#7a2648]">Ganancias / Ventas (Shop)</p>
            <p className="text-xl font-black text-[#141414]">
              ${shopTotalRevenue.toFixed(2)} USD
            </p>
            <p className="text-[10px] text-[#1c5946] font-bold">
              Cobrado: ${shopCollected.toFixed(2)} USD
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => onNavigateTab("gos")}
          className="border border-[#eaeaea] bg-white hover:border-[#e89bb9] p-4 flex items-center gap-3.5 text-left transition-all"
        >
          <div className="w-10 h-10 rounded-full bg-[#f9d8e6]/50 flex items-center justify-center text-[#7a2648] flex-shrink-0">
            <Package className="w-4 h-4" />
          </div>
          <div>
            <p className="text-[11px] font-bold text-[#666666]">GOs activos</p>
            <p className="text-xl font-black text-[#141414]">{gos.length}</p>
            <p className="text-[10px] text-[#7a2648] font-bold">{activeGos.length} abiertos</p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab("shop")}
          className="border border-[#eaeaea] bg-white hover:border-[#68b89e] p-4 flex items-center gap-3.5 text-left transition-all"
        >
          <div className="w-10 h-10 rounded-full bg-[#d7f3ea]/60 flex items-center justify-center text-[#1c5946] flex-shrink-0">
            <Store className="w-4 h-4" />
          </div>
          <div>
            <p className="text-[11px] font-bold text-[#666666]">Productos (Shop)</p>
            <p className="text-xl font-black text-[#141414]">{shopItems.length}</p>
            <p className="text-[10px] text-[#1c5946] font-bold">En catálogo</p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab("joiners")}
          className="border border-[#eaeaea] bg-white hover:border-[#6ba5d6] p-4 flex items-center gap-3.5 text-left transition-all"
        >
          <div className="w-10 h-10 rounded-full bg-[#d8ecfa]/60 flex items-center justify-center text-[#1e4e79] flex-shrink-0">
            <Users className="w-4 h-4" />
          </div>
          <div>
            <p className="text-[11px] font-bold text-[#666666]">Joiners</p>
            <p className="text-xl font-black text-[#141414]">{users.length}</p>
            <p className="text-[10px] text-[#1e4e79] font-bold">Registradas</p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab("shipments")}
          className="border border-[#eaeaea] bg-white hover:border-[#e6b84c] p-4 flex items-center gap-3.5 text-left transition-all"
        >
          <div className="w-10 h-10 rounded-full bg-[#fff8e6] flex items-center justify-center text-[#8a5a00] flex-shrink-0">
            <Truck className="w-4 h-4" />
          </div>
          <div>
            <p className="text-[11px] font-bold text-[#666666]">Envíos pendientes</p>
            <p className="text-xl font-black text-[#141414]">{pendingShipments.length}</p>
            <p className="text-[10px] text-[#8a5a00] font-bold">Por gestionar</p>
          </div>
        </button>
      </div>

      <div className="border border-[#eaeaea] bg-white p-4 space-y-3">
        <p className="text-xs font-extrabold uppercase tracking-wider text-[#555555]">
          Accesos rápidos
        </p>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-xs">
          <button
            type="button"
            onClick={() => onNavigateTab("payments")}
            className="bg-[#f9d8e6]/45 hover:bg-[#f9d8e6] text-[#7a2648] font-extrabold py-2.5 px-3 flex items-center justify-center gap-1.5 border border-[#e89bb9]"
          >
            <Receipt className="w-3.5 h-3.5" />
            <span>Ver pagos ({pendingPayments.length})</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigateTab("gos")}
            className="bg-[#fafafa] hover:border-[#141414] border border-[#eaeaea] font-bold py-2.5 px-3 flex items-center justify-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5 text-[#7a2648]" />
            <span>Agregar GO</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigateTab("shop")}
            className="bg-[#fafafa] hover:border-[#141414] border border-[#eaeaea] font-bold py-2.5 px-3 flex items-center justify-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5 text-[#1c5946]" />
            <span>Agregar producto</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigateTab("joiners")}
            className="bg-[#fafafa] hover:border-[#141414] border border-[#eaeaea] font-bold py-2.5 px-3 flex items-center justify-center gap-1.5"
          >
            <Users className="w-3.5 h-3.5 text-[#1e4e79]" />
            <span>Gestionar joiners</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigateTab("shipments")}
            className="bg-[#fafafa] hover:border-[#141414] border border-[#eaeaea] font-bold py-2.5 px-3 flex items-center justify-center gap-1.5"
          >
            <Truck className="w-3.5 h-3.5 text-[#8a5a00]" />
            <span>Ver envíos</span>
          </button>
        </div>
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 space-y-6">
          <div className="border border-[#eaeaea] bg-white p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold">Group Orders recientes</h3>
              <button
                type="button"
                onClick={() => onNavigateTab("gos")}
                className="text-xs font-bold text-[#7a2648] hover:underline"
              >
                Ver todos →
              </button>
            </div>

            <div className="divide-y divide-[#f2f2f2] border border-[#eaeaea]">
              {gos.slice(0, 4).map((go) => (
                <Link
                  key={go.id}
                  href={`/gos/${go.id}`}
                  className="p-3 flex items-center justify-between gap-3 hover:bg-[#fafafa] text-xs"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <img
                      src={go.coverImage}
                      alt={go.title}
                      className="w-10 h-11 object-contain border border-[#eaeaea] bg-[#fafafa]"
                    />
                    <div className="min-w-0">
                      <p className="font-extrabold truncate">{go.title}</p>
                      <p className="text-[10px] text-[#777777]">{go.group}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2.5 flex-shrink-0">
                    <span className="badge-mint text-[10px] font-bold px-2.5 py-0.5 rounded-full">
                      {go.status}
                    </span>
                    <ChevronRight className="w-4 h-4 text-[#999999]" />
                  </div>
                </Link>
              ))}
            </div>
          </div>

          <div className="border border-[#eaeaea] bg-white p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold">Joiners y saldos</h3>
              <button
                type="button"
                onClick={() => onNavigateTab("joiners")}
                className="text-xs font-bold text-[#7a2648] hover:underline"
              >
                Ver directorio ({users.length}) →
              </button>
            </div>

            <div className="overflow-x-auto border border-[#eaeaea]">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#fafafa] border-b border-[#eaeaea] text-[10px] uppercase text-[#777777]">
                  <tr>
                    <th className="py-2.5 px-3">Joiner</th>
                    <th className="py-2.5 px-3 text-center">GOs</th>
                    <th className="py-2.5 px-3 text-center">Shop</th>
                    <th className="py-2.5 px-3 text-right">Saldo pendiente</th>
                    <th className="py-2.5 px-3 text-center">Estado</th>
                    <th className="py-2.5 px-3 text-right">Perfil</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#f2f2f2]">
                  {joinersSummary.map((u) => (
                    <tr key={u.uid} className="hover:bg-[#fafafa]">
                      <td className="py-2.5 px-3 font-extrabold">{u.name || u.email}</td>
                      <td className="py-2.5 px-3 text-center">{u.goCount}</td>
                      <td className="py-2.5 px-3 text-center">{u.shopCount}</td>
                      <td className="py-2.5 px-3 text-right font-extrabold text-[#7a2648]">
                        ${u.debt.toFixed(2)}
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                            u.debt > 0 ? "badge-pink" : "badge-mint"
                          }`}
                        >
                          {u.debt > 0 ? "Con deuda" : "Al día"}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        <button
                          type="button"
                          onClick={() => onOpenJoiner(u.uid)}
                          className="p-1 text-[#555555] hover:text-[#141414]"
                        >
                          <Eye className="w-4 h-4 inline" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <div className="lg:col-span-4 space-y-5">
          <div className="border border-[#eaeaea] bg-white p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold">
                Pagos por verificar ({pendingPayments.length})
              </h3>
              <button
                type="button"
                onClick={() => onNavigateTab("payments")}
                className="text-xs font-bold text-[#7a2648] hover:underline"
              >
                Ver todos →
              </button>
            </div>

            {pendingPayments.length === 0 ? (
              <p className="text-xs text-[#888888] py-4 text-center">
                ¡Todos los comprobantes están al día!
              </p>
            ) : (
              <div className="divide-y divide-[#f2f2f2]">
                {pendingPayments.slice(0, 5).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => onNavigateTab("payments")}
                    className="w-full py-3 flex items-center justify-between gap-2 text-left hover:bg-[#fafafa] text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-extrabold truncate">{p.joinerName} ♡</p>
                      <p className="text-[10px] text-[#777777] truncate">
                        #{p.receiptNumber}
                      </p>
                    </div>
                    <div className="text-right flex-shrink-0">
                      <p className="font-black text-[#141414]">
                        ${Number(p.amount).toFixed(2)}
                      </p>
                      <span className="badge-pink text-[9px] font-bold px-2 py-0.5 rounded-full">
                        Por verificar
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
