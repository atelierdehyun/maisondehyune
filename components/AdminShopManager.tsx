"use client";

import React, { useEffect, useState } from "react";
import { firebaseAuth } from "@/lib/firebaseClient";
import type { ShopItem, ClaimRecord } from "@/lib/types";
import {
  Plus,
  Trash2,
  Camera,
  CheckCircle2,
  Sparkles,
  Users,
} from "lucide-react";

interface Props {
  shopItems: ShopItem[];
  claims: ClaimRecord[];
  onRefresh: () => Promise<void>;
  onOpenJoiner: (uid: string) => void;
}

export default function AdminShopManager({
  shopItems,
  claims,
  onRefresh,
  onOpenJoiner,
}: Props) {
  const [avatars, setAvatars] = useState<{
    groups: Record<string, string>;
    members: Record<string, string>;
  }>({ groups: {}, members: {} });

  const [editingAvatar, setEditingAvatar] = useState<{
    type: "group" | "member";
    name: string;
    url: string;
  } | null>(null);

  const [lineType, setLineType] = useState<"original" | "fanmade">("original");
  const [group, setGroup] = useState("Stray Kids");
  const [member, setMember] = useState("");
  const [category, setCategory] = useState<"Photocard" | "Set" | "Merch" | "Álbum">("Photocard");
  const [title, setTitle] = useState("");
  const [price, setPrice] = useState("");
  const [stock, setStock] = useState("1");
const [imgUrl, setImgUrl] = useState("");

  const [isMultiSet, setIsMultiSet] = useState(false);
  const [setOptions, setSetOptions] = useState([
    { label: "", price: "", stock: "1", image: "" },
  ]);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState("");


  useEffect(() => {
    loadAvatars();
  }, []);

  const loadAvatars = async () => {
    const res = await fetch("/api/avatars", { cache: "no-store" });
    if (res.ok) {
      const data = await res.json();
      setAvatars({ groups: data.groups || {}, members: data.members || {} });
    }
  };

  // Detectar todos los grupos e integrantes únicos (dividiendo por coma)
  const detectedGroups = Array.from(
    new Set(shopItems.map((i) => (i.group || "").trim().toUpperCase()).filter(Boolean))
  );
  const detectedMembers = Array.from(
    new Set(
      shopItems
        .flatMap((i) => (i.member || "").split(","))
        .map((m) => m.trim().toUpperCase())
        .filter(Boolean)
    )
  );

  const handleSaveAvatar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingAvatar || !editingAvatar.url.trim()) return;
    const user = firebaseAuth.currentUser;
    if (!user) return;
    const token = await user.getIdToken();
    const res = await fetch("/api/avatars", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        type: editingAvatar.type,
        name: editingAvatar.name,
        imageUrl: editingAvatar.url.trim(),
      }),
    });
    if (res.ok) {
      setMsg(`Avatar de ${editingAvatar.name} actualizado.`);
      setEditingAvatar(null);
      await loadAvatars();
    }
  };

  const handleCreateProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    const user = firebaseAuth.currentUser;
    if (!user) return;
    setSaving(true);
    setMsg("");
    try {
      const token = await user.getIdToken();
      const itemsToCreate = isMultiSet
        ? setOptions
            .filter((o) => o.label.trim())
            .map((o) => ({
              group: group.trim(),
              member: member.trim() || o.label.trim(),
              category: lineType === "fanmade" ? "Fanmade" : category,
              isFanmade: lineType === "fanmade",
              title: `${title.trim()} — ${o.label.trim()}`,
              price: Number(o.price || price),
              stock: Number(o.stock || 1),
              image: o.image.trim() || image.trim(),
            }))
        : [
            {
              group: group.trim(),
              member: member.trim(),
              category: lineType === "fanmade" ? "Fanmade" : category,
              isFanmade: lineType === "fanmade",
              title: title.trim(),
              price: Number(price),
              stock: Number(stock),
              image: image.trim(),
            },
          ];

      await fetch("/api/shop/create", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ items: itemsToCreate }),
      });

      setTitle("");
      setPrice("");
      setImage("");
      setSetOptions([{ label: "", price: "", stock: "1", image: "" }]);
      setMsg("Publicado en Tienda correctamente ♡");
      await onRefresh();
    } finally {
      setSaving(false);
    }
  };

  const shopClaims = claims.filter((c) => c.source === "shop");
  const totalSold = shopClaims.reduce((acc, c) => acc + c.totalPrice, 0);
    const pendingCollect = shopClaims.reduce(
    (acc, c) => acc + Math.max(0, c.totalPrice - c.amountPaid),
    0
  );

  // Calcular ventas por día de la semana para el gráfico

  const weekDays = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
  const dailyTotals = new Array(7).fill(0);
  shopClaims.forEach((c) => {
    const d = new Date(c.createdAt);
    if (!isNaN(d.getTime())) {
      dailyTotals[d.getDay()] += c.totalPrice;
    }
  });
  const maxDaily = Math.max(...dailyTotals, 1);
  const collectedShop = shopClaims.reduce((acc, c) => acc + c.amountPaid, 0);

  return (
    <div className="space-y-8">
      {/* 4 TARJETAS DE REPORTES Y GANANCIAS DE SHOP (Igual a image_aCU5tC.png) */}
      <div className="border border-[#eaeaea] bg-white p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#f0f0f0] pb-3">
          <div>
            <h2 className="text-lg font-extrabold">Mis ganancias (Shop)</h2>
            <p className="text-xs text-[#777777]">Ingresos reales y cobranza de hyuneatelier ♡</p>
          </div>
          <span className="badge-pink text-[11px] font-bold px-3 py-1 rounded-full">
            {shopClaims.length} ventas registradas
          </span>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div className="border border-[#eaeaea] bg-[#f9d8e6]/25 p-4">
            <p className="text-[10px] font-extrabold uppercase text-[#7a2648]">
              Ingresos Totales (Shop)
            </p>
            <p className="text-2xl font-black mt-1">${totalSold.toFixed(2)}</p>
            <p className="text-[11px] text-[#666666] mt-0.5">{shopClaims.length} ventas</p>
          </div>

          <div className="border border-[#eaeaea] bg-[#d7f3ea]/30 p-4">
            <p className="text-[10px] font-extrabold uppercase text-[#1c5946]">
              Recaudado Confirmado
            </p>
            <p className="text-2xl font-black text-[#1c5946] mt-1">
              ${collectedShop.toFixed(2)}
            </p>
            <p className="text-[11px] text-[#666666] mt-0.5">Pagos verificados</p>
          </div>

          <div className="border border-[#eaeaea] bg-[#fff8e6] p-4">
            <p className="text-[10px] font-extrabold uppercase text-[#8a5a00]">
              Falta por Cobrar
            </p>
            <p className="text-2xl font-black text-[#8a5a00] mt-1">
              ${pendingCollect.toFixed(2)}
            </p>
            <p className="text-[11px] text-[#666666] mt-0.5">Saldo pendiente</p>
          </div>

          <div className="border border-[#eaeaea] bg-[#d8ecfa]/30 p-4">
            <p className="text-[10px] font-extrabold uppercase text-[#1e4e79]">
              Artículos en Catálogo
            </p>
            <p className="text-2xl font-black text-[#1e4e79] mt-1">{shopItems.length}</p>
            <p className="text-[11px] text-[#666666] mt-0.5">En stock y publicados</p>
          </div>
        </div>

        {/* Gráfico de barras semanal (Igual a image__-jp41.png) */}
        <div className="border border-[#f0f0f0] bg-[#fafafa] p-4">
          <p className="text-xs font-extrabold mb-3">Actividad de ventas por día</p>
          <div className="grid grid-cols-7 gap-2 items-end h-28 pt-2">
            {[1, 2, 3, 4, 5, 6, 0].map((dayIdx) => {
              const val = dailyTotals[dayIdx];
              const heightPct = Math.max(12, Math.round((val / maxDaily) * 100));
              return (
                <div key={dayIdx} className="flex flex-col items-center gap-1 h-full justify-end">
                  <span className="text-[9px] font-bold text-[#666666]">
                    ${val.toFixed(0)}
                  </span>
                  <div
                    className="w-full max-w-[34px] bg-[#e89bb9] hover:bg-[#d97ea2] transition-all rounded-t"
                    style={{ height: `${heightPct}%` }}
                  />
                  <span className="text-[10px] font-bold text-[#444444]">
                    {weekDays[dayIdx]}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>


      {msg && (
        <div className="bg-[#d7f3ea] border border-[#68b89e] text-[#1c5946] p-3 text-xs font-bold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" />
          <span>{msg}</span>
        </div>
      )}

      <div className="border border-[#eaeaea] bg-[#fafafa] p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-extrabold uppercase tracking-wider flex items-center gap-1.5">
              <Camera className="w-4 h-4 text-[#e89bb9]" />
              <span>Avatares Circulares de Grupos e Idols (Buscador Pocamarket)</span>
            </h3>
            <p className="text-[11px] text-[#666666] mt-0.5">
              Toca cualquier círculo para asignar o cambiar su foto de perfil en la tienda.
            </p>
          </div>
        </div>

        <div className="space-y-1.5">
          <p className="text-[10px] font-extrabold uppercase text-[#888888]">Grupos</p>
          <div className="flex items-center gap-3 overflow-x-auto pb-1">
            {detectedGroups.map((g) => (
              <button
                key={g}
                type="button"
                onClick={() =>
                  setEditingAvatar({ type: "group", name: g, url: avatars.groups[g] || "" })
                }
                className="flex flex-col items-center gap-1 flex-shrink-0"
              >
                <div className="w-12 h-12 rounded-full border-2 border-[#6ba5d6] overflow-hidden bg-white flex items-center justify-center">
                  {avatars.groups[g] ? (
                    <img src={avatars.groups[g]} alt={g} className="w-full h-full object-cover" />
                  ) : (
                    <span className="text-[9px] font-bold text-[#6ba5d6]">+ FOTO</span>
                  )}
                </div>
                <span className="text-[10px] font-bold">{g}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-1.5 border-t border-[#eaeaea] pt-3">
          <p className="text-[10px] font-extrabold uppercase text-[#888888]">
            Integrantes / Idols detectados
          </p>
          <div className="flex items-center gap-3 overflow-x-auto pb-1">
            {detectedMembers.map((m) => (
              <button
                key={m}
                type="button"
                onClick={() =>
                  setEditingAvatar({ type: "member", name: m, url: avatars.members[m] || "" })
                }
                className="flex flex-col items-center gap-1 flex-shrink-0"
              >
                <div
                  className={`w-12 h-12 rounded-full border-2 overflow-hidden bg-white flex items-center justify-center ${
                    avatars.members[m] ? "border-[#e89bb9]" : "border-dashed border-[#bbbbbb]"
                  }`}
                >
                  {avatars.members[m] ? (
                    <img src={avatars.members[m]} alt={m} className="w-full h-full object-cover" />
                  ) : (
                    <span className="text-[9px] font-bold text-[#7a2648]">+ FOTO</span>
                  )}
                </div>
                <span className="text-[10px] font-bold">{m}</span>
              </button>
            ))}
          </div>
        </div>

        {editingAvatar && (
          <form
            onSubmit={handleSaveAvatar}
            className="bg-white border border-[#e89bb9] p-3.5 flex flex-col sm:flex-row items-center gap-3 text-xs"
          >
            <span className="font-extrabold text-[#7a2648] whitespace-nowrap">
              Avatar para {editingAvatar.name}:
            </span>
            <input
              type="url"
              required
              value={editingAvatar.url}
              onChange={(e) => setEditingAvatar({ ...editingAvatar, url: e.target.value })}
              placeholder="Pega aquí la URL de la foto redonda..."
              className="flex-1 w-full border border-[#dcdcdc] px-3 py-1.5"
            />
            <div className="flex gap-2">
              <button
                type="submit"
                className="bg-[#141414] text-white font-bold uppercase px-4 py-1.5"
              >
                Guardar Avatar
              </button>
              <button
                type="button"
                onClick={() => setEditingAvatar(null)}
                className="border border-[#dcdcdc] px-3 py-1.5"
              >
                Cancelar
              </button>
            </div>
          </form>
        )}
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <form
          onSubmit={handleCreateProduct}
          className="lg:col-span-5 border border-[#eaeaea] bg-[#fafafa] p-6 space-y-3 text-xs"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-extrabold uppercase">Publicar en Tienda</h3>
            <div className="flex gap-1">
              <button
                type="button"
                onClick={() => setLineType("original")}
                className={`px-2.5 py-1 text-[10px] font-bold uppercase border ${
                  lineType === "original" ? "bg-[#141414] text-white" : "bg-white"
                }`}
              >
                Original
              </button>
              <button
                type="button"
                onClick={() => setLineType("fanmade")}
                className={`px-2.5 py-1 text-[10px] font-bold uppercase border flex items-center gap-1 ${
                  lineType === "fanmade" ? "bg-[#f9d8e6] text-[#7a2648]" : "bg-white"
                }`}
              >
                <Sparkles className="w-3 h-3" />
                <span>Fanmade</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <input
              type="text"
              required
              placeholder="Grupo (ej: ENHYPEN)"
              value={group}
              onChange={(e) => setGroup(e.target.value)}
              className="bg-white border border-[#dcdcdc] px-3 py-2"
            />
            <input
              type="text"
              placeholder="Idol(s) separados por coma (ej: Jake, Jungwon)"
              value={member}
              onChange={(e) => setMember(e.target.value)}
              className="bg-white border border-[#dcdcdc] px-3 py-2"
            />
          </div>

          <div className="grid grid-cols-3 gap-3">
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as any)}
              className="bg-white border border-[#dcdcdc] px-2 py-2"
            >
              <option value="Photocard">Photocard</option>
              <option value="Set">Set</option>
              <option value="Merch">Merch</option>
              <option value="Álbum">Álbum</option>
            </select>
            <input
              type="number"
              step="0.01"
              required
              placeholder="Precio $"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              className="bg-white border border-[#dcdcdc] px-3 py-2"
            />
            <input
              type="number"
              required
              placeholder="Stock"
              value={stock}
              onChange={(e) => setStock(e.target.value)}
              className="bg-white border border-[#dcdcdc] px-3 py-2"
            />
          </div>

          <input
            type="text"
            required
            placeholder="Título (ej: Romance: Untold POB Set)"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="w-full bg-white border border-[#dcdcdc] px-3 py-2"
          />

          <input
            type="url"
            required
            placeholder="Foto principal URL"
            value={image}
            onChange={(e) => setImage(e.target.value)}
            className="w-full bg-white border border-[#dcdcdc] px-3 py-2"
          />

          <label className="flex items-center gap-2 pt-1 font-bold text-[#1e4e79]">
            <input
              type="checkbox"
              checked={isMultiSet}
              onChange={(e) => setIsMultiSet(e.target.checked)}
            />
            <span>Este producto es un Set con múltiples variantes / integrantes</span>
          </label>

          {isMultiSet && (
            <div className="space-y-2 border-t border-[#eaeaea] pt-2">
              {setOptions.map((opt, idx) => (
                <div key={idx} className="grid grid-cols-12 gap-1.5 bg-white p-2 border border-[#eaeaea]">
                  <input
                    type="text"
                    placeholder="Integrante / Opción"
                    value={opt.label}
                    onChange={(e) => {
                      const copy = [...setOptions];
                      copy[idx].label = e.target.value;
                      setSetOptions(copy);
                    }}
                    className="col-span-5 border border-[#dcdcdc] px-2 py-1"
                  />
                  <input
                    type="number"
                    step="0.01"
                    placeholder="Precio"
                    value={opt.price}
                    onChange={(e) => {
                      const copy = [...setOptions];
                      copy[idx].price = e.target.value;
                      setSetOptions(copy);
                    }}
                    className="col-span-3 border border-[#dcdcdc] px-2 py-1"
                  />
                  <input
                    type="number"
                    placeholder="Stock"
                    value={opt.stock}
                    onChange={(e) => {
                      const copy = [...setOptions];
                      copy[idx].stock = e.target.value;
                      setSetOptions(copy);
                    }}
                    className="col-span-2 border border-[#dcdcdc] px-2 py-1"
                  />
                  <button
                    type="button"
                    onClick={() => setSetOptions(setOptions.filter((_, i) => i !== idx))}
                    className="col-span-2 text-red-500 flex justify-center items-center"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
              <button
                type="button"
                onClick={() =>
                  setSetOptions([...setOptions, { label: "", price: "", stock: "1", image: "" }])
                }
                className="text-[11px] font-bold underline flex items-center gap-1"
              >
                <Plus className="w-3 h-3" />
                <span>Añadir otra opción al Set</span>
              </button>
            </div>
          )}

          <button
            type="submit"
            disabled={saving}
            className="w-full bg-[#141414] text-white font-bold uppercase py-3"
          >
            {saving ? "Guardando..." : "Publicar en Tienda"}
          </button>
        </form>

        <div className="lg:col-span-7 space-y-3">
          <h3 className="text-sm font-extrabold uppercase flex items-center gap-1.5">
            <Users className="w-4 h-4 text-[#68b89e]" />
            <span>Orden Cronológico de Pedidos ({claims.length})</span>
          </h3>
          <div className="border border-[#eaeaea] divide-y divide-[#eaeaea] bg-white max-h-[65vh] overflow-y-auto">
            {claims.map((c) => (
              <div
                key={c.id}
                className="p-3.5 text-xs flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <img
                    src={c.itemImage}
                    alt={c.itemTitle}
                    className="w-10 h-12 object-contain border border-[#eaeaea] bg-[#fafafa]"
                  />
                  <div className="min-w-0">
                    <button
                      type="button"
                      onClick={() => onOpenJoiner(c.userId)}
                      className="font-extrabold text-[#1e4e79] hover:underline"
                    >
                      {c.joinerCode} · {c.joinerName}
                    </button>
                    <p className="truncate text-[#333333]">{c.itemTitle}</p>
                    <p className="text-[10px] text-[#888888]">
                      {new Date(c.createdAt).toLocaleString("es-EC")}
                    </p>
                  </div>
                </div>
                <span className="font-extrabold">${c.totalPrice.toFixed(2)}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
