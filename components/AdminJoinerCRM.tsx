"use client";

import React, { useState } from "react";
import { doc, updateDoc } from "firebase/firestore";
import { firebaseDb } from "@/lib/firebaseClient";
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
  Receipt,
  Plus,
  Mail,
  Calendar,
  Package,
  CheckCircle2,
  Clock,
  Edit3,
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

  // Estados internos del expediente (igual a tu captura image_cfOlMf.png)
  const [profileTab, setProfileTab] = useState<
    "resumen" | "gos" | "tienda" | "finanzas" | "pagos" | "envios"
  >("gos");
  const [statusPill, setStatusPill] = useState<"all" | "pending" | "partial" | "paid">("all");
  const [goSearch, setGoSearch] = useState("");
  const [editingNote, setEditingNote] = useState(false);
  const [noteText, setNoteText] = useState("");
  const [feeInput, setFeeInput] = useState("");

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
    const totalCharges = userClaims.reduce((acc, c) => acc + c.totalPrice, 0) + (u.lateFees || 0);
    const totalDebt = pendingGo + pendingShop + (u.lateFees || 0);

    return {
      ...u,
      userClaims,
      goClaims,
      shopClaims,
      pendingGo,
      pendingShop,
      totalPaid,
      totalCharges,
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

  const activeUser: any = selectedUserId
    ? enrichedUsers.find((u) => u.uid === selectedUserId) || null
    : null;
  if (!activeUser) {
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-xl font-extrabold">Joiners &amp; clientes</h2>
            <p className="text-xs text-[#666666]">
              Selecciona una joiner para abrir su expediente completo en 2 columnas.
            </p>
          </div>
          <span className="badge-mint text-[11px] font-bold px-3 py-1 rounded-full flex items-center gap-1">
            <Trophy className="w-3.5 h-3.5" />
            <span>Ordenado por Ranking VIP</span>
          </span>
        </div>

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

        <div className="border border-[#eaeaea] divide-y divide-[#f0f0f0] bg-white">
          {filteredDirectory.map((u, idx) => {
            const initial = (u.name || u.email || "J").charAt(0).toUpperCase();
            return (
              <button
                key={u.uid}
                type="button"
                onClick={() => {
                  setProfileTab("gos");
                  setNoteText(u.adminNotes || "");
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

  // Filtrar items de GO según píldora y buscador
  const filteredGoClaims = activeUser.goClaims.filter((c: ClaimRecord) => {
    const pending = Math.max(0, c.totalPrice - c.amountPaid);
    if (statusPill === "pending" && c.amountPaid > 0) return false;
    if (statusPill === "partial" && (c.amountPaid <= 0 || pending <= 0)) return false;
    if (statusPill === "paid" && pending > 0) return false;
    if (goSearch.trim() && !c.itemTitle.toLowerCase().includes(goSearch.toLowerCase())) {
      return false;
    }
    return true;
  });

  // Agrupar por GO (igual a image_cfOlMf.png)
  const goGroupsMap = new Map<string, { title: string; items: ClaimRecord[] }>();
  filteredGoClaims.forEach((c: ClaimRecord) => {
    const title = c.itemTitle.includes("—")
      ? `GO: ${c.itemTitle.split("—")[0].trim()}`
      : "GO: GROUP ORDERS";
    const key = c.goId || title;
    if (!goGroupsMap.has(key)) goGroupsMap.set(key, { title, items: [] });
    goGroupsMap.get(key)!.items.push(c);
  });
  const groupedGos = Array.from(goGroupsMap.values());

  const handleSaveNote = async () => {
    try {
      await updateDoc(doc(firebaseDb, "users", activeUser.uid), {
        adminNotes: noteText.trim(),
      });
    } catch {}
    setEditingNote(false);
  };
  return (
    <div className="space-y-5">
      <div className="flex items-center gap-2 text-xs text-[#777777]">
        <button
          type="button"
          onClick={() => onSelectUser(null)}
          className="hover:text-[#141414] font-bold flex items-center gap-1"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Joiners</span>
        </button>
        <span>/</span>
        <span className="font-extrabold text-[#141414]">{activeUser.name}</span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 space-y-5">
          <div className="border border-[#eaeaea] bg-white p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="w-16 h-16 rounded-full bg-[#f9d8e6] border-2 border-[#e89bb9] text-[#7a2648] font-black text-2xl flex items-center justify-center flex-shrink-0">
                {(activeUser.name || "J").charAt(0).toUpperCase()}
              </div>
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-xl font-extrabold">{activeUser.name} ♡</h2>
                  <span className="badge-mint text-[10px] font-bold px-2.5 py-0.5 rounded-full">
                    Cuenta activa
                  </span>
                </div>
                <p className="text-xs text-[#666666] font-bold">ID: {activeUser.joinerCode}</p>
                <p className="text-xs text-[#666666] flex items-center gap-1.5">
                  <Mail className="w-3.5 h-3.5 text-[#888888]" />
                  <span>{activeUser.email || "Sin correo"}</span>
                </p>
                <p className="text-xs text-[#666666] flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-[#888888]" />
                  <span>
                    Registrada:{" "}
                    {activeUser.createdAt
                      ? new Date(activeUser.createdAt).toLocaleDateString("es-EC", {
                          day: "2-digit",
                          month: "short",
                          year: "numeric",
                        })
                      : "Reciente"}
                  </span>
                </p>
              </div>
            </div>

            <div className="border border-[#f9d8e6] bg-[#f9d8e6]/25 px-5 py-4 min-w-[200px]">
              <p className="text-[11px] font-bold text-[#7a2648]">
                Deuda total (GOs + Shop)
              </p>
              <p className="text-2xl font-black text-[#141414] mt-1">
                ${activeUser.totalDebt.toFixed(2)} USD
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 overflow-x-auto border-b border-[#eaeaea] pb-2 text-xs">
            {[
              { id: "resumen", label: "Resumen", icon: LayoutGrid },
              { id: "gos", label: `GOs (${activeUser.goClaims.length})`, icon: Users },
              { id: "tienda", label: `Tienda (${activeUser.shopClaims.length})`, icon: ShoppingBag },
              { id: "finanzas", label: "Finanzas", icon: Wallet },
              { id: "pagos", label: `Pagos (${userPayments.length})`, icon: Receipt },
              { id: "envios", label: `Envíos (${userShipments.length})`, icon: Truck },
            ].map((t) => {
              const Icon = t.icon;
              const active = profileTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setProfileTab(t.id as any)}
                  className={`px-3.5 py-2 font-bold whitespace-nowrap flex items-center gap-1.5 border-b-2 transition-colors ${
                    active
                      ? "border-[#e89bb9] bg-[#f9d8e6]/30 text-[#7a2648]"
                      : "border-transparent text-[#666666] hover:text-[#141414]"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{t.label}</span>
                </button>
              );
            })}
          </div>
          {profileTab === "gos" && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 overflow-x-auto">
                  {[
                    { id: "all", label: `Todos (${activeUser.goClaims.length})` },
                    { id: "pending", label: "Pendientes" },
                    { id: "partial", label: "Parciales" },
                    { id: "paid", label: "Pagados" },
                  ].map((pill) => (
                    <button
                      key={pill.id}
                      type="button"
                      onClick={() => setStatusPill(pill.id as any)}
                      className={`px-3 py-1 rounded-full text-[11px] font-bold border ${
                        statusPill === pill.id
                          ? "bg-[#f9d8e6] border-[#e89bb9] text-[#7a2648]"
                          : "bg-white border-[#eaeaea] text-[#555555]"
                      }`}
                    >
                      {pill.label}
                    </button>
                  ))}
                </div>

                <div className="relative w-full sm:w-48">
                  <Search className="w-3.5 h-3.5 text-[#888888] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={goSearch}
                    onChange={(e) => setGoSearch(e.target.value)}
                    placeholder="Buscar GO..."
                    className="w-full bg-[#fafafa] border border-[#dcdcdc] rounded-full pl-8 pr-3 py-1.5 text-xs"
                  />
                </div>
              </div>

              {groupedGos.length === 0 ? (
                <div className="border border-[#eaeaea] bg-white p-10 text-center text-xs text-[#888888]">
                  No hay ítems de GO en este filtro.
                </div>
              ) : (
                groupedGos.map((g, i) => {
                  const gPending = g.items.reduce(
                    (a, b) => a + Math.max(0, b.totalPrice - b.amountPaid),
                    0
                  );
                  return (
                    <div key={i} className="border border-[#eaeaea] bg-white">
                      <div className="bg-[#fafafa] border-b border-[#eaeaea] px-4 py-2.5 flex items-center justify-between">
                        <span className="text-xs font-extrabold uppercase flex items-center gap-1.5">
                          <Package className="w-3.5 h-3.5 text-[#e89bb9]" />
                          <span>
                            {g.title} ({g.items.length} items)
                          </span>
                        </span>
                        <span
                          className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full ${
                            gPending <= 0 ? "badge-mint" : "badge-pink"
                          }`}
                        >
                          {gPending <= 0 ? "Pagado" : "Pendiente"}
                        </span>
                      </div>

                      <div className="divide-y divide-[#f2f2f2]">
                        {g.items.map((it) => {
                          const pending = Math.max(0, it.totalPrice - it.amountPaid);
                          return (
                            <div
                              key={it.id}
                              className="p-3.5 flex items-center justify-between gap-3 text-xs"
                            >
                              <div className="flex items-center gap-3 min-w-0">
                                <img
                                  src={it.itemImage}
                                  alt={it.itemTitle}
                                  className="w-11 h-12 object-contain border border-[#eaeaea] bg-[#fafafa]"
                                />
                                <div className="min-w-0">
                                  <p className="font-extrabold truncate">{it.itemTitle}</p>
                                  <div className="flex items-center gap-1.5 mt-1">
                                    <span className="badge-pink text-[9px] font-bold px-2 py-0.5 rounded-full">
                                      GO
                                    </span>
                                    <span className="text-[10px] text-[#777777]">
                                      Abonado: ${it.amountPaid.toFixed(2)}
                                    </span>
                                  </div>
                                </div>
                              </div>

                              <div className="flex items-center gap-4 flex-shrink-0">
                                <div className="text-right">
                                  <p className="font-extrabold">${it.totalPrice.toFixed(2)} USD</p>
                                  <p className="text-[10px] text-[#888888]">x1</p>
                                </div>
                                <span
                                  className={`text-[10px] font-bold px-2.5 py-1 rounded-full ${
                                    pending <= 0
                                      ? "badge-mint"
                                      : it.amountPaid > 0
                                      ? "badge-sky"
                                      : "bg-[#f9d8e6] text-[#7a2648]"
                                  }`}
                                >
                                  {pending <= 0
                                    ? "Pagado"
                                    : it.amountPaid > 0
                                    ? "Abonado"
                                    : "Sin pagar"}
                                </span>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })
              )}

              <div className="border border-[#eaeaea] bg-[#fafafa] p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
                <span className="font-extrabold">
                  Total de items: {filteredGoClaims.length}
                </span>
                <span className="font-extrabold">
                  Total: $
                  {filteredGoClaims.reduce((a: number, b: ClaimRecord) => a + b.totalPrice, 0).toFixed(2)} USD
                </span>
                <span className="bg-[#f9d8e6] text-[#7a2648] font-extrabold px-3 py-1 rounded-full">
                  Saldo pendiente: $
                  {filteredGoClaims
                    .reduce(
                      (a: number, b: ClaimRecord) => a + Math.max(0, b.totalPrice - b.amountPaid),
                      0
                    )
                    .toFixed(2)}{" "}
                  USD
                </span>
              </div>
            </div>
          )}
          {profileTab === "resumen" && (
            <div className="border border-[#eaeaea] bg-white p-6 space-y-4 text-xs">
              <h3 className="text-sm font-extrabold">Ficha de contacto y recargos</h3>
              <ul className="space-y-2 text-[#333333]">
                <li>• <strong>WhatsApp:</strong> {activeUser.whatsapp || "No registrado"}</li>
                <li>• <strong>Correo:</strong> {activeUser.email || "No registrado"}</li>
                <li>• <strong>Recargos por atraso:</strong> ${(activeUser.lateFees || 0).toFixed(2)}</li>
              </ul>
              <div className="border-t border-[#eaeaea] pt-4 flex items-center gap-2">
                <input
                  type="number"
                  step="0.5"
                  placeholder="Recargo $"
                  value={feeInput}
                  onChange={(e) => setFeeInput(e.target.value)}
                  className="border border-[#dcdcdc] px-2.5 py-1.5 w-28"
                />
                <button
                  type="button"
                  onClick={async () => {
                    if (!feeInput) return;
                    await onAddLateFee(activeUser.uid, Number(feeInput));
                    setFeeInput("");
                  }}
                  className="bg-[#141414] text-white px-3.5 py-1.5 font-bold flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Sumar recargo por atraso</span>
                </button>
              </div>
            </div>
          )}

          {profileTab === "tienda" && (
            <div className="border border-[#eaeaea] bg-white divide-y divide-[#f0f0f0] text-xs">
              {activeUser.shopClaims.length === 0 ? (
                <p className="p-10 text-center text-[#888888]">Sin compras en Tienda.</p>
              ) : (
                activeUser.shopClaims.map((it: ClaimRecord) => (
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
                    <span className="font-extrabold">${it.totalPrice.toFixed(2)} USD</span>
                  </div>
                ))
              )}
            </div>
          )}

          {profileTab === "finanzas" && (
            <div className="border border-[#eaeaea] bg-white p-6 space-y-3 text-xs">
              <h3 className="text-sm font-extrabold">Desglose financiero consolidado</h3>
              <div className="divide-y divide-[#f0f0f0] border border-[#eaeaea] px-4">
                <div className="py-3 flex justify-between">
                  <span>Pendiente en Group Orders</span>
                  <span className="font-bold">${activeUser.pendingGo.toFixed(2)}</span>
                </div>
                <div className="py-3 flex justify-between">
                  <span>Pendiente en Tienda (Shop)</span>
                  <span className="font-bold">${activeUser.pendingShop.toFixed(2)}</span>
                </div>
                <div className="py-3 flex justify-between">
                  <span>Recargos acumulados</span>
                  <span className="font-bold">${(activeUser.lateFees || 0).toFixed(2)}</span>
                </div>
                <div className="py-3 flex justify-between font-black text-sm text-[#7a2648]">
                  <span>Deuda Total</span>
                  <span>${activeUser.totalDebt.toFixed(2)} USD</span>
                </div>
              </div>
            </div>
          )}

          {profileTab === "pagos" && (
            <div className="border border-[#eaeaea] bg-white divide-y divide-[#f0f0f0] text-xs">
              {userPayments.length === 0 ? (
                <p className="p-10 text-center text-[#888888]">Sin comprobantes enviados.</p>
              ) : (
                userPayments.map((p) => (
                  <div key={p.id} className="p-4 flex items-center justify-between">
                    <div>
                      <p className="font-bold">Comprobante #{p.receiptNumber}</p>
                      <p className="text-[11px] text-[#777777]">
                        {new Date(p.createdAt).toLocaleDateString("es-EC")} · {p.status}
                      </p>
                    </div>
                    <span className="font-extrabold text-[#1c5946]">
                      ${p.amount.toFixed(2)} USD
                    </span>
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
        <div className="lg:col-span-4 space-y-4 text-xs">
          <div className="border border-[#eaeaea] bg-white p-5 space-y-2.5">
            <div className="flex justify-between">
              <span className="text-[#666666]">GOs (pendiente)</span>
              <span className="font-extrabold">${activeUser.pendingGo.toFixed(2)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#666666]">Shop (pendiente)</span>
              <span className="font-extrabold">${activeUser.pendingShop.toFixed(2)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#666666]">Total pagado</span>
              <span className="font-extrabold text-[#1c5946]">
                ${activeUser.totalPaid.toFixed(2)}
              </span>
            </div>
            <div className="flex justify-between border-t border-[#f0f0f0] pt-2">
              <span className="font-bold">Total de cargos</span>
              <span className="font-black">${activeUser.totalCharges.toFixed(2)}</span>
            </div>
          </div>

          <div className="border border-[#eaeaea] bg-white p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold">Últimos pagos</h3>
              <button
                type="button"
                onClick={() => setProfileTab("pagos")}
                className="text-[11px] font-bold text-[#7a2648] hover:underline"
              >
                Ver historial →
              </button>
            </div>

            {userPayments.length === 0 ? (
              <p className="text-[11px] text-[#888888]">Aún no registra comprobantes.</p>
            ) : (
              <div className="space-y-2.5">
                {userPayments.slice(0, 3).map((p) => (
                  <div key={p.id} className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      {p.status === "Aprobado" ? (
                        <CheckCircle2 className="w-4 h-4 text-[#68b89e]" />
                      ) : (
                        <Clock className="w-4 h-4 text-[#e89bb9]" />
                      )}
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                          p.status === "Aprobado" ? "badge-mint" : "badge-pink"
                        }`}
                      >
                        {p.status === "Aprobado" ? "Confirmado" : "Por verificar"}
                      </span>
                    </div>
                    <div className="text-right">
                      <p className="font-extrabold">${p.amount.toFixed(2)} USD</p>
                      <p className="text-[10px] text-[#888888]">
                        {new Date(p.createdAt).toLocaleDateString("es-EC", {
                          day: "2-digit",
                          month: "short",
                          year: "numeric",
                        })}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="border border-[#eaeaea] bg-white p-5 space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold">Notas de la joiner</h3>
              <button
                type="button"
                onClick={() => setEditingNote(!editingNote)}
                className="text-[#777777] hover:text-[#141414]"
              >
                <Edit3 className="w-3.5 h-3.5" />
              </button>
            </div>

            {editingNote ? (
              <div className="space-y-2">
                <textarea
                  rows={3}
                  value={noteText}
                  onChange={(e) => setNoteText(e.target.value)}
                  placeholder="Ej: Prefiere envíos consolidados. @instagram..."
                  className="w-full border border-[#dcdcdc] p-2 text-xs"
                />
                <button
                  type="button"
                  onClick={handleSaveNote}
                  className="bg-[#141414] text-white font-bold px-3 py-1.5 text-[11px]"
                >
                  Guardar nota
                </button>
              </div>
            ) : (
              <p className="text-[#555555] leading-relaxed">
                {noteText ||
                  activeUser.adminNotes ||
                  "Sin notas internas todavía. Toca el lápiz para agregar preferencias de envío o @IG."}
              </p>
            )}
          </div>

          <div className="border border-[#eaeaea] bg-white p-5 space-y-3">
            <h3 className="text-sm font-extrabold">Acciones rápidas</h3>
            <div className="grid grid-cols-2 gap-2">
              {activeUser.whatsapp && (
                <a
                  href={buildWhatsAppUrl(
                    activeUser.whatsapp,
                    `Hola ${activeUser.name} (${activeUser.joinerCode}) ♡ Te escribo de hyuneatelier:`
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="border border-[#eaeaea] hover:border-[#68b89e] bg-[#d7f3ea]/30 p-2.5 font-bold flex items-center gap-1.5 text-[#1c5946]"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>Enviar mensaje</span>
                </a>
              )}

              <button
                type="button"
                onClick={() => setProfileTab("tienda")}
                className="border border-[#eaeaea] hover:border-[#141414] p-2.5 font-bold flex items-center gap-1.5"
              >
                <ShoppingBag className="w-3.5 h-3.5 text-[#6ba5d6]" />
                <span>Ver pedidos</span>
              </button>

              <button
                type="button"
                onClick={() => setProfileTab("pagos")}
                className="border border-[#eaeaea] hover:border-[#141414] p-2.5 font-bold flex items-center gap-1.5"
              >
                <Receipt className="w-3.5 h-3.5 text-[#e89bb9]" />
                <span>Comprobantes</span>
              </button>

              <button
                type="button"
                onClick={() => setEditingNote(true)}
                className="border border-[#eaeaea] hover:border-[#141414] p-2.5 font-bold flex items-center gap-1.5"
              >
                <Edit3 className="w-3.5 h-3.5 text-[#888888]" />
                <span>Registrar nota</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
