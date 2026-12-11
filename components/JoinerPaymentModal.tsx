"use client";

import React, { useState } from "react";
import { firebaseAuth } from "@/lib/firebaseClient";
import type { ClaimRecord, PaymentStageKey } from "@/lib/types";
import PhotoUploader from "@/components/PhotoUploader";
import { X, Receipt, ShieldCheck, Wallet } from "lucide-react";

interface Props {
  claims: ClaimRecord[];
  creditBalance?: number;
  onClose: () => void;
  onSuccess: () => Promise<void>;
}

interface StageOption {
  stage: PaymentStageKey;
  label: string;
  pending: number;
}

interface SelectionEntry {
  stage: PaymentStageKey;
  amount: string;
}

function getClaimStageOptions(claim: ClaimRecord): StageOption[] {
  const ps = claim.paymentStages;
  if (!ps) {
    const pending = Math.max(0, Number(claim.totalPrice || 0) - Number(claim.amountPaid || 0));
    return pending > 0
      ? [{ stage: "stage1", label: "P1 - Inicial", pending }]
      : [];
  }

  const ordered: Array<{ key: PaymentStageKey; fallbackLabel: string }> = [
    { key: "stage1", fallbackLabel: "P1 - Inicial" },
    { key: "stage2", fallbackLabel: "P2 - Traída y Fees/Impuestos" },
    { key: "stage3", fallbackLabel: "P3 - Ruta EE. UU. -> Ecuador" },
  ];

  const options: StageOption[] = [];
  for (const item of ordered) {
    const st = ps[item.key];
    if (!st || !st.enabled) continue;
    const pending = Math.max(
      0,
      Number((Number(st.amount || 0) - Number(st.paid || 0)).toFixed(2))
    );
    if (pending > 0) {
      options.push({
        stage: item.key,
        label: st.label || item.fallbackLabel,
        pending,
      });
    }
  }

  if (options.length === 0) {
    const fallbackPending = Math.max(
      0,
      Number((Number(claim.totalPrice || 0) - Number(claim.amountPaid || 0)).toFixed(2))
    );
    if (fallbackPending > 0) {
      options.push({
        stage: "stage1",
        label: ps.stage1?.label || "P1 - Inicial",
        pending: fallbackPending,
      });
    }
  }

  return options;
}

