"use client";

import React, { useState } from "react";
import { firebaseAuth } from "@/lib/firebaseClient";
import {
  ClaimRecord,
  ShipmentRequest,
  ShippingZone,
  SHIPPING_RATES,
  getWarehouseDaysLeft,
} from "@/lib/types";
import {
  Truck,
  Clock,
  AlertTriangle,
  Users,
  CheckCircle2,
  ArrowRight,
  ArrowLeft,
  Info,
  Package,
} from "lucide-react";

interface Props {
  uid: string;
  joinerCode: string;
  joinerName: string;
  defaultEmail: string;
  claims: ClaimRecord[];
  shipments: ShipmentRequest[];
  onRefresh: () => Promise<void>;
}

export default function JoinerWarehouseShipments({
  uid,
  joinerCode,
  joinerName,
  defaultEmail,
  claims,
  shipments,
  onRefresh,
}: Props) {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [hasExternalItems, setHasExternalItems] = useState(false);
  const [externalItemsDesc, setExternalItemsDesc] = useState("");
  const [waitForAll, setWaitForAll] = useState(false);
  const [zone, setZone] = useState<ShippingZone>("Quito");
  const [sharedWithCode, setSharedWithCode] = useState("");
  const [recipientName, setRecipientName] = useState(joinerName);
  const [cedula, setCedula] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState(defaultEmail);
  const [address, setAddress] = useState("");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [successMsg, setSuccessMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  const warehouseClaims = claims.filter((c) => c.status === "En bodega");

  const eligibleClaims = claims.filter((c) => {
    const total = Number(c.totalPrice || 0);
    const paid = Number(c.amountPaid || 0);
    const fullyPaid =
      c.status === "Pagado completo" ||
      (total > 0 && paid + 0.005 >= total);
    const ready =
      c.status === "En bodega" ||
      c.status === "Listo para envío" ||
      c.status === "Pagado completo";
    return fullyPaid && ready;
  });

  const toggleItem = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const baseShipping = SHIPPING_RATES[zone];
  const finalShipping = sharedWithCode.trim()
    ? Number((baseShipping / 2).toFixed(2))
    : baseShipping;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (selectedIds.length === 0 && !externalItemsDesc.trim()) return;

    const currentUser = firebaseAuth.currentUser;

    if (!currentUser || currentUser.uid !== uid) {
      setErrorMsg(
        "Tu sesión no está activa. Inicia sesión nuevamente para solicitar el envío."
      );
      return;
    }

    setSubmitting(true);
    setSuccessMsg("");
    setErrorMsg("");

    try {
      const fullNotes = [
        hasExternalItems && externalItemsDesc.trim()
          ? `Pedidos externos previos: ${externalItemsDesc.trim()}`
          : "",
        notes.trim(),
      ]
        .filter(Boolean)
        .join(" | ");

      const token = await currentUser.getIdToken();

      const res = await fetch("/api/shipments", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          claimIds: selectedIds,
          waitForAll,
          zone,
          sharedWithCode: sharedWithCode.trim().toUpperCase(),
          recipientName: recipientName.trim(),
          cedula: cedula.trim(),
          phone: phone.trim(),
          email: email.trim().toLowerCase(),
          address: address.trim(),
          notes: fullNotes,
        }),
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        throw new Error(
          data.error || "No se pudo registrar la solicitud de envío."
        );
      }

      setSelectedIds([]);
      setExternalItemsDesc("");
      setHasExternalItems(false);
      setSharedWithCode("");
      setNotes("");
      setStep(1);
      setSuccessMsg("¡Solicitud de envío enviada a HyuneAtelier ♡!");

      await onRefresh();
    } catch (error: any) {
      setErrorMsg(
        String(
          error?.message ||
            "No se pudo enviar la solicitud. Inténtalo nuevamente."
        )
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-[#eaeaea] rounded-2xl p-5 flex items-start gap-3">
        <Info className="w-5 h-5 text-[#e89bb9] flex-shrink-0 mt-0.5" />
        <div className="text-xs text-[#555555] space-y-1">
          <p className="font-extrabold text-[#141414]">
            ¿Cómo funciona tu Bodega y Envíos?
          </p>
          <p>
            Tus compras se guardan en bodega gratis hasta{" "}
            <strong>30 días</strong>. Puedes juntar varios pedidos en una sola
            caja o compartir envío con otra joiner usando su código (ej:{" "}
            <strong>HYU-002</strong>) para dividir el costo.
          </p>
        </div>
      </div>

      {warehouseClaims.length > 0 && (
        <div className="bg-white border border-[#eaeaea] rounded-2xl p-6 space-y-3">
          <h3 className="text-xs font-extrabold uppercase tracking-wider flex items-center gap-2">
            <Clock className="w-4 h-4 text-[#e89bb9]" />
            <span>
              Ítems actualmente en bodega ({warehouseClaims.length})
            </span>
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {warehouseClaims.map((c: any) => {
              const { daysLeft, isAbandoned } = getWarehouseDaysLeft(
                c.arrivedAtWarehouse
              );
              const title =
                c.itemTitle || c.title || c.productTitle || "Ítem";

              return (
                <div
                  key={c.id}
                  className={`border rounded-xl p-3.5 text-xs flex items-center justify-between ${
                    isAbandoned
                      ? "border-red-300 bg-red-50/40"
                      : "border-[#eaeaea] bg-[#fafafa]"
                  }`}
                >
                  <div>
                    <p className="font-bold">{title}</p>
                    <p className="text-[11px] text-[#777777]">
                      {c.joinerCode}
                    </p>
                  </div>

                  {isAbandoned ? (
                    <span className="bg-red-100 text-red-700 font-bold text-[10px] px-2.5 py-1 rounded-full flex items-center gap-1">
                      <AlertTriangle className="w-3 h-3" />
                      <span>+30 días</span>
                    </span>
                  ) : (
                    <span className="bg-[#d7f3ea] text-[#1c5946] font-bold text-[10px] px-2.5 py-1 rounded-full">
                      {daysLeft} días gratis
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div className="bg-white border border-[#eaeaea] rounded-2xl p-6 sm:p-8 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#f0f0f0] pb-4">
          <h3 className="text-sm font-extrabold uppercase tracking-wider flex items-center gap-2">
            <Truck className="w-4 h-4 text-[#e89bb9]" />
            <span>Solicitar Envío Nacional</span>
          </h3>
          <span className="bg-[#d7f3ea] text-[#1c5946] text-[10px] font-extrabold uppercase px-3 py-1 rounded-full">
            Bodega · Máx. 30 días
          </span>
        </div>

        <div className="grid grid-cols-3 gap-2 border-b border-[#f0f0f0] pb-5">
          {[
            { num: 1, label: "Selección" },
            { num: 2, label: "Modalidad" },
            { num: 3, label: "Dirección" },
          ].map((s) => (
            <div
              key={s.num}
              className="flex flex-col items-center text-center gap-1"
            >
              <div
                className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-extrabold ${
                  step >= s.num
                    ? "bg-[#e89bb9] text-white"
                    : "bg-[#f0f0f0] text-[#888888]"
                }`}
              >
                {s.num}
              </div>
              <span
                className={`text-[11px] font-bold ${
                  step >= s.num ? "text-[#141414]" : "text-[#888888]"
                }`}
              >
                {s.label}
              </span>
            </div>
          ))}
        </div>

        {successMsg && (
          <div className="bg-[#d7f3ea] border border-[#68b89e] rounded-xl p-3 text-xs font-bold text-[#1c5946] flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4" />
            <span>{successMsg}</span>
          </div>
        )}

        {errorMsg && (
          <div className="bg-red-50 border border-red-200 rounded-xl p-3 text-xs font-bold text-red-700 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4" />
            <span>{errorMsg}</span>
          </div>
        )}

        {step === 1 && (
          <div className="space-y-4">
            <p className="text-xs font-extrabold uppercase tracking-wider text-[#555555]">
              Selecciona tus pedidos / ítems ({selectedIds.length} elegidos)
            </p>

            {eligibleClaims.length === 0 ? (
              <div className="bg-[#fafafa] border border-[#eaeaea] rounded-xl p-5 text-xs text-[#666666]">
                Aún no tienes ítems listos en bodega web, pero puedes marcar
                abajo si tienes pedidos previos.
              </div>
            ) : (
              <div className="space-y-2.5">
                {eligibleClaims.map((c: any) => {
                  const checked = selectedIds.includes(c.id);
                  const displayTitle =
                    c.itemTitle ||
                    c.title ||
                    c.productTitle ||
                    "Artículo comprado";
                  const displayQty = Number(c.quantity ?? c.qty ?? 1) || 1;
                  const displayImg = c.itemImage || c.image || "";
                  const displayPrice = Number(c.totalPrice ?? c.price ?? 0);

                  return (
                    <label
                      key={c.id}
                      className={`flex items-center justify-between gap-3 p-3.5 border rounded-2xl cursor-pointer transition-colors ${
                        checked
                          ? "border-[#e89bb9] bg-[#f9d8e6]/20"
                          : "border-[#eaeaea] bg-white hover:bg-[#fafafa]"
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleItem(c.id)}
                          className="accent-[#e89bb9] w-4 h-4 flex-shrink-0"
                        />

                        {displayImg ? (
                          <img
                            src={displayImg}
                            alt={displayTitle}
                            onError={(e) => {
                              (
                                e.currentTarget as HTMLImageElement
                              ).style.display = "none";
                            }}
                            className="w-11 h-12 rounded-xl object-contain border border-[#eaeaea] bg-[#fafafa] flex-shrink-0"
                          />
                        ) : (
                          <div className="w-11 h-12 rounded-xl bg-[#f9d8e6]/50 text-[#7a2648] text-[9px] font-extrabold flex items-center justify-center flex-shrink-0">
                            {c.source === "go" ? "GO" : "SHOP"}
                          </div>
                        )}

                        <div className="min-w-0">
                          <p className="text-xs font-extrabold text-[#141414] truncate">
                            {displayTitle}
                          </p>
                          <p className="text-[11px] text-[#666666]">
                            Cant: {displayQty} · $
                            {displayPrice.toFixed(2)} USD
                          </p>
                        </div>
                      </div>

                      <span className="bg-[#d8ecfa] text-[#1e4e79] text-[10px] font-extrabold px-2.5 py-0.5 rounded-full flex-shrink-0">
                        {c.status}
                      </span>
                    </label>
                  );
                })}
              </div>
            )}

            <div className="bg-[#fafafa] border border-[#eaeaea] rounded-xl p-4 space-y-2.5">
              <label className="flex items-center gap-2 text-xs font-bold cursor-pointer">
                <input
                  type="checkbox"
                  checked={hasExternalItems}
                  onChange={(e) => setHasExternalItems(e.target.checked)}
                />
                <span>
                  ¿Tienes pedidos anteriores fuera de la web para juntar?
                </span>
              </label>

              {hasExternalItems && (
                <textarea
                  rows={2}
                  value={externalItemsDesc}
                  onChange={(e) => setExternalItemsDesc(e.target.value)}
                  placeholder="Ej: Photocard Hyunjin Maxident + álbum previo..."
                  className="w-full border border-[#dcdcdc] bg-white rounded-lg px-3 py-2 text-xs"
                />
              )}
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={() => setStep(2)}
                disabled={
                  selectedIds.length === 0 && !externalItemsDesc.trim()
                }
                className="bg-[#e89bb9] hover:bg-[#dc84a7] disabled:opacity-40 text-white rounded-xl px-6 py-3 text-xs font-extrabold uppercase tracking-wider flex items-center gap-2"
              >
                <span>Siguiente</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-5 text-xs">
            <div className="space-y-2">
              <p className="font-extrabold uppercase tracking-wider text-[#555555]">
                Modalidad de despacho
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setWaitForAll(false)}
                  className={`border rounded-xl p-4 text-left transition-colors ${
                    !waitForAll
                      ? "border-[#e89bb9] bg-[#f9d8e6]/25"
                      : "border-[#eaeaea] bg-white"
                  }`}
                >
                  <p className="font-extrabold">
                    Enviar lo que ya está en bodega
                  </p>
                  <p className="text-[11px] text-[#666666] mt-0.5">
                    Despacho inmediato de los ítems seleccionados.
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setWaitForAll(true)}
                  className={`border rounded-xl p-4 text-left transition-colors ${
                    waitForAll
                      ? "border-[#e89bb9] bg-[#f9d8e6]/25"
                      : "border-[#eaeaea] bg-white"
                  }`}
                >
                  <p className="font-extrabold">
                    Esperar a que lleguen mis otros GOs
                  </p>
                  <p className="text-[11px] text-[#666666] mt-0.5">
                    Reservar espacio hasta completar más pedidos (máx. 30 días).
                  </p>
                </button>
              </div>
            </div>

            <div className="space-y-2">
              <p className="font-extrabold uppercase tracking-wider text-[#555555]">
                Zona de destino (Servientrega)
              </p>

              <div className="grid grid-cols-3 gap-2.5">
                {(["Quito", "Provincia", "Selva"] as ShippingZone[]).map(
                  (z) => (
                    <button
                      key={z}
                      type="button"
                      onClick={() => setZone(z)}
                      className={`border rounded-xl py-3 px-2 text-center transition-colors ${
                        zone === z
                          ? "border-[#141414] bg-[#141414] text-white"
                          : "border-[#eaeaea] bg-white"
                      }`}
                    >
                      <p className="font-bold">{z}</p>
                      <p className="text-[11px] font-extrabold mt-0.5">
                        ${SHIPPING_RATES[z].toFixed(2)}
                      </p>
                    </button>
                  )
                )}
              </div>
            </div>

            <div className="bg-[#fafafa] border border-[#eaeaea] rounded-xl p-4 space-y-2">
              <label className="text-[11px] font-extrabold uppercase tracking-wider flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5 text-[#7a2648]" />
                <span>
                  Compartir envío con otra Joiner (Opcional · 50/50)
                </span>
              </label>

              <input
                type="text"
                value={sharedWithCode}
                onChange={(e) => setSharedWithCode(e.target.value)}
                placeholder="Ingresa código HYU-XXX de tu amiga..."
                className="w-full border border-[#dcdcdc] bg-white rounded-lg px-3 py-2 text-xs uppercase"
              />

              <p className="text-[11px] font-bold text-[#7a2648]">
                Costo estimado para ti: ${finalShipping.toFixed(2)} USD
              </p>
            </div>

            <div className="flex items-center justify-between pt-2">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="border border-[#dcdcdc] rounded-xl px-4 py-2.5 text-xs font-bold flex items-center gap-1.5"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Atrás</span>
              </button>

              <button
                type="button"
                onClick={() => setStep(3)}
                className="bg-[#e89bb9] hover:bg-[#dc84a7] text-white rounded-xl px-6 py-2.5 text-xs font-extrabold uppercase tracking-wider flex items-center gap-2"
              >
                <span>Siguiente</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {step === 3 && (
          <form onSubmit={handleSubmit} className="space-y-4 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-bold mb-1">
                  Nombre completo destinatario
                </label>
                <input
                  type="text"
                  required
                  value={recipientName}
                  onChange={(e) => setRecipientName(e.target.value)}
                  className="w-full border border-[#dcdcdc] rounded-xl px-3 py-2"
                />
              </div>

              <div>
                <label className="block font-bold mb-1">Cédula / RUC</label>
                <input
                  type="text"
                  required
                  value={cedula}
                  onChange={(e) => setCedula(e.target.value)}
                  className="w-full border border-[#dcdcdc] rounded-xl px-3 py-2"
                />
              </div>

              <div>
                <label className="block font-bold mb-1">
                  Celular WhatsApp
                </label>
                <input
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full border border-[#dcdcdc] rounded-xl px-3 py-2"
                />
              </div>

              <div>
                <label className="block font-bold mb-1">
                  Correo electrónico
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full border border-[#dcdcdc] rounded-xl px-3 py-2"
                />
              </div>
            </div>

            <div>
              <label className="block font-bold mb-1">
                Dirección exacta o agencia Servientrega
              </label>
              <textarea
                rows={2}
                required
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Ciudad, sector, calles principales y referencia..."
                className="w-full border border-[#dcdcdc] rounded-xl px-3 py-2"
              />
            </div>

            <div>
              <label className="block font-bold mb-1">
                Notas adicionales (Opcional)
              </label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full border border-[#dcdcdc] rounded-xl px-3 py-2"
              />
            </div>

            <div className="bg-[#f9d8e6]/30 border border-[#e89bb9] rounded-xl p-3.5 flex items-center justify-between">
              <span className="font-bold">Total envío ({zone}):</span>
              <span className="text-base font-black text-[#7a2648]">
                ${finalShipping.toFixed(2)} USD
              </span>
            </div>

            <div className="flex items-center justify-between pt-2">
              <button
                type="button"
                onClick={() => setStep(2)}
                className="border border-[#dcdcdc] rounded-xl px-4 py-2.5 text-xs font-bold flex items-center gap-1.5"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Atrás</span>
              </button>

              <button
                type="submit"
                disabled={submitting}
                className="bg-[#141414] hover:bg-[#e89bb9] hover:text-[#141414] text-white rounded-xl px-6 py-3 text-xs font-extrabold uppercase tracking-wider transition-colors"
              >
                {submitting
                  ? "Enviando solicitud..."
                  : "Confirmar Solicitud de Envío ♡"}
              </button>
            </div>
          </form>
        )}
      </div>

      {shipments.length > 0 && (
        <div className="bg-white border border-[#eaeaea] rounded-2xl p-6 space-y-3">
          <h3 className="text-xs font-extrabold uppercase tracking-wider flex items-center gap-2">
            <Package className="w-4 h-4 text-[#e89bb9]" />
            <span>Mis solicitudes de envío ({shipments.length})</span>
          </h3>

          <div className="space-y-2.5">
            {shipments.map((s) => (
              <div
                key={s.id}
                className="border border-[#eaeaea] rounded-xl p-3.5 flex items-center justify-between text-xs"
              >
                <div>
                  <p className="font-extrabold">
                    {s.zone} · $
                    {Number(s.shippingCost || 0).toFixed(2)} USD
                  </p>
                  <p className="text-[11px] text-[#666666]">{s.address}</p>
                </div>

                <span className="bg-[#d7f3ea] text-[#1c5946] font-extrabold text-[10px] px-3 py-1 rounded-full">
                  {s.status}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
