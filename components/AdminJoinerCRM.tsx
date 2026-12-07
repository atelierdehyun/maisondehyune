"use client";

import React, { useState } from "react";
import type {
  JoinerProfile,
  ClaimRecord,
  PaymentRecord,
  ShipmentRequest,
} from "@/lib/types";
import { buildWhatsAppUrl } from "@/lib/types";
import {
  Search,
  ChevronRight,
  ArrowLeft,
  MessageCircle,
  Trophy,
  LayoutGrid,
  Users,
  Wallet,
  ShoppingBag,
  Truck,
  Plus,
} from "lucide-react";

interface Props {
  users: JoinerProfile[];
  claims: ClaimRecord[];
  payments: PaymentRecord[];
  shipments: ShipmentRequest[];
  selectedUserId: string | null;
  onSelectUser: (uid: string | null) => void;
  onAddLateFee: (uid: string, amount: number) => Promise<void>;
}

export default function AdminJoinerCRM({
  users,
  claims,
  payments,
  shipments,
  selectedUserId,
  onSelectUser,
  onAddLateFee,
}: Props) {
  const [searchQuery, setSearchQuery] = useState("");
  const [filterDebt, setFilterDebt] = useState<"all" | "debt" | "clear">("all");
  const [profileTab, setProfileTab] = useState<
    "resumen" | "gos" | "finanzas" | "pedidos" | "envios"
  >("resumen");
  const [feeInput, setFeeInput] = useState("");

  // Enriquecer cada joiner con sus totales reales
  const enrichedUsers = users.map((u) => {
    const userClaims = claims.filter(
      (c) =>
        c.userId === u.uid ||
        (u.email && c.joinerCode?.toLowerCase() === u.email.toLowerCase())
    );
    const goClaims = userClaims.filter((c) => c.source === "go");
    const shopClaims = userClaims.filter((c) => c.source === "shop");

    const pendingGo = goClaims.reduce(
      (acc, c) => acc + Math.max(0, c.totalPrice - c.amountPaid),
      0
    );
    const pendingShop = shopClaims.reduce(
      (acc, c) => acc + Math.max(0, c.totalPrice - c.amountPaid),
      0
    );
    const totalPaid = userClaims.reduce((acc, c) => acc + c.amountPaid, 0);
    const totalDebt = pendingGo + pendingShop + (u.lateFees || 0);

    return {
      ...u,
      userClaims,
      goClaims,
      shopClaims,
      pendingGo,
      pendingShop,
      totalPaid,
      totalDebt,
    };
  });

  const withDebtCount = enrichedUsers.filter((u) => u.totalDebt > 0).length;
  const clearCount = enrichedUsers.filter((u) => u.totalDebt <= 0).length;

  const filteredDirectory = enrichedUsers
    .filter((u) => {
      if (filterDebt === "debt" && u.totalDebt <= 0) return false;
      if (filterDebt === "clear" && u.totalDebt > 0) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          (u.name || "").toLowerCase().includes(q) ||
          (u.email || "").toLowerCase().includes(q) ||
          (u.joinerCode || "").toLowerCase().includes(q)
        );
      }
      return true;
    })
    .sort((a, b) => b.totalPaid - a.totalPaid);

  const activeUser = selectedUserId
    ? enrichedUsers.find((u) => u.uid === selectedUserId) || null
    : null;

  // VISTA 1: DIRECTORIO DE JOINERS & CLIENTES (Igual a image_Y0LmnX.png)
  if (!activeUser) {
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-xl font-extrabold">Joiners &amp; clientes</h2>
            <p className="text-xs text-[#666666]">
              Haz clic en cualquier joiner para abrir su expediente financiero, GOs y pedidos.
            </p>
          </div>
          <span className="badge-mint text-[11px] font-bold px-3 py-1 rounded-full flex items-center gap-1">
            <Trophy className="w-3.5 h-3.5" />
            <span>Ordenado por Ranking VIP</span>
          </span>
        </div>

        {/* Buscador */}
        <div className="relative">
          <Search className="w-4 h-4 text-[#888888] absolute left-4 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Buscar por nombre, código HYU o correo..."
            className="w-full bg-[#fafafa] border border-[#dcdcdc] rounded-full pl-11 pr-4 py-2.5 text-xs focus:outline-none focus:border-[#e89bb9]"
          />
        </div>

        {/* 3 Tarjetas resumen pastel (Registrados | Con deuda | Al día) */}
        <div className="grid grid-cols-3 gap-3.5">
          <button
            type="button"
            onClick={() => setFilterDebt("all")}
            className={`p-4 text-left border transition-all ${
              filterDebt === "all"
                ? "bg-[#f9d8e6]/45 border-[#e89bb9]"
                : "bg-[#f9d8e6]/20 border-[#eaeaea]"
            }`}
          >
            <p className="text-2xl font-black text-[#7a2648]">{enrichedUsers.length}</p>
            <p className="text-xs font-bold text-[#555555] mt-0.5">Registrados</p>
          </button>

          <button
            type="button"
            onClick={() => setFilterDebt("debt")}
            className={`p-4 text-left border transition-all ${
              filterDebt === "debt"
                ? "bg-[#fff3d6] border-[#e6b84c]"
                : "bg-[#fff8e6]/60 border-[#eaeaea]"
            }`}
          >
            <p className="text-2xl font-black text-[#8a5a00]">{withDebtCount}</p>
            <p className="text-xs font-bold text-[#555555] mt-0.5">Con deuda</p>
          </button>

          <button
            type="button"
            onClick={() => setFilterDebt("clear")}
            className={`p-4 text-left border transition-all ${
              filterDebt === "clear"
                ? "bg-[#d7f3ea]/70 border-[#68b89e]"
                : "bg-[#d7f3ea]/30 border-[#eaeaea]"
            }`}
          >
            <p className="text-2xl font-black text-[#1c5946]">{clearCount}</p>
            <p className="text-xs font-bold text-[#555555] mt-0.5">Al día</p>
          </button>
        </div>

        {/* Lista de clientes */}
        <div className="border border-[#eaeaea] divide-y divide-[#f0f0f0] bg-white">
          {filteredDirectory.map((u, idx) => {
            const initial = (u.name || u.email || "J").charAt(0).toUpperCase();
            return (
              <button
                key={u.uid}
                type="button"
                onClick={() => {
                  setProfileTab("resumen");
                  onSelectUser(u.uid);
                }}
                className="w-full p-4 flex items-center justify-between gap-4 hover:bg-[#fafafa] transition-colors text-left"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="w-11 h-11 rounded-full bg-[#f9d8e6] text-[#7a2648] font-extrabold text-sm flex items-center justify-center flex-shrink-0">
                    {initial}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="text-sm font-extrabold text-[#141414] truncate">
                        {u.name || u.email}
                      </p>
                      {idx < 3 && u.totalPaid > 0 && (
                        <span className="badge-pink text-[9px] font-extrabold px-2 py-0.5 rounded-full">
                          TOP #{idx + 1} VIP
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-[#777777]">
                      {u.joinerCode} · {u.email}
                    </p>
                    <p
                      className={`text-[11px] font-bold mt-0.5 ${
                        u.totalDebt > 0 ? "text-[#b06d00]" : "text-[#1c5946]"
                      }`}
                    >
                      {u.totalDebt > 0
                        ? `Tiene pagos pendientes ($${u.totalDebt.toFixed(2)})`
                        : "Sin pagos pendientes"}
                    </p>
                  </div>
                </div>

                <ChevronRight className="w-4 h-4 text-[#999999] flex-shrink-0" />
              </button>
            );
          })}
        </div>
      </div>
    );
  }
  const userPayments = payments.filter((p) => p.userId === activeUser.uid);
  const userShipments = shipments.filter((s: any) => s.userId === activeUser.uid);

  const goGroupsMap = new Map<string, { title: string; items: ClaimRecord[] }>();
  activeUser.goClaims.forEach((c) => {
    const title = c.itemTitle.includes("—")
      ? c.itemTitle.split("—")[0].trim()
      : "Group Order";
    const key = c.goId || title;
    if (!goGroupsMap.has(key)) goGroupsMap.set(key, { title, items: [] });
    goGroupsMap.get(key)!.items.push(c);
  });
  const groupedGos = Array.from(goGroupsMap.values());

  return (
    <div className="space-y-6">
      <button
        type="button"
        onClick={() => onSelectUser(null)}
        className="text-xs font-bold text-[#555555] hover:text-[#141414] flex items-center gap-1.5"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>Volver al directorio de Joiners</span>
      </button>

      <div className="border border-[#eaeaea] bg-white p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 rounded-full bg-[#f9d8e6] text-[#7a2648] font-black text-xl flex items-center justify-center">
            {(activeUser.name || "J").charAt(0).toUpperCase()}
          </div>
          <div>
            <h2 className="text-xl font-extrabold">{activeUser.name} ♡</h2>
            <div className="flex flex-wrap items-center gap-2 mt-1">
              <span className="text-xs font-bold text-[#666666]">
                ID: {activeUser.joinerCode}
              </span>
              <span className="badge-mint text-[10px] font-bold px-2.5 py-0.5 rounded-full">
                Cuenta activa
              </span>
            </div>
          </div>
        </div>

        {activeUser.whatsapp && (
          <a
            href={buildWhatsAppUrl(
              activeUser.whatsapp,
              `Hola ${activeUser.name} (${activeUser.joinerCode}) ♡ Te escribo de hyuneatelier:`
            )}
            target="_blank"
            rel="noopener noreferrer"
            className="bg-[#d7f3ea] hover:bg-[#bfead9] text-[#1c5946] px-4 py-2.5 text-xs font-extrabold flex items-center gap-1.5"
          >
            <MessageCircle className="w-4 h-4" />
            <span>Escribir por WhatsApp</span>
          </a>
        )}
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="border border-[#eaeaea] bg-[#f9d8e6]/30 p-4">
          <p className="text-[11px] font-bold text-[#7a2648]">Deuda total</p>
          <p className="text-2xl font-black text-[#7a2648] mt-1">
            ${activeUser.totalDebt.toFixed(2)}
          </p>
        </div>

        <div className="border border-[#eaeaea] bg-[#d7f3ea]/35 p-4">
          <p className="text-[11px] font-bold text-[#1c5946]">Total pagado</p>
          <p className="text-2xl font-black text-[#1c5946] mt-1">
            ${activeUser.totalPaid.toFixed(2)}
          </p>
        </div>

        <div className="border border-[#eaeaea] bg-[#fafafa] p-4">
          <p className="text-[11px] font-bold text-[#555555]">GOs inscritos</p>
          <p className="text-2xl font-black text-[#141414] mt-1">
            {String(groupedGos.length).padStart(2, "0")}
          </p>
        </div>

        <div className="border border-[#eaeaea] bg-[#fafafa] p-4">
          <p className="text-[11px] font-bold text-[#555555]">Pedidos</p>
          <p className="text-2xl font-black text-[#141414] mt-1">
            {String(activeUser.userClaims.length).padStart(2, "0")}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 bg-[#fafafa] border border-[#eaeaea] p-2">
        {[
          { id: "resumen", label: "Resumen", icon: LayoutGrid },
          { id: "gos", label: `Mis GOs (${groupedGos.length})`, icon: Users },
          { id: "finanzas", label: "Finanzas", icon: Wallet },
          { id: "pedidos", label: `Pedidos (${activeUser.shopClaims.length})`, icon: ShoppingBag },
          { id: "envios", label: `Envíos (${userShipments.length})`, icon: Truck },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = profileTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setProfileTab(tab.id as any)}
              className={`py-2.5 px-3 text-xs font-bold flex flex-col items-center gap-1 transition-colors ${
                active
                  ? "bg-[#f9d8e6] text-[#7a2648]"
                  : "bg-white text-[#555555] hover:text-[#141414]"
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>
      {profileTab === "resumen" && (
        <div className="border border-[#eaeaea] bg-white p-6 space-y-4 text-xs">
          <h3 className="text-sm font-extrabold">Información del cliente</h3>
          <ul className="space-y-2 text-[#333333]">
            <li>• <strong>Nombre:</strong> {activeUser.name}</li>
            <li>• <strong>Código único:</strong> {activeUser.joinerCode}</li>
            <li>• <strong>Correo:</strong> {activeUser.email || "No registrado"}</li>
            <li>• <strong>WhatsApp:</strong> {activeUser.whatsapp || "No registrado"}</li>
            <li>• <strong>País:</strong> Ecuador</li>
          </ul>

          <div className="border-t border-[#eaeaea] pt-4 flex flex-wrap items-center gap-2">
            <span className="font-bold text-[#7a2648]">
              Recargos por pago tardío acumulados: ${(activeUser.lateFees || 0).toFixed(2)}
            </span>
            <input
              type="number"
              step="0.5"
              placeholder="Ej: 2.00"
              value={feeInput}
              onChange={(e) => setFeeInput(e.target.value)}
              className="border border-[#dcdcdc] px-2.5 py-1 w-24"
            />
            <button
              type="button"
              onClick={async () => {
                if (!feeInput) return;
                await onAddLateFee(activeUser.uid, Number(feeInput));
                setFeeInput("");
              }}
              className="bg-[#141414] text-white px-3 py-1 font-bold flex items-center gap-1"
            >
              <Plus className="w-3 h-3" />
              <span>Sumar recargo</span>
            </button>
          </div>
        </div>
      )}

      {profileTab === "gos" && (
        <div className="space-y-4">
          {groupedGos.length === 0 ? (
            <div className="border border-[#eaeaea] bg-white p-10 text-center text-xs text-[#888888]">
              Esta joiner aún no participa en Group Orders.
            </div>
          ) : (
            groupedGos.map((g, i) => {
              const gTotal = g.items.reduce((a, b) => a + b.totalPrice, 0);
              const gPaid = g.items.reduce((a, b) => a + b.amountPaid, 0);
              const gPending = Math.max(0, gTotal - gPaid);

              return (
                <div key={i} className="border border-[#eaeaea] bg-white p-5 space-y-4 text-xs">
                  <div className="flex items-center justify-between border-b border-[#f0f0f0] pb-3">
                    <h4 className="text-sm font-extrabold">{g.title}</h4>
                    <span
                      className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full ${
                        gPending <= 0 ? "badge-mint" : "badge-pink"
                      }`}
                    >
                      {gPending <= 0 ? "Pagado" : "Pago parcial / pendiente"}
                    </span>
                  </div>

                  <div className="space-y-2.5">
                    {g.items.map((it) => (
                      <div key={it.id} className="flex items-center gap-3">
                        <img
                          src={it.itemImage}
                          alt={it.itemTitle}
                          className="w-11 h-12 object-contain border border-[#eaeaea] bg-[#fafafa]"
                        />
                        <div className="flex-1 min-w-0">
                          <p className="font-bold truncate">{it.itemTitle}</p>
                          <p className="text-[11px] text-[#777777]">
                            Estado: {it.status} · ${it.totalPrice.toFixed(2)}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="border-t border-[#f0f0f0] pt-3 space-y-1">
                    <div className="flex justify-between">
                      <span className="text-[#666666]">Total del GO</span>
                      <span className="font-bold">${gTotal.toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#666666]">Pagado</span>
                      <span className="font-bold text-[#1c5946]">${gPaid.toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between font-extrabold text-sm pt-1">
                      <span>Pendiente</span>
                      <span className="text-[#7a2648]">${gPending.toFixed(2)}</span>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {profileTab === "finanzas" && (
        <div className="border border-[#eaeaea] bg-white p-6 space-y-4 text-xs">
          <h3 className="text-sm font-extrabold">Desglose de Deuda Global</h3>
          <div className="divide-y divide-[#f0f0f0] border border-[#eaeaea] px-4">
            <div className="py-3 flex justify-between">
              <span>Saldo pendiente en Group Orders</span>
              <span className="font-bold">${activeUser.pendingGo.toFixed(2)}</span>
            </div>
            <div className="py-3 flex justify-between">
              <span>Saldo pendiente en Tienda (Shop)</span>
              <span className="font-bold">${activeUser.pendingShop.toFixed(2)}</span>
            </div>
            <div className="py-3 flex justify-between">
              <span>Recargos acumulados por atraso</span>
              <span className="font-bold">${(activeUser.lateFees || 0).toFixed(2)}</span>
            </div>
            <div className="py-3 flex justify-between text-sm font-black text-[#7a2648]">
              <span>Deuda total consolidada</span>
              <span>${activeUser.totalDebt.toFixed(2)}</span>
            </div>
          </div>

          <h4 className="text-sm font-extrabold pt-2">
            Historial de Comprobantes ({userPayments.length})
          </h4>
          {userPayments.length === 0 ? (
            <p className="text-[#888888]">Sin comprobantes registrados todavía.</p>
          ) : (
            <div className="space-y-2">
              {userPayments.map((p) => (
                <div
                  key={p.id}
                  className="border border-[#eaeaea] p-3 flex items-center justify-between"
                >
                  <div>
                    <p className="font-bold">Comprobante #{p.receiptNumber}</p>
                    <p className="text-[11px] text-[#777777]">
                      {new Date(p.createdAt).toLocaleDateString("es-EC")} · Estado: {p.status}
                    </p>
                  </div>
                  <span className="font-extrabold text-[#1c5946]">
                    ${p.amount.toFixed(2)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {profileTab === "pedidos" && (
        <div className="border border-[#eaeaea] bg-white divide-y divide-[#f0f0f0] text-xs">
          {activeUser.shopClaims.length === 0 ? (
            <p className="p-10 text-center text-[#888888]">Sin pedidos de tienda.</p>
          ) : (
            activeUser.shopClaims.map((it) => (
              <div key={it.id} className="p-4 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <img
                    src={it.itemImage}
                    alt={it.itemTitle}
                    className="w-10 h-12 object-contain border border-[#eaeaea]"
                  />
                  <div className="min-w-0">
                    <p className="font-bold truncate">{it.itemTitle}</p>
                    <p className="text-[11px] text-[#777777]">{it.status}</p>
                  </div>
                </div>
                <span className="font-extrabold">${it.totalPrice.toFixed(2)}</span>
              </div>
            ))
          )}
        </div>
      )}

      {profileTab === "envios" && (
        <div className="border border-[#eaeaea] bg-white divide-y divide-[#f0f0f0] text-xs">
          {userShipments.length === 0 ? (
            <p className="p-10 text-center text-[#888888]">Sin solicitudes de envío.</p>
          ) : (
            userShipments.map((s: any) => (
              <div key={s.id} className="p-4 flex items-center justify-between">
                <div>
                  <p className="font-bold">
                    #ENV-{String(s.id).slice(-3).padStart(3, "0")} · {s.zone || "Ecuador"}
                  </p>
                  <p className="text-[11px] text-[#777777]">{s.address}</p>
                </div>
                <span className="badge-sky text-[10px] font-bold px-2.5 py-0.5 rounded-full">
                  {s.status}
                </span>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
