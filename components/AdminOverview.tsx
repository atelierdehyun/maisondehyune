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
  Store,
  Package,
  Users,
  Truck,
  CreditCard,
  Plus,
  BarChart3,
  ChevronRight,
  Calendar,
  Sparkles,
  CheckCircle2,
  ExternalLink,
} from "lucide-react";

interface AdminOverviewProps {
  gos: GroupOrder[];
  shopItems: ShopItem[];
  claims: ClaimRecord[];
  payments: PaymentRecord[];
  shipments: ShipmentRequest[];
  users: JoinerProfile[];
  onGoToTab: (tab: string) => void;
  onOpenJoiner?: (uid: string) => void;
  onPaymentDecision?: (payment: PaymentRecord, approve: boolean) => void;
}

export default function AdminOverview({
  gos,
  shopItems,
  claims,
  payments,
  shipments,
  users,
  onGoToTab,
  onOpenJoiner,
  onPaymentDecision,
}: AdminOverviewProps) {
  const [goStatusTab, setGoStatusTab] = useState<"Activo" | "Por cerrar" | "En compra">("Activo");

  const shopClaims = claims.filter((c) => c.source === "shop");
  const shopTotalSold = shopClaims.reduce(
    (acc, c) => acc + Number(c.totalPrice || 0),
    0
  );
  const shopPaidTotal = shopClaims.reduce(
    (acc, c) => acc + Number((c as any).amountPaid ?? (c as any).paidAmount ?? 0),
    0
  );
  const shopPendingDebt = Math.max(0, shopTotalSold - shopPaidTotal);

  const totalDebtAll = claims.reduce((acc, c) => {
    const total = Number(c.totalPrice || 0);
    const paid = Number((c as any).amountPaid ?? (c as any).paidAmount ?? 0);
    return acc + Math.max(0, total - paid);
  }, 0);

  const activeGos = gos.filter((g) => (g.status || "Activo") === "Activo");
  const closingSoonGos = gos.filter((g) => g.status === "Por cerrar");
  const buyingGos = gos.filter((g) => g.status === "En compra");

  const inStockItems = shopItems.filter((i) => Number(i.stock ?? 0) > 0);
  const pendingShipments = shipments.filter((s) => s.status !== "Enviado");
  const pendingPayments = payments.filter((p) => p.status === "Pendiente");

  const displayedGos =
    goStatusTab === "Activo"
      ? activeGos
      : goStatusTab === "Por cerrar"
      ? closingSoonGos
      : buyingGos;
  return (
    <div className="space-y-5 text-[#141414]">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => onGoToTab("joiners")}
          className="w-full text-left bg-gradient-to-r from-[#f9d8e6]/65 via-[#fdf5f8] to-[#f9d8e6]/45 border border-[#f3d1df] rounded-3xl p-4 sm:p-5 flex items-center justify-between gap-3 transition hover:border-[#e89bb9]"
        >
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-12 h-12 rounded-2xl bg-white/90 border border-[#f3d1df] flex items-center justify-center text-[#7a2648] flex-shrink-0">
              <Wallet className="w-6 h-6 stroke-[1.75]" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-bold text-[#666666]">Deuda total por cobrar</p>
              <p className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#141414] mt-0.5">
                ${totalDebtAll.toFixed(2)} USD
              </p>
              <p className="text-[11px] font-semibold text-[#666666] mt-0.5">
                Shop & GOs · {users.length} joiners
              </p>
            </div>
          </div>
          <div className="w-8 h-8 rounded-full bg-white/90 border border-[#f3d1df] flex items-center justify-center text-[#7a2648] flex-shrink-0">
            <ChevronRight className="w-4 h-4" />
          </div>
        </button>

        <button
          type="button"
          onClick={() => onGoToTab("shop")}
          className="w-full text-left bg-gradient-to-r from-[#d7f3ea]/65 via-white to-[#d8ecfa]/45 border border-[#d6ece4] rounded-3xl p-4 sm:p-5 flex items-center justify-between gap-3 transition hover:border-[#68b89e]"
        >
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-12 h-12 rounded-2xl bg-white/90 border border-[#d6ece4] flex items-center justify-center text-[#1c5946] flex-shrink-0">
              <Store className="w-6 h-6 stroke-[1.75]" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-bold text-[#1c5946]">
                Ganancia solo Shop / Tienda (Sin GOs) ♡
              </p>
              <p className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#141414] mt-0.5">
                ${shopPaidTotal.toFixed(2)} USD
              </p>
              <p className="text-[11px] font-semibold text-[#666666] mt-0.5">
                Vendido: ${shopTotalSold.toFixed(2)} · Por cobrar Shop: ${shopPendingDebt.toFixed(2)}
              </p>
            </div>
          </div>
          <div className="w-8 h-8 rounded-full bg-white/90 border border-[#d6ece4] flex items-center justify-center text-[#1c5946] flex-shrink-0">
            <ChevronRight className="w-4 h-4" />
          </div>
        </button>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <button
          type="button"
          onClick={() => onGoToTab("gos")}
          className="bg-white border border-[#eaeaea] hover:border-[#f9d8e6] rounded-2xl p-4 text-left flex items-start gap-3 transition"
        >
          <Package className="w-6 h-6 text-[#7a2648] stroke-[1.6] mt-1 flex-shrink-0" />
          <div className="min-w-0">
            <p className="text-xs font-bold text-[#666666]">GOs activos</p>
            <p className="text-2xl font-extrabold text-[#141414] leading-tight mt-0.5">
              {activeGos.length}
            </p>
            <span className="inline-block mt-1.5 bg-[#f9d8e6]/75 text-[#7a2648] text-[10px] font-extrabold px-2.5 py-0.5 rounded-full">
              {closingSoonGos.length} por cerrar
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onGoToTab("shop")}
          className="bg-white border border-[#eaeaea] hover:border-[#d7f3ea] rounded-2xl p-4 text-left flex items-start gap-3 transition"
        >
          <Store className="w-6 h-6 text-[#7a2648] stroke-[1.6] mt-1 flex-shrink-0" />
          <div className="min-w-0">
            <p className="text-xs font-bold text-[#666666]">Productos (Shop)</p>
            <p className="text-2xl font-extrabold text-[#141414] leading-tight mt-0.5">
              {shopItems.length}
            </p>
            <span className="inline-block mt-1.5 bg-[#d7f3ea] text-[#1c5946] text-[10px] font-extrabold px-2.5 py-0.5 rounded-full">
              {inStockItems.length} en stock
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onGoToTab("joiners")}
          className="bg-white border border-[#eaeaea] hover:border-[#d8ecfa] rounded-2xl p-4 text-left flex items-start gap-3 transition"
        >
          <Users className="w-6 h-6 text-[#7a2648] stroke-[1.6] mt-1 flex-shrink-0" />
          <div className="min-w-0">
            <p className="text-xs font-bold text-[#666666]">Joiners</p>
            <p className="text-2xl font-extrabold text-[#141414] leading-tight mt-0.5">
              {users.length}
            </p>
            <span className="inline-block mt-1.5 bg-[#d7f3ea] text-[#1c5946] text-[10px] font-extrabold px-2.5 py-0.5 rounded-full">
              {shopClaims.length} en Shop
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onGoToTab("shipments")}
          className="bg-white border border-[#eaeaea] hover:border-[#f9d8e6] rounded-2xl p-4 text-left flex items-start gap-3 transition"
        >
          <Truck className="w-6 h-6 text-[#7a2648] stroke-[1.6] mt-1 flex-shrink-0" />
          <div className="min-w-0">
            <p className="text-xs font-bold text-[#666666]">Envíos pendientes</p>
            <p className="text-2xl font-extrabold text-[#141414] leading-tight mt-0.5">
              {pendingShipments.length}
            </p>
            <span className="inline-block mt-1.5 bg-[#f9d8e6]/75 text-[#7a2648] text-[10px] font-extrabold px-2.5 py-0.5 rounded-full">
              Por gestionar
            </span>
          </div>
        </button>
      </div>

      <div className="space-y-2.5">
        <h2 className="text-base font-extrabold text-[#141414] flex items-center gap-1.5 px-0.5">
          <Sparkles className="w-4 h-4 text-[#e89bb9]" />
          <span>Accesos rápidos ♡</span>
        </h2>

        <div className="grid grid-cols-4 gap-2.5">
          <button
            type="button"
            onClick={() => onGoToTab("payments")}
            className="bg-[#f9d8e6]/55 hover:bg-[#f9d8e6]/80 border border-[#f3d1df] rounded-2xl py-3.5 px-2 flex flex-col items-center justify-center text-center gap-1.5 transition"
          >
            <CreditCard className="w-5 h-5 text-[#7a2648] stroke-[1.75]" />
            <span className="text-[11px] font-extrabold text-[#7a2648] leading-tight">
              Ver pagos ({pendingPayments.length})
            </span>
          </button>

          <button
            type="button"
            onClick={() => onGoToTab("gos")}
            className="bg-white hover:bg-[#fafafa] border border-[#eaeaea] rounded-2xl py-3.5 px-2 flex flex-col items-center justify-center text-center gap-1.5 transition"
          >
            <Plus className="w-5 h-5 text-[#7a2648] stroke-[1.75]" />
            <span className="text-[11px] font-extrabold text-[#141414] leading-tight">
              Agregar GO
            </span>
          </button>

          <button
            type="button"
            onClick={() => onGoToTab("shop")}
            className="bg-white hover:bg-[#fafafa] border border-[#eaeaea] rounded-2xl py-3.5 px-2 flex flex-col items-center justify-center text-center gap-1.5 transition"
          >
            <Store className="w-5 h-5 text-[#7a2648] stroke-[1.75]" />
            <span className="text-[11px] font-extrabold text-[#141414] leading-tight">
              Agregar producto
            </span>
          </button>

          <button
            type="button"
            onClick={() => onGoToTab("site")}
            className="bg-white hover:bg-[#fafafa] border border-[#eaeaea] rounded-2xl py-3.5 px-2 flex flex-col items-center justify-center text-center gap-1.5 transition"
          >
            <BarChart3 className="w-5 h-5 text-[#7a2648] stroke-[1.75]" />
            <span className="text-[11px] font-extrabold text-[#141414] leading-tight">
              Ajustes
            </span>
          </button>
        </div>
      </div>
      <div className="bg-white border border-[#eaeaea] rounded-3xl p-4 sm:p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm sm:text-base font-extrabold text-[#141414] flex items-center gap-2">
            <CreditCard className="w-4 h-4 text-[#7a2648]" />
            <span>Pagos que debes revisar ({pendingPayments.length}) ♡</span>
          </h2>
          <button
            type="button"
            onClick={() => onGoToTab("payments")}
            className="text-xs font-extrabold text-[#7a2648] hover:underline"
          >
            Ver todos →
          </button>
        </div>

        {pendingPayments.length === 0 ? (
          <p className="text-xs text-[#888888] py-1">
            No tienes pagos pendientes por revisar ♡
          </p>
        ) : (
          <div className="space-y-2.5">
            {pendingPayments.slice(0, 4).map((pay) => {
              const joiner = users.find((u) => u.uid === pay.uid);
              const receiptLink = (pay as any).receiptUrl || (pay as any).proofUrl;
              return (
                <div
                  key={pay.id}
                  className="bg-[#fafafa] border border-[#eaeaea] rounded-2xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="bg-[#f9d8e6] text-[#7a2648] text-[10px] font-extrabold px-2 py-0.5 rounded-full">
                        #{pay.receiptNumber || pay.id.slice(0, 6)}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          onOpenJoiner ? onOpenJoiner(pay.uid) : onGoToTab("joiners")
                        }
                        className="text-xs font-extrabold text-[#141414] hover:text-[#7a2648] underline-offset-2 hover:underline text-left"
                      >
                        {joiner?.name || (pay as any).userName || "Joiner"}{" "}
                        {joiner?.joinerCode ? `(${joiner.joinerCode})` : ""}
                      </button>
                      <span className="bg-[#d7f3ea] text-[#1c5946] text-[10px] font-extrabold px-2 py-0.5 rounded-full">
                        ${Number(pay.amount || 0).toFixed(2)} USD
                      </span>
                    </div>
                    <div className="flex items-center gap-3 text-[11px] text-[#666666]">
                      <span>{(pay as any).method || "Transferencia"}</span>
                      {receiptLink && (
                        <a
                          href={receiptLink}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 font-bold text-[#7a2648] hover:underline"
                        >
                          <ExternalLink className="w-3 h-3" />
                          <span>Ver comprobante</span>
                        </a>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 flex-shrink-0">
                    {onPaymentDecision ? (
                      <>
                        <button
                          type="button"
                          onClick={() => onPaymentDecision(pay, true)}
                          className="bg-[#d7f3ea] hover:bg-[#bfe7da] text-[#1c5946] text-xs font-extrabold px-3 py-1.5 rounded-xl inline-flex items-center gap-1"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Aprobar</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onPaymentDecision(pay, false)}
                          className="bg-white border border-[#eaeaea] text-[#666666] text-xs font-extrabold px-2.5 py-1.5 rounded-xl"
                        >
                          Rechazar
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onGoToTab("payments")}
                        className="bg-[#141414] text-white text-xs font-extrabold px-3 py-1.5 rounded-xl"
                      >
                        Revisar
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
      <div className="bg-white border border-[#eaeaea] rounded-3xl p-4 sm:p-5 space-y-3.5">
        <div className="flex items-center justify-between">
          <h2 className="text-sm sm:text-base font-extrabold text-[#141414] flex items-center gap-2">
            <Package className="w-4 h-4 text-[#7a2648]" />
            <span>Group Orders ♡</span>
          </h2>
          <button
            type="button"
            onClick={() => onGoToTab("gos")}
            className="text-xs font-extrabold text-[#7a2648] hover:underline"
          >
            Ver todos →
          </button>
        </div>

        <div className="grid grid-cols-3 gap-2">
          {[
            { id: "Activo" as const, label: `Activos (${activeGos.length})` },
            { id: "Por cerrar" as const, label: `Por cerrar (${closingSoonGos.length})` },
            { id: "En compra" as const, label: `En compra (${buyingGos.length})` },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setGoStatusTab(tab.id)}
              className={`py-2 px-2 rounded-full text-[11px] font-extrabold text-center transition ${
                goStatusTab === tab.id
                  ? "bg-[#7a2648] text-white"
                  : "bg-[#fafafa] border border-[#eaeaea] text-[#555555]"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {displayedGos.length === 0 ? (
          <p className="text-xs text-[#888888] py-2 text-center">
            No hay Group Orders en estado &ldquo;{goStatusTab}&rdquo;.
          </p>
        ) : (
          <div className="space-y-2.5">
            {displayedGos.slice(0, 4).map((go) => {
              const goClaimsCount = claims.filter(
                (c) => (c as any).goId === go.id || c.itemTitle === go.title
              ).length;
              const imgSrc = (go as any).image || (go as any).imageUrl;
              return (
                <div
                  key={go.id}
                  onClick={() => onGoToTab("gos")}
                  className="bg-[#fafafa] hover:bg-[#f9d8e6]/25 border border-[#eaeaea] rounded-2xl p-3 flex items-center justify-between gap-3 cursor-pointer transition"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {imgSrc ? (
                      <img
                        src={imgSrc}
                        alt={go.title || "GO"}
                        className="w-12 h-12 rounded-xl object-cover border border-[#eaeaea] flex-shrink-0"
                      />
                    ) : (
                      <div className="w-12 h-12 rounded-xl bg-[#f9d8e6]/60 flex items-center justify-center text-xs font-extrabold text-[#7a2648] flex-shrink-0">
                        GO
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="text-xs sm:text-sm font-extrabold text-[#141414] truncate">
                        {go.title || "Group Order"}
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
    </div>
  );
}
