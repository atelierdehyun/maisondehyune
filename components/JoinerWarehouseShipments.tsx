"use client";

import React, { useEffect, useState } from "react";
import { addDoc, collection, doc, updateDoc } from "firebase/firestore";
import { firebaseAuth, firebaseDb } from "@/lib/firebaseClient";
import { fetchSiteSettings } from "@/lib/siteSettings";
import type { ClaimRecord, ShipmentRequest } from "@/lib/types";
import {
  Truck,
  CheckCircle2,
  MapPin,
  ArrowRight,
  ArrowLeft,
} from "lucide-react";

interface Props {
  claims: ClaimRecord[];
  shipments: ShipmentRequest[];
  onSuccess: () => Promise<void> | void;
}

export default function JoinerWarehouseShipments({
  claims,
  shipments,
  onSuccess,
}: Props) {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [hasExternalItems, setHasExternalItems] = useState(false);
  const [externalItemsDesc, setExternalItemsDesc] = useState("");
  const [shipMode, setShipMode] = useState<"individual" | "shared">("individual");
  const [sharedCode, setSharedCode] = useState("");
  const [zoneId, setZoneId] = useState<"quito" | "provincia" | "selva">("quito");
  const [prices, setPrices] = useState({ quito: 3.5, provincia: 6.5, selva: 7.5 });

  const [recipientName, setRecipientName] = useState("");
  const [recipientIdNumber, setRecipientIdNumber] = useState("");
  const [recipientPhone, setRecipientPhone] = useState("");
  const [address, setAddress] = useState("");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState("");

  useEffect(() => {
    fetchSiteSettings().then((cfg) => {
      const parsePrice = (val: string, fallback: number) => {
        const n = parseFloat(String(val || "").replace(/[^0-9.]/g, ""));
        return isNaN(n) ? fallback : n;
      };
      setPrices({
        quito: parsePrice(cfg.infoQuitoPrice, 3.5),
        provincia: parsePrice(cfg.infoProvinciaPrice, 6.5),
        selva: parsePrice(cfg.infoSelvaPrice, 7.5),
      });
    });
  }, []);

  const eligibleClaims = claims.filter(
    (c) =>
      c.status === "En bodega" ||
      c.status === "Listo para envío" ||
      c.status === "Pagado"
  );

  const toggleItem = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const zoneOptions = [
    { id: "quito" as const, label: "Quito", price: prices.quito, desc: "Entrega local / courier" },
    { id: "provincia" as const, label: "Provincia", price: prices.provincia, desc: "Servientrega nacional" },
    { id: "selva" as const, label: "Selva / Oriente", price: prices.selva, desc: "Destinos amazónicos" },
  ];

  const currentZone = zoneOptions.find((z) => z.id === zoneId) || zoneOptions[0];

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    const user = firebaseAuth.currentUser;
    if (!user) {
      setFeedback("Debes iniciar sesión para confirmar el envío.");
      return;
    }
    if (selectedIds.length === 0 && !externalItemsDesc.trim()) {
      setFeedback("Selecciona al menos un artículo o detalla tus ítems previos.");
      return;
    }

    setSubmitting(true);
    setFeedback("");
    try {
      const combinedNotes = [
        notes.trim(),
        hasExternalItems && externalItemsDesc.trim()
          ? `ÍTEMS PREVIOS / FUERA DE WEB: ${externalItemsDesc.trim()}`
          : "",
      ]
        .filter(Boolean)
        .join(" | ");

      await addDoc(collection(firebaseDb, "shipments"), {
        userId: user.uid,
        userEmail: user.email || "",
        claimIds: selectedIds,
        zone: currentZone.id,
        shippingCost: currentZone.price,
        recipientName: recipientName.trim(),
        recipientIdNumber: recipientIdNumber.trim(),
        recipientPhone: recipientPhone.trim(),
        address: address.trim(),
        sharedWithCode: shipMode === "shared" ? sharedCode.trim().toUpperCase() : "",
        notes: combinedNotes,
        status: "Solicitado",
        createdAt: new Date().toISOString(),
      });

      for (const cid of selectedIds) {
        try {
          await updateDoc(doc(firebaseDb, "claims", cid), {
            status: "Envío solicitado",
          });
        } catch {}
      }

      setFeedback("¡Solicitud de envío confirmada! Ya aparece en la bandeja de Admin ♡");
      setStep(1);
      setSelectedIds([]);
      setExternalItemsDesc("");
      await onSuccess();
    } catch (err: any) {
      setFeedback(err?.message || "No se pudo guardar la solicitud. Intenta de nuevo.");
    } finally {
      setSubmitting(false);
    }
  };
  return (
    <div className="space-y-6">
      <div className="bg-white border border-[#eaeaea] rounded-2xl p-6 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#f2f2f2] pb-4">
          <div>
            <h2 className="text-lg font-extrabold">Registrar envío ♡</h2>
            <p className="text-xs text-[#666666]">
              Informa el envío de tus pedidos o GOs acumulados en Ecuador.
            </p>
          </div>
          <span className="badge-mint text-[10px] font-bold uppercase px-3 py-1 rounded-full self-start">
            Bodega · Máx. 30 días
          </span>
        </div>

        <div className="grid grid-cols-3 gap-2 text-center">
          {[
            { num: 1, label: "Selección" },
            { num: 2, label: "Modalidad" },
            { num: 3, label: "Dirección" },
          ].map((s) => (
            <div key={s.num} className="flex flex-col items-center gap-1.5">
              <div
                className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-extrabold transition-colors ${
                  step === s.num
                    ? "bg-[#e89bb9] text-white"
                    : step > s.num
                    ? "bg-[#d7f3ea] text-[#1c5946]"
                    : "bg-[#f4f4f4] text-[#888888]"
                }`}
              >
                {s.num}
              </div>
              <span className="text-[11px] font-bold text-[#444444]">{s.label}</span>
            </div>
          ))}
        </div>

        {feedback && (
          <div className="bg-[#d7f3ea] border border-[#68b89e] text-[#1c5946] rounded-xl px-4 py-3 text-xs font-bold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
            <span>{feedback}</span>
          </div>
        )}

        {step === 1 && (
          <div className="space-y-4">
            <p className="text-xs font-extrabold uppercase tracking-wider text-[#555555]">
              Selecciona tus pedidos / ítems ({selectedIds.length} elegidos)
            </p>

            {eligibleClaims.length === 0 ? (
              <div className="bg-[#fafafa] border border-[#eaeaea] rounded-xl p-5 text-xs text-[#666666]">
                Aún no tienes ítems listos en bodega web, pero puedes marcar abajo si tienes pedidos previos.
              </div>
            ) : (
              <div className="space-y-2">
                {eligibleClaims.map((c) => {
                  const checked = selectedIds.includes(c.id);
                  return (
                    <label
                      key={c.id}
                      className={`flex items-center justify-between gap-3 p-3.5 border rounded-xl cursor-pointer transition-colors ${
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
                          className="accent-[#e89bb9]"
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-bold truncate">{c.itemTitle}</p>
                          <p className="text-[10px] text-[#777777]">Cant: {c.quantity}</p>
                        </div>
                      </div>
                      <span className="badge-sky text-[10px] font-bold px-2.5 py-0.5 rounded-full flex-shrink-0">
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
                <span>¿Tienes pedidos anteriores fuera de la web para juntar?</span>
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
                disabled={selectedIds.length === 0 && !externalItemsDesc.trim()}
                className="bg-[#e89bb9] hover:bg-[#dc84a7] disabled:opacity-40 text-white rounded-xl px-6 py-3 text-xs font-extrabold uppercase tracking-wider flex items-center gap-2"
              >
                <span>Siguiente</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
  return (
    <div className="space-y-6">
      <div className="bg-white border border-[#eaeaea] rounded-2xl p-6 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#f2f2f2] pb-4">
          <div>
            <h2 className="text-lg font-extrabold">Registrar envío ♡</h2>
            <p className="text-xs text-[#666666]">
              Informa el envío de tus pedidos o GOs acumulados en Ecuador.
            </p>
          </div>
          <span className="badge-mint text-[10px] font-bold uppercase px-3 py-1 rounded-full self-start">
            Bodega · Máx. 30 días
          </span>
        </div>

        <div className="grid grid-cols-3 gap-2 text-center">
          {[
            { num: 1, label: "Selección" },
            { num: 2, label: "Modalidad" },
            { num: 3, label: "Dirección" },
          ].map((s) => (
            <div key={s.num} className="flex flex-col items-center gap-1.5">
              <div
                className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-extrabold transition-colors ${
                  step === s.num
                    ? "bg-[#e89bb9] text-white"
                    : step > s.num
                    ? "bg-[#d7f3ea] text-[#1c5946]"
                    : "bg-[#f4f4f4] text-[#888888]"
                }`}
              >
                {s.num}
              </div>
              <span className="text-[11px] font-bold text-[#444444]">{s.label}</span>
            </div>
          ))}
        </div>

        {feedback && (
          <div className="bg-[#d7f3ea] border border-[#68b89e] text-[#1c5946] rounded-xl px-4 py-3 text-xs font-bold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
            <span>{feedback}</span>
          </div>
        )}

        {step === 1 && (
          <div className="space-y-4">
            <p className="text-xs font-extrabold uppercase tracking-wider text-[#555555]">
              Selecciona tus pedidos / ítems ({selectedIds.length} elegidos)
            </p>

            {eligibleClaims.length === 0 ? (
              <div className="bg-[#fafafa] border border-[#eaeaea] rounded-xl p-5 text-xs text-[#666666]">
                Aún no tienes ítems listos en bodega web, pero puedes marcar abajo si tienes pedidos previos.
              </div>
            ) : (
              <div className="space-y-2">
                {eligibleClaims.map((c) => {
                  const checked = selectedIds.includes(c.id);
                  return (
                    <label
                      key={c.id}
                      className={`flex items-center justify-between gap-3 p-3.5 border rounded-xl cursor-pointer transition-colors ${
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
                          className="accent-[#e89bb9]"
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-bold truncate">{c.itemTitle}</p>
                          <p className="text-[10px] text-[#777777]">Cant: {c.quantity}</p>
                        </div>
                      </div>
                      <span className="badge-sky text-[10px] font-bold px-2.5 py-0.5 rounded-full flex-shrink-0">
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
                <span>¿Tienes pedidos anteriores fuera de la web para juntar?</span>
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
                disabled={selectedIds.length === 0 && !externalItemsDesc.trim()}
                className="bg-[#e89bb9] hover:bg-[#dc84a7] disabled:opacity-40 text-white rounded-xl px-6 py-3 text-xs font-extrabold uppercase tracking-wider flex items-center gap-2"
              >
                <span>Siguiente</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
        {step === 2 && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setShipMode("individual")}
                className={`p-4 border rounded-xl text-left ${
                  shipMode === "individual"
                    ? "border-[#e89bb9] bg-[#f9d8e6]/20"
                    : "border-[#eaeaea]"
                }`}
              >
                <p className="text-xs font-extrabold">Envío Individual</p>
                <p className="text-[11px] text-[#666666] mt-1">
                  Directo a tu dirección en Ecuador.
                </p>
              </button>
              <button
                type="button"
                onClick={() => setShipMode("shared")}
                className={`p-4 border rounded-xl text-left ${
                  shipMode === "shared"
                    ? "border-[#6ba5d6] bg-[#d8ecfa]/25"
                    : "border-[#eaeaea]"
                }`}
              >
                <p className="text-xs font-extrabold">Envío Compartido</p>
                <p className="text-[11px] text-[#666666] mt-1">
                  Junta tu paquete con otra joiner.
                </p>
              </button>
            </div>

            {shipMode === "shared" && (
              <div>
                <label className="block text-xs font-bold mb-1">
                  Código HYU de la otra joiner
                </label>
                <input
                  type="text"
                  value={sharedCode}
                  onChange={(e) => setSharedCode(e.target.value)}
                  placeholder="HYU-000"
                  className="w-full border border-[#dcdcdc] rounded-xl px-3.5 py-2.5 text-xs uppercase font-bold"
                />
              </div>
            )}

            <div className="space-y-2">
              <p className="text-xs font-bold">Zona de destino en Ecuador:</p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {zoneOptions.map((z) => (
                  <button
                    key={z.id}
                    type="button"
                    onClick={() => setZoneId(z.id)}
                    className={`p-3.5 border rounded-xl text-left ${
                      zoneId === z.id
                        ? "border-[#68b89e] bg-[#d7f3ea]/30"
                        : "border-[#eaeaea]"
                    }`}
                  >
                    <p className="text-xs font-extrabold">{z.label}</p>
                    <p className="text-sm font-extrabold text-[#1c5946] mt-0.5">
                      ${z.price.toFixed(2)}
                    </p>
                    <p className="text-[10px] text-[#666666]">{z.desc}</p>
                  </button>
                ))}
              </div>
            </div>

            <div className="flex justify-between pt-2">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="border border-[#eaeaea] rounded-xl px-5 py-3 text-xs font-bold flex items-center gap-1.5"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Volver</span>
              </button>
              <button
                type="button"
                onClick={() => setStep(3)}
                className="bg-[#e89bb9] hover:bg-[#dc84a7] text-white rounded-xl px-6 py-3 text-xs font-extrabold uppercase tracking-wider flex items-center gap-2"
              >
                <span>Siguiente</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {step === 3 && (
          <form onSubmit={handleConfirm} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-bold mb-1">Nombre completo quien recibe *</label>
                <input
                  type="text"
                  required
                  value={recipientName}
                  onChange={(e) => setRecipientName(e.target.value)}
                  className="w-full border border-[#dcdcdc] rounded-xl px-3.5 py-2.5"
                />
              </div>
              <div>
                <label className="block font-bold mb-1">Cédula (para Servientrega) *</label>
                <input
                  type="text"
                  required
                  value={recipientIdNumber}
                  onChange={(e) => setRecipientIdNumber(e.target.value)}
                  className="w-full border border-[#dcdcdc] rounded-xl px-3.5 py-2.5"
                />
              </div>
              <div>
                <label className="block font-bold mb-1">Teléfono / WhatsApp *</label>
                <input
                  type="text"
                  required
                  value={recipientPhone}
                  onChange={(e) => setRecipientPhone(e.target.value)}
                  className="w-full border border-[#dcdcdc] rounded-xl px-3.5 py-2.5"
                />
              </div>
              <div>
                <label className="block font-bold mb-1">Ciudad y dirección exacta *</label>
                <input
                  type="text"
                  required
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="w-full border border-[#dcdcdc] rounded-xl px-3.5 py-2.5"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-bold mb-1">Referencias o notas (opcional)</label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Ej: Entregar en portería..."
                  className="w-full border border-[#dcdcdc] rounded-xl px-3.5 py-2.5"
                />
              </div>
            </div>

            <div className="bg-[#fafafa] border border-[#eaeaea] rounded-xl p-4 flex items-center justify-between text-xs">
              <span>
                Artículos: <strong>{selectedIds.length}</strong> · Zona:{" "}
                <strong className="uppercase">{currentZone.label}</strong>
              </span>
              <span className="text-sm font-extrabold text-[#1c5946]">
                Envío: ${currentZone.price.toFixed(2)} USD
              </span>
            </div>

            <div className="flex flex-col sm:flex-row justify-between gap-3 pt-2">
              <button
                type="button"
                onClick={() => setStep(2)}
                className="border border-[#eaeaea] rounded-xl px-5 py-3 text-xs font-bold flex items-center justify-center gap-1.5"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Volver</span>
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="bg-[#141414] hover:bg-[#333333] text-white rounded-xl px-6 py-3.5 text-xs font-extrabold uppercase tracking-wider flex items-center justify-center gap-2"
              >
                <Truck className="w-4 h-4" />
                <span>
                  {submitting ? "Enviando solicitud..." : "Confirmar solicitud de envío ♡"}
                </span>
              </button>
            </div>
          </form>
        )}
      </div>

      {shipments.length > 0 && (
        <div className="bg-white border border-[#eaeaea] rounded-2xl p-6 space-y-3">
          <h3 className="text-sm font-extrabold flex items-center gap-2">
            <MapPin className="w-4 h-4 text-[#6ba5d6]" />
            <span>Mis Solicitudes de Envío ({shipments.length})</span>
          </h3>
          <div className="space-y-2.5">
            {shipments.map((s) => (
              <div
                key={s.id}
                className="border border-[#eaeaea] rounded-xl p-4 flex flex-wrap items-center justify-between gap-2 text-xs"
              >
                <div>
                  <p className="font-bold">
                    {s.recipientName} · {s.address}
                  </p>
                  <p className="text-[11px] text-[#666666]">
                    Zona: {s.zone} · ${Number(s.shippingCost || 0).toFixed(2)} USD
                  </p>
                </div>
                <span className="badge-pink text-[10px] font-bold px-3 py-1 rounded-full">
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
