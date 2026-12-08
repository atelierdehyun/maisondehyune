"use client";

import React, { useState } from "react";
import {
  User,
  Calendar,
  Hash,
  DollarSign,
  Download,
  Maximize2,
  MessageSquare,
  Check,
  X,
  MessageCircle,
  History,
} from "lucide-react";
import {
  PaymentRecord,
  ClaimRecord,
  JoinerProfile,
  buildWhatsAppUrl,
} from "@/lib/types";

interface Props {
  payments: PaymentRecord[];
  claims: ClaimRecord[];
  users: JoinerProfile[];
  onDecision: (payment: PaymentRecord, approve: boolean) => Promise<void>;
  onOpenJoiner: (uid: string) => void;
}

export default function AdminPaymentVerifier({
  payments,
  claims,
  users,
  onDecision,
  onOpenJoiner,
}: Props) {
  const [selectedId, setSelectedId] = useState<string>(payments[0]?.id || "");
  const [filterStatus, setFilterStatus] = useState<"Pendiente" | "Todos">("Pendiente");
  const [zoomImage, setZoomImage] = useState<string | null>(null);
  const [processing, setProcessing] = useState(false);

  const visiblePayments = payments.filter((p) =>
    filterStatus === "Pendiente" ? p.status === "Pendiente" : true
  );

  const currentPayment =
    visiblePayments.find((p) => p.id === selectedId) || visiblePayments[0] || null;

  const payerUser = currentPayment
    ? users.find((u) => u.uid === currentPayment.userId)
    : undefined;

  const includedClaims = currentPayment
    ? claims.filter((c) => currentPayment.claimIds.includes(c.id))
    : [];

  // Calcular cuánto abono corresponde a cada ítem en la vista previa
  let remainingPreview = currentPayment?.amount || 0;
  const rowsPreview = includedClaims.map((item) => {
    const pendingBefore = Math.max(0, item.totalPrice - item.amountPaid);
    const applied =
      currentPayment?.status === "Aprobado"
        ? Math.min(item.amountPaid, item.totalPrice)
        : Math.min(remainingPreview, pendingBefore);
    if (currentPayment?.status !== "Aprobado") {
      remainingPreview = Math.max(0, remainingPreview - applied);
    }
    const balanceAfter = Math.max(0, pendingBefore - applied);
    return { item, applied, balanceAfter };
  });

  return (
    <div className="space-y-5">
      {/* Selector superior de comprobantes */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-[#fafafa] border border-[#eaeaea] p-3.5">
        <div className="flex items-center gap-2">
          <button
            onClick={() => setFilterStatus("Pendiente")}
            className={`px-3.5 py-1.5 text-xs font-bold uppercase tracking-wider border ${
              filterStatus === "Pendiente"
                ? "bg-[#f9d8e6] border-[#e89bb9] text-[#7a2648]"
                : "bg-white border-[#eaeaea] text-[#555555]"
            }`}
          >
            Por verificar ({payments.filter((p) => p.status === "Pendiente").length})
          </button>
          <button
            onClick={() => setFilterStatus("Todos")}
            className={`px-3.5 py-1.5 text-xs font-bold uppercase tracking-wider border ${
              filterStatus === "Todos"
                ? "bg-[#141414] border-[#141414] text-white"
                : "bg-white border-[#eaeaea] text-[#555555]"
            }`}
          >
            Todos ({payments.length})
          </button>
        </div>

        {visiblePayments.length > 0 && (
          <div className="flex items-center gap-2 overflow-x-auto max-w-full">
            {visiblePayments.map((p) => (
              <button
                key={p.id}
                onClick={() => setSelectedId(p.id)}
                className={`px-3 py-1.5 text-xs font-bold whitespace-nowrap border transition-colors ${
                  currentPayment?.id === p.id
                    ? "bg-[#141414] text-white border-[#141414]"
                    : "bg-white text-[#333333] border-[#dcdcdc] hover:border-[#141414]"
                }`}
              >
                #{p.receiptNumber} · {p.joinerName.split(" ")[0]} (${p.amount.toFixed(2)})
              </button>
            ))}
          </div>
        )}
      </div>

      {!currentPayment ? (
        <div className="border border-[#eaeaea] bg-white p-14 text-center text-xs text-[#777777]">
          No hay comprobantes en esta categoría por ahora.
        </div>
      ) : (
        <div className="border border-[#eaeaea] bg-white p-6 sm:p-7 space-y-6">
          {/* CABECERA DE LA TARJETA (Igual a la referencia) */}
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#eaeaea] pb-4">
            <div>
              <div className="flex items-center gap-3">
                <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight">
                  Pago #{currentPayment.receiptNumber}
                </h2>
                <span
                  className={`text-[11px] font-bold px-3 py-0.5 rounded-full ${
                    currentPayment.status === "Aprobado"
                      ? "badge-mint"
                      : currentPayment.status === "Rechazado"
                      ? "bg-red-100 text-red-700"
                      : "bg-[#f9d8e6] text-[#7a2648]"
                  }`}
                >
                  {currentPayment.status === "Pendiente"
                    ? "Por verificar"
                    : currentPayment.status}
                </span>
              </div>
              <p className="text-xs text-[#777777] mt-1">
                Solicitado: {new Date(currentPayment.createdAt).toLocaleString("es-EC")}
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => onOpenJoiner(currentPayment.userId)}
                className="border border-[#dcdcdc] hover:border-[#141414] bg-white px-3.5 py-2 text-xs font-bold flex items-center gap-1.5"
              >
                <History className="w-3.5 h-3.5 text-[#6ba5d6]" />
                <span>Historial del joiner</span>
              </button>

              {payerUser?.whatsapp && (
                <a
                  href={buildWhatsAppUrl(
                    payerUser.whatsapp,
                    `Hola ${currentPayment.joinerName} (${currentPayment.joinerCode}) ♡ Te escribo de hyuneatelier sobre tu pago #${currentPayment.receiptNumber}:`
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="bg-[#d7f3ea] hover:bg-[#c3eadc] text-[#1c5946] px-3.5 py-2 text-xs font-bold flex items-center gap-1.5"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>WhatsApp</span>
                </a>
              )}
            </div>
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            {/* COLUMNA 1: DATOS DEL PAGO */}
            <div className="lg:col-span-3 border border-[#eaeaea] bg-[#fafafa]/60 p-4 space-y-3.5 text-xs">
              <h3 className="text-sm font-extrabold border-b border-[#eaeaea] pb-2">
                Datos del pago
              </h3>

              <div className="flex items-start gap-2.5">
                <User className="w-4 h-4 text-[#888888] mt-0.5 flex-shrink-0" />
                <div>
                  <p className="text-[10px] text-[#888888]">Joiner</p>
                  <p className="font-bold text-[#141414]">{currentPayment.joinerName}</p>
                </div>
              </div>

              <div className="flex items-start gap-2.5">
                <Hash className="w-4 h-4 text-[#888888] mt-0.5 flex-shrink-0" />
                <div>
                  <p className="text-[10px] text-[#888888]">Código Joiner</p>
                  <p className="font-bold text-[#1e4e79]">{currentPayment.joinerCode}</p>
                </div>
              </div>

              <div className="flex items-start gap-2.5">
                <Calendar className="w-4 h-4 text-[#888888] mt-0.5 flex-shrink-0" />
                <div>
                  <p className="text-[10px] text-[#888888]">Fecha del pago</p>
                  <p className="font-bold text-[#141414]">
                    {new Date(currentPayment.createdAt).toLocaleDateString("es-EC", {
                      day: "2-digit",
                      month: "short",
                      year: "numeric",
                    })}
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-2.5">
                <User className="w-4 h-4 text-[#888888] mt-0.5 flex-shrink-0" />
                <div>
                  <p className="text-[10px] text-[#888888]">Titular de la transferencia</p>
                  <p className="font-bold text-[#141414]">{currentPayment.payerName}</p>
                </div>
              </div>

              <div className="flex items-start gap-2.5">
                <Hash className="w-4 h-4 text-[#888888] mt-0.5 flex-shrink-0" />
                <div>
                  <p className="text-[10px] text-[#888888]">N.° de comprobante</p>
                  <p className="font-extrabold text-[#141414]">
                    {currentPayment.receiptNumber}
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-2.5 pt-1 border-t border-[#eaeaea]">
                <DollarSign className="w-4 h-4 text-[#7a2648] mt-0.5 flex-shrink-0" />
                <div>
                  <p className="text-[10px] text-[#888888]">Total del comprobante</p>
                  <p className="text-base font-black text-[#141414]">
                    ${currentPayment.amount.toFixed(2)}
                  </p>
                </div>
              </div>
            </div>

            {/* COLUMNA 2: COMPROBANTE + AMPLIAR + DESCARGAR */}
            <div className="lg:col-span-4 border border-[#eaeaea] bg-[#fafafa]/60 p-4 flex flex-col justify-between space-y-3">
              <h3 className="text-sm font-extrabold border-b border-[#eaeaea] pb-2">
                Comprobante
              </h3>

              <div className="relative bg-white border border-[#eaeaea] flex-1 min-h-[260px] flex items-center justify-center p-2">
                {currentPayment.receiptImage ? (
                  <>
                                       <img
                      src={currentPayment.receiptImage}
                      alt="Comprobante"
                      onError={(e) => {
                        (e.currentTarget as HTMLImageElement).src =
                          "https://placehold.co";
                      }}
                      className="max-h-72 w-auto object-contain"
                    />

                    <button
                      type="button"
                      onClick={() => setZoomImage(currentPayment.receiptImage)}
                      className="absolute top-2 right-2 p-2 bg-white/95 border border-[#dcdcdc] hover:border-[#141414]"
                      title="Ampliar comprobante"
                    >
                      <Maximize2 className="w-4 h-4" />
                    </button>
                  </>
                ) : (
                  <p className="text-xs text-[#888888]">Sin imagen adjunta</p>
                )}
              </div>

              {currentPayment.receiptImage && (
                <a
                  href={currentPayment.receiptImage}
                  target="_blank"
                  rel="noopener noreferrer"
                  download
                  className="w-full bg-white border border-[#dcdcdc] hover:border-[#141414] py-2 text-xs font-bold flex items-center justify-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Descargar</span>
                </a>
              )}
            </div>
            {/* COLUMNA 3: ARTÍCULOS INCLUIDOS (TOTAL | ABONO | SALDO) */}
            <div className="lg:col-span-5 border border-[#eaeaea] bg-[#fafafa]/60 p-4 flex flex-col justify-between space-y-3 text-xs">
              <div className="space-y-3">
                <div className="flex items-center justify-between border-b border-[#eaeaea] pb-2">
                  <h3 className="text-sm font-extrabold">
                    Artículos incluidos ({rowsPreview.length})
                  </h3>
                  <div className="grid grid-cols-3 gap-4 text-[11px] font-bold text-[#777777] text-right">
                    <span>Total</span>
                    <span>Abono</span>
                    <span>Saldo</span>
                  </div>
                </div>

                {rowsPreview.length === 0 ? (
                  <p className="py-8 text-center text-[#888888]">
                    Pago general aplicado al saldo de la joiner.
                  </p>
                ) : (
                  <div className="divide-y divide-[#eaeaea] bg-white border border-[#eaeaea] px-3">
                    {rowsPreview.map(({ item, applied, balanceAfter }) => (
                      <div
                        key={item.id}
                        className="py-3 flex items-center justify-between gap-2"
                      >
                        <div className="flex items-center gap-2.5 min-w-0 flex-1">
                          <img
                            src={item.itemImage}
                            alt={item.itemTitle}
                            className="w-10 h-12 object-cover border border-[#eaeaea] flex-shrink-0"
                          />
                          <div className="min-w-0">
                            <span
                              className={`${
                                item.source === "go" ? "badge-pink" : "badge-mint"
                              } text-[9px] font-bold uppercase px-1.5 py-0.5`}
                            >
                              {item.source === "go" ? "GO" : "SHOP"}
                            </span>
                            <p className="font-bold text-[#141414] truncate mt-0.5">
                              {item.itemTitle}
                            </p>
                          </div>
                        </div>

                        <div className="grid grid-cols-3 gap-4 text-right font-bold flex-shrink-0">
                          <span>${item.totalPrice.toFixed(2)}</span>
                          <span className="text-[#1c5946]">${applied.toFixed(2)}</span>
                          <span className="text-[#7a2648]">
                            ${balanceAfter.toFixed(2)}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="bg-white border border-[#eaeaea] px-4 py-3 flex items-center justify-between">
                <span className="font-bold text-[#555555]">Total del comprobante</span>
                <span className="text-lg font-black text-[#7a2648]">
                  ${currentPayment.amount.toFixed(2)}
                </span>
              </div>
            </div>
          </div>

          {/* PIE DE TARJETA: NOTAS DE LA JOINER + BOTONES RECHAZAR / APROBAR */}
          <div className="flex flex-col md:flex-row items-stretch md:items-end justify-between gap-4 pt-2 border-t border-[#eaeaea]">
            <div className="flex-1 space-y-1.5">
              <p className="text-xs font-bold flex items-center gap-1.5 text-[#555555]">
                <MessageSquare className="w-3.5 h-3.5" />
                <span>Notas de la joiner</span>
              </p>
              <div className="border border-[#eaeaea] bg-[#fafafa] px-4 py-2.5 text-xs text-[#444444]">
                {(currentPayment as any).notes ||
                  (currentPayment.isInstallment
                    ? `Abono parcial de $${currentPayment.amount.toFixed(2)} para ${rowsPreview.length} artículo(s).`
                    : `Pago completo de $${currentPayment.amount.toFixed(2)} para ${rowsPreview.length} artículo(s).`)}
              </div>
            </div>

            {currentPayment.status === "Pendiente" && (
              <div className="flex items-center gap-3 flex-shrink-0">
                <button
                  disabled={processing}
                  onClick={async () => {
                    setProcessing(true);
                    await onDecision(currentPayment, false);
                    setProcessing(false);
                  }}
                  className="border border-[#dcdcdc] bg-white hover:border-red-500 hover:text-red-600 px-5 py-3 text-xs font-bold flex items-center gap-1.5"
                >
                  <X className="w-4 h-4" />
                  <span>Rechazar</span>
                </button>
                <button
                  disabled={processing}
                  onClick={async () => {
                    setProcessing(true);
                    await onDecision(currentPayment, true);
                    setProcessing(false);
                  }}
                  className="bg-[#e89bb9] hover:bg-[#df85a8] text-white px-6 py-3 text-xs font-extrabold flex items-center gap-1.5"
                >
                  <Check className="w-4 h-4" />
                  <span>Aprobar y registrar pago</span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Visor ampliado del comprobante */}
      {zoomImage && (
        <div
          onClick={() => setZoomImage(null)}
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
        >
          <img
            src={zoomImage}
            alt="Comprobante ampliado"
            className="max-h-[90vh] max-w-[90vw] object-contain bg-white p-2"
          />
        </div>
      )}
    </div>
  );
}
