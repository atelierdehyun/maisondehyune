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
  Wallet,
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
  const [statusTab, setStatusTab] = useState<"Pendiente" | "Aprobado" | "Rechazado">("Pendiente");
  const [searchText, setSearchText] = useState("");
  const [selectedId, setSelectedId] = useState<string>("");
  const [zoomImage, setZoomImage] = useState<string | null>(null);
  const [processing, setProcessing] = useState(false);

  // Totales para las 4 tarjetas superiores
  const pendingList = payments.filter((p) => p.status === "Pendiente");
  const approvedList = payments.filter((p) => p.status === "Aprobado");
  const rejectedList = payments.filter((p) => p.status === "Rechazado");

  const sumAmount = (arr: PaymentRecord[]) =>
    arr.reduce((acc, p) => acc + Number(p.amount || 0), 0);

  const visiblePayments = payments.filter((p) => {
    if (p.status !== statusTab) return false;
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
    visiblePayments.find((p) => p.id === selectedId) || visiblePayments[0] || null;

  const payerUser = currentPayment
    ? users.find((u) => u.uid === currentPayment.userId)
    : undefined;

  // Armar lista de artículos incluidos (desde allocations de comprobantes_pago o desde claims)
  const allocations: any[] = Array.isArray(currentPayment?.allocations)
    ? currentPayment.allocations
    : [];

  const includedRows = currentPayment
    ? allocations.length > 0 && allocations[0]?.title
      ? allocations.map((al, idx) => {
          const matchedClaim = claims.find((c) => c.id === al.claimId);
          return {
            id: al.claimId || `al_${idx}`,
            title: al.title || matchedClaim?.itemTitle || "Ítem",
            source: al.source || matchedClaim?.source || "go",
            image:
              matchedClaim?.itemImage ||
              "https://postimg.cc",
            applied: Number(al.amount || 0),
            total: matchedClaim?.totalPrice || Number(al.amount || 0),
          };
        })
      : claims
          .filter((c) => (currentPayment.claimIds || []).includes(c.id))
          .map((c) => ({
            id: c.id,
            title: c.itemTitle,
            source: c.source,
            image: c.itemImage,
            applied: Math.min(currentPayment.amount, c.totalPrice),
            total: c.totalPrice,
          }))
    : [];
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <button
          type="button"
          onClick={() => setStatusTab("Pendiente")}
          className={`border p-4 text-left transition-all flex items-center gap-3.5 ${
            statusTab === "Pendiente"
              ? "bg-[#f9d8e6]/45 border-[#e89bb9]"
              : "bg-[#f9d8e6]/20 border-[#eaeaea]"
          }`}
        >
          <div className="w-10 h-10 rounded-full bg-white flex items-center justify-center text-[#7a2648] flex-shrink-0">
            <Clock className="w-4 h-4" />
          </div>
          <div>
            <p className="text-[11px] font-bold text-[#7a2648]">Pendientes por verificar</p>
            <p className="text-xl font-black text-[#141414]">
              ${sumAmount(pendingList).toFixed(2)} USD
            </p>
            <p className="text-[11px] text-[#666666]">{pendingList.length} pagos</p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setStatusTab("Aprobado")}
          className={`border p-4 text-left transition-all flex items-center gap-3.5 ${
            statusTab === "Aprobado"
              ? "bg-[#d7f3ea]/60 border-[#68b89e]"
              : "bg-[#d7f3ea]/25 border-[#eaeaea]"
          }`}
        >
          <div className="w-10 h-10 rounded-full bg-white flex items-center justify-center text-[#1c5946] flex-shrink-0">
            <CheckCircle2 className="w-4 h-4" />
          </div>
          <div>
            <p className="text-[11px] font-bold text-[#1c5946]">Verificados</p>
            <p className="text-xl font-black text-[#141414]">
              ${sumAmount(approvedList).toFixed(2)} USD
            </p>
            <p className="text-[11px] text-[#666666]">{approvedList.length} pagos</p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setStatusTab("Rechazado")}
          className={`border p-4 text-left transition-all flex items-center gap-3.5 ${
            statusTab === "Rechazado"
              ? "bg-[#fff3d6] border-[#e6b84c]"
              : "bg-[#fff8e6]/60 border-[#eaeaea]"
          }`}
        >
          <div className="w-10 h-10 rounded-full bg-white flex items-center justify-center text-[#8a5a00] flex-shrink-0">
            <XCircle className="w-4 h-4" />
          </div>
          <div>
            <p className="text-[11px] font-bold text-[#8a5a00]">Rechazados</p>
            <p className="text-xl font-black text-[#141414]">
              ${sumAmount(rejectedList).toFixed(2)} USD
            </p>
            <p className="text-[11px] text-[#666666]">{rejectedList.length} pagos</p>
          </div>
        </button>

        <div className="border border-[#eaeaea] bg-[#d8ecfa]/30 p-4 flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-full bg-white flex items-center justify-center text-[#1e4e79] flex-shrink-0">
            <Wallet className="w-4 h-4" />
          </div>
          <div>
            <p className="text-[11px] font-bold text-[#1e4e79]">Total registrado</p>
            <p className="text-xl font-black text-[#141414]">
              ${sumAmount(payments).toFixed(2)} USD
            </p>
            <p className="text-[11px] text-[#666666]">{payments.length} pagos</p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-5 space-y-3">
          <div className="relative">
            <Search className="w-4 h-4 text-[#888888] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="Buscar por joiner, titular o referencia..."
              className="w-full bg-[#fafafa] border border-[#dcdcdc] rounded-full pl-10 pr-4 py-2 text-xs focus:outline-none focus:border-[#e89bb9]"
            />
          </div>

          <div className="flex items-center gap-1.5">
            {[
              { id: "Pendiente", label: `Pendientes (${pendingList.length})` },
              { id: "Aprobado", label: `Verificados (${approvedList.length})` },
              { id: "Rechazado", label: `Rechazados (${rejectedList.length})` },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setStatusTab(t.id as any)}
                className={`px-3 py-1.5 rounded-full text-[11px] font-bold border transition-colors ${
                  statusTab === t.id
                    ? "bg-[#f9d8e6] border-[#e89bb9] text-[#7a2648]"
                    : "bg-white border-[#eaeaea] text-[#555555]"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {visiblePayments.length === 0 ? (
            <div className="border border-[#eaeaea] bg-white p-10 text-center text-xs text-[#888888]">
              No hay comprobantes en esta bandeja.
            </div>
          ) : (
            <div className="space-y-2 max-h-[75vh] overflow-y-auto pr-1">
              {visiblePayments.map((p) => {
                const isSelected = currentPayment?.id === p.id;
                const initial = (p.joinerName || "J").charAt(0).toUpperCase();

                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setSelectedId(p.id)}
                    className={`w-full text-left border p-3.5 transition-all flex items-center justify-between gap-3 ${
                      isSelected
                        ? "border-[#e89bb9] bg-[#f9d8e6]/20 shadow-sm"
                        : "border-[#eaeaea] bg-white hover:border-[#bbbbbb]"
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-full bg-[#f9d8e6] text-[#7a2648] font-extrabold text-xs flex items-center justify-center flex-shrink-0">
                        {initial}
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-extrabold text-[#141414] truncate">
                          {p.joinerName} ♡
                        </p>
                        <p className="text-[10px] text-[#777777] truncate">
                          #{p.receiptNumber} ·{" "}
                          {new Date(p.createdAt).toLocaleDateString("es-EC", {
                            day: "2-digit",
                            month: "short",
                            year: "numeric",
                          })}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 flex-shrink-0">
                      <span className="text-xs font-black text-[#141414]">
                        ${Number(p.amount).toFixed(2)} USD
                      </span>
                      <ChevronRight className="w-4 h-4 text-[#999999]" />
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
        <div className="lg:col-span-7">
          {!currentPayment ? (
            <div className="border border-[#eaeaea] bg-white p-14 text-center text-xs text-[#888888]">
              Selecciona un comprobante de la lista izquierda para revisarlo.
            </div>
          ) : (
            <div className="border border-[#eaeaea] bg-white p-6 space-y-5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#f0f0f0] pb-4">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-full bg-[#f9d8e6] text-[#7a2648] font-black text-base flex items-center justify-center">
                    {(currentPayment.joinerName || "J").charAt(0).toUpperCase()}
                  </div>
                  <div>
                    <h3 className="text-base font-extrabold">{currentPayment.joinerName} ♡</h3>
                    <p className="text-[11px] text-[#777777]">
                      Código: <strong>{currentPayment.joinerCode}</strong> · Comprobante{" "}
                      <strong>#{currentPayment.receiptNumber}</strong>
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onOpenJoiner(currentPayment.userId)}
                    className="border border-[#dcdcdc] hover:border-[#141414] px-3 py-1.5 font-bold flex items-center gap-1"
                  >
                    <span>Ver perfil</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>

                  {payerUser?.whatsapp && (
                    <a
                      href={buildWhatsAppUrl(
                        payerUser.whatsapp,
                        `Hola ${currentPayment.joinerName} (${currentPayment.joinerCode}) ♡ Te escribo de hyuneatelier sobre tu comprobante #${currentPayment.receiptNumber}:`
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="bg-[#d7f3ea] text-[#1c5946] px-3 py-1.5 font-bold flex items-center gap-1"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span>WhatsApp</span>
                    </a>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="border border-[#f9d8e6] bg-[#f9d8e6]/25 p-3.5">
                  <p className="text-[10px] font-bold text-[#7a2648] flex items-center gap-1">
                    <DollarSign className="w-3 h-3" />
                    <span>Monto del pago</span>
                  </p>
                  <p className="text-lg font-black text-[#141414] mt-0.5">
                    ${Number(currentPayment.amount).toFixed(2)} USD
                  </p>
                </div>

                <div className="border border-[#eaeaea] bg-[#fafafa] p-3.5">
                  <p className="text-[10px] font-bold text-[#666666] flex items-center gap-1">
                    <Calendar className="w-3 h-3" />
                    <span>Fecha de envío</span>
                  </p>
                  <p className="text-xs font-extrabold text-[#141414] mt-1">
                    {new Date(currentPayment.createdAt).toLocaleString("es-EC", {
                      day: "2-digit",
                      month: "short",
                      year: "numeric",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </p>
                </div>

                <div className="border border-[#eaeaea] bg-[#fafafa] p-3.5">
                  <p className="text-[10px] font-bold text-[#666666] flex items-center gap-1">
                    <User className="w-3 h-3" />
                    <span>Titular transferencia</span>
                  </p>
                  <p className="text-xs font-extrabold text-[#141414] mt-1 truncate">
                    {currentPayment.payerName}
                  </p>
                </div>
              </div>

              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-extrabold uppercase text-[#555555]">
                    Aplicación del pago ({includedRows.length})
                  </h4>
                  <span className="badge-pink text-[10px] font-extrabold px-2.5 py-0.5 rounded-full">
                    Total: ${Number(currentPayment.amount).toFixed(2)} USD
                  </span>
                </div>

                <div className="border border-[#eaeaea] divide-y divide-[#f2f2f2] bg-[#fafafa]/50">
                  {includedRows.length === 0 ? (
                    <p className="p-4 text-center text-[#888888]">
                      Abono general registrado a la cuenta de la joiner.
                    </p>
                  ) : (
                    includedRows.map((row) => (
                      <div
                        key={row.id}
                        className="p-3 flex items-center justify-between gap-3 bg-white"
                      >
                        <div className="flex items-center gap-2.5 min-w-0 flex-1">
                          <img
                            src={row.image}
                            alt={row.title}
                            className="w-9 h-11 object-contain border border-[#eaeaea] bg-[#fafafa]"
                          />
                          <div className="min-w-0">
                            <span
                              className={`${
                                row.source === "go" ? "badge-pink" : "badge-mint"
                              } text-[9px] font-bold uppercase px-1.5 py-0.5`}
                            >
                              {row.source === "go" ? "GO" : "SHOP"}
                            </span>
                            <p className="font-bold truncate mt-0.5">{row.title}</p>
                          </div>
                        </div>

                        <div className="flex items-center gap-3 flex-shrink-0">
                          <span className="font-extrabold">${row.applied.toFixed(2)} USD</span>
                          <span className="badge-mint text-[10px] font-bold px-2 py-0.5 rounded-full">
                            {row.applied >= row.total ? "✓ Pagar completo" : "Abono parcial"}
                          </span>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                <div className="border border-[#eaeaea] bg-[#fafafa] p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="font-extrabold">Comprobante de pago</span>
                    {currentPayment.receiptImage && (
                      <a
                        href={currentPayment.receiptImage}
                        target="_blank"
                        rel="noopener noreferrer"
                        download
                        className="text-[11px] font-bold text-[#7a2648] hover:underline flex items-center gap-1"
                      >
                        <Download className="w-3 h-3" />
                        <span>Descargar</span>
                      </a>
                    )}
                  </div>

                  <div className="relative bg-white border border-[#eaeaea] h-48 flex items-center justify-center p-2">
                    {currentPayment.receiptImage ? (
                      <>
                        <img
                          src={currentPayment.receiptImage}
                          alt="Comprobante"
                          className="max-h-full w-auto object-contain"
                        />
                        <button
                          type="button"
                          onClick={() => setZoomImage(currentPayment.receiptImage)}
                          className="absolute bottom-2 right-2 p-1.5 bg-white/95 border border-[#dcdcdc] hover:border-[#141414]"
                          title="Ampliar comprobante"
                        >
                          <Maximize2 className="w-3.5 h-3.5" />
                        </button>
                      </>
                    ) : (
                      <span className="text-[#888888]">Sin imagen adjunta</span>
                    )}
                  </div>
                </div>

                <div className="border border-[#eaeaea] bg-[#fafafa] p-3.5 flex flex-col justify-between space-y-2">
                  <div className="space-y-2">
                    <span className="font-extrabold flex items-center gap-1.5">
                      <MessageSquare className="w-3.5 h-3.5 text-[#7a2648]" />
                      <span>Nota de la joiner</span>
                    </span>
                    <div className="bg-white border border-[#eaeaea] p-3 text-[#444444] min-h-[110px]">
                      {currentPayment.notes ||
                        `Comprobante #${currentPayment.receiptNumber} enviado por ${currentPayment.payerName}.`}
                    </div>
                  </div>
                </div>
              </div>

              {currentPayment.status === "Pendiente" && (
                <div className="grid grid-cols-2 gap-3 pt-2 border-t border-[#f0f0f0]">
                  <button
                    type="button"
                    disabled={processing}
                    onClick={async () => {
                      setProcessing(true);
                      await onDecision(currentPayment, false);
                      setProcessing(false);
                    }}
                    className="border border-[#dcdcdc] bg-white hover:border-red-500 hover:text-red-600 py-3 font-bold flex items-center justify-center gap-1.5"
                  >
                    <X className="w-4 h-4" />
                    <span>Rechazar pago</span>
                  </button>

                  <button
                    type="button"
                    disabled={processing}
                    onClick={async () => {
                      setProcessing(true);
                      await onDecision(currentPayment, true);
                      setProcessing(false);
                    }}
                    className="bg-[#e89bb9] hover:bg-[#dc83a6] text-white py-3 font-extrabold flex items-center justify-center gap-1.5"
                  >
                    <Check className="w-4 h-4" />
                    <span>Confirmar pago</span>
                  </button>
                </div>
              )}
            </div>
          )}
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
            className="max-h-[90vh] max-w-[90vw] object-contain bg-white p-2"
          />
        </div>
      )}
    </div>
  );
}
