"use client";

import React, { useState } from "react";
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
  CreditCard,
  Plus,
  BarChart3,
  ChevronRight,
  Calendar,
  CheckCircle2,
  Activity,
} from "lucide-react";

interface AdminOverviewProps {
  gos: GroupOrder[];
  shopItems: ShopItem[];
  claims: ClaimRecord[];
  payments: PaymentRecord[];
  shipments: ShipmentRequest[];
  users: JoinerProfile[];
  onNavigate: (tab: string) => void;
  onSelectJoiner: (uid: string) => void;
}

export default function AdminOverview({
  gos,
  shopItems,
  claims,
  payments,
  shipments,
  users,
  onNavigate,
  onSelectJoiner,
}: AdminOverviewProps) {
  const [goStatusTab, setGoStatusTab] = useState<"Activo" | "Por cerrar" | "En compra">("Activo");

  // Cálculos reales desde tus colecciones
  const totalDebt = claims.reduce((acc, c) => {
    const total = Number((c as any).totalPrice ?? (c as any).price ?? 0);
    const paid = Number((c as any).amountPaid ?? (c as any).paid ?? 0);
    return acc + Math.max(0, total - paid);
  }, 0);

  const activeGos = gos.filter((g) => (g.status || "Activo") === "Activo");
  const closingSoonGos = gos.filter((g) => g.status === "Por cerrar");
  const buyingGos = gos.filter((g) => g.status === "En compra");

  const inStockItems = shopItems.filter((i) => Number((i as any).stock ?? 1) > 0);
  const pendingShipments = shipments.filter((s) => s.status !== "Enviado");
  const pendingPayments = payments.filter((p) => p.status === "Pendiente");
  const recentVerifiedPayments = payments
    .filter((p) => p.status === "Verificado" || p.status === "Aprobado")
    .slice(0, 3);

  const displayedGos =
    goStatusTab === "Activo"
      ? activeGos
      : goStatusTab === "Por cerrar"
      ? closingSoonGos
      : buyingGos;

  return (
    <div className="space-y-5 text-[#141414]">
      {/* TARJETA HERO: DEUDA TOTAL CON GRADIENTE PASTEL HYUNEATELIER */}
      <button
        type="button"
        onClick={() => onNavigate("joiners")}
        className="w-full text-left bg-gradient-to-r from-[#f9d8e6]/60 via-white to-[#d8ecfa]/45 border border-[#eaeaea] hover:border-[#e89bb9] rounded-3xl p-5 flex items-center justify-between gap-4 transition-all shadow-xs"
      >
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-white border border-[#f9d8e6] flex items-center justify-center text-[#7a2648] flex-shrink-0">
            <Wallet className="w-6 h-6" />
          </div>
          <div>
            <p className="text-xs font-bold text-[#666666]">Deuda total por cobrar</p>
            <p className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#141414] mt-0.5">
              ${totalDebt.toFixed(2)} USD
            </p>
            <p className="text-[11px] font-semibold text-[#7a2648] mt-0.5">
              Shop & GOs · {users.length} joiners registrados
            </p>
          </div>
        </div>
        <div className="w-9 h-9 rounded-full bg-white border border-[#eaeaea] flex items-center justify-center text-[#141414] flex-shrink-0">
          <ChevronRight className="w-4 h-4" />
        </div>
      </button>

      {/* CUADRÍCULA 2x2 DE MÉTRICAS CLAVE */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <button
          type="button"
          onClick={() => onNavigate("gos")}
          className="bg-white border border-[#eaeaea] hover:border-[#f9d8e6] rounded-2xl p-4 text-left transition"
        >
          <div className="flex items-center gap-2 text-[#7a2648]">
            <Package className="w-4 h-4" />
            <span className="text-xs font-bold text-[#666666]">GOs activos</span>
          </div>
          <p className="text-2xl font-extrabold text-[#141414] mt-1.5">{activeGos.length}</p>
          <span className="inline-block mt-1.5 bg-[#f9d8e6]/70 text-[#7a2648] text-[10px] font-extrabold px-2.5 py-0.5 rounded-full">
            {closingSoonGos.length} por cerrar
          </span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate("shop")}
          className="bg-white border border-[#eaeaea] hover:border-[#d7f3ea] rounded-2xl p-4 text-left transition"
        >
          <div className="flex items-center gap-2 text-[#1c5946]">
            <Store className="w-4 h-4" />
            <span className="text-xs font-bold text-[#666666]">Productos (Shop)</span>
          </div>
          <p className="text-2xl font-extrabold text-[#141414] mt-1.5">{shopItems.length}</p>
          <span className="inline-block mt-1.5 bg-[#d7f3ea] text-[#1c5946] text-[10px] font-extrabold px-2.5 py-0.5 rounded-full">
            {inStockItems.length} en stock
          </span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate("joiners")}
          className="bg-white border border-[#eaeaea] hover:border-[#d8ecfa] rounded-2xl p-4 text-left transition"
        >
          <div className="flex items-center gap-2 text-[#235c85]">
            <Users className="w-4 h-4" />
            <span className="text-xs font-bold text-[#666666]">Joiners</span>
          </div>
          <p className="text-2xl font-extrabold text-[#141414] mt-1.5">{users.length}</p>
          <span className="inline-block mt-1.5 bg-[#d8ecfa]/80 text-[#235c85] text-[10px] font-extrabold px-2.5 py-0.5 rounded-full">
            Activos ♡
          </span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate("shipments")}
          className="bg-white border border-[#eaeaea] hover:border-[#f9d8e6] rounded-2xl p-4 text-left transition"
        >
          <div className="flex items-center gap-2 text-[#7a2648]">
            <Truck className="w-4 h-4" />
            <span className="text-xs font-bold text-[#666666]">Envíos pendientes</span>
          </div>
          <p className="text-2xl font-extrabold text-[#141414] mt-1.5">
            {pendingShipments.length}
          </p>
          <span className="inline-block mt-1.5 bg-[#f9d8e6]/70 text-[#7a2648] text-[10px] font-extrabold px-2.5 py-0.5 rounded-full">
            Por gestionar
          </span>
        </button>
      </div>

      {/* ACCESOS RÁPIDOS */}
      <div className="space-y-2.5">
        <h2 className="text-sm font-extrabold text-[#141414] px-1">Accesos rápidos ♡</h2>
        <div className="grid grid-cols-4 gap-2.5">
          <button
            type="button"
            onClick={() => onNavigate("payments")}
            className="bg-[#f9d8e6]/45 hover:bg-[#f9d8e6]/75 border border-[#f9d8e6] rounded-2xl p-3 flex flex-col items-center justify-center text-center gap-1.5 transition"
          >
            <CreditCard className="w-5 h-5 text-[#7a2648]" />
            <span className="text-[11px] font-extrabold text-[#141414] leading-tight">
              Ver pagos ({pendingPayments.length})
            </span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate("gos")}
            className="bg-white hover:bg-[#fafafa] border border-[#eaeaea] rounded-2xl p-3 flex flex-col items-center justify-center text-center gap-1.5 transition"
          >
            <Plus className="w-5 h-5 text-[#141414]" />
            <span className="text-[11px] font-extrabold text-[#141414] leading-tight">
              Agregar GO
            </span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate("shop")}
            className="bg-white hover:bg-[#fafafa] border border-[#eaeaea] rounded-2xl p-3 flex flex-col items-center justify-center text-center gap-1.5 transition"
          >
            <Store className="w-5 h-5 text-[#141414]" />
            <span className="text-[11px] font-extrabold text-[#141414] leading-tight">
              Agregar Shop
            </span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate("site")}
            className="bg-[#d8ecfa]/45 hover:bg-[#d8ecfa]/75 border border-[#d8ecfa] rounded-2xl p-3 flex flex-col items-center justify-center text-center gap-1.5 transition"
          >
            <BarChart3 className="w-5 h-5 text-[#235c85]" />
            <span className="text-[11px] font-extrabold text-[#141414] leading-tight">
              Ajustes
            </span>
          </button>
        </div>
      </div>
      {/* SECCIÓN GROUP ORDERS CON TABS DE ESTADO */}
      <div className="bg-white border border-[#eaeaea] rounded-3xl p-4 sm:p-5 space-y-3.5">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-extrabold text-[#141414] flex items-center gap-2">
            <Package className="w-4 h-4 text-[#7a2648]" />
            <span>Group Orders ♡</span>
          </h2>
          <button
            type="button"
            onClick={() => onNavigate("gos")}
            className="text-xs font-extrabold text-[#7a2648] hover:underline"
          >
            Ver todos →
          </button>
        </div>

        <div className="flex gap-2 overflow-x-auto pb-1">
          {[
            { id: "Activo" as const, label: `Activos (${activeGos.length})` },
            { id: "Por cerrar" as const, label: `Por cerrar (${closingSoonGos.length})` },
            { id: "En compra" as const, label: `En compra (${buyingGos.length})` },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setGoStatusTab(tab.id)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-extrabold flex-shrink-0 transition ${
                goStatusTab === tab.id
                  ? "bg-[#141414] text-white"
                  : "bg-[#fafafa] border border-[#eaeaea] text-[#666666]"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {displayedGos.length === 0 ? (
          <p className="text-xs text-[#888888] py-3 text-center">
            No hay Group Orders en estado &ldquo;{goStatusTab}&rdquo;.
          </p>
        ) : (
          <div className="space-y-2.5">
            {displayedGos.slice(0, 4).map((go) => {
              const goClaimsCount = claims.filter(
                (c) => (c as any).goId === go.id || (c as any).itemTitle === (go as any).title
              ).length;
              return (
                <div
                  key={go.id}
                  onClick={() => onNavigate("gos")}
                  className="bg-[#fafafa] hover:bg-[#f9d8e6]/25 border border-[#eaeaea] rounded-2xl p-3 flex items-center justify-between gap-3 cursor-pointer transition"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {(go as any).image ? (
                      <img
                        src={(go as any).image}
                        alt={(go as any).title || "GO"}
                        className="w-12 h-12 rounded-xl object-cover border border-[#eaeaea] flex-shrink-0"
                      />
                    ) : (
                      <div className="w-12 h-12 rounded-xl bg-[#f9d8e6]/50 flex items-center justify-center text-xs font-extrabold text-[#7a2648] flex-shrink-0">
                        GO
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="text-xs sm:text-sm font-extrabold text-[#141414] truncate">
                        {(go as any).title || "Group Order"}
                      </p>
                      <p className="text-[11px] text-[#666666] truncate">
                        {(go as any).group || "K-Pop"} {(go as any).type ? `· ${(go as any).type}` : ""}
                      </p>
                      <div className="flex items-center gap-3 mt-1 text-[10px] font-bold text-[#777777]">
                        {(go as any).closeDate && (
                          <span className="inline-flex items-center gap-1">
                            <Calendar className="w-3 h-3 text-[#7a2648]" />
                            Cierre: {(go as any).closeDate}
                          </span>
                        )}
                        <span className="inline-flex items-center gap-1">
                          <Users className="w-3 h-3" />
                          {goClaimsCount}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 flex-shrink-0">
                    <span className="bg-[#d7f3ea] text-[#1c5946] text-[10px] font-extrabold px-2.5 py-1 rounded-full">
                      {go.status || "Activo"}
                    </span>
                    <ChevronRight className="w-4 h-4 text-[#888888]" />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* PAGOS POR VERIFICAR */}
      <div className="bg-white border border-[#eaeaea] rounded-3xl p-4 sm:p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-extrabold text-[#141414] flex items-center gap-2">
            <CreditCard className="w-4 h-4 text-[#7a2648]" />
            <span>Pagos por verificar ({pendingPayments.length})</span>
          </h2>
          <button
            type="button"
            onClick={() => onNavigate("payments")}
            className="text-xs font-extrabold text-[#7a2648] hover:underline"
          >
            Ver todos →
          </button>
        </div>

        {pendingPayments.length === 0 ? (
          <p className="text-xs text-[#888888]">No tienes comprobantes pendientes por revisar ♡</p>
        ) : (
          <div className="space-y-2">
            {pendingPayments.slice(0, 3).map((pay) => (
              <div
                key={pay.id}
                onClick={() => onNavigate("payments")}
                className="bg-[#fafafa] hover:bg-[#f9d8e6]/25 border border-[#eaeaea] rounded-2xl p-3 flex items-center justify-between gap-3 cursor-pointer"
              >
                <div className="min-w-0">
                  <p className="text-xs font-extrabold text-[#141414] truncate">
                    {(pay as any).userName || (pay as any).joinerName || "Joiner"}{" "}
                    {(pay as any).joinerCode ? `(${(pay as any).joinerCode})` : ""}
                  </p>
                  <p className="text-[11px] text-[#666666] truncate">
                    Comprobante #{(pay as any).receiptNumber || pay.id.slice(0, 6)}
                  </p>
                </div>
                <div className="flex items-center gap-2 flex-shrink-0">
                  <span className="text-xs font-extrabold text-[#141414]">
                    ${Number((pay as any).amount || 0).toFixed(2)}
                  </span>
                  <span className="bg-[#f9d8e6] text-[#7a2648] text-[10px] font-extrabold px-2.5 py-1 rounded-full">
                    Por verificar
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
      {/* JOINERS RECIENTES */}
      <div className="bg-white border border-[#eaeaea] rounded-3xl p-4 sm:p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-extrabold text-[#141414] flex items-center gap-2">
            <Users className="w-4 h-4 text-[#235c85]" />
            <span>Joiners recientes</span>
          </h2>
          <button
            type="button"
            onClick={() => onNavigate("joiners")}
            className="text-xs font-extrabold text-[#7a2648] hover:underline"
          >
            Ver todos →
          </button>
        </div>

        <div className="divide-y divide-[#f2f2f2]">
          {users.slice(0, 4).map((u) => {
            const uClaims = claims.filter((c) => (c as any).uid === u.uid);
            const uDebt = uClaims.reduce((acc, c) => {
              const total = Number((c as any).totalPrice ?? (c as any).price ?? 0);
              const paid = Number((c as any).amountPaid ?? (c as any).paid ?? 0);
              return acc + Math.max(0, total - paid);
            }, 0);

            return (
              <button
                key={u.uid}
                type="button"
                onClick={() => onSelectJoiner(u.uid)}
                className="w-full py-2.5 flex items-center justify-between gap-2 text-left hover:bg-[#fafafa] px-2 rounded-xl transition"
              >
                <div className="min-w-0">
                  <p className="text-xs font-extrabold text-[#141414] truncate">{u.name}</p>
                  <p className="text-[10px] text-[#777777]">
                    {u.joinerCode} · {uClaims.length} ítems
                  </p>
                </div>
                <div className="flex items-center gap-2 flex-shrink-0">
                  <span className="text-xs font-extrabold text-[#141414]">
                    ${uDebt.toFixed(2)}
                  </span>
                  <span
                    className={`text-[10px] font-extrabold px-2.5 py-0.5 rounded-full ${
                      uDebt > 0
                        ? "bg-[#f9d8e6]/80 text-[#7a2648]"
                        : "bg-[#d7f3ea] text-[#1c5946]"
                    }`}
                  >
                    {uDebt > 0 ? "Con deuda" : "Al día"}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* ACTIVIDAD RECIENTE */}
      {recentVerifiedPayments.length > 0 && (
        <div className="bg-white border border-[#eaeaea] rounded-3xl p-4 sm:p-5 space-y-2.5">
          <h2 className="text-sm font-extrabold text-[#141414] flex items-center gap-2">
            <Activity className="w-4 h-4 text-[#1c5946]" />
            <span>Actividad reciente</span>
          </h2>
          <div className="space-y-2">
            {recentVerifiedPayments.map((pay) => (
              <div
                key={pay.id}
                className="flex items-center justify-between gap-2 text-xs bg-[#fafafa] rounded-xl px-3 py-2"
              >
                <span className="flex items-center gap-2 truncate">
                  <CheckCircle2 className="w-4 h-4 text-[#1c5946] flex-shrink-0" />
                  <span className="truncate font-semibold">
                    Pago verificado — {(pay as any).userName || (pay as any).joinerCode || "Joiner"}
                  </span>
                </span>
                <span className="font-extrabold text-[#1c5946] flex-shrink-0">
                  +${Number((pay as any).amount || 0).toFixed(2)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
