"use client";

import React, { useState } from "react";
import {
  Search,
  Calendar,
  User,
  DollarSign,
  Download,
  Maximize2,
  MessageSquare,
  Check,
  X,
  MessageCircle,
  ArrowUpRight,
  ChevronRight,
  CheckCircle2,
  Clock,
  XCircle,
  ArrowLeft,
  Info,
  Package,
  Trash2,
} from "lucide-react";
import {
  PaymentRecord,
  ClaimRecord,
  JoinerProfile,
  PaymentStageKey,
  buildWhatsAppUrl,
} from "@/lib/types";

interface Props {
  payments: PaymentRecord[];
  claims: ClaimRecord[];
  users: JoinerProfile[];
  onDecision: (payment: PaymentRecord, approve: boolean) => Promise<void>;
  onDelete: (payment: PaymentRecord) => Promise<void>;
  onOpenJoiner: (uid: string) => void;
}

interface IncludedRow {
  id: string;
  title: string;
  source: string;
  image: string;
  applied: number;
  total: number;
  stage?: PaymentStageKey;
  group?: string;
  parentName?: string;
  variant?: string;
}

function getStageBadgeMeta(stage?: string): {
  short: string;
  full: string;
  className: string;
} {
  if (stage === "stage2") {
    return {
      short: "P2",
      full: "P2 · Traída y Fees",
      className: "bg-[#d8ecfa] text-[#1e4e79]",
    };
  }
  if (stage === "stage3") {
    return {
      short: "P3",
      full: "P3 · Ruta US→EC",
      className: "bg-[#d7f3ea] text-[#1c5946]",
    };
  }
  return {
    short: "P1",
    full: "P1 · Inicial",
    className: "bg-[#f9d8e6] text-[#7a2648]",
  };
}

