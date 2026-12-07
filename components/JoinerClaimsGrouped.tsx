"use client";

import React from "react";
import Link from "next/link";
import type { ClaimRecord } from "@/lib/types";
import { ShoppingBag, Repeat, ExternalLink, Package } from "lucide-react";

interface Props {
  claims: ClaimRecord[];
  onOpenTransfer: (claimId: string) => void;
  onOpenPayment: () => void;
}

export default function JoinerClaimsGrouped({
  claims,
  onOpenTransfer,
  onOpenPayment,
}: Props) {
  // Agrupar por GO o Tienda (igual a image_tXDl1C.png)
  const groupsMap = new Map<string, { title: string; goId?: string; items: ClaimRecord[] }>();

  claims.forEach((c) => {
    const rawGroupTitle =
      c.source === "go"
        ? c.itemTitle.includes("—")
          ? `GO: ${c.itemTitle.split("—")[0].trim()}`
          : "GO: GROUP ORDERS"
        : "TIENDA (EN STOCK ECUADOR)";

    const key = c.goId || rawGroupTitle;
    if (!groupsMap.has(key)) {
      groupsMap.set(key, {
        title: rawGroupTitle,
        goId: c.goId,
        items: [],
      });
    }
    groupsMap.get(key)!.items.push(c);
  });

  const groupedSections = Array.from(groupsMap.values());
  const totalAmount = claims.reduce((acc, c) => acc + c.totalPrice, 0);
  const totalPending = claims.reduce(
    (acc, c) => acc + Math.max(0, c.totalPrice - c.amountPaid),
    0
  );

  if (claims.length === 0) {
    return (
      <div className="border border-[#eaeaea] bg-[#fafafa] p-12 text-center space-y-3">
        <p className="text-sm font-bold text-[#555555]">
          Aún no tienes ítems reclamados en tu cuenta.
        </p>
        <div className="flex justify-center gap-3">
          <Link
            href="/gos"
            className="bg-[#141414] text-white text-xs font-bold uppercase px-5 py-2.5"
          >
            Explorar Group Orders
          </Link>
          <Link
            href="/tienda"
            className="bg-[#f9d8e6] text-[#7a2648] text-xs font-bold uppercase px-5 py-2.5"
          >
            Ir a Tienda
          </Link>
        </div>
      </div>
    );
  }
  return (
    <div className="space-y-5">
      {groupedSections.map((group, idx) => {
        const groupPending = group.items.reduce(
          (acc, it) => acc + Math.max(0, it.totalPrice - it.amountPaid),
          0
        );

        return (
          <div key={idx} className="border border-[#eaeaea] bg-white">
            {/* Cabecera de la caja del GO / Tienda */}
            <div className="bg-[#fafafa] border-b border-[#eaeaea] px-4 py-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Package className="w-4 h-4 text-[#e89bb9]" />
                <span className="text-xs font-extrabold uppercase tracking-wider text-[#141414]">
                  {group.title} ({group.items.length}{" "}
                  {group.items.length === 1 ? "item" : "items"})
                </span>
              </div>

              <div className="flex items-center gap-2">
                <span
                  className={`text-[10px] font-extrabold uppercase px-2.5 py-0.5 rounded-full ${
                    groupPending <= 0 ? "badge-mint" : "badge-pink"
                  }`}
                >
                  {groupPending <= 0 ? "Pagado" : `Pendiente $${groupPending.toFixed(2)}`}
                </span>

                {group.goId && (
                  <Link
                    href={`/gos/${group.goId}`}
                    className="text-[11px] font-bold text-[#1e4e79] hover:underline flex items-center gap-1"
                  >
                    <span>Sala del GO</span>
                    <ExternalLink className="w-3 h-3" />
                  </Link>
                )}
              </div>
            </div>

            {/* Filas de artículos dentro de este GO */}
            <div className="divide-y divide-[#f2f2f2]">
              {group.items.map((c) => {
                const pending = Math.max(0, c.totalPrice - c.amountPaid);
                const percent =
                  c.totalPrice > 0
                    ? Math.min(100, Math.round((c.amountPaid / c.totalPrice) * 100))
                    : 100;

                return (
                  <div
                    key={c.id}
                    className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="flex items-center gap-3.5 min-w-0 flex-1">
                      <div className="w-12 h-14 bg-[#fafafa] border border-[#eaeaea] flex items-center justify-center p-1 flex-shrink-0">
                        <img
                          src={c.itemImage}
                          alt={c.itemTitle}
                          className="w-full h-full object-contain"
                        />
                      </div>

                      <div className="min-w-0 flex-1 space-y-1">
                        <p className="text-xs sm:text-sm font-extrabold text-[#141414] truncate">
                          {c.itemTitle}
                        </p>

                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`${
                              c.source === "go" ? "badge-pink" : "badge-mint"
                            } text-[9px] font-bold uppercase px-2 py-0.5`}
                          >
                            {c.source === "go" ? "GO" : "SHOP"}
                          </span>
                          <span className="badge-sky text-[9px] font-bold uppercase px-2 py-0.5">
                            {c.status}
                          </span>
                        </div>

                        {/* Barra de progreso de pago */}
                        <div className="max-w-xs pt-1">
                          <div className="w-full h-1.5 bg-[#f0f0f0] overflow-hidden">
                            <div
                              className="h-full bg-[#68b89e]"
                              style={{ width: `${percent}%` }}
                            />
                          </div>
                          <p className="text-[10px] text-[#777777] mt-0.5">
                            Abonado ${c.amountPaid.toFixed(2)} de ${c.totalPrice.toFixed(2)}
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 flex-shrink-0">
                      <div className="text-right">
                        <p className="text-sm font-extrabold text-[#141414]">
                          ${c.totalPrice.toFixed(2)} USD
                        </p>
                        <p className="text-[10px] text-[#888888]">x1</p>
                      </div>

                      <div className="flex items-center gap-2">
                        {pending > 0 && (
                          <button
                            type="button"
                            onClick={onOpenPayment}
                            className="bg-[#f9d8e6] hover:bg-[#f2c2d6] text-[#7a2648] text-[10px] font-extrabold uppercase px-2.5 py-1"
                          >
                            Pagar
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onOpenTransfer(c.id)}
                          className="border border-[#dcdcdc] hover:border-[#141414] text-[10px] font-bold px-2.5 py-1 flex items-center gap-1"
                        >
                          <Repeat className="w-3 h-3" />
                          <span>Ceder</span>
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}

      {/* BARRA RESUMEN INFERIOR (Igual a image_tXDl1C.png) */}
      <div className="border border-[#eaeaea] bg-[#fafafa] p-4 flex flex-wrap items-center justify-between gap-4 text-xs">
        <div className="flex items-center gap-2 font-extrabold text-[#141414]">
          <ShoppingBag className="w-4 h-4 text-[#e89bb9]" />
          <span>Total de items: {claims.length}</span>
        </div>

        <div className="font-extrabold text-[#141414]">
          Total: ${totalAmount.toFixed(2)} USD
        </div>

        <div className="bg-[#f9d8e6] text-[#7a2648] font-extrabold px-3.5 py-1.5 rounded-full">
          Saldo pendiente: ${totalPending.toFixed(2)} USD
        </div>
      </div>
    </div>
  );
}
