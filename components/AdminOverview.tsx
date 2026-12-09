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
  Store,
  Package,
  Users,
  Truck,
  CreditCard,
  Plus,
  BarChart3,
  ChevronRight,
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
  const [goStatusTab, setGoStatusTab] = useState<"Todos" | "Activo" | "Por cerrar" | "Comprado">("Todos");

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

  const activeGos = gos.filter((g) => (g.status || "Activo") === "Activo");
  const closingSoonGos = gos.filter((g) => g.status === "Por cerrar");
  const boughtGos = gos.filter(
    (g) => g.status === "Comprado" || g.status === "En compra" || g.status === "Comprado en Corea"
  );

  const inStockItems = shopItems.filter((i) => Number(i.stock ?? 0) > 0);
  const pendingShipments = shipments.filter((s) => s.status !== "Enviado");
  const pendingPayments = payments.filter((p) => p.status === "Pendiente");

  const filteredGos =
    goStatusTab === "Todos"
      ? gos
      : goStatusTab === "Activo"
      ? activeGos
      : goStatusTab === "Por cerrar"
      ? closingSoonGos
      : boughtGos;

  const gosByGroup = filteredGos.reduce<Record<string, GroupOrder[]>>((acc, go) => {
    const grp = ((go as any).group || (go as any).artist || "Otros").toUpperCase();
    if (!acc[grp]) acc[grp] = [];
    acc[grp].push(go);
    return acc;
  }, {});

  const shopByGroup = shopItems.reduce<Record<string, ShopItem[]>>((acc, item) => {
    const grp = ((item as any).group || (item as any).artist || "Otros").toUpperCase();
    if (!acc[grp]) acc[grp] = [];
    acc[grp].push(item);
    return acc;
  }, {});
  return (
    <div className="space-y-5 text-[#141414]">
           <button
        type="button"
        onClick={() => onGoToTab("shop")}
        className="w-full text-left bg-gradient-to-r from-[#d7f3ea]/65 via-white to-[#f9d8e6]/45 border border-[#d6ece4] rounded-3xl p-4 sm:p-5 flex items-center justify-between gap-3 transition hover:border-[#68b89e]"
      >
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="w-12 h-12 rounded-2xl bg-white/90 border border-[#d6ece4] flex items-center justify-center text-[#1c5946] flex-shrink-0">
            <Store className="w-6 h-6 stroke-[1.75]" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-bold text-[#1c5946]">
              Total generado en Shop / Tienda (Sin GOs) ♡
            </p>
            <p className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#141414] mt-0.5">
              ${shopTotalSold.toFixed(2)} USD
            </p>
            <p className="text-[11px] font-semibold text-[#666666] mt-0.5">
              Ya cobrado: <strong>${shopPaidTotal.toFixed(2)}</strong> · Por cobrar:{" "}
              <strong className="text-[#7a2648]">${shopPendingDebt.toFixed(2)}</strong>
            </p>
          </div>
        </div>
        <div className="w-8 h-8 rounded-full bg-white/90 border border-[#d6ece4] flex items-center justify-center text-[#1c5946] flex-shrink-0">
          <ChevronRight className="w-4 h-4" />
        </div>
      </button>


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
            <span>Pagos por verificar ({pendingPayments.length}) ♡</span>
          </h2>
          <button
            type="button"
            onClick={() => onGoToTab("payments")}
            className="text-xs font-extrabold text-[#7a2648] hover:underline"
          >
            Abrir verificador →
          </button>
        </div>

        {pendingPayments.length === 0 ? (
          <p className="text-xs text-[#888888] py-1">
            No tienes comprobantes pendientes por revisar ♡
          </p>
        ) : (
          <div className="space-y-2.5">
            {pendingPayments.map((pay) => {
              const joiner = users.find((u) => u.uid === pay.uid);
              const receiptLink = (pay as any).receiptUrl || (pay as any).proofUrl;
              return (
                <div
                  key={pay.id}
                  className="bg-[#fafafa] border border-[#eaeaea] rounded-2xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="bg-[#f9d8e6] text-[#7a2648] text-[10px] font-extrabold px-2 py-0.5 rounded-full">
                        #{pay.receiptNumber || pay.id.slice(0, 6)}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          onOpenJoiner ? onOpenJoiner(pay.uid) : onGoToTab("joiners")
                        }
                        className="text-xs sm:text-sm font-extrabold text-[#141414] hover:text-[#7a2648] underline-offset-2 hover:underline text-left"
                      >
                        {joiner?.name || (pay as any).userName || "Joiner"}{" "}
                        {joiner?.joinerCode ? `(${joiner.joinerCode})` : ""}
                      </button>
                      <span className="bg-[#d7f3ea] text-[#1c5946] text-xs font-extrabold px-2.5 py-0.5 rounded-full">
                        ${Number(pay.amount || 0).toFixed(2)} USD
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#666666]">
                      <span>{(pay as any).method || "Transferencia"}</span>
                      {receiptLink && (
                        <a
                          href={receiptLink}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 font-extrabold text-[#7a2648] hover:underline"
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
                          className="bg-[#d7f3ea] hover:bg-[#bfe7da] text-[#1c5946] text-xs font-extrabold px-3.5 py-2 rounded-xl inline-flex items-center gap-1"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Aprobar</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onPaymentDecision(pay, false)}
                          className="bg-white border border-[#eaeaea] text-[#666666] text-xs font-extrabold px-3 py-2 rounded-xl"
                        >
                          Rechazar
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onGoToTab("payments")}
                        className="bg-[#141414] text-white text-xs font-extrabold px-3.5 py-2 rounded-xl"
                      >
                        Verificar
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
          <h2 className="text-sm sm:text-base font-extrabold text-[#141414]">
            Mis Group Orders ♡
          </h2>
          <button
            type="button"
            onClick={() => onGoToTab("gos")}
            className="bg-[#f9d8e6] text-[#7a2648] text-xs font-extrabold px-3 py-1.5 rounded-full"
          >
            + Gestionar GOs
          </button>
        </div>

        <div className="flex gap-2 overflow-x-auto pb-1">
          {(["Todos", "Activo", "Por cerrar", "Comprado"] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setGoStatusTab(st)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-extrabold flex-shrink-0 border transition ${
                goStatusTab === st
                  ? "bg-[#f9d8e6] border-[#f3d1df] text-[#7a2648]"
                  : "bg-white border-[#eaeaea] text-[#555555]"
              }`}
            >
              {st === "Activo" ? "Activos" : st}
            </button>
          ))}
        </div>

        {Object.entries(gosByGroup).map(([groupName, groupGos]) => (
          <div key={groupName} className="border border-[#eaeaea] rounded-2xl p-3 space-y-2.5">
            <div className="flex items-center justify-between border-b border-[#f3f3f3] pb-2">
              <span className="text-xs font-extrabold uppercase tracking-wider text-[#141414]">
                {groupName}
              </span>
              <span className="bg-[#f9d8e6]/80 text-[#7a2648] text-[10px] font-extrabold px-2.5 py-0.5 rounded-full">
                {groupGos.length} GOs
              </span>
            </div>

            <div className="divide-y divide-[#f5f5f5]">
              {groupGos.slice(0, 4).map((go) => {
                const goClaimsCount = claims.filter(
                  (c) => (c as any).goId === go.id || c.itemTitle === go.title
                ).length;
                const imgSrc = (go as any).image || (go as any).imageUrl;
                return (
                  <div
                    key={go.id}
                    onClick={() => onGoToTab("gos")}
                    className="py-2.5 flex items-center justify-between gap-2.5 cursor-pointer hover:bg-[#fafafa] px-1 rounded-xl"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      {imgSrc ? (
                        <img
                          src={imgSrc}
                          alt={go.title || "GO"}
                          className="w-11 h-11 rounded-xl object-cover border border-[#eaeaea] flex-shrink-0"
                        />
                      ) : (
                        <div className="w-11 h-11 rounded-xl bg-[#f9d8e6]/50 flex items-center justify-center text-[10px] font-extrabold text-[#7a2648] flex-shrink-0">
                          GO
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="text-xs font-extrabold text-[#141414] truncate">
                          {go.title || "Group Order"}
                        </p>
                        <p className="text-[11px] text-[#777777] truncate">
                          {groupName.toLowerCase()}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 flex-shrink-0">
                      <span className="text-[11px] font-bold text-[#666666] inline-flex items-center gap-1">
                        <Users className="w-3 h-3" />
                        {goClaimsCount}
                      </span>
                      <span className="bg-[#d7f3ea] text-[#1c5946] text-[10px] font-extrabold px-2.5 py-0.5 rounded-full">
                        {go.status || "Activo"}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      <div className="bg-white border border-[#eaeaea] rounded-3xl p-4 sm:p-5 space-y-3.5">
        <div className="flex items-center justify-between">
          <h2 className="text-sm sm:text-base font-extrabold text-[#141414]">
            Productos de Shop por grupo ♡
          </h2>
          <button
            type="button"
            onClick={() => onGoToTab("shop")}
            className="bg-[#d7f3ea] text-[#1c5946] text-xs font-extrabold px-3 py-1.5 rounded-full"
          >
            Ver Shop ({shopItems.length}) →
          </button>
        </div>

        {Object.entries(shopByGroup).map(([groupName, groupItems]) => (
          <div key={groupName} className="border border-[#eaeaea] rounded-2xl p-3 space-y-2">
            <div className="flex items-center justify-between border-b border-[#f3f3f3] pb-2">
              <span className="text-xs font-extrabold uppercase tracking-wider text-[#141414]">
                {groupName}
              </span>
              <span className="bg-[#d7f3ea] text-[#1c5946] text-[10px] font-extrabold px-2.5 py-0.5 rounded-full">
                {groupItems.length} productos
              </span>
            </div>

            <div className="divide-y divide-[#f5f5f5]">
              {groupItems.slice(0, 4).map((item) => {
                const imgSrc = (item as any).image || (item as any).imageUrl;
                return (
                  <div
                    key={item.id}
                    onClick={() => onGoToTab("shop")}
                    className="py-2 flex items-center justify-between gap-2.5 cursor-pointer hover:bg-[#fafafa] px-1 rounded-xl"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      {imgSrc && (
                        <img
                          src={imgSrc}
                          alt={item.title || "Shop"}
                          className="w-10 h-10 rounded-xl object-cover border border-[#eaeaea] flex-shrink-0"
                        />
                      )}
                      <div className="min-w-0">
                        <p className="text-xs font-extrabold text-[#141414] truncate">
                          {item.title || "Producto"}
                        </p>
                        <p className="text-[11px] text-[#777777]">
                          ${Number(item.price || 0).toFixed(2)} USD · Stock: {item.stock ?? 0}
                        </p>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-[#888888] flex-shrink-0" />
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