export default function JoinerPaymentModal({
  claims,
  creditBalance = 0,
  onClose,
  onSuccess,
}: Props) {
  const payableItems = claims
    .map((claim) => {
      const stageOptions = getClaimStageOptions(claim);
      const totalPending = stageOptions.reduce((sum, s) => sum + s.pending, 0);
      return { claim, stageOptions, totalPending };
    })
    .filter((entry) => entry.totalPending > 0);

  const availableCredit = Math.max(0, Number(creditBalance || 0));

  const [selections, setSelections] = useState<Record<string, SelectionEntry>>({});
  const [useWalletCredit, setUseWalletCredit] = useState<boolean>(availableCredit > 0);
  const [payerName, setPayerName] = useState("");
  const [receiptNumber, setReceiptNumber] = useState("");
  const [receiptImage, setReceiptImage] = useState("");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  const toggleItem = (claim: ClaimRecord, stageOptions: StageOption[]) => {
    setSelections((prev) => {
      const copy = { ...prev };
      if (copy[claim.id] !== undefined) {
        delete copy[claim.id];
      } else if (stageOptions.length > 0) {
        const first = stageOptions[0];
        copy[claim.id] = {
          stage: first.stage,
          amount: first.pending.toFixed(2),
        };
      }
      return copy;
    });
  };

  const handleStageChange = (
    claimId: string,
    newStage: PaymentStageKey,
    stageOptions: StageOption[]
  ) => {
    const found = stageOptions.find((s) => s.stage === newStage);
    setSelections((prev) => ({
      ...prev,
      [claimId]: {
        stage: newStage,
        amount: found ? found.pending.toFixed(2) : "0.00",
      },
    }));
  };

  const totalDeclared = Object.values(selections).reduce(
    (sum, entry) => sum + (Number(entry?.amount) || 0),
    0
  );

  const creditUsed = useWalletCredit
    ? Math.min(availableCredit, totalDeclared)
    : 0;
  const amountToTransfer = Math.max(
    0,
    Number((totalDeclared - creditUsed).toFixed(2))
  );
  const remainingCredit = Math.max(
    0,
    Number((availableCredit - creditUsed).toFixed(2))
  );
  const fullyPaidByWallet = totalDeclared > 0 && amountToTransfer <= 0.001;

  const isPartial = payableItems.some(({ claim, stageOptions }) => {
    const sel = selections[claim.id];
    if (!sel) return false;
    const chosen = Number(sel.amount || 0);
    const stageObj = stageOptions.find((s) => s.stage === sel.stage);
    const stagePending = stageObj ? stageObj.pending : 0;
    return chosen > 0 && chosen < stagePending;
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const user = firebaseAuth.currentUser;
    if (!user) return;
    setErrorMsg("");

    const allocations = Object.entries(selections)
      .map(([claimId, entry]) => ({
        claimId,
        stage: entry.stage,
        amount: Number(entry.amount),
      }))
      .filter((a) => a.amount > 0);

    if (allocations.length === 0) {
      setErrorMsg(
        "Selecciona al menos un artículo y su etapa e indica cuánto vas a abonar."
      );
      return;
    }

    if (!fullyPaidByWallet && !receiptImage.trim()) {
      setErrorMsg(
        "Sube la foto de tu comprobante de transferencia por el saldo restante."
      );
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
          stage: allocations[0]?.stage,
          amount: Number(totalDeclared.toFixed(2)),
          creditUsed: Number(creditUsed.toFixed(2)),
          transferAmount: amountToTransfer,
          useWalletCredit: useWalletCredit && creditUsed > 0,
          isInstallment: isPartial,
          payerName:
            payerName.trim() ||
            (fullyPaidByWallet ? "Saldo a favor (Billetera)" : ""),
          receiptNumber:
            receiptNumber.trim() ||
            (fullyPaidByWallet
              ? `WALLET-${Date.now().toString().slice(-6)}`
              : ""),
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
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
      <div className="bg-white border border-[#eaeaea] rounded-3xl w-full max-w-2xl p-5 sm:p-6 space-y-4 my-6 text-xs">
        <div className="flex items-center justify-between border-b border-[#eaeaea] pb-3">
          <div className="flex items-center gap-2">
            <Receipt className="w-4 h-4 text-[#e89bb9]" />
            <h3 className="text-sm sm:text-base font-extrabold uppercase">
              Seleccionar etapa y monto a pagar
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-[#666666] hover:text-black"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <p className="text-[#666666]">
          Elige el ítem y la etapa pendiente que deseas cubrir (P1 inicial, P2
          traída/fees o P3 ruta EE. UU. → Ecuador si aplica). Puedes abonar por
          partes.
        </p>

        {errorMsg && (
          <div className="bg-red-50 border border-red-300 text-red-700 rounded-xl p-3 font-bold">
            {errorMsg}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="border border-[#eaeaea] rounded-2xl divide-y divide-[#f0f0f0] max-h-72 overflow-y-auto">
            {payableItems.length === 0 ? (
              <p className="p-6 text-center text-[#888888]">
                ¡No tienes saldos pendientes en ninguna etapa!
              </p>
            ) : (
              payableItems.map(({ claim, stageOptions }) => {
                const sel = selections[claim.id];
                const checked = sel !== undefined;
                const activeStageObj =
                  stageOptions.find((s) => s.stage === sel?.stage) ||
                  stageOptions[0];
                const maxAllowed = activeStageObj ? activeStageObj.pending : 0;

                return (
                  <div
                    key={claim.id}
                    className={`p-3 space-y-2.5 ${
                      checked ? "bg-[#f9d8e6]/20" : "bg-white"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <label className="flex items-start gap-3 min-w-0 flex-1 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleItem(claim, stageOptions)}
                          className="w-4 h-4 accent-[#e89bb9] mt-1 flex-shrink-0"
                        />
                        <img
                          src={claim.itemImage}
                          alt={claim.itemTitle}
                          className="w-10 h-12 object-contain rounded-lg border border-[#eaeaea] bg-[#fafafa] flex-shrink-0"
                        />
                        <div className="min-w-0">
                          <span
                            className={`${
                              claim.source === "go"
                                ? "bg-[#f9d8e6] text-[#7a2648]"
                                : "bg-[#d7f3ea] text-[#1c5946]"
                            } text-[9px] font-extrabold uppercase px-2 py-0.5 rounded-full`}
                          >
                            {claim.source === "go" ? "GO" : "SHOP"}
                          </span>
                          <p className="font-bold truncate mt-1">
                            {claim.itemTitle}
                          </p>
                          <div className="flex flex-wrap gap-1.5 mt-1">
                            {stageOptions.map((st) => (
                              <span
                                key={st.stage}
                                className="text-[10px] bg-[#fafafa] border border-[#eaeaea] rounded-full px-2 py-0.5 text-[#555555]"
                              >
                                {st.label}:{" "}
                                <strong>${st.pending.toFixed(2)}</strong>
                              </span>
                            ))}
                          </div>
                        </div>
                      </label>
                    </div>

                    {checked && (
                      <div className="pl-7 flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1">
                        <div className="flex items-center gap-1.5">
                          <span className="text-[11px] font-bold text-[#555555]">
                            Etapa:
                          </span>
                          <select
                            value={sel.stage}
                            onChange={(e) =>
                              handleStageChange(
                                claim.id,
                                e.target.value as PaymentStageKey,
                                stageOptions
                              )
                            }
                            className="bg-white border border-[#dcdcdc] rounded-lg px-2 py-1 text-[11px] font-bold"
                          >
                            {stageOptions.map((st) => (
                              <option key={st.stage} value={st.stage}>
                                {st.label} (Pend. ${st.pending.toFixed(2)})
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="flex items-center gap-1.5 flex-shrink-0">
                          <span className="text-[11px] font-bold text-[#7a2648]">
                            Abonar $
                          </span>
                          <input
                            type="number"
                            step="0.01"
                            min="0.50"
                            max={maxAllowed}
                            required
                            value={sel.amount}
                            onChange={(e) =>
                              setSelections((prev) => ({
                                ...prev,
                                [claim.id]: {
                                  ...prev[claim.id],
                                  amount: e.target.value,
                                },
                              }))
                            }
                            className="w-24 border border-[#e89bb9] bg-white rounded-lg px-2 py-1 font-extrabold text-right"
                          />
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>

          {availableCredit > 0 && (
            <div className="bg-[#d7f3ea]/50 border border-[#7ec8b0] rounded-2xl p-3.5 space-y-2">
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
                    Usar mi saldo a favor disponible ($
                    {availableCredit.toFixed(2)} USD)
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

          <div className="bg-[#fafafa] border border-[#eaeaea] rounded-2xl px-4 py-3 space-y-1">
            <div className="flex items-center justify-between">
              <span className="font-bold text-[#555555]">
                Total seleccionado a cubrir
              </span>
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
              <span className="font-bold text-[#555555]">
                Total a transferir
              </span>
              <span className="text-lg font-black text-[#7a2648]">
                ${amountToTransfer.toFixed(2)} USD
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-bold mb-1">
                Titular de la transferencia
              </label>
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
                className="w-full border border-[#dcdcdc] rounded-xl px-3 py-2"
              />
            </div>

            <div>
              <label className="block font-bold mb-1">
                N.° de comprobante (único)
              </label>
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
                className="w-full border border-[#dcdcdc] rounded-xl px-3 py-2 uppercase font-bold"
              />
            </div>
          </div>

          <div className="space-y-2">
            <label className="block font-bold">
              Foto del comprobante{" "}
              {fullyPaidByWallet
                ? "(no requerida si cubre 100% con saldo a favor)"
                : ""}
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
            <label className="block font-bold mb-1">
              Notas opcionales para Admin
            </label>
            <input
              type="text"
              placeholder="Ej: Abono P2 traída desde Banco Pichincha..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full border border-[#dcdcdc] rounded-xl px-3 py-2"
            />
          </div>

          <div className="bg-[#d8ecfa]/40 border border-[#6ba5d6]/40 rounded-2xl p-3 text-[11px] text-[#1e4e79] flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 flex-shrink-0" />
            <span>
              Tu abono se acreditará en la etapa seleccionada en cuanto Admin
              verifique la recepción en cuenta o aplique tu saldo a favor.
            </span>
          </div>

          <button
            type="submit"
            disabled={submitting || totalDeclared <= 0}
            className="w-full bg-[#141414] hover:bg-[#333333] disabled:opacity-40 text-white rounded-full font-extrabold uppercase tracking-wider py-3.5"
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
