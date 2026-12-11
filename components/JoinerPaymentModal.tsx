"use client";

import React, { useState } from "react";
import { firebaseAuth } from "@/lib/firebaseClient";
import type { ClaimRecord } from "@/lib/types";
import PhotoUploader from "@/components/PhotoUploader";
import { X, Receipt, ShieldCheck, Wallet } from "lucide-react";

interface Props {
  claims: ClaimRecord[];
  creditBalance?: number;
  onClose: () => void;
  onSuccess: () => Promise<void>;
}

export default function JoinerPaymentModal({
  claims,
  creditBalance = 0,
  onClose,
  onSuccess,
}: Props) {
  const unpaidClaims = claims.filter((c) => c.totalPrice - c.amountPaid > 0);
  const availableCredit = Math.max(0, Number(creditBalance || 0));

  // Mapa de { claimId: montoQueLaJoinerDecideAbonar }
  const [selectedAmounts, setSelectedAmounts] = useState<Record<string, string>>({});
  const [useWalletCredit, setUseWalletCredit] = useState<boolean>(availableCredit > 0);
  const [payerName, setPayerName] = useState("");
  const [receiptNumber, setReceiptNumber] = useState("");
  const [receiptImage, setReceiptImage] = useState("");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  const toggleItem = (item: ClaimRecord) => {
    const pending = Math.max(0, item.totalPrice - item.amountPaid);
    setSelectedAmounts((prev) => {
      const copy = { ...prev };
      if (copy[item.id] !== undefined) {
        delete copy[item.id];
      } else {
        copy[item.id] = pending.toFixed(2);
      }
      return copy;
    });
  };

  const totalDeclared = Object.values(selectedAmounts).reduce(
    (sum, val) => sum + (Number(val) || 0),
    0
  );

  const creditUsed = useWalletCredit
    ? Math.min(availableCredit, totalDeclared)
    : 0;
  const amountToTransfer = Math.max(0, Number((totalDeclared - creditUsed).toFixed(2)));
  const remainingCredit = Math.max(0, Number((availableCredit - creditUsed).toFixed(2)));
  const fullyPaidByWallet = totalDeclared > 0 && amountToTransfer <= 0.001;

  const isPartial = unpaidClaims.some((it) => {
    const chosen = Number(selectedAmounts[it.id] || 0);
    const pending = Math.max(0, it.totalPrice - it.amountPaid);
    return chosen > 0 && chosen < pending;
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const user = firebaseAuth.currentUser;
    if (!user) return;
    setErrorMsg("");

    const allocations = Object.entries(selectedAmounts)
      .map(([claimId, val]) => ({ claimId, amount: Number(val) }))
      .filter((a) => a.amount > 0);

    if (allocations.length === 0) {
      setErrorMsg("Selecciona al menos un artículo e indica cuánto vas a abonar.");
      return;
    }

    if (!fullyPaidByWallet && !receiptImage.trim()) {
      setErrorMsg("Sube la foto de tu comprobante de transferencia por el saldo restante.");
      return;
    }

    setSubmitting(true);
    try {
      const token = await user.getIdToken();
      const res = await fetch("/api/payments", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          allocations,
          amount: Number(totalDeclared.toFixed(2)),
          creditUsed: Number(creditUsed.toFixed(2)),
          transferAmount: amountToTransfer,
          useWalletCredit: useWalletCredit && creditUsed > 0,
          isInstallment: isPartial,
          payerName:
            payerName.trim() || (fullyPaidByWallet ? "Saldo a favor (Billetera)" : ""),
          receiptNumber:
            receiptNumber.trim() || (fullyPaidByWallet ? `WALLET-${Date.now().toString().slice(-6)}` : ""),
          receiptImage: receiptImage.trim(),
          notes: notes.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Error al registrar comprobante.");
      } else {
        await onSuccess();
        onClose();
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white border border-[#eaeaea] w-full max-w-2xl p-6 space-y-5 my-8 text-xs">
        <div className="flex items-center justify-between border-b border-[#eaeaea] pb-3">
          <div className="flex items-center gap-2">
            <Receipt className="w-4 h-4 text-[#e89bb9]" />
            <h3 className="text-base font-extrabold uppercase">
              Seleccionar qué quiero pagar / abonar
            </h3>
          </div>
          <button type="button" onClick={onClose} className="p-1 text-[#666666] hover:text-black">
            <X className="w-5 h-5" />
          </button>
        </div>

        <p className="text-[#666666]">
          Marca cada artículo que deseas cubrir (puedes combinar ítems de distintos GOs y de
          Shop) y ajusta el monto si vas a realizar un abono parcial.
        </p>

        {errorMsg && (
          <div className="bg-red-50 border border-red-300 text-red-700 p-3 font-bold">
            {errorMsg}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Lista de artículos individuales seleccionables */}
          <div className="border border-[#eaeaea] divide-y divide-[#f0f0f0] max-h-64 overflow-y-auto">
            {unpaidClaims.length === 0 ? (
              <p className="p-6 text-center text-[#888888]">¡No tienes saldos pendientes!</p>
            ) : (
              unpaidClaims.map((it) => {
                const pending = Math.max(0, it.totalPrice - it.amountPaid);
                const checked = selectedAmounts[it.id] !== undefined;

                return (
                  <div
                    key={it.id}
                    className={`p-3 flex items-center justify-between gap-3 ${
                      checked ? "bg-[#f9d8e6]/20" : "bg-white"
                    }`}
                  >
                    <label className="flex items-center gap-3 min-w-0 flex-1 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleItem(it)}
                        className="w-4 h-4 accent-[#e89bb9]"
                      />
                      <img
                        src={it.itemImage}
                        alt={it.itemTitle}
                        className="w-9 h-11 object-contain border border-[#eaeaea] bg-[#fafafa]"
                      />
                      <div className="min-w-0">
                        <span
                          className={`${
                            it.source === "go" ? "badge-pink" : "badge-mint"
                          } text-[9px] font-bold uppercase px-1.5 py-0.5`}
                        >
                          {it.source === "go" ? "GO" : "SHOP"}
                        </span>
                        <p className="font-bold truncate mt-0.5">{it.itemTitle}</p>
                        <p className="text-[11px] text-[#777777]">
                          Saldo pendiente: <strong>${pending.toFixed(2)}</strong>
                        </p>
                      </div>
                    </label>

                    {checked && (
                      <div className="flex items-center gap-1.5 flex-shrink-0">
                        <span className="text-[11px] font-bold text-[#7a2648]">Abonar $</span>
                        <input
                          type="number"
                          step="0.01"
                          min="0.50"
                          max={pending}
                          required
                          value={selectedAmounts[it.id]}
                          onChange={(e) =>
                            setSelectedAmounts({
                              ...selectedAmounts,
                              [it.id]: e.target.value,
                            })
                          }
                          className="w-20 border border-[#e89bb9] bg-white px-2 py-1 font-extrabold text-right"
                        />
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>

          {/* Billetera / Saldo a favor disponible */}
          {availableCredit > 0 && (
            <div className="bg-[#d7f3ea]/50 border border-[#7ec8b0] rounded-xl p-3.5 space-y-2">
              <label className="flex items-center justify-between gap-3 cursor-pointer">
                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={useWalletCredit}
                    onChange={(e) => setUseWalletCredit(e.target.checked)}
                    className="w-4 h-4 accent-[#1c5946]"
                  />
                  <Wallet className="w-4 h-4 text-[#1c5946]" />
                  <span className="font-extrabold text-[#1c5946]">
                    Usar mi saldo a favor disponible (${availableCredit.toFixed(2)} USD)
                  </span>
                </div>
                <span className="font-black text-[#1c5946]">
                  -${creditUsed.toFixed(2)} USD
                </span>
              </label>
              <p className="text-[11px] text-[#1c5946]/90 pl-6">
                Saldo a favor restante tras este pago:{" "}
                <strong>${remainingCredit.toFixed(2)} USD</strong>
              </p>
            </div>
          )}

          {/* Resumen de montos */}
          <div className="bg-[#fafafa] border border-[#eaeaea] px-4 py-3 space-y-1">
            <div className="flex items-center justify-between">
              <span className="font-bold text-[#555555]">Total seleccionado a cubrir</span>
              <span className="text-base font-black text-[#141414]">
                ${totalDeclared.toFixed(2)} USD
              </span>
            </div>
            {creditUsed > 0 && (
              <div className="flex items-center justify-between text-[11px] text-[#1c5946] font-bold">
                <span>Descontado de saldo a favor</span>
                <span>-${creditUsed.toFixed(2)} USD</span>
              </div>
            )}
            <div className="flex items-center justify-between pt-1 border-t border-[#eaeaea]">
              <span className="font-bold text-[#555555]">Total a transferir</span>
              <span className="text-lg font-black text-[#7a2648]">
                ${amountToTransfer.toFixed(2)} USD
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-bold mb-1">Titular de la transferencia</label>
              <input
                type="text"
                required={!fullyPaidByWallet}
                placeholder={
                  fullyPaidByWallet
                    ? "Opcional (cubierto con saldo a favor)"
                    : "Nombre de quien transfirió"
                }
                value={payerName}
                onChange={(e) => setPayerName(e.target.value)}
                className="w-full border border-[#dcdcdc] px-3 py-2"
              />
            </div>

            <div>
              <label className="block font-bold mb-1">N.° de comprobante (único)</label>
              <input
                type="text"
                required={!fullyPaidByWallet}
                placeholder={
                  fullyPaidByWallet
                    ? "Opcional (cubierto con saldo a favor)"
                    : "Ej: 00482910"
                }
                value={receiptNumber}
                onChange={(e) => setReceiptNumber(e.target.value)}
                className="w-full border border-[#dcdcdc] px-3 py-2 uppercase font-bold"
              />
            </div>
          </div>

          <div className="space-y-2">
            <label className="block font-bold">
              Foto del comprobante{" "}
              {fullyPaidByWallet ? "(no requerida si cubre 100% con saldo a favor)" : ""}
            </label>
            <div className="flex flex-wrap items-center gap-3">
              <PhotoUploader
                label="Subir comprobante de mi galería"
                onUploaded={(url) => setReceiptImage(url)}
              />
              {receiptImage && (
                <span className="text-[11px] font-bold text-[#1c5946]">
                  ✓ Comprobante adjuntado correctamente
                </span>
              )}
            </div>
          </div>

          <div>
            <label className="block font-bold mb-1">Notas opcionales para Admin</label>
            <input
              type="text"
              placeholder="Ej: Transferencia desde Banco Pichincha..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full border border-[#dcdcdc] px-3 py-2"
            />
          </div>

          <div className="bg-[#d8ecfa]/40 border border-[#6ba5d6]/40 p-3 text-[11px] text-[#1e4e79] flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 flex-shrink-0" />
            <span>
              Tus saldos se actualizarán automáticamente en cuanto Admin verifique la recepción
              en cuenta o aplique tu saldo a favor.
            </span>
          </div>

          <button
            type="submit"
            disabled={submitting || totalDeclared <= 0}
            className="w-full bg-[#141414] hover:bg-[#333333] disabled:opacity-40 text-white font-extrabold uppercase tracking-wider py-3.5"
          >
            {submitting
              ? "Enviando comprobante..."
              : `Enviar solicitud de pago ($${amountToTransfer.toFixed(2)} a transferir)`}
          </button>
        </form>
      </div>
    </div>
  );
}
