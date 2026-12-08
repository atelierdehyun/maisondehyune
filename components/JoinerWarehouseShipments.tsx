"use client";

import React, { useState } from "react";
import { firebaseAuth } from "@/lib/firebaseClient";
import type { ClaimRecord, ShipmentRequest } from "@/lib/types";
import {
  Package,
  Truck,
  Users,
  User,
  CheckCircle2,
  MapPin,
  PlusCircle,
  Clock,
} from "lucide-react";

interface Props {
  claims: ClaimRecord[];
  shipments: ShipmentRequest[];
  onSuccess: () => Promise<void>;
}

const ZONES = [
  { id: "Quito", label: "Quito", price: 3.5 },
  { id: "Provincia", label: "Provincia (Resto del país)", price: 6.5 },
  { id: "Selva / Galápagos", label: "Región Amazónica / Galápagos", price: 7.5 },
];

export default function JoinerWarehouseShipments({
  claims,
  shipments,
  onSuccess,
}: Props) {
  // Todo ítem pagado que aún no ha sido enviado pasa automáticamente a Bodega
  const warehouseItems = claims.filter(
    (c) =>
      c.status !== "Enviado" &&
      (c.amountPaid >= c.totalPrice || c.status.toLowerCase() === "pagado")
  );

  // Consolidación: qué ítems elige enviar ahora (por defecto todos los de bodega)
  const [selectedIds, setSelectedIds] = useState<string[]>(
    warehouseItems.map((i) => i.id)
  );
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [shipMode, setShipMode] = useState<"personal" | "shared">("personal");
  const [sharedCode, setSharedCode] = useState("");
  const [zone, setZone] = useState(ZONES[0]);

  // Datos destinatario
  const [recipientName, setRecipientName] = useState("");
  const [recipientIdNumber, setRecipientIdNumber] = useState("");
  const [recipientPhone, setRecipientPhone] = useState("");
  const [address, setAddress] = useState("");
  const [notes, setNotes] = useState("");

  // Ítems comprados ANTES o FUERA de la página
  const [hasExternalItems, setHasExternalItems] = useState(false);
  const [externalItemsDesc, setExternalItemsDesc] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState("");

  const toggleSelectItem = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

    const handleRequestShipment = async (e: React.FormEvent) => {
    e.preventDefault();
    const user = firebaseAuth.currentUser;
    if (!user) {
      setFeedback("Debes iniciar sesión para solicitar el envío.");
      return;
    }

    if (selectedIds.length === 0 && !externalItemsDesc.trim()) {
      setFeedback("Selecciona al menos un artículo de tu bodega o detalla tus ítems externos.");
      return;
    }

    setSubmitting(true);
    setFeedback("");
    try {
      const token = await user.getIdToken();
      const combinedNotes = [
        notes.trim(),
        hasExternalItems && externalItemsDesc.trim()
          ? `ÍTEMS PREVIOS / FUERA DE WEB: ${externalItemsDesc.trim()}`
          : "",
      ]
        .filter(Boolean)
        .join(" | ");

      const res = await fetch("/api/shipments", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          claimIds: selectedIds,
          zone: zone.id,
          shippingCost: zone.price,
          recipientName: recipientName.trim(),
          recipientIdNumber: recipientIdNumber.trim(),
          recipientPhone: recipientPhone.trim(),
          address: address.trim(),
          sharedWithCode: shipMode === "shared" ? sharedCode.trim().toUpperCase() : "",
          notes: combinedNotes,
        }),
      });

      const rawText = await res.text();
      let data: any = {};
      try {
        data = rawText ? JSON.parse(rawText) : {};
      } catch {}

      if (!res.ok) {
        setFeedback(data.error || `Error al enviar (${res.status}). Intenta de nuevo.`);
      } else {
        setFeedback("¡Solicitud de envío registrada! Ya aparece en la bandeja de Admin ♡");
        setStep(1);
        setSelectedIds([]);
        setExternalItemsDesc("");
        try {
          await onSuccess();
        } catch {}
      }
    } catch (err: any) {
      setFeedback(err?.message || "Error de conexión al confirmar envío.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="border border-[#eaeaea] bg-white p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-extrabold flex items-center gap-2">
            <Package className="w-5 h-5 text-[#e89bb9]" />
            <span>Mi Bodega &amp; Consolidación de Envíos</span>
          </h2>
          <p className="text-xs text-[#666666] mt-0.5">
            Todo artículo pagado pasa aquí automáticamente (30 días gratis). Elige qué enviar hoy
            y qué dejar guardado.
          </p>
        </div>

        <div className="flex items-center gap-2 text-xs font-extrabold">
          {[1, 2, 3].map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => setStep(n as any)}
              className={`px-3 py-1.5 rounded-full border ${
                step === n
                  ? "bg-[#f9d8e6] border-[#e89bb9] text-[#7a2648]"
                  : "bg-[#fafafa] border-[#eaeaea] text-[#777777]"
              }`}
            >
              {n === 1 ? "1. Artículos" : n === 2 ? "2. Tipo de envío" : "3. Dirección y resumen"}
            </button>
          ))}
        </div>
      </div>

      {feedback && (
        <div className="bg-[#d7f3ea] border border-[#68b89e] text-[#1c5946] px-4 py-3 text-xs font-bold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" />
          <span>{feedback}</span>
        </div>
      )}

      {step === 1 && (
        <div className="border border-[#eaeaea] bg-white p-6 space-y-5 text-xs">
          <div className="flex items-center justify-between border-b border-[#f0f0f0] pb-3">
            <div>
              <h3 className="text-sm font-extrabold">
                Selecciona los artículos de tu bodega ({warehouseItems.length} disponibles)
              </h3>
              <p className="text-[#777777]">
                Marca solo lo que deseas incluir en este paquete; el resto seguirá en tu bodega.
              </p>
            </div>
            {warehouseItems.length > 0 && (
              <button
                type="button"
                onClick={() =>
                  setSelectedIds(
                    selectedIds.length === warehouseItems.length
                      ? []
                      : warehouseItems.map((i) => i.id)
                  )
                }
                className="text-[#7a2648] font-bold underline"
              >
                {selectedIds.length === warehouseItems.length
                  ? "Desmarcar todos"
                  : "Seleccionar todos"}
              </button>
            )}
          </div>

          {warehouseItems.length === 0 ? (
            <div className="bg-[#fafafa] border border-[#eaeaea] p-8 text-center text-[#777777]">
              Aún no tienes artículos pagados en bodega. Apenas pagues un ítem aparecerá aquí.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {warehouseItems.map((it) => {
                const checked = selectedIds.includes(it.id);
                return (
                  <label
                    key={it.id}
                    className={`border p-3 flex items-center gap-3 cursor-pointer transition-all ${
                      checked
                        ? "border-[#e89bb9] bg-[#f9d8e6]/20"
                        : "border-[#eaeaea] bg-white"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleSelectItem(it.id)}
                      className="w-4 h-4 accent-[#e89bb9]"
                    />
                    <img
                      src={it.itemImage}
                      alt={it.itemTitle}
                      className="w-11 h-12 object-contain border border-[#eaeaea] bg-[#fafafa]"
                    />
                    <div className="min-w-0 flex-1">
                      <span
                        className={`${
                          it.source === "go" ? "badge-pink" : "badge-mint"
                        } text-[9px] font-bold uppercase px-1.5 py-0.5`}
                      >
                        {it.source === "go" ? "GO" : "SHOP"}
                      </span>
                      <p className="font-extrabold truncate mt-0.5">{it.itemTitle}</p>
                      <p className="text-[10px] text-[#1c5946] font-bold">✓ En bodega listo</p>
                    </div>
                  </label>
                );
              })}
            </div>
          )}

          <div className="border-t border-[#f0f0f0] pt-4 space-y-2.5">
            <label className="flex items-center gap-2 font-extrabold text-[#1e4e79] cursor-pointer">
              <input
                type="checkbox"
                checked={hasExternalItems}
                onChange={(e) => setHasExternalItems(e.target.checked)}
                className="w-4 h-4 accent-[#6ba5d6]"
              />
              <PlusCircle className="w-4 h-4" />
              <span>
                Incluir también cosas que pedí ANTES o FUERA de esta página (IG / WhatsApp)
              </span>
            </label>

            {hasExternalItems && (
              <textarea
                rows={2}
                required
                value={externalItemsDesc}
                onChange={(e) => setExternalItemsDesc(e.target.value)}
                placeholder="Detalla aquí qué ítems tienes guardados conmigo de antes (ej: 2 PCs de Sunghoon del GO anterior + 1 llavero pedido por IG)..."
                className="w-full bg-[#fafafa] border border-[#6ba5d6] p-3 text-xs"
              />
            )}
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="button"
              onClick={() => setStep(2)}
              className="bg-[#e89bb9] hover:bg-[#dc83a6] text-white font-extrabold uppercase px-6 py-2.5"
            >
              Continuar ({selectedIds.length} seleccionados) →
            </button>
          </div>
        </div>
      )}
      {step === 2 && (
        <div className="border border-[#eaeaea] bg-white p-6 space-y-5 text-xs">
          <h3 className="text-sm font-extrabold">¿Cómo deseas recibir tu paquete?</h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <button
              type="button"
              onClick={() => setShipMode("personal")}
              className={`border p-5 text-left space-y-2 transition-all ${
                shipMode === "personal"
                  ? "border-[#e89bb9] bg-[#f9d8e6]/25"
                  : "border-[#eaeaea] bg-white"
              }`}
            >
              <div className="flex items-center gap-2 font-extrabold text-sm">
                <User className="w-4 h-4 text-[#7a2648]" />
                <span>Envío personal</span>
              </div>
              <p className="text-[#666666]">
                Recibe tus artículos seleccionados en un envío exclusivamente tuyo.
              </p>
            </button>

            <button
              type="button"
              onClick={() => setShipMode("shared")}
              className={`border p-5 text-left space-y-2 transition-all ${
                shipMode === "shared"
                  ? "border-[#6ba5d6] bg-[#d8ecfa]/30"
                  : "border-[#eaeaea] bg-white"
              }`}
            >
              <div className="flex items-center gap-2 font-extrabold text-sm">
                <Users className="w-4 h-4 text-[#1e4e79]" />
                <span>Envío compartido con otra joiner</span>
              </div>
              <p className="text-[#666666]">
                Comparte el envío con otra joiner de tu ciudad y dividan el costo.
              </p>
            </button>
          </div>

          {shipMode === "shared" && (
            <div className="bg-[#d8ecfa]/25 border border-[#6ba5d6] p-4 space-y-2">
              <label className="block font-extrabold text-[#1e4e79]">
                Código HYU o nombre de la otra joiner con quien compartes:
              </label>
              <input
                type="text"
                required
                placeholder="Ej: HYU-014 (@stayx0825)"
                value={sharedCode}
                onChange={(e) => setSharedCode(e.target.value)}
                className="w-full sm:w-80 bg-white border border-[#dcdcdc] px-3 py-2 uppercase font-bold"
              />
            </div>
          )}

          <div className="flex justify-between pt-2">
            <button
              type="button"
              onClick={() => setStep(1)}
              className="border border-[#dcdcdc] px-4 py-2 font-bold"
            >
              ← Volver
            </button>
            <button
              type="button"
              onClick={() => setStep(3)}
              className="bg-[#e89bb9] hover:bg-[#dc83a6] text-white font-extrabold uppercase px-6 py-2.5"
            >
              Siguiente: Dirección →
            </button>
          </div>
        </div>
      )}

      {step === 3 && (
        <form
          onSubmit={handleRequestShipment}
          className="border border-[#eaeaea] bg-white p-6 space-y-4 text-xs"
        >
          <h3 className="text-sm font-extrabold flex items-center gap-1.5">
            <MapPin className="w-4 h-4 text-[#7a2648]" />
            <span>Datos de entrega y tarifa en Ecuador</span>
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {ZONES.map((z) => (
              <button
                key={z.id}
                type="button"
                onClick={() => setZone(z)}
                className={`p-3 border text-left ${
                  zone.id === z.id
                    ? "border-[#e89bb9] bg-[#f9d8e6]/30 font-extrabold"
                    : "border-[#eaeaea] bg-[#fafafa]"
                }`}
              >
                <p>{z.label}</p>
                <p className="text-sm font-black text-[#7a2648] mt-0.5">
                  ${z.price.toFixed(2)} USD
                </p>
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              type="text"
              required
              placeholder="Nombre completo quien retira"
              value={recipientName}
              onChange={(e) => setRecipientName(e.target.value)}
              className="border border-[#dcdcdc] px-3 py-2"
            />
            <input
              type="text"
              required
              placeholder="Cédula de identidad"
              value={recipientIdNumber}
              onChange={(e) => setRecipientIdNumber(e.target.value)}
              className="border border-[#dcdcdc] px-3 py-2"
            />
            <input
              type="tel"
              required
              placeholder="Teléfono / WhatsApp"
              value={recipientPhone}
              onChange={(e) => setRecipientPhone(e.target.value)}
              className="border border-[#dcdcdc] px-3 py-2"
            />
          </div>

          <input
            type="text"
            required
            placeholder="Dirección exacta (Ciudad, sector, calles o Agencia Servientrega)"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            className="w-full border border-[#dcdcdc] px-3 py-2"
          />

          <input
            type="text"
            placeholder="Notas adicionales opcionales"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="w-full border border-[#dcdcdc] px-3 py-2"
          />

          <div className="bg-[#fafafa] border border-[#eaeaea] p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="font-bold">
                Artículos incluidos: {selectedIds.length}{" "}
                {hasExternalItems ? "+ ítems externos" : ""}
              </p>
              <p className="text-[11px] text-[#666666]">
                Modalidad: {shipMode === "shared" ? `Compartido (${sharedCode})` : "Personal"}
              </p>
            </div>
            <p className="text-base font-black text-[#7a2648]">
              Envío: ${zone.price.toFixed(2)} USD
            </p>
          </div>

          <div className="flex justify-between pt-2">
            <button
              type="button"
              onClick={() => setStep(2)}
              className="border border-[#dcdcdc] px-4 py-2 font-bold"
            >
              ← Volver
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="bg-[#141414] text-white font-extrabold uppercase px-6 py-3"
            >
                        {feedback && (
            <div className="bg-[#f9d8e6] border border-[#e89bb9] text-[#7a2648] px-4 py-2.5 text-xs font-bold">
              {feedback}
            </div>
          )}

              {submitting ? "Enviando solicitud..." : "Confirmar solicitud de envío ♡"}
            </button>
          </div>
        </form>
      )}

      {shipments.length > 0 && (
        <div className="border border-[#eaeaea] bg-white p-5 space-y-3 text-xs">
          <h3 className="text-sm font-extrabold flex items-center gap-1.5">
            <Truck className="w-4 h-4 text-[#6ba5d6]" />
            <span>Mis solicitudes de envío ({shipments.length})</span>
          </h3>
          <div className="divide-y divide-[#f2f2f2] border border-[#eaeaea]">
            {shipments.map((s: any) => (
              <div key={s.id} className="p-3.5 flex items-center justify-between gap-3">
                <div>
                  <p className="font-extrabold">
                    #ENV-{String(s.id).slice(-3).padStart(3, "0")} · {s.zone}
                  </p>
                  <p className="text-[11px] text-[#666666]">{s.address}</p>
                  {s.trackingCode && (
                    <p className="text-[11px] font-bold text-[#1c5946] mt-0.5">
                      Guía Servientrega: {s.trackingCode}
                    </p>
                  )}
                </div>
                <span className="badge-sky text-[10px] font-bold px-3 py-1 rounded-full flex items-center gap-1">
                  <Clock className="w-3 h-3" />
                  <span>{s.status}</span>
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