export default function AdminPaymentVerifier({
  payments,
  claims,
  users,
  onDecision,
  onDelete,
  onOpenJoiner,
}: Props) {
  const [statusTab, setStatusTab] = useState<
    "Pendiente" | "Aprobado" | "Rechazado" | "Todos"
  >("Pendiente");
  const [searchText, setSearchText] = useState("");
  const [selectedId, setSelectedId] = useState<string>("");
  const [checkedIds, setCheckedIds] = useState<string[]>([]);
  const [zoomImage, setZoomImage] = useState<string | null>(null);
  const [processing, setProcessing] = useState(false);
  const [localStatusMsg, setLocalStatusMsg] = useState<string>("");

  const pendingList = payments.filter((p) => p.status === "Pendiente");
  const approvedList = payments.filter((p) => p.status === "Aprobado");
  const rejectedList = payments.filter((p) => p.status === "Rechazado");

  const visiblePayments = payments.filter((p) => {
    if (statusTab !== "Todos" && p.status !== statusTab) return false;
    if (searchText.trim()) {
      const q = searchText.toLowerCase();
      const matchName = (p.joinerName || "").toLowerCase().includes(q);
      const matchRef = (p.receiptNumber || "").toLowerCase().includes(q);
      const matchPayer = (p.payerName || "").toLowerCase().includes(q);
      if (!matchName && !matchRef && !matchPayer) return false;
    }
    return true;
  });

  const currentPayment: any =
    visiblePayments.find((p) => p.id === selectedId) ||
    visiblePayments[0] ||
    null;

  const payerUser = currentPayment
    ? users.find((u) => u.uid === currentPayment.userId)
    : undefined;

  const allocations: any[] = Array.isArray(currentPayment?.allocations)
    ? currentPayment.allocations
    : [];

  const includedRows: IncludedRow[] = currentPayment
    ? allocations.length > 0
      ? allocations.map((al, idx) => {
          const matchedClaim: any = claims.find((c) => c.id === al.claimId);
          return {
            id: `${al.claimId || "al"}_${idx}`,
            title: al.title || matchedClaim?.itemTitle || "Ítem",
            source: al.source || matchedClaim?.source || "go",
            image: matchedClaim?.itemImage || "",
            applied: Number(al.amount || 0),
            total: matchedClaim?.totalPrice || Number(al.amount || 0),
            stage: (al.stage || currentPayment.stage) as PaymentStageKey | undefined,
            group: al.group || matchedClaim?.group || "",
            parentName: al.parentName || matchedClaim?.goTitle || "",
            variant:
              al.variant ||
              matchedClaim?.member ||
              matchedClaim?.variant ||
              "",
          };
        })
      : claims
          .filter((c) => (currentPayment.claimIds || []).includes(c.id))
          .map((c: any) => ({
            id: c.id,
            title: c.itemTitle,
            source: c.source,
            image: c.itemImage || "",
            applied: Math.min(currentPayment.amount, c.totalPrice),
            total: c.totalPrice,
            stage: currentPayment.stage as PaymentStageKey | undefined,
            group: c.group || "",
            parentName: c.goTitle || "",
            variant: c.member || c.variant || "",
          }))
    : [];

  const toggleCheck = (id: string) => {
    setCheckedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const runDecision = async (payment: PaymentRecord, approve: boolean) => {
    setProcessing(true);
    setLocalStatusMsg(
      approve
        ? `Aprobando comprobante #${payment.receiptNumber}...`
        : `Rechazando comprobante #${payment.receiptNumber}...`
    );
    try {
      await onDecision(payment, approve);
      setLocalStatusMsg("");
    } catch (err: any) {
      setLocalStatusMsg(
        `Error al procesar #${payment.receiptNumber}: ${
          err?.message || "intenta de nuevo"
        }`
      );
    } finally {
      setProcessing(false);
    }
  };

  const runDelete = async (payment: PaymentRecord) => {
    const confirmed = window.confirm(
      `¿Eliminar el comprobante #${payment.receiptNumber} de ${payment.joinerName} ($${Number(
        payment.amount
      ).toFixed(2)} USD)? Se liberará el número para que pueda resubirlo.`
    );
    if (!confirmed) return;

    setProcessing(true);
    setLocalStatusMsg(`Eliminando comprobante #${payment.receiptNumber}...`);
    try {
      await onDelete(payment);
      setLocalStatusMsg("");
    } catch (err: any) {
      setLocalStatusMsg(
        `Error al eliminar #${payment.receiptNumber}: ${
          err?.message || "intenta de nuevo"
        }`
      );
    } finally {
      setProcessing(false);
    }
  };

  const handleBulkDecision = async (approve: boolean) => {
    if (checkedIds.length === 0) return;
    setProcessing(true);
    setLocalStatusMsg(`Procesando ${checkedIds.length} comprobante(s)...`);
    try {
      for (const id of checkedIds) {
        const target = payments.find((p) => p.id === id);
        if (target && target.status === "Pendiente") {
          await onDecision(target, approve);
        }
      }
      setCheckedIds([]);
      setLocalStatusMsg("");
    } catch (err: any) {
      setLocalStatusMsg(
        `Error en acción masiva: ${err?.message || "intenta de nuevo"}`
      );
    } finally {
      setProcessing(false);
    }
  };

  const handleBulkDelete = async () => {
    if (checkedIds.length === 0) return;
    const confirmed = window.confirm(
      `¿Eliminar ${checkedIds.length} comprobante(s) seleccionado(s)? Se liberarán sus números para que puedan resubirlos.`
    );
    if (!confirmed) return;

    setProcessing(true);
    setLocalStatusMsg(`Eliminando ${checkedIds.length} comprobante(s)...`);
    try {
      for (const id of checkedIds) {
        const target = payments.find((p) => p.id === id);
        if (target) {
          await onDelete(target);
        }
      }
      setCheckedIds([]);
      setLocalStatusMsg("");
    } catch (err: any) {
      setLocalStatusMsg(
        `Error al eliminar seleccionados: ${err?.message || "intenta de nuevo"}`
      );
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="space-y-4 text-[#141414]">
      {localStatusMsg && (
        <div className="bg-[#f9d8e6] border border-[#e89bb9] text-[#7a2648] rounded-2xl px-4 py-2.5 text-xs font-extrabold flex items-center justify-between">
          <span>{localStatusMsg}</span>
          {!processing && (
            <button
              type="button"
              onClick={() => setLocalStatusMsg("")}
              className="underline"
            >
              Cerrar
            </button>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <div className="lg:col-span-4 bg-white border border-[#eaeaea] rounded-3xl p-4 sm:p-5 space-y-3.5">
          <div>
            <h2 className="text-lg font-extrabold text-[#141414]">
              Pagos por verificar ♡
            </h2>
            <p className="text-xs text-[#666666] mt-0.5">
              Revisa y gestiona los comprobantes de pago de tus joiners.
            </p>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {[
              { id: "Pendiente", label: `Pendientes (${pendingList.length})` },
              { id: "Aprobado", label: `Aprobados (${approvedList.length})` },
              { id: "Rechazado", label: `Rechazados (${rejectedList.length})` },
              { id: "Todos", label: "Todos" },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setStatusTab(t.id as any)}
                className={`px-3 py-1.5 rounded-full text-[11px] font-extrabold border transition ${
                  statusTab === t.id
                    ? "bg-[#f9d8e6] border-[#e89bb9] text-[#7a2648]"
                    : "bg-[#fafafa] border-[#eaeaea] text-[#555555]"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="relative">
            <Search className="w-4 h-4 text-[#888888] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="Buscar por joiner, titular o referencia..."
              className="w-full bg-[#fafafa] border border-[#eaeaea] rounded-full pl-9 pr-4 py-2 text-xs focus:outline-none focus:border-[#e89bb9]"
            />
          </div>

          {visiblePayments.length === 0 ? (
            <div className="bg-[#fafafa] border border-[#eaeaea] rounded-2xl p-8 text-center text-xs text-[#888888]">
              No hay comprobantes en esta bandeja ♡
            </div>
          ) : (
            <div className="space-y-2 max-h-[62vh] overflow-y-auto pr-0.5">
              {visiblePayments.map((p) => {
                const isSelected = currentPayment?.id === p.id;
                const isChecked = checkedIds.includes(p.id);
                const initial = (p.joinerName || "J").charAt(0).toUpperCase();
                const stageMeta = p.stage ? getStageBadgeMeta(p.stage) : null;

                return (
                  <div
                    key={p.id}
                    onClick={() => setSelectedId(p.id)}
                    className={`cursor-pointer border rounded-2xl p-3 transition flex items-center justify-between gap-2.5 ${
                      isSelected
                        ? "border-[#e89bb9] bg-[#f9d8e6]/25"
                        : "border-[#eaeaea] bg-white hover:bg-[#fafafa]"
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onClick={(e) => e.stopPropagation()}
                        onChange={() => toggleCheck(p.id)}
                        className="w-4 h-4 rounded accent-[#b84c78] flex-shrink-0"
                      />
                      <div className="w-9 h-9 rounded-full bg-[#f9d8e6] text-[#7a2648] font-extrabold text-xs flex items-center justify-center flex-shrink-0">
                        {initial}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <p className="text-xs font-extrabold text-[#141414] truncate">
                            {p.joinerName}
                          </p>
                          {stageMeta && (
                            <span
                              className={`${stageMeta.className} text-[9px] font-extrabold px-1.5 py-0.5 rounded-full flex-shrink-0`}
                            >
                              {stageMeta.short}
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-[#777777] truncate">
                          #{p.receiptNumber} · {p.payerName}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 flex-shrink-0">
                      <div className="text-right">
                        <p className="text-xs font-extrabold text-[#141414]">
                          ${Number(p.amount).toFixed(2)} USD
                        </p>
                        <p className="text-[10px] text-[#888888]">
                          {new Date(p.createdAt).toLocaleDateString("es-EC", {
                            day: "2-digit",
                            month: "short",
                          })}
                        </p>
                      </div>
                      <ChevronRight className="w-4 h-4 text-[#999999]" />
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {checkedIds.length > 0 && (
            <div className="pt-2 border-t border-[#f0f0f0] flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-bold text-[#666666]">
                Seleccionados: {checkedIds.length}
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  disabled={processing}
                  onClick={handleBulkDelete}
                  className="border border-red-300 bg-red-50/60 hover:bg-red-100 text-red-600 px-3 py-1.5 rounded-full font-extrabold text-[11px] disabled:opacity-50"
                >
                  Eliminar
                </button>
                <button
                  type="button"
                  disabled={processing}
                  onClick={() => handleBulkDecision(false)}
                  className="border border-[#eaeaea] bg-white hover:border-red-400 text-[#666666] px-3 py-1.5 rounded-full font-extrabold text-[11px] disabled:opacity-50"
                >
                  ✕ Rechazar
                </button>
                <button
                  type="button"
                  disabled={processing}
                  onClick={() => handleBulkDecision(true)}
                  className="bg-[#b84c78] text-white px-3.5 py-1.5 rounded-full font-extrabold text-[11px] disabled:opacity-50"
                >
                  ✓ Verificar pago
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="lg:col-span-5 bg-white border border-[#eaeaea] rounded-3xl p-4 sm:p-5 space-y-4">
          {!currentPayment ? (
            <div className="py-16 text-center text-xs text-[#888888]">
              Selecciona un comprobante de la lista para ver su detalle ♡
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between gap-2 border-b border-[#f2f2f2] pb-3">
                <span className="text-sm font-extrabold flex items-center gap-1.5 text-[#141414]">
                  <ArrowLeft className="w-4 h-4 text-[#7a2648]" />
                  <span>Detalle del pago</span>
                </span>
                <span
                  className={`text-[10px] font-extrabold px-3 py-1 rounded-full ${
                    currentPayment.status === "Pendiente"
                      ? "bg-[#f9d8e6] text-[#7a2648]"
                      : currentPayment.status === "Aprobado"
                      ? "bg-[#d7f3ea] text-[#1c5946]"
                      : "bg-[#fff3d6] text-[#8a5a00]"
                  }`}
                >
                  {currentPayment.status}
                </span>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-11 h-11 rounded-full bg-[#f9d8e6] text-[#7a2648] font-black text-sm flex items-center justify-center flex-shrink-0">
                    {(currentPayment.joinerName || "J").charAt(0).toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-extrabold truncate">
                      {currentPayment.joinerName} ♡
                    </p>
                    <p className="text-[11px] text-[#777777]">
                      {currentPayment.joinerCode} · #{currentPayment.receiptNumber}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onOpenJoiner(currentPayment.userId)}
                    className="border border-[#eaeaea] hover:border-[#141414] rounded-full px-3 py-1.5 text-[11px] font-extrabold inline-flex items-center gap-1"
                  >
                    <span>Ver perfil</span>
                    <ArrowUpRight className="w-3 h-3" />
                  </button>

                  {payerUser?.whatsapp && (
                    <a
                      href={buildWhatsAppUrl(
                        payerUser.whatsapp,
                        `Hola ${currentPayment.joinerName} (${currentPayment.joinerCode}) ♡ Te escribo de hyuneatelier sobre tu comprobante #${currentPayment.receiptNumber}:`
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="bg-[#d7f3ea] text-[#1c5946] rounded-full px-3 py-1.5 text-[11px] font-extrabold inline-flex items-center gap-1"
                    >
                      <MessageCircle className="w-3 h-3" />
                      <span>WhatsApp</span>
                    </a>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div className="bg-[#fafafa] border border-[#eaeaea] rounded-2xl p-2.5">
                  <p className="text-[10px] font-bold text-[#777777] flex items-center gap-1">
                    <DollarSign className="w-3 h-3 text-[#7a2648]" />
                    <span>Monto</span>
                  </p>
                  <p className="text-xs sm:text-sm font-extrabold mt-0.5">
                    ${Number(currentPayment.amount).toFixed(2)} USD
                  </p>
                </div>

                <div className="bg-[#fafafa] border border-[#eaeaea] rounded-2xl p-2.5">
                  <p className="text-[10px] font-bold text-[#777777] flex items-center gap-1">
                    <Calendar className="w-3 h-3 text-[#7a2648]" />
                    <span>Fecha</span>
                  </p>
                  <p className="text-xs font-extrabold mt-0.5">
                    {new Date(currentPayment.createdAt).toLocaleDateString(
                      "es-EC",
                      {
                        day: "2-digit",
                        month: "short",
                        year: "numeric",
                      }
                    )}
                  </p>
                </div>

                <div className="bg-[#fafafa] border border-[#eaeaea] rounded-2xl p-2.5 min-w-0">
                  <p className="text-[10px] font-bold text-[#777777] flex items-center gap-1">
                    <User className="w-3 h-3 text-[#7a2648]" />
                    <span>Titular</span>
                  </p>
                  <p className="text-xs font-extrabold mt-0.5 truncate">
                    {currentPayment.payerName}
                  </p>
                </div>
              </div>

              <div className="bg-[#fafafa] border border-[#eaeaea] rounded-2xl p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold">Comprobante</span>
                  {currentPayment.receiptImage && (
                    <a
                      href={currentPayment.receiptImage}
                      download={`Comprobante_${currentPayment.receiptNumber}.png`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[11px] font-bold text-[#7a2648] hover:underline inline-flex items-center gap-1"
                    >
                      <Download className="w-3 h-3" />
                      <span>Descargar</span>
                    </a>
                  )}
                </div>

                <div className="relative bg-white border border-[#eaeaea] rounded-xl overflow-hidden flex items-center justify-center min-h-[200px]">
                  {currentPayment.receiptImage ? (
                    <>
                      <img
                        src={currentPayment.receiptImage}
                        alt={`Comprobante ${currentPayment.receiptNumber}`}
                        className="max-h-60 w-auto object-contain cursor-zoom-in"
                        onClick={() =>
                          setZoomImage(currentPayment.receiptImage)
                        }
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setZoomImage(currentPayment.receiptImage)
                        }
                        className="absolute bottom-2 right-2 p-1.5 bg-white/95 border border-[#eaeaea] rounded-full shadow-xs"
                        title="Ampliar comprobante"
                      >
                        <Maximize2 className="w-3.5 h-3.5 text-[#141414]" />
                      </button>
                    </>
                  ) : (
                    <p className="text-xs text-[#888888]">
                      Sin imagen adjunta
                    </p>
                  )}
                </div>
              </div>

              <div className="space-y-2.5">
                <div className="bg-[#fafafa] border border-[#eaeaea] rounded-2xl p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-extrabold flex items-center gap-1.5">
                      <Package className="w-3.5 h-3.5 text-[#7a2648]" />
                      <span>Aplica a ({includedRows.length})</span>
                    </span>
                    <span className="bg-[#f9d8e6] text-[#7a2648] text-[10px] font-extrabold px-2.5 py-0.5 rounded-full">
                      Total: ${Number(currentPayment.amount).toFixed(2)}
                    </span>
                  </div>

                  {includedRows.length === 0 ? (
                    <p className="text-[11px] text-[#777777]">
                      Abono general a la cuenta.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {includedRows.map((row) => {
                        const rowStageMeta =
                          row.source === "go"
                            ? getStageBadgeMeta(row.stage)
                            : null;

                        return (
                          <div
                            key={row.id}
                            className="bg-white border border-[#eaeaea] rounded-2xl p-2.5 flex items-center justify-between gap-2.5 text-xs"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              {row.image ? (
                                <img
                                  src={row.image}
                                  alt={row.title}
                                  className="w-11 h-11 rounded-xl object-cover border border-[#eaeaea] flex-shrink-0"
                                />
                              ) : (
                                <div className="w-11 h-11 rounded-xl bg-[#f9d8e6]/50 text-[#7a2648] text-[10px] font-extrabold flex items-center justify-center flex-shrink-0">
                                  {row.source === "go" ? "GO" : "SHOP"}
                                </div>
                              )}

                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span
                                    className={`text-[9px] font-extrabold uppercase px-1.5 py-0.5 rounded-full flex-shrink-0 ${
                                      row.source === "go"
                                        ? "bg-[#f9d8e6] text-[#7a2648]"
                                        : "bg-[#d7f3ea] text-[#1c5946]"
                                    }`}
                                  >
                                    {row.source === "go" ? "GO" : "SHOP"}
                                  </span>

                                  {rowStageMeta && (
                                    <span
                                      className={`${rowStageMeta.className} text-[9px] font-extrabold px-2 py-0.5 rounded-full flex-shrink-0`}
                                    >
                                      {rowStageMeta.full}
                                    </span>
                                  )}

                                  {row.group && (
                                    <span className="text-[10px] font-extrabold text-[#7a2648] truncate">
                                      {row.group}
                                    </span>
                                  )}
                                </div>

                                {row.parentName && (
                                  <p className="text-[11px] font-extrabold text-[#141414] truncate mt-0.5">
                                    {row.parentName}
                                  </p>
                                )}

                                <p className="text-[11px] font-semibold text-[#555555] truncate">
                                  {row.title}
                                  {row.variant ? ` · ${row.variant}` : ""}
                                </p>
                              </div>
                            </div>

                            <div className="text-right flex-shrink-0">
                              <p className="font-extrabold text-[#141414]">
                                ${row.applied.toFixed(2)}
                              </p>
                              {row.total > row.applied && (
                                <p className="text-[10px] text-[#888888]">
                                  de ${Number(row.total).toFixed(2)}
                                </p>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div className="bg-[#fafafa] border border-[#eaeaea] rounded-2xl p-3 space-y-1">
                  <p className="text-[11px] font-extrabold flex items-center gap-1.5 text-[#555555]">
                    <MessageSquare className="w-3.5 h-3.5 text-[#7a2648]" />
                    <span>Notas del joiner</span>
                  </p>
                  <p className="text-xs text-[#666666]">
                    {currentPayment.notes ||
                      `Comprobante #${currentPayment.receiptNumber} de ${currentPayment.payerName}.`}
                  </p>
                </div>
              </div>

              <div className="pt-1 space-y-2">
                {currentPayment.status === "Pendiente" && (
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      disabled={processing}
                      onClick={() => runDecision(currentPayment, false)}
                      className="bg-white border border-[#eaeaea] hover:border-red-400 hover:text-red-600 rounded-full py-2.5 text-xs font-extrabold flex items-center justify-center gap-1.5 transition disabled:opacity-50"
                    >
                      <X className="w-4 h-4" />
                      <span>{processing ? "Procesando..." : "Rechazar"}</span>
                    </button>

                    <button
                      type="button"
                      disabled={processing}
                      onClick={() => runDecision(currentPayment, true)}
                      className="bg-[#b84c78] hover:bg-[#9e3c64] text-white rounded-full py-2.5 text-xs font-extrabold flex items-center justify-center gap-1.5 transition disabled:opacity-50"
                    >
                      <Check className="w-4 h-4" />
                      <span>
                        {processing ? "Aprobando..." : "Aprobar pago"}
                      </span>
                    </button>
                  </div>
                )}

                <button
                  type="button"
                  disabled={processing}
                  onClick={() => runDelete(currentPayment)}
                  className="w-full bg-white border border-[#eaeaea] hover:border-red-500 hover:bg-red-50/50 text-red-600 rounded-full py-2 text-xs font-extrabold flex items-center justify-center gap-1.5 transition disabled:opacity-50"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Eliminar comprobante viejo</span>
                </button>
              </div>
            </>
          )}
        </div>

        <div className="lg:col-span-3 space-y-4">
          <div className="bg-white border border-[#eaeaea] rounded-3xl p-4 sm:p-5 space-y-3">
            <h3 className="text-sm font-extrabold text-[#141414]">
              Estados del pago
            </h3>
            <div className="space-y-3 text-xs">
              <div className="flex items-start gap-2.5">
                <span className="w-7 h-7 rounded-full bg-[#f9d8e6] text-[#7a2648] flex items-center justify-center flex-shrink-0">
                  <Clock className="w-3.5 h-3.5" />
                </span>
                <div>
                  <p className="font-extrabold">Pendiente</p>
                  <p className="text-[11px] text-[#666666]">
                    El joiner registró el pago y está en revisión.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-2.5">
                <span className="w-7 h-7 rounded-full bg-[#d7f3ea] text-[#1c5946] flex items-center justify-center flex-shrink-0">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                </span>
                <div>
                  <p className="font-extrabold">Aprobado</p>
                  <p className="text-[11px] text-[#666666]">
                    El pago fue verificado y se aplica a sus artículos.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-2.5">
                <span className="w-7 h-7 rounded-full bg-[#fff3d6] text-[#8a5a00] flex items-center justify-center flex-shrink-0">
                  <XCircle className="w-3.5 h-3.5" />
                </span>
                <div>
                  <p className="font-extrabold">Rechazado</p>
                  <p className="text-[11px] text-[#666666]">
                    El pago no es válido o requiere corrección (por ejemplo,
                    monto incorrecto).
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="bg-white border border-[#eaeaea] rounded-3xl p-4 sm:p-5 space-y-2.5">
            <h3 className="text-sm font-extrabold text-[#141414] flex items-center gap-1.5">
              <Info className="w-4 h-4 text-[#7a2648]" />
              <span>¿Qué pasa al aprobar?</span>
            </h3>
            <ul className="space-y-2 text-[11px] text-[#555555]">
              <li className="flex items-start gap-1.5">
                <Check className="w-3.5 h-3.5 text-[#7a2648] mt-0.5 flex-shrink-0" />
                <span>El pago se registra en la cuenta del joiner.</span>
              </li>
              <li className="flex items-start gap-1.5">
                <Check className="w-3.5 h-3.5 text-[#7a2648] mt-0.5 flex-shrink-0" />
                <span>
                  Se descuenta del saldo pendiente de la etapa elegida (P1, P2 o
                  P3) o de Shop.
                </span>
              </li>
              <li className="flex items-start gap-1.5">
                <Check className="w-3.5 h-3.5 text-[#7a2648] mt-0.5 flex-shrink-0" />
                <span>
                  El estado de los artículos se actualiza a &ldquo;Pagado&rdquo;
                  o &ldquo;Parcialmente pagado&rdquo;.
                </span>
              </li>
            </ul>
          </div>
        </div>
      </div>

      {zoomImage && (
        <div
          onClick={() => setZoomImage(null)}
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
        >
          <img
            src={zoomImage}
            alt="Comprobante ampliado"
            className="max-h-[90vh] max-w-[92vw] object-contain rounded-2xl bg-white p-2"
          />
        </div>
      )}
    </div>
  );
}
