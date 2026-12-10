"use client";

import React, { useEffect, useState } from "react";
import { firebaseAuth } from "@/lib/firebaseClient";
import type { ShopItem, ClaimRecord } from "@/lib/types";
import PhotoUploader from "@/components/PhotoUploader";
import {
  Plus,
  Trash2,
  Camera,
  CheckCircle2,
  Sparkles,
  Users,
  X,
  Phone,
} from "lucide-react";

interface Props {
  shopItems: ShopItem[];
  claims: ClaimRecord[];
  onRefresh: () => Promise<void>;
  onOpenJoiner: (uid: string) => void;
}

type ExpandedOrderRow = {
  rowKey: string;
  claim: ClaimRecord;
  subLabel: string;
  price: number;
  image: string;
  phone: string;
  displayName: string;
};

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
  const [category, setCategory] = useState<"Photocard" | "Set" | "Merch" | "Álbum">("Set");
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

  const [joinerProfilePreview, setJoinerProfilePreview] = useState<{
    userId: string;
    name: string;
    code: string;
    phone: string;
    goClaims: ClaimRecord[];
    shopClaims: ClaimRecord[];
    totalDebt: number;
    alsoOrdered: string[];
  } | null>(null);

  useEffect(() => {
    loadAvatars();
  }, []);

  const loadAvatars = async () => {
    try {
      const res = await fetch("/api/avatars", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setAvatars({ groups: data.groups || {}, members: data.members || {} });
      }
    } catch {}
  };

  const detectedGroups = Array.from(
    new Set(shopItems.map((i) => (i.group || "").trim().toUpperCase()).filter(Boolean))
  );

  const detectedMembers = Array.from(
    new Set(
      shopItems
        .flatMap((i) =>
          Array.isArray(i.member)
            ? i.member.map(String)
            : String(i.member || "").split(",")
        )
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
              image: o.image.trim() || imgUrl.trim(),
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
              image: imgUrl.trim(),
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
      setImgUrl("");
      setSetOptions([{ label: "", price: "", stock: "1", image: "" }]);
      setMsg("Publicado en Tienda correctamente ♡");
      await onRefresh();
    } finally {
      setSaving(false);
    }
  };

  const shopClaims = claims.filter((c) => c.source === "shop");
  const totalSold = shopClaims.reduce((acc, c) => acc + Number(c.totalPrice || 0), 0);
  const collectedShop = shopClaims.reduce((acc, c) => acc + Number(c.amountPaid || 0), 0);
  const pendingCollect = shopClaims.reduce(
    (acc, c) => acc + Math.max(0, Number(c.totalPrice || 0) - Number(c.amountPaid || 0)),
    0
  );

  const getClaimPhone = (c: any): string =>
    String(
      c?.joinerPhone ||
        c?.phone ||
        c?.whatsapp ||
        c?.telefono ||
        c?.userPhone ||
        ""
    ).trim();

  const expandClaimIntoRows = (c: ClaimRecord): ExpandedOrderRow[] => {
    const anyClaim = c as any;
    const phone = getClaimPhone(anyClaim);
    const displayName = c.joinerName || "Joiner";

    const rawParts = Array.isArray(anyClaim.items)
      ? anyClaim.items
      : Array.isArray(anyClaim.options)
      ? anyClaim.options
      : Array.isArray(anyClaim.selectedOptions)
      ? anyClaim.selectedOptions
      : [];

    if (rawParts.length > 1) {
      return rawParts.map((part: any, idx: number) => {
        const label =
          typeof part === "string"
            ? part
            : part?.label || part?.name || part?.nombre || `Ítem ${idx + 1}`;
        const partPrice =
          typeof part === "object" && part !== null && part.price !== undefined
            ? Number(part.price)
            : Number(c.totalPrice || 0) / rawParts.length;
        const partImg =
          (typeof part === "object" && part !== null && (part.image || part.imagen)) ||
          c.itemImage;

        return {
          rowKey: `${c.id}-part-${idx}`,
          claim: c,
          subLabel: `${c.itemTitle} — ${label}`,
          price: Number.isFinite(partPrice) ? partPrice : 0,
          image: partImg,
          phone,
          displayName,
        };
      });
    }

    const titleStr = String(c.itemTitle || "");
    const splitPieces = titleStr.includes(" + ")
      ? titleStr.split(" + ").map((s) => s.trim()).filter(Boolean)
      : [];

    if (splitPieces.length > 1) {
      const unitPrice = Number(c.totalPrice || 0) / splitPieces.length;
      return splitPieces.map((piece, idx) => ({
        rowKey: `${c.id}-split-${idx}`,
        claim: c,
        subLabel: piece,
        price: Number.isFinite(unitPrice) ? unitPrice : 0,
        image: c.itemImage,
        phone,
        displayName,
      }));
    }

    return [
      {
        rowKey: `${c.id}-single`,
        claim: c,
        subLabel: c.itemTitle,
        price: Number(c.totalPrice || 0),
        image: c.itemImage,
        phone,
        displayName,
      },
    ];
  };

  const expandedOrderRows: ExpandedOrderRow[] = shopClaims.flatMap(expandClaimIntoRows);

  const handleOpenJoinerAdminView = (row: ExpandedOrderRow) => {
    const c = row.claim;
    const allUserClaims = claims.filter(
      (item) =>
        (c.userId && item.userId === c.userId) ||
        (!c.userId &&
          c.joinerCode &&
          item.joinerCode &&
          item.joinerCode.toLowerCase() === c.joinerCode.toLowerCase())
    );
    const userGoClaims = allUserClaims.filter((item) => item.source === "go");
    const userShopClaims = allUserClaims.filter((item) => item.source === "shop");
    const totalDebt = allUserClaims.reduce(
      (sum, item) =>
        sum + Math.max(0, Number(item.totalPrice || 0) - Number(item.amountPaid || 0)),
      0
    );
    const alsoOrdered = allUserClaims
      .filter((item) => item.id !== c.id)
      .map((item) => item.itemTitle)
      .filter(Boolean);

    setJoinerProfilePreview({
      userId: c.userId,
      name: row.displayName,
      code: c.joinerCode || "",
      phone: row.phone,
      goClaims: userGoClaims,
      shopClaims: userShopClaims,
      totalDebt,
      alsoOrdered,
    });
  };

  return (
    <div className="space-y-8">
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

      {msg && (
        <div className="bg-[#d7f3ea] border border-[#68b89e] text-[#1c5946] p-3 text-xs font-bold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" />
          <span>{msg}</span>
        </div>
      )}

      <div className="border border-[#eaeaea] bg-[#fafafa] p-5 space-y-4">
        <div>
          <h3 className="text-sm font-extrabold uppercase tracking-wider flex items-center gap-1.5">
            <Camera className="w-4 h-4 text-[#e89bb9]" />
            <span>Avatares Circulares de Grupos e Idols (Buscador Pocamarket)</span>
          </h3>
          <p className="text-[11px] text-[#666666] mt-0.5">
            Toca cualquier círculo para asignar o subir su foto de perfil en la tienda.
          </p>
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
            className="bg-white border border-[#e89bb9] p-3.5 flex flex-wrap items-center gap-3 text-xs"
          >
            <span className="font-extrabold text-[#7a2648]">
              Avatar para {editingAvatar.name}:
            </span>
            <input
              type="url"
              required
              value={editingAvatar.url}
              onChange={(e) => setEditingAvatar({ ...editingAvatar, url: e.target.value })}
              placeholder="URL o sube de galería..."
              className="flex-1 min-w-[180px] border border-[#dcdcdc] px-3 py-1.5"
            />
            <PhotoUploader
              label="Subir foto"
              onUploaded={(url) => setEditingAvatar({ ...editingAvatar, url })}
            />
            <button type="submit" className="bg-[#141414] text-white font-bold uppercase px-4 py-1.5">
              Guardar
            </button>
            <button
              type="button"
              onClick={() => setEditingAvatar(null)}
              className="border border-[#dcdcdc] px-3 py-1.5"
            >
              Cancelar
            </button>
          </form>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <form
          onSubmit={handleCreateProduct}
          className="lg:col-span-6 border border-[#eaeaea] bg-[#fafafa] p-6 space-y-4 text-xs"
        >
          <div className="flex items-center justify-between border-b border-[#eaeaea] pb-3">
            <div>
              <h3 className="text-sm font-extrabold uppercase">Publicar en Tienda (Shop)</h3>
              <p className="text-[11px] text-[#666666]">
                Sube una unidad suelta o un Set con múltiples opciones (PC, llavero, combo...).
              </p>
            </div>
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
            <div>
              <label className="block font-bold mb-1">Grupo</label>
              <input
                type="text"
                required
                placeholder="Ej: ENHYPEN"
                value={group}
                onChange={(e) => setGroup(e.target.value)}
                className="w-full bg-white border border-[#dcdcdc] px-3 py-2"
              />
            </div>
            <div>
              <label className="block font-bold mb-1">Idol(s) (separados por coma)</label>
              <input
                type="text"
                placeholder="Ej: Sunghoon o Jake, Jungwon"
                value={member}
                onChange={(e) => setMember(e.target.value)}
                className="w-full bg-white border border-[#dcdcdc] px-3 py-2"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-bold mb-1">Tipo</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as any)}
                className="w-full bg-white border border-[#dcdcdc] px-2 py-2"
              >
                <option value="Set">Set (PCs / Items)</option>
                <option value="Photocard">Photocard</option>
                <option value="Merch">Merch / Llavero</option>
                <option value="Álbum">Álbum</option>
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="block font-bold mb-1">Nombre general del Set o Ítem</label>
              <input
                type="text"
                required
                placeholder="Ej: Set Sunghoon Romance: Untold"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full bg-white border border-[#dcdcdc] px-3 py-2"
              />
            </div>
          </div>

          <div className="space-y-2 border-t border-[#eaeaea] pt-3">
            <label className="block font-bold">Foto principal de portada</label>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="url"
                required
                placeholder="URL o sube de galería..."
                value={imgUrl}
                onChange={(e) => setImgUrl(e.target.value)}
                className="flex-1 min-w-[180px] bg-white border border-[#dcdcdc] px-3 py-2"
              />
              <PhotoUploader
                label="Subir foto portada"
                onUploaded={(url) => setImgUrl(url)}
              />
            </div>
          </div>

          <label className="flex items-center gap-2 pt-1 font-extrabold text-[#7a2648] cursor-pointer">
            <input
              type="checkbox"
              checked={isMultiSet}
              onChange={(e) => setIsMultiSet(e.target.checked)}
              className="w-4 h-4 accent-[#e89bb9]"
            />
            <span>Publicar varias opciones dentro de este Set (ej: 1 PC, 1 Llavero, PC + Llavero)</span>
          </label>

          {!isMultiSet ? (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-bold mb-1">Precio ($ USD)</label>
                <input
                  type="number"
                  step="0.01"
                  required
                  placeholder="Ej: 8.00"
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  className="w-full bg-white border border-[#dcdcdc] px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-bold mb-1">Stock disponible</label>
                <input
                  type="number"
                  required
                  placeholder="1"
                  value={stock}
                  onChange={(e) => setStock(e.target.value)}
                  className="w-full bg-white border border-[#dcdcdc] px-3 py-2"
                />
              </div>
            </div>
          ) : (
            <div className="space-y-3 border-t border-[#eaeaea] pt-3">
              {setOptions.map((opt, idx) => (
                <div key={idx} className="bg-white p-3 border border-[#eaeaea] space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-extrabold text-[#7a2648]">
                      Opción #{idx + 1} del Set
                    </span>
                    {setOptions.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setSetOptions(setOptions.filter((_, i) => i !== idx))}
                        className="text-red-500 text-[11px] font-bold flex items-center gap-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Quitar</span>
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-12 gap-2">
                    <input
                      type="text"
                      required
                      placeholder="Nombre (ej: 1 PC / 1 Llavero / PC + Llavero)"
                      value={opt.label}
                      onChange={(e) => {
                        const copy = [...setOptions];
                        copy[idx].label = e.target.value;
                        setSetOptions(copy);
                      }}
                      className="col-span-6 border border-[#dcdcdc] px-2.5 py-1.5"
                    />
                    <input
                      type="number"
                      step="0.01"
                      required
                      placeholder="Precio $"
                      value={opt.price}
                      onChange={(e) => {
                        const copy = [...setOptions];
                        copy[idx].price = e.target.value;
                        setSetOptions(copy);
                      }}
                      className="col-span-3 border border-[#dcdcdc] px-2.5 py-1.5"
                    />
                    <input
                      type="number"
                      required
                      placeholder="Stock"
                      value={opt.stock}
                      onChange={(e) => {
                        const copy = [...setOptions];
                        copy[idx].stock = e.target.value;
                        setSetOptions(copy);
                      }}
                      className="col-span-3 border border-[#dcdcdc] px-2.5 py-1.5"
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="url"
                      placeholder="Foto individual opcional (si no, usa la portada)"
                      value={opt.image}
                      onChange={(e) => {
                        const copy = [...setOptions];
                        copy[idx].image = e.target.value;
                        setSetOptions(copy);
                      }}
                      className="flex-1 min-w-[150px] border border-[#dcdcdc] px-2.5 py-1.5"
                    />
                    <PhotoUploader
                      label="Foto opción"
                      onUploaded={(url) => {
                        const copy = [...setOptions];
                        copy[idx].image = url;
                        setSetOptions(copy);
                      }}
                    />
                  </div>
                </div>
              ))}

              <button
                type="button"
                onClick={() =>
                  setSetOptions([...setOptions, { label: "", price: "", stock: "1", image: "" }])
                }
                className="bg-white border border-[#141414] px-3 py-1.5 text-[11px] font-bold flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Añadir otra opción al Set</span>
              </button>
            </div>
          )}

          <button
            type="submit"
            disabled={saving}
            className="w-full bg-[#141414] text-white font-bold uppercase py-3"
          >
            {saving ? "Guardando..." : "Publicar en Tienda ♡"}
          </button>
        </form>

        <div className="lg:col-span-6 space-y-3">
          <h3 className="text-sm font-extrabold uppercase flex items-center gap-1.5">
            <Users className="w-4 h-4 text-[#68b89e]" />
            <span>Orden Cronológico de Pedidos ({expandedOrderRows.length})</span>
          </h3>
          <div className="border border-[#eaeaea] divide-y divide-[#eaeaea] bg-white max-h-[72vh] overflow-y-auto">
            {expandedOrderRows.map((row) => {
              const c = row.claim;
              const parsedDate = new Date(c.createdAt);
              const dateLabel = isNaN(parsedDate.getTime())
                ? "Pedido registrado"
                : parsedDate.toLocaleDateString("es-EC", {
                    day: "2-digit",
                    month: "short",
                    year: "numeric",
                  });

              return (
                <div
                  key={row.rowKey}
                  className="p-3.5 text-xs flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <img
                      src={row.image}
                      alt={row.subLabel}
                      className="w-10 h-12 object-contain border border-[#eaeaea] bg-[#fafafa] flex-shrink-0"
                    />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <button
                          type="button"
                          onClick={() => handleOpenJoinerAdminView(row)}
                          className="font-extrabold text-[#1e4e79] hover:underline text-left"
                        >
                          {c.joinerCode} · {row.displayName}
                        </button>
                        {row.phone && (
                          <span className="text-[11px] font-bold text-[#1c5946] inline-flex items-center gap-1">
                            <Phone className="w-3 h-3" />
                            <span>{row.phone}</span>
                          </span>
                        )}
                      </div>
                      <p className="truncate text-[#333333]">{row.subLabel}</p>
                      <p className="text-[10px] text-[#888888]">{dateLabel}</p>
                    </div>
                  </div>
                  <span className="font-extrabold flex-shrink-0">
                    ${Number(row.price || 0).toFixed(2)}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {joinerProfilePreview && (
        <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4">
          <div className="bg-white border border-[#eaeaea] max-w-2xl w-full max-h-[88vh] overflow-y-auto p-6 space-y-5 text-xs">
            <div className="flex items-start justify-between gap-3 border-b border-[#eaeaea] pb-3">
              <div>
                <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#7a2648]">
                  Perfil del Joiner · Vista Admin
                </p>
                <h4 className="text-lg font-black text-[#141414]">
                  {joinerProfilePreview.code ? `${joinerProfilePreview.code} · ` : ""}
                  {joinerProfilePreview.name}
                </h4>
                {joinerProfilePreview.phone && (
                  <p className="text-xs font-bold text-[#1c5946] mt-0.5">
                    Tel: {joinerProfilePreview.phone}
                  </p>
                )}
              </div>
              <div className="flex items-center gap-2">
                {joinerProfilePreview.userId && (
                  <button
                    type="button"
                    onClick={() => {
                      const uid = joinerProfilePreview.userId;
                      setJoinerProfilePreview(null);
                      onOpenJoiner(uid);
                    }}
                    className="border border-[#141414] px-3 py-1.5 font-bold hover:bg-[#fafafa]"
                  >
                    Abrir expediente completo
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setJoinerProfilePreview(null)}
                  className="p-1.5 border border-[#eaeaea] hover:bg-[#fafafa]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="border border-[#eaeaea] bg-[#f9d8e6]/25 p-3">
                <p className="text-[10px] font-extrabold uppercase text-[#7a2648]">
                  Compró en GO
                </p>
                <p className="text-base font-black mt-0.5">
                  {joinerProfilePreview.goClaims.length} ítems ($
                  {joinerProfilePreview.goClaims
                    .reduce((s, x) => s + Number(x.totalPrice || 0), 0)
                    .toFixed(2)}
                  )
                </p>
              </div>

              <div className="border border-[#eaeaea] bg-[#d8ecfa]/30 p-3">
                <p className="text-[10px] font-extrabold uppercase text-[#1e4e79]">
                  Compró en Shop
                </p>
                <p className="text-base font-black mt-0.5">
                  {joinerProfilePreview.shopClaims.length} ítems ($
                  {joinerProfilePreview.shopClaims
                    .reduce((s, x) => s + Number(x.totalPrice || 0), 0)
                    .toFixed(2)}
                  )
                </p>
              </div>

              <div className="border border-[#eaeaea] bg-[#fff8e6] p-3">
                <p className="text-[10px] font-extrabold uppercase text-[#8a5a00]">
                  Cuánto debe
                </p>
                <p className="text-base font-black text-[#8a5a00] mt-0.5">
                  ${joinerProfilePreview.totalDebt.toFixed(2)} USD
                </p>
              </div>
            </div>

            <div className="space-y-2">
              <h5 className="font-extrabold uppercase text-[11px] text-[#333333]">
                Compras en GO
              </h5>
              {joinerProfilePreview.goClaims.length === 0 ? (
                <p className="text-[#888888] border border-[#eaeaea] p-3">
                  No registra compras en GO.
                </p>
              ) : (
                <div className="border border-[#eaeaea] divide-y divide-[#f2f2f2]">
                  {joinerProfilePreview.goClaims.map((gc) => (
                    <div key={gc.id} className="p-2.5 flex justify-between gap-2">
                      <span>{gc.itemTitle}</span>
                      <span className="font-bold">
                        ${Number(gc.totalPrice || 0).toFixed(2)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="space-y-2">
              <h5 className="font-extrabold uppercase text-[11px] text-[#333333]">
                Compras en Shop
              </h5>
              {joinerProfilePreview.shopClaims.length === 0 ? (
                <p className="text-[#888888] border border-[#eaeaea] p-3">
                  No registra compras en Shop.
                </p>
              ) : (
                <div className="border border-[#eaeaea] divide-y divide-[#f2f2f2]">
                  {joinerProfilePreview.shopClaims.map((sc) => (
                    <div key={sc.id} className="p-2.5 flex justify-between gap-2">
                      <span>{sc.itemTitle}</span>
                      <span className="font-bold">
                        ${Number(sc.totalPrice || 0).toFixed(2)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="border border-[#eaeaea] bg-[#fafafa] p-3.5 space-y-1">
              <h5 className="font-extrabold uppercase text-[11px] text-[#7a2648]">
                También ordenó:
              </h5>
              {joinerProfilePreview.alsoOrdered.length === 0 ? (
                <p className="text-[#777777]">Sin otros pedidos adicionales.</p>
              ) : (
                <p className="text-[#222222] font-medium">
                  {joinerProfilePreview.alsoOrdered.join(" · ")}
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
