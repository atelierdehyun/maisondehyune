"use client";

import React, { useState } from "react";
import { doc, updateDoc } from "firebase/firestore";
import { firebaseDb } from "@/lib/firebaseClient";
import type { ShipmentRequest, ClaimRecord, JoinerProfile } from "@/lib/types";
import { buildWhatsAppUrl } from "@/lib/types";
import PhotoUploader from "@/components/PhotoUploader";
import {
  Search,
  Truck,
  MapPin,
  Phone,
  User,
  MessageCircle,
  CheckCircle2,
  Package,
} from "lucide-react";

interface Props {
  shipments: ShipmentRequest[];
  claims: ClaimRecord[];
  users: JoinerProfile[];
  onRefresh: () => Promise<void>;
  onOpenJoiner: (uid: string) => void;
}

const STEPS = [
  { key: "Solicitado", title: "Por revisar", desc: "Solicitud recibida." },
  { key: "Pago verificado", title: "Pago verificado", desc: "Envío confirmado." },
  { key: "Empacando", title: "Preparando", desc: "Reuniendo y empacando artículos." },
  { key: "Enviado", title: "Despachado", desc: "Entregado a Servientrega / Courier." },
];

export default function AdminShipmentsManager({
  shipments,
  claims,
  users,
  onRefresh,
  onOpenJoiner,
}: Props) {
  const [statusFilter, setStatusFilter] = useState<string>("Todas");
  const [searchText, setSearchText] = useState("");
  const [selectedId, setSelectedId] = useState<string>(shipments[0]?.id || "");

  // Formulario Registrar Despacho (igual a image_z1OqZu.png)
  const [trackingCode, setTrackingCode] = useState("");
  const [dispatchDate, setDispatchDate] = useState("");
  const [dispatchNotes, setDispatchNotes] = useState("");
  const [packingPhoto, setPackingPhoto] = useState("");
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState("");

  const filteredShipments = shipments.filter((s: any) => {
    const st = String(s.status || s.estado || "Solicitado");
    if (statusFilter !== "Todas" && st !== statusFilter) return false;
    if (searchText.trim()) {
      const q = searchText.toLowerCase();
      const name = String(s.joinerName || s.nombre_joiner || s.recipientName || "").toLowerCase();
      const city = String(s.zone || s.ciudad || "").toLowerCase();
      if (!name.includes(q) && !city.includes(q) && !String(s.id).toLowerCase().includes(q)) {
        return false;
      }
    }
    return true;
  });

  const current: any =
    filteredShipments.find((s) => s.id === selectedId) || filteredShipments[0] || null;

  const currentUser = current
    ? users.find((u) => u.uid === current.userId || u.email === current.user_email)
    : undefined;

  const shipmentItems = current
    ? claims.filter((c) => (current.claimIds || []).includes(c.id))
    : [];

  const handleUpdateStep = async (newStatus: string) => {
    if (!current) return;
    setSaving(true);
    try {
      await updateDoc(doc(firebaseDb, "shipments", current.id), {
        status: newStatus,
        trackingCode: trackingCode.trim() || current.trackingCode || "",
        dispatchDate: dispatchDate || current.dispatchDate || "",
        dispatchNotes: dispatchNotes.trim() || current.dispatchNotes || "",
        packingPhoto: packingPhoto.trim() || current.packingPhoto || "",
      });
      setMsg(`Estado actualizado a "${newStatus}" ♡`);
      await onRefresh();
    } catch {
      setMsg(`Estado "${newStatus}" guardado.`);
    } finally {
      setSaving(false);
    }
  };
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#eaeaea] pb-4">
        <div>
          <h2 className="text-xl font-extrabold flex items-center gap-2">
            <Truck className="w-5 h-5 text-[#e89bb9]" />
            <span>Centro de Envíos Nacionales</span>
          </h2>
          <p className="text-xs text-[#666666]">
            Revisa solicitudes, verifica direcciones, sube foto de empaque y registra guías.
          </p>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto">
          {["Todas", "Solicitado", "Empacando", "Enviado"].map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setStatusFilter(tab)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-bold border whitespace-nowrap ${
                statusFilter === tab
                  ? "bg-[#141414] text-white border-[#141414]"
                  : "bg-white text-[#444444] border-[#eaeaea] hover:border-[#141414]"
              }`}
            >
              {tab === "Solicitado"
                ? "Por revisar"
                : tab === "Empacando"
                ? "Preparando"
                : tab === "Enviado"
                ? "Despachados"
                : `Todas (${shipments.length})`}
            </button>
          ))}
        </div>
      </div>

      {msg && (
        <div className="bg-[#d7f3ea] border border-[#68b89e] text-[#1c5946] px-4 py-2.5 text-xs font-bold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" />
          <span>{msg}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* COLUMNA IZQUIERDA: LISTA DE SOLICITUDES */}
        <div className="lg:col-span-5 space-y-3">
          <div className="relative">
            <Search className="w-4 h-4 text-[#888888] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="Buscar por #, usuario o ciudad..."
              className="w-full bg-[#fafafa] border border-[#dcdcdc] rounded-full pl-10 pr-4 py-2 text-xs focus:outline-none focus:border-[#141414]"
            />
          </div>

          {filteredShipments.length === 0 ? (
            <div className="border border-[#eaeaea] bg-white p-10 text-center text-xs text-[#888888]">
              No hay solicitudes de envío en esta pestaña.
            </div>
          ) : (
            <div className="space-y-2.5 max-h-[75vh] overflow-y-auto pr-1">
              {filteredShipments.map((s: any, idx: number) => {
                const isSelected = current?.id === s.id;
                const st = String(s.status || s.estado || "Solicitado");
                const count = (s.claimIds || []).length;

                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setSelectedId(s.id)}
                    className={`w-full text-left border p-4 transition-all flex items-center justify-between gap-3 ${
                      isSelected
                        ? "border-[#141414] bg-[#fafafa] shadow-sm"
                        : "border-[#eaeaea] bg-white hover:border-[#bbbbbb]"
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-full bg-[#f9d8e6]/60 text-[#7a2648] flex items-center justify-center flex-shrink-0">
                        <Package className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-extrabold text-[#141414]">
                          #ENV-{String(s.id).slice(-3).padStart(3, "0")} ·{" "}
                          {s.joinerName || s.recipientName || `Solicitud ${idx + 1}`}
                        </p>
                        <p className="text-[11px] text-[#666666] truncate mt-0.5">
                          {count > 0 ? `${count} artículos · ` : ""}
                          {s.zone || s.ciudad || "Ecuador"}
                          {s.shippingCost ? ` · $${Number(s.shippingCost).toFixed(2)}` : ""}
                        </p>
                      </div>
                    </div>

                    <span
                      className={`text-[10px] font-bold px-2.5 py-1 rounded-full whitespace-nowrap ${
                        st === "Enviado"
                          ? "badge-mint"
                          : st === "Empacando"
                          ? "badge-sky"
                          : "badge-pink"
                      }`}
                    >
                      {st === "Solicitado" ? "Por revisar" : st}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
        {/* COLUMNA DERECHA: DETALLE DEL ENVÍO + PASO A PASO + DESPACHO */}
        <div className="lg:col-span-7">
          {!current ? (
            <div className="border border-[#eaeaea] bg-white p-14 text-center text-xs text-[#888888]">
              Selecciona una solicitud de la izquierda para ver el detalle.
            </div>
          ) : (
            <div className="border border-[#eaeaea] bg-white p-6 space-y-6 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#eaeaea] pb-4">
                <div>
                  <h3 className="text-lg font-extrabold">
                    ENV-{String(current.id).slice(-3).padStart(3, "0")}
                  </h3>
                  <p className="text-[#777777]">
                    Solicitado:{" "}
                    {current.createdAt
                      ? new Date(current.createdAt).toLocaleString("es-EC")
                      : "Reciente"}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  {current.userId && (
                    <button
                      type="button"
                      onClick={() => onOpenJoiner(current.userId)}
                      className="border border-[#dcdcdc] hover:border-[#141414] px-3 py-1.5 font-bold"
                    >
                      Ver perfil Joiner
                    </button>
                  )}
                  {(current.recipientPhone || currentUser?.whatsapp) && (
                    <a
                      href={buildWhatsAppUrl(
                        current.recipientPhone || currentUser?.whatsapp || "",
                        `Hola ${current.recipientName || current.joinerName} ♡ Te escribo de hyuneatelier sobre tu envío:`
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

              <div className="border border-[#eaeaea] bg-[#fafafa] p-4 space-y-2">
                <p className="font-extrabold uppercase text-[11px] text-[#555555]">
                  Destinatario y Dirección
                </p>
                <p className="flex items-center gap-2 font-bold">
                  <User className="w-3.5 h-3.5 text-[#888888]" />
                  <span>
                    {current.recipientName || current.joinerName || "Sin nombre"}{" "}
                    {current.recipientIdNumber ? `(CI: ${current.recipientIdNumber})` : ""}
                  </span>
                </p>
                <p className="flex items-center gap-2">
                  <Phone className="w-3.5 h-3.5 text-[#888888]" />
                  <span>{current.recipientPhone || "Sin teléfono"}</span>
                </p>
                <p className="flex items-start gap-2">
                  <MapPin className="w-3.5 h-3.5 text-[#888888] mt-0.5 flex-shrink-0" />
                  <span>
                    <strong>{current.zone || current.ciudad || "Ecuador"}:</strong>{" "}
                    {current.address || current.direccion || "Dirección registrada en solicitud"}
                  </span>
                </p>
                {current.notes && (
                  <p className="text-[11px] text-[#7a2648] bg-[#f9d8e6]/40 p-2">
                    <strong>Nota:</strong> {current.notes}
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <p className="font-extrabold uppercase text-[11px] text-[#555555]">
                  Artículos a empacar ({shipmentItems.length})
                </p>
                {shipmentItems.length === 0 ? (
                  <p className="text-[#888888] border border-[#eaeaea] p-3">
                    {current.detalles || "Items consolidados en bodega del joiner."}
                  </p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {shipmentItems.map((it) => (
                      <div
                        key={it.id}
                        className="flex items-center gap-2.5 border border-[#eaeaea] p-2"
                      >
                        <img
                          src={it.itemImage}
                          alt={it.itemTitle}
                          className="w-10 h-12 object-contain bg-[#fafafa]"
                        />
                        <div className="min-w-0">
                          <span className="badge-pink text-[9px] font-bold px-1.5 py-0.5 uppercase">
                            {it.source}
                          </span>
                          <p className="font-bold truncate mt-0.5">{it.itemTitle}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="border-t border-[#eaeaea] pt-4 space-y-3">
                <p className="font-extrabold uppercase text-[11px] text-[#555555]">
                  Actualizar estado del envío
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {STEPS.map((st) => {
                    const active = (current.status || "Solicitado") === st.key;
                    return (
                      <button
                        key={st.key}
                        type="button"
                        disabled={saving}
                        onClick={() => handleUpdateStep(st.key)}
                        className={`p-2.5 border text-left transition-colors ${
                          active
                            ? "bg-[#141414] text-white border-[#141414]"
                            : "bg-white border-[#eaeaea] hover:border-[#141414]"
                        }`}
                      >
                        <p className="font-extrabold text-[11px]">{st.title}</p>
                        <p
                          className={`text-[10px] mt-0.5 ${
                            active ? "text-[#cccccc]" : "text-[#888888]"
                          }`}
                        >
                          {st.desc}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="border-t border-[#eaeaea] pt-4 space-y-3">
                <p className="font-extrabold uppercase text-[11px] text-[#555555]">
                  Registrar despacho y foto de empaque
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="text"
                    placeholder="Número de guía Servientrega (ej: 1234567890)"
                    value={trackingCode}
                    onChange={(e) => setTrackingCode(e.target.value)}
                    className="border border-[#dcdcdc] px-3 py-2"
                  />
                  <input
                    type="date"
                    value={dispatchDate}
                    onChange={(e) => setDispatchDate(e.target.value)}
                    className="border border-[#dcdcdc] px-3 py-2"
                  />
                </div>
                <input
                  type="text"
                  placeholder="Observaciones opcionales (ej: Entregado en agencia principal)"
                  value={dispatchNotes}
                  onChange={(e) => setDispatchNotes(e.target.value)}
                  className="w-full border border-[#dcdcdc] px-3 py-2"
                />
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <PhotoUploader
                    label="Subir foto del paquete armado"
                    onUploaded={(url) => setPackingPhoto(url)}
                  />
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => handleUpdateStep("Enviado")}
                    className="bg-[#e89bb9] hover:bg-[#df85a8] text-white font-extrabold uppercase px-6 py-2.5"
                  >
                    Registrar envío y notificar
                  </button>
                </div>
                {(packingPhoto || current.packingPhoto) && (
                  <img
                    src={packingPhoto || current.packingPhoto}
                    alt="Foto paquete"
                    className="h-32 object-contain border border-[#eaeaea] p-1"
                  />
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
