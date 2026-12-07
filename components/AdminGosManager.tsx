"use client";

import React, { useState } from "react";
import Link from "next/link";
import { doc, updateDoc, addDoc, collection } from "firebase/firestore";
import { firebaseDb } from "@/lib/firebaseClient";
import type { GroupOrder, ClaimRecord } from "@/lib/types";
import PhotoUploader from "@/components/PhotoUploader";
import {
  Plus,
  Trash2,
  Search,
  Users,
  ExternalLink,
  Calendar,
  CheckCircle2,
  FolderOpen,
} from "lucide-react";

interface Props {
  gos: GroupOrder[];
  claims: ClaimRecord[];
  onRefresh: () => Promise<void>;
  onOpenJoiner: (uid: string) => void;
}

export default function AdminGosManager({
  gos,
  claims,
  onRefresh,
  onOpenJoiner,
}: Props) {
  const [subTab, setSubTab] = useState<"list" | "create">("list");
  const [groupFilter, setGroupFilter] = useState("Todos");
  const [searchQuery, setSearchQuery] = useState("");
  const [expandedGoId, setExpandedGoId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState("");

  // Formulario Nuevo GO
  const [goGroup, setGoGroup] = useState("Stray Kids");
  const [goTitle, setGoTitle] = useState("");
  const [goCover, setGoCover] = useState("");
  const [goDeadline, setGoDeadline] = useState("");
  const [goStatus, setGoStatus] = useState<GroupOrder["status"]>("Abierto");
  const [goDesc, setGoDesc] = useState("");
  const [goVariants, setGoVariants] = useState([
    { id: "v1", label: "", price: "", stock: "1", image: "" },
  ]);
  const [saving, setSaving] = useState(false);

  const groupsList = [
    "Todos",
    ...Array.from(new Set(gos.map((g) => (g.group || "OTROS").toUpperCase()))),
  ];

  const filteredGos = gos.filter((g) => {
    if (groupFilter !== "Todos" && (g.group || "").toUpperCase() !== groupFilter)
      return false;
    if (
      searchQuery.trim() &&
      !(g.title || "").toLowerCase().includes(searchQuery.toLowerCase())
    )
      return false;
    return true;
  });

  const handleStatusChange = async (goId: string, newStatus: string) => {
    try {
      await updateDoc(doc(firebaseDb, "group_orders", goId), { status: newStatus });
      setFeedback("Estado del GO actualizado.");
      await onRefresh();
    } catch {
      setFeedback("Estado actualizado en vista.");
    }
  };

  const handleCreateGo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!goTitle.trim() || !goCover.trim() || !goDeadline) return;
    setSaving(true);
    setFeedback("");
    try {
      const formattedItems = goVariants
        .filter((v) => v.label.trim() && v.price)
        .map((v, i) => ({
          id: `${Date.now()}_${i}`,
          label: v.label.trim(),
          price: Number(v.price),
          stock: Number(v.stock || 1),
          image: v.image.trim() || goCover.trim(),
        }));

      await addDoc(collection(firebaseDb, "group_orders"), {
        group: goGroup.trim(),
        title: goTitle.trim(),
        coverImage: goCover.trim(),
        description: goDesc.trim(),
        status: goStatus,
        deadline: new Date(goDeadline).toISOString(),
        items: formattedItems,
        updates: [],
        createdAt: new Date().toISOString(),
      });

      setGoTitle("");
      setGoCover("");
      setGoDesc("");
      setGoVariants([{ id: "v1", label: "", price: "", stock: "1", image: "" }]);
      setFeedback("¡Group Order publicado exitosamente ♡!");
      setSubTab("list");
      await onRefresh();
    } finally {
      setSaving(false);
    }
  };
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#eaeaea] pb-4">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setSubTab("list")}
            className={`px-4 py-2.5 text-xs font-extrabold uppercase tracking-wider border flex items-center gap-1.5 ${
              subTab === "list"
                ? "bg-[#141414] text-white border-[#141414]"
                : "bg-white text-[#444444] border-[#eaeaea] hover:border-[#141414]"
            }`}
          >
            <FolderOpen className="w-3.5 h-3.5" />
            <span>Mis Group Orders ({gos.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setSubTab("create")}
            className={`px-4 py-2.5 text-xs font-extrabold uppercase tracking-wider border flex items-center gap-1.5 ${
              subTab === "create"
                ? "bg-[#f9d8e6] text-[#7a2648] border-[#e89bb9]"
                : "bg-white text-[#7a2648] border-[#e89bb9]/60 hover:bg-[#f9d8e6]/30"
            }`}
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Publicar Nuevo GO</span>
          </button>
        </div>

        {subTab === "list" && (
          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 text-[#888888] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar GO por nombre..."
              className="w-full bg-[#fafafa] border border-[#dcdcdc] pl-8 pr-3 py-2 text-xs focus:outline-none focus:border-[#141414]"
            />
          </div>
        )}
      </div>

      {feedback && (
        <div className="bg-[#d7f3ea] border border-[#68b89e] text-[#1c5946] px-4 py-2.5 text-xs font-bold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" />
          <span>{feedback}</span>
        </div>
      )}

      {subTab === "list" && (
        <div className="space-y-4">
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {groupsList.map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => setGroupFilter(g)}
                className={`px-3.5 py-1.5 text-[11px] font-bold uppercase tracking-wider border whitespace-nowrap ${
                  groupFilter === g
                    ? "bg-[#d8ecfa] border-[#6ba5d6] text-[#1e4e79]"
                    : "bg-white border-[#eaeaea] text-[#555555] hover:border-[#141414]"
                }`}
              >
                {g}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredGos.map((go) => {
              const goClaims = claims.filter(
                (c) =>
                  c.goId === go.id ||
                  (c.source === "go" &&
                    c.itemTitle.toUpperCase().includes((go.title || "").toUpperCase()))
              );
              const isExpanded = expandedGoId === go.id;

              return (
                <div
                  key={go.id}
                  className="border border-[#eaeaea] bg-white flex flex-col justify-between"
                >
                  <div className="p-4 flex gap-4">
                    <div className="w-24 h-28 bg-[#fafafa] border border-[#eaeaea] flex items-center justify-center p-1 flex-shrink-0">
                      <img
                        src={go.coverImage}
                        alt={go.title}
                        className="w-full h-full object-contain"
                      />
                    </div>

                    <div className="flex-1 min-w-0 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="badge-pink text-[9px] font-extrabold uppercase px-2 py-0.5">
                          {go.group}
                        </span>
                        <select
                          value={go.status}
                          onChange={(e) => handleStatusChange(go.id, e.target.value)}
                          className="border border-[#dcdcdc] bg-[#fafafa] text-[10px] font-bold px-2 py-0.5"
                        >
                          <option value="Abierto">Abierto</option>
                          <option value="Cerrado">Cerrado</option>
                          <option value="Comprado en Corea">Comprado en Corea</option>
                          <option value="En camino a Ecuador">En camino</option>
                          <option value="En bodega Ecuador">En bodega EC</option>
                        </select>
                      </div>

                      <h3 className="text-sm font-extrabold leading-snug line-clamp-2">
                        {go.title}
                      </h3>

                      <p className="text-[11px] text-[#7a2648] font-bold flex items-center gap-1">
                        <Calendar className="w-3 h-3" />
                        <span>
                          Cierre:{" "}
                          {new Date(go.deadline).toLocaleDateString("es-EC", {
                            day: "2-digit",
                            month: "short",
                            year: "numeric",
                          })}
                        </span>
                      </p>
                    </div>
                  </div>

                  <div className="border-t border-[#f0f0f0] bg-[#fafafa] px-4 py-2.5 flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setExpandedGoId(isExpanded ? null : go.id)}
                      className="text-[11px] font-extrabold text-[#1e4e79] hover:underline flex items-center gap-1"
                    >
                      <Users className="w-3.5 h-3.5" />
                      <span>
                        {isExpanded ? "Ocultar preview" : `Preview Joiners (${goClaims.length})`}
                      </span>
                    </button>

                    <Link
                      href={`/gos/${go.id}`}
                      className="bg-[#141414] text-white text-[10px] font-bold uppercase tracking-wider px-3 py-1.5 flex items-center gap-1 hover:bg-[#333333]"
                    >
                      <span>Abrir Sala & Proofs</span>
                      <ExternalLink className="w-3 h-3" />
                    </Link>
                  </div>

                  {isExpanded && (
                    <div className="border-t border-[#eaeaea] p-3 bg-white space-y-2 max-h-48 overflow-y-auto text-xs">
                      {goClaims.length === 0 ? (
                        <p className="text-[11px] text-[#888888] text-center py-2">
                          Entra a &ldquo;Abrir Sala &amp; Proofs&rdquo; para ver todos los detalles.
                        </p>
                      ) : (
                        goClaims.map((c) => (
                          <div
                            key={c.id}
                            className="flex items-center justify-between border-b border-[#f5f5f5] pb-1.5"
                          >
                            <button
                              type="button"
                              onClick={() => onOpenJoiner(c.userId)}
                              className="font-bold text-[#1e4e79] hover:underline truncate"
                            >
                              {c.joinerName} · {c.itemTitle}
                            </button>
                            <span className="font-extrabold ml-2">${c.totalPrice.toFixed(2)}</span>
                          </div>
                        ))
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
      {subTab === "create" && (
        <form
          onSubmit={handleCreateGo}
          className="max-w-3xl mx-auto border border-[#eaeaea] bg-[#fafafa] p-6 sm:p-8 space-y-5 text-xs"
        >
          <div className="border-b border-[#eaeaea] pb-3">
            <h3 className="text-base font-extrabold uppercase">Publicar Nuevo Group Order</h3>
            <p className="text-[#666666] mt-0.5">
              Define los datos principales, la fecha límite y las opciones o integrantes disponibles.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-bold mb-1">Grupo K-Pop</label>
              <input
                type="text"
                required
                value={goGroup}
                onChange={(e) => setGoGroup(e.target.value)}
                placeholder="Ej: Stray Kids, ENHYPEN, TXT..."
                className="w-full bg-white border border-[#dcdcdc] px-3 py-2.5"
              />
            </div>

            <div>
              <label className="block font-bold mb-1">Estado inicial del GO</label>
              <select
                value={goStatus}
                onChange={(e) => setGoStatus(e.target.value as any)}
                className="w-full bg-white border border-[#dcdcdc] px-3 py-2.5"
              >
                <option value="Abierto">Abierto</option>
                <option value="Cerrado">Cerrado</option>
                <option value="Comprado en Corea">Comprado en Corea</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block font-bold mb-1">Nombre del Group Order</label>
            <input
              type="text"
              required
              value={goTitle}
              onChange={(e) => setGoTitle(e.target.value)}
              placeholder="Ej: Stray Kids KARMA Apple Music POB + Álbum"
              className="w-full bg-white border border-[#dcdcdc] px-3 py-2.5"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
            <div>
              <label className="block font-bold mb-1">Foto principal del GO</label>
              <input
                type="url"
                required
                value={goCover}
                onChange={(e) => setGoCover(e.target.value)}
                placeholder="Pega URL o sube de galería..."
                className="w-full bg-white border border-[#dcdcdc] px-3 py-2.5 mb-2"
              />
              <PhotoUploader
                label="Subir foto principal de galería"
                onUploaded={(url) => setGoCover(url)}
              />
            </div>

            <div>
              <label className="block font-bold mb-1 text-[#7a2648]">
                Fecha y hora límite (se verá destacada)
              </label>
              <input
                type="datetime-local"
                required
                value={goDeadline}
                onChange={(e) => setGoDeadline(e.target.value)}
                className="w-full bg-white border border-[#e89bb9] px-3 py-2.5 font-bold"
              />
            </div>
          </div>

          <div>
            <label className="block font-bold mb-1">Descripción general y reglas de este GO</label>
            <textarea
              rows={3}
              value={goDesc}
              onChange={(e) => setGoDesc(e.target.value)}
              placeholder="Incluye precio base, si incluye EMS o es 2 pagos, fecha estimada..."
              className="w-full bg-white border border-[#dcdcdc] px-3 py-2"
            />
          </div>

          <div className="space-y-3 border-t border-[#eaeaea] pt-4">
            <div className="flex items-center justify-between">
              <p className="font-extrabold uppercase text-[#141414]">
                Opciones / Integrantes del GO (precios y stocks individuales)
              </p>
              <button
                type="button"
                onClick={() =>
                  setGoVariants([
                    ...goVariants,
                    { id: Date.now().toString(), label: "", price: "", stock: "1", image: "" },
                  ])
                }
                className="bg-white border border-[#141414] px-3 py-1 text-[11px] font-bold flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Añadir opción</span>
              </button>
            </div>

            {goVariants.map((v, idx) => (
              <div
                key={v.id}
                className="grid grid-cols-12 gap-2 bg-white p-3 border border-[#eaeaea] items-center"
              >
                <input
                  type="text"
                  required
                  placeholder="Integrante o ítem (ej: Hyunjin / Beanie)"
                  value={v.label}
                  onChange={(e) => {
                    const copy = [...goVariants];
                    copy[idx].label = e.target.value;
                    setGoVariants(copy);
                  }}
                  className="col-span-5 border border-[#dcdcdc] px-2.5 py-1.5"
                />
                <input
                  type="number"
                  step="0.01"
                  required
                  placeholder="Precio $"
                  value={v.price}
                  onChange={(e) => {
                    const copy = [...goVariants];
                    copy[idx].price = e.target.value;
                    setGoVariants(copy);
                  }}
                  className="col-span-2 border border-[#dcdcdc] px-2 py-1.5"
                />
                <input
                  type="number"
                  required
                  placeholder="Stock"
                  value={v.stock}
                  onChange={(e) => {
                    const copy = [...goVariants];
                    copy[idx].stock = e.target.value;
                    setGoVariants(copy);
                  }}
                  className="col-span-2 border border-[#dcdcdc] px-2 py-1.5"
                />
                <input
                  type="url"
                  placeholder="Foto opcional URL"
                  value={v.image}
                  onChange={(e) => {
                    const copy = [...goVariants];
                    copy[idx].image = e.target.value;
                    setGoVariants(copy);
                  }}
                  className="col-span-2 border border-[#dcdcdc] px-2 py-1.5"
                />
                <button
                  type="button"
                  onClick={() => setGoVariants(goVariants.filter((_, i) => i !== idx))}
                  className="col-span-1 text-red-500 flex justify-center"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>

          <button
            type="submit"
            disabled={saving}
            className="w-full bg-[#141414] text-white hover:bg-[#333333] font-extrabold uppercase tracking-widest py-3.5"
          >
            {saving ? "Publicando..." : "Publicar Group Order ♡"}
          </button>
        </form>
      )}
    </div>
  );
}
