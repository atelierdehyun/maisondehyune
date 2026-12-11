"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { onAuthStateChanged, User } from "firebase/auth";
import { doc, updateDoc, arrayUnion, arrayRemove, getDoc } from "firebase/firestore";
import { firebaseAuth, firebaseDb } from "@/lib/firebaseClient";
import type { ShopItem, JoinerProfile } from "@/lib/types";
import {
  Heart,
  Tablet,
  ShoppingBag,
  CheckCircle2,
  Search,
  ChevronDown,
  SlidersHorizontal,
  X,
  Check,
} from "lucide-react";

type ParsedShopOption = {
  label: string;
  price: number;
  stock: number;
  image: string;
};

function normalizeMemberName(raw: string): string {
  const clean = raw.trim().toUpperCase();
  if (clean === "EVAN" || clean === "HEESEUNG") return "HEESEUNG / EVAN";
  if (clean === "RIKI" || clean === "NI-KI" || clean === "NIKI") return "NI-KI";
  return clean;
}

function getBaseSetTitle(rawTitle: string): string {
  const clean = String(rawTitle || "").trim();
  if (!clean) return "";
  const withoutDash = clean.includes(" — ")
    ? clean.split(" — ")[0].trim()
    : clean.includes(" - ")
    ? clean.split(" - ")[0].trim()
    : clean;
  return withoutDash.replace(/\s*#\d+\s*$/i, "").trim();
}

function extractOptionLabel(raw: any, fallbackTitle = "", fallbackMember = ""): string {
  if (typeof raw === "string") return raw.trim();
  const direct = String(
    raw?.label ||
      raw?.name ||
      raw?.nombre ||
      raw?.option ||
      raw?.opcion ||
      raw?.selectedOption ||
      raw?.claimOption ||
      raw?.variant ||
      raw?.title ||
      raw?.member ||
      ""
  ).trim();
  if (direct) return direct;
  if (fallbackMember.trim()) return fallbackMember.trim();
  const cleanTitle = String(fallbackTitle || "").trim();
  if (cleanTitle.includes(" — ")) return cleanTitle.split(" — ").slice(1).join(" — ").trim();
  if (cleanTitle.includes(" - ")) return cleanTitle.split(" - ").slice(1).join(" - ").trim();
  return cleanTitle || "Opción";
}

function extractItemOptions(item: any, allItems: any[] = []): ParsedShopOption[] {
  const fallbackImg = String(item?.image || "").trim();
  const fallbackPrice = Number(item?.price ?? 0);
  const fallbackStock = Math.max(0, Number(item?.stock ?? 0));

  const rawList =
    Array.isArray(item?.options) && item.options.length > 0
      ? item.options
      : Array.isArray(item?.variants) && item.variants.length > 0
      ? item.variants
      : Array.isArray(item?.items) && item.items.length > 0
      ? item.items
      : [];

  if (rawList.length > 0) {
    const mapped = rawList
      .map((opt: any) => {
        const lbl = extractOptionLabel(opt, item?.title, item?.member);
        if (!lbl) return null;
        return {
          label: lbl,
          price:
            typeof opt === "object" && opt !== null && opt.price !== undefined
              ? Number(opt.price)
              : typeof opt === "object" && opt !== null && opt.precio !== undefined
              ? Number(opt.precio)
              : fallbackPrice,
          stock:
            typeof opt === "object" && opt !== null && opt.stock !== undefined
              ? Math.max(0, Number(opt.stock))
              : fallbackStock > 0
              ? fallbackStock
              : 1,
          image:
            typeof opt === "object" && opt !== null
              ? String(opt.image || opt.imagen || fallbackImg || "").trim()
              : fallbackImg,
        };
      })
      .filter(Boolean) as ParsedShopOption[];

    if (mapped.length > 0) return mapped;
  }

  const baseTitle = getBaseSetTitle(String(item?.title || "")).toLowerCase();
  const groupStr = String(item?.group || "").trim().toLowerCase();
  const siblings = allItems.filter((other: any) => {
    const otherBase = getBaseSetTitle(String(other?.title || "")).toLowerCase();
    const otherGroup = String(other?.group || "").trim().toLowerCase();
    return Boolean(baseTitle && otherBase === baseTitle && otherGroup === groupStr);
  });

  if (siblings.length > 1) {
    return siblings.map((sib: any) => {
      const lbl = extractOptionLabel(sib, sib?.title, sib?.member);
      return {
        label: lbl,
        price: Number(sib?.price ?? fallbackPrice),
        stock: Math.max(0, Number(sib?.stock ?? 0)),
        image: String(sib?.image || fallbackImg || "").trim(),
      };
    });
  }

  const memberStr = String(item?.member || "").trim();
  if (memberStr.includes(",")) {
    const parts = memberStr
      .split(",")
      .map((p) => p.trim())
      .filter(Boolean);
    if (parts.length > 0) {
      return parts.map((p) => ({
        label: p,
        price: fallbackPrice,
        stock: fallbackStock,
        image: fallbackImg,
      }));
    }
  }

  const singleLabel = memberStr || String(item?.title || "Opción única").trim();
  return [
    {
      label: singleLabel,
      price: fallbackPrice,
      stock: fallbackStock,
      image: fallbackImg,
    },
  ];
}

export default function TiendaPocamarketPage() {
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<JoinerProfile | null>(null);
  const [items, setItems] = useState<ShopItem[]>([]);
  const [customAvatars, setCustomAvatars] = useState<{
    groups: Record<string, string>;
    members: Record<string, string>;
  }>({ groups: {}, members: {} });
  const [loading, setLoading] = useState(true);

  const [searchText, setSearchText] = useState("");
  const [lineTab, setLineTab] = useState<"original" | "fanmade">("original");
  const [selectedGroup, setSelectedGroup] = useState("Todos");
  const [groupMenuOpen, setGroupMenuOpen] = useState(false);
  const [selectedMember, setSelectedMember] = useState("Todos");
  const [selectedType, setSelectedType] = useState("Todos");
  const [priceSort, setPriceSort] = useState<"default" | "asc" | "desc">("default");
  const [hideOutOfStock, setHideOutOfStock] = useState(false);
  const [onlyWishlist, setOnlyWishlist] = useState(false);

  const [fairMode, setFairMode] = useState(false);
  const [fairBuyerName, setFairBuyerName] = useState("");
  const [claimingId, setClaimingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState("");

  // Modal de selección de opción y confirmación de pedido
  const [modalItem, setModalItem] = useState<ShopItem | null>(null);
  const [modalOptions, setModalOptions] = useState<ParsedShopOption[]>([]);
  const [chosenOption, setChosenOption] = useState<string>("");
  const [chosenQty, setChosenQty] = useState<number>(1);
  const [modalError, setModalError] = useState<string>("");

  useEffect(() => {
    const unsub = onAuthStateChanged(firebaseAuth, async (user) => {
      setAuthUser(user);
      if (user) {
        try {
          const snap = await getDoc(doc(firebaseDb, "users", user.uid));
          if (snap.exists()) setProfile(snap.data() as JoinerProfile);
        } catch {}
      }
    });
    loadShopItems();
    return () => unsub();
  }, []);

  const loadShopItems = async () => {
    setLoading(true);
    try {
      const [res, avRes] = await Promise.all([
        fetch("/api/datos-reales", { cache: "no-store" }),
        fetch("/api/avatars", { cache: "no-store" }),
      ]);
      const data = await res.json();
      const avData = await avRes.json();
      if (Array.isArray(data.shopItems)) setItems(data.shopItems);
      if (avData.groups || avData.members) {
        setCustomAvatars({
          groups: avData.groups || {},
          members: avData.members || {},
        });
      }
    } finally {
      setLoading(false);
    }
  };

  const lineItems = items.filter((item: any) => {
    const isFanmade =
      Boolean(item.isFanmade) ||
      String(item.category || "").toLowerCase().includes("fanmade") ||
      String(item.title || "").toLowerCase().includes("fanmade");
    return lineTab === "fanmade" ? isFanmade : !isFanmade;
  });

  const groupMap = new Map<string, string>();
  lineItems.forEach((it) => {
    const g = (it.group || "OTROS").toUpperCase();
    const preferredImg = customAvatars.groups[g] || it.image;
    if (!groupMap.has(g) && preferredImg) groupMap.set(g, preferredImg);
  });
  const allGroups = Array.from(groupMap.entries());

  const memberMap = new Map<string, string>();
  lineItems
    .filter((it) => selectedGroup === "Todos" || (it.group || "").toUpperCase() === selectedGroup)
    .forEach((it) => {
      if (it.member && it.member.trim()) {
        it.member
          .split(",")
          .map((part) => normalizeMemberName(part))
          .filter(Boolean)
          .forEach((m) => {
            const preferredImg = customAvatars.members[m] || it.image;
            if (!memberMap.has(m)) memberMap.set(m, preferredImg);
          });
      }
    });

  const memberCircles = Array.from(memberMap.entries());

  const toggleWishlist = async (itemId: string) => {
    if (!authUser || !profile) {
      setFeedback("Inicia sesión en Joiner Desk para guardar tus photocards favoritas.");
      return;
    }
    const isSaved = profile.wishlist?.includes(itemId);
    try {
      await updateDoc(doc(firebaseDb, "users", authUser.uid), {
        wishlist: isSaved ? arrayRemove(itemId) : arrayUnion(itemId),
      });
    } catch {}
    setProfile({
      ...profile,
      wishlist: isSaved
        ? profile.wishlist.filter((id) => id !== itemId)
        : [...(profile.wishlist || []), itemId],
    });
  };

  const openClaimModal = (item: ShopItem) => {
    if (item.stock <= 0) return;
    if (!fairMode && !authUser) {
      setFeedback("Inicia sesión en Joiner Desk para reclamar ítems.");
      return;
    }
    if (fairMode && !fairBuyerName.trim()) {
      setFeedback("Escribe el nombre del cliente en la barra de Modo Feria.");
      return;
    }

    const opts = extractItemOptions(item, items);
    const firstAvailable = opts.find((o) => o.stock > 0) || opts[0];
    setModalItem(item);
    setModalOptions(opts);
    setChosenOption(firstAvailable?.label || item.title);
    setChosenQty(1);
    setModalError("");
  };

  const activeOptionObj =
    modalOptions.find((o) => o.label === chosenOption) || modalOptions[0] || null;
  const maxSelectableQty = Math.max(
    1,
    activeOptionObj && activeOptionObj.stock > 0
      ? Math.min(Number(modalItem?.stock || 1), activeOptionObj.stock)
      : Number(modalItem?.stock || 1)
  );
  const unitPriceToCharge =
    activeOptionObj && Number.isFinite(activeOptionObj.price)
      ? activeOptionObj.price
      : Number(modalItem?.price || 0);
  const previewImageToShow =
    activeOptionObj?.image || String(modalItem?.image || "");

  const handleConfirmClaim = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!modalItem) return;
    if (!chosenOption.trim()) {
      setModalError("Selecciona una opción antes de confirmar tu pedido.");
      return;
    }
    const safeQty = Math.max(1, Math.min(maxSelectableQty, Number(chosenQty || 1)));

    setClaimingId(modalItem.id);
    setModalError("");
    setFeedback("");
    try {
      const token = authUser ? await authUser.getIdToken() : "";
      const res = await fetch("/api/shop/claim", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          itemId: modalItem.id,
          quantity: safeQty,
          selectedOption: chosenOption.trim(),
          option: chosenOption.trim(),
          member: chosenOption.trim(),
          unitPrice: unitPriceToCharge,
          fairMode,
          fairBuyerName: fairBuyerName.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setModalError(data.error || "No se pudo confirmar el pedido.");
      } else {
        setFeedback(
          fairMode
            ? `¡Entregado en feria a ${fairBuyerName} (${chosenOption.trim()} x${safeQty})!`
            : `¡Pedido confirmado! "${modalItem.title} — ${chosenOption.trim()}" (x${safeQty}) ya está en tu Joiner Desk.`
        );
        setModalItem(null);
        await loadShopItems();
      }
    } finally {
      setClaimingId(null);
    }
  };

  const isAdmin =
    authUser?.email?.toLowerCase() === "liahwang1852@gmail.com" ||
    profile?.role === "admin";

  const filteredItems = lineItems
    .filter((item) => {
      if (hideOutOfStock && item.stock <= 0) return false;
      if (selectedGroup !== "Todos" && (item.group || "").toUpperCase() !== selectedGroup)
        return false;
      if (selectedMember !== "Todos") {
        const itemMembers = (item.member || "")
          .split(",")
          .map((part) => normalizeMemberName(part));
        if (!itemMembers.includes(selectedMember)) return false;
      }

      if (selectedType !== "Todos") {
        const cat = String(item.category || "").toLowerCase();
        const title = String(item.title || "").toLowerCase();
        const target = selectedType.toLowerCase();
        if (!cat.includes(target) && !title.includes(target)) return false;
      }
      if (onlyWishlist && !profile?.wishlist?.includes(item.id)) return false;
      if (searchText.trim()) {
        const q = searchText.toLowerCase();
        const matchTitle = (item.title || "").toLowerCase().includes(q);
        const matchMember = (item.member || "").toLowerCase().includes(q);
        const matchGroup = (item.group || "").toLowerCase().includes(q);
        if (!matchTitle && !matchMember && !matchGroup) return false;
      }
      return true;
    })
    .sort((a, b) => {
      if (a.stock > 0 && b.stock <= 0) return -1;
      if (a.stock <= 0 && b.stock > 0) return 1;
      if (priceSort === "asc") return a.price - b.price;
      if (priceSort === "desc") return b.price - a.price;
      return 0;
    });

  const activeGroupAvatar =
    selectedGroup !== "Todos" ? groupMap.get(selectedGroup) : allGroups[0]?.[1];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-8 py-6 space-y-5">
      <div className="flex items-center gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[#888888] absolute left-4 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            placeholder="Busca tus photocards favoritas, grupo o idol..."
            className="w-full bg-[#f5f5f7] hover:bg-[#efeff2] focus:bg-white border border-transparent focus:border-[#e89bb9] rounded-full pl-11 pr-4 py-2.5 text-xs sm:text-sm focus:outline-none transition-all"
          />
        </div>

        <Link
          href="/cuenta"
          className="p-2.5 text-[#141414] hover:text-[#6ba5d6] transition-colors"
          title="Mis Claims"
        >
          <ShoppingBag className="w-5 h-5 stroke-[1.8]" />
        </Link>

        <button
          onClick={() => setOnlyWishlist(!onlyWishlist)}
          className={`p-2.5 rounded-full transition-colors relative ${
            onlyWishlist ? "bg-[#f9d8e6] text-[#7a2648]" : "text-[#141414] hover:text-[#e89bb9]"
          }`}
          title="Mi Wishlist"
        >
          <Heart className={`w-5 h-5 stroke-[1.8] ${onlyWishlist ? "fill-[#7a2648]" : ""}`} />
        </button>

        {isAdmin && (
          <button
            onClick={() => setFairMode(!fairMode)}
            className={`px-3.5 py-2 rounded-full text-[11px] font-extrabold uppercase tracking-wider border flex items-center gap-1.5 ${
              fairMode
                ? "bg-[#141414] text-white border-[#141414]"
                : "bg-[#d8ecfa]/50 border-[#6ba5d6] text-[#1e4e79]"
            }`}
          >
            <Tablet className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{fairMode ? "Feria ON" : "Feria"}</span>
          </button>
        )}
      </div>

      {fairMode && (
        <div className="bg-[#141414] text-white rounded-2xl p-4 flex flex-col sm:flex-row items-center justify-between gap-3">
          <p className="text-xs font-bold text-[#f9d8e6]">
            MODO FERIA ACTIVO: Escribe el nombre del comprador para entregar al instante.
          </p>
          <input
            type="text"
            value={fairBuyerName}
            onChange={(e) => setFairBuyerName(e.target.value)}
            placeholder="Nombre o @IG del cliente..."
            className="w-full sm:w-64 bg-white text-[#141414] rounded-full px-4 py-1.5 text-xs font-medium"
          />
        </div>
      )}

      <div className="relative">
        <div className="flex items-start gap-4 overflow-x-auto pb-2 pt-1">
          <button
            onClick={() => setGroupMenuOpen(!groupMenuOpen)}
            className="flex flex-col items-center gap-1.5 flex-shrink-0 relative"
          >
            <div className="relative w-16 h-16 rounded-full p-0.5 bg-gradient-to-tr from-[#e89bb9] via-[#6ba5d6] to-[#68b89e]">
              <div className="w-full h-full rounded-full bg-[#141414] overflow-hidden flex items-center justify-center">
                {activeGroupAvatar ? (
                  <img
                    src={activeGroupAvatar}
                    alt={selectedGroup}
                    onError={(e) => {
                      e.currentTarget.style.display = "none";
                    }}
                    className="w-full h-full object-cover opacity-85"
                  />
                ) : (
                  <span className="text-white text-[10px] font-black">ALL</span>
                )}
              </div>
              <span className="absolute -top-0.5 -left-0.5 bg-[#6ba5d6] text-white text-[9px] font-extrabold px-1.5 py-0.5 rounded-full shadow">
                ▾
              </span>
            </div>
            <span className="text-[11px] font-extrabold text-[#141414] max-w-[74px] truncate">
              {selectedGroup === "Todos" ? "Grupos" : selectedGroup}
            </span>
          </button>

          <div className="h-14 w-[1px] bg-[#eaeaea] self-center flex-shrink-0" />

          {memberCircles.map(([memberName, photo]) => {
            const active = selectedMember === memberName;
            return (
              <button
                key={memberName}
                onClick={() => setSelectedMember(active ? "Todos" : memberName)}
                className="flex flex-col items-center gap-1.5 flex-shrink-0 group"
              >
                <div
                  className={`w-16 h-16 rounded-full overflow-hidden border-2 transition-all bg-[#fafafa] ${
                    active
                      ? "border-[#e89bb9] ring-2 ring-[#f9d8e6] scale-105"
                      : "border-[#eaeaea] group-hover:border-[#bbbbbb]"
                  }`}
                >
                  <img
                    src={photo}
                    alt={memberName}
                    onError={(e) => {
                      e.currentTarget.style.display = "none";
                    }}
                    className="w-full h-full object-cover"
                  />
                </div>
                <span
                  className={`text-[10px] font-bold uppercase tracking-tight max-w-[72px] text-center leading-tight line-clamp-2 ${
                    active ? "text-[#7a2648] font-extrabold" : "text-[#444444]"
                  }`}
                >
                  {memberName}
                </span>
              </button>
            );
          })}
        </div>

        {groupMenuOpen && (
          <div className="mt-2 bg-white border border-[#eaeaea] rounded-2xl shadow-lg p-3 flex flex-wrap gap-2 z-30">
            <button
              onClick={() => {
                setSelectedGroup("Todos");
                setSelectedMember("Todos");
                setGroupMenuOpen(false);
              }}
              className={`px-3 py-1.5 rounded-full text-xs font-bold border ${
                selectedGroup === "Todos"
                  ? "bg-[#141414] text-white border-[#141414]"
                  : "bg-[#fafafa] border-[#eaeaea]"
              }`}
            >
              Todos los grupos
            </button>
            {allGroups.map(([gName]) => (
              <button
                key={gName}
                onClick={() => {
                  setSelectedGroup(gName);
                  setSelectedMember("Todos");
                  setGroupMenuOpen(false);
                }}
                className={`px-3 py-1.5 rounded-full text-xs font-bold border ${
                  selectedGroup === gName
                    ? "bg-[#f9d8e6] text-[#7a2648] border-[#e89bb9]"
                    : "bg-[#fafafa] border-[#eaeaea] hover:border-[#141414]"
                }`}
              >
                {gName}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="flex items-center gap-2 overflow-x-auto pb-2 border-b border-[#f0f0f0]">
        <div className="p-2 rounded-xl border border-[#eaeaea] text-[#555555] flex-shrink-0">
          <SlidersHorizontal className="w-4 h-4" />
        </div>

        <button
          onClick={() => {
            setLineTab(lineTab === "original" ? "fanmade" : "original");
            setSelectedGroup("Todos");
            setSelectedMember("Todos");
          }}
          className={`px-3.5 py-1.5 rounded-xl text-xs font-bold border whitespace-nowrap transition-colors ${
            lineTab === "fanmade"
              ? "bg-[#f9d8e6] border-[#e89bb9] text-[#7a2648]"
              : "bg-white border-[#eaeaea] text-[#141414] hover:border-[#141414]"
          }`}
        >
          {lineTab === "original" ? "Originales ⇄" : "Fanmade ⇄"}
        </button>

        <button
          onClick={() =>
            setPriceSort(
              priceSort === "default" ? "asc" : priceSort === "asc" ? "desc" : "default"
            )
          }
          className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold border whitespace-nowrap flex items-center gap-1 ${
            priceSort !== "default"
              ? "bg-[#d8ecfa]/50 border-[#6ba5d6] text-[#1e4e79]"
              : "bg-white border-[#eaeaea] text-[#444444]"
          }`}
        >
          <span>
            {priceSort === "asc"
              ? "Precio: Menor"
              : priceSort === "desc"
              ? "Precio: Mayor"
              : "Precio"}
          </span>
          <ChevronDown className="w-3.5 h-3.5" />
        </button>

        <select
          value={selectedType}
          onChange={(e) => setSelectedType(e.target.value)}
          className="px-3.5 py-1.5 rounded-xl text-xs font-semibold border border-[#eaeaea] bg-white text-[#444444] focus:outline-none"
        >
          <option value="Todos">Tipo: Todos</option>
          <option value="Photocard">Photocard</option>
          <option value="Set">Set</option>
          <option value="Merch">Merch</option>
          <option value="Álbum">Álbum</option>
        </select>

        <button
          onClick={() => setHideOutOfStock(!hideOutOfStock)}
          className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold border whitespace-nowrap transition-colors ${
            hideOutOfStock
              ? "bg-[#141414] text-white border-[#141414]"
              : "bg-white border-[#eaeaea] text-[#444444] hover:border-[#141414]"
          }`}
        >
          Ocultar sin stock
        </button>
      </div>

      {feedback && (
        <div className="bg-[#d7f3ea] border border-[#68b89e] text-[#1c5946] rounded-xl px-4 py-3 text-xs font-bold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" />
          <span>{feedback}</span>
        </div>
      )}

      {loading ? (
        <div className="py-16 text-center text-xs uppercase tracking-widest text-[#888888]">
          Cargando photocards...
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="border border-[#eaeaea] rounded-2xl p-12 text-center text-sm text-[#666666]">
          No hay artículos disponibles con estos filtros.
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
          {filteredItems.map((item) => {
            const isSoldOut = item.stock <= 0;
            const isWished = profile?.wishlist?.includes(item.id);

            return (
              <div
                key={item.id}
                className={`border border-[#eaeaea] rounded-2xl overflow-hidden bg-white flex flex-col justify-between transition-all hover:shadow-sm ${
                  isSoldOut ? "opacity-55" : ""
                }`}
              >
                <div className="relative aspect-[3/4] bg-[#fafafa] border-b border-[#f0f0f0] flex items-center justify-center p-2">
                  {item.image ? (
                    <img
                      src={item.image}
                      alt={item.title}
                      onError={(e) => {
                        e.currentTarget.style.display = "none";
                      }}
                      className="w-full h-full object-contain"
                    />
                  ) : (
                    <span className="text-[11px] font-bold text-[#999999]">Sin foto</span>
                  )}

                  <span
                    className={`absolute top-2.5 left-2.5 text-[9px] font-extrabold uppercase px-2 py-0.5 rounded-full ${
                      isSoldOut ? "bg-[#141414] text-white" : "badge-sky"
                    }`}
                  >
                    {isSoldOut ? "SOLD OUT" : `${item.stock} DISP.`}
                  </span>

                  <button
                    onClick={() => toggleWishlist(item.id)}
                    className="absolute top-2 right-2 p-1.5 bg-white/95 border border-[#eaeaea] rounded-full hover:scale-110 transition-transform"
                  >
                    <Heart
                      className={`w-3.5 h-3.5 ${
                        isWished ? "fill-[#e89bb9] text-[#e89bb9]" : "text-[#555555]"
                      }`}
                    />
                  </button>
                </div>

                <div className="p-3 space-y-2 flex-1 flex flex-col justify-between">
                  <div>
                    <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#6ba5d6]">
                      {item.group} {item.member ? `· ${item.member}` : ""}
                    </p>
                    <h3 className="text-xs font-bold leading-snug mt-0.5 line-clamp-2 text-[#141414]">
                      {item.title}
                    </h3>
                  </div>

                  <div className="pt-1 space-y-2">
                    <p className="text-base font-extrabold">${Number(item.price || 0).toFixed(2)}</p>
                    <button
                      disabled={isSoldOut || claimingId === item.id}
                      onClick={() => openClaimModal(item)}
                      className={`w-full py-2 rounded-xl text-[11px] font-bold uppercase tracking-wider flex items-center justify-center gap-1.5 ${
                        isSoldOut
                          ? "bg-[#f0f0f0] text-[#999999] cursor-not-allowed"
                          : fairMode
                          ? "bg-[#d7f3ea] text-[#1c5946] hover:bg-[#c0ebdd]"
                          : "bg-[#141414] text-white hover:bg-[#333333]"
                      }`}
                    >
                      <ShoppingBag className="w-3.5 h-3.5" />
                      <span>
                        {isSoldOut
                          ? "Agotado"
                          : fairMode
                          ? "Entregar Ahora"
                          : "Reclamar"}
                      </span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Ventana de selección de opción y confirmación de pedido */}
      {modalItem && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleConfirmClaim}
            className="bg-white border border-[#eaeaea] rounded-3xl max-w-md w-full p-5 sm:p-6 space-y-4 text-xs shadow-2xl max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-start justify-between gap-3 border-b border-[#f0f0f0] pb-3">
              <div>
                <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#6ba5d6]">
                  {modalItem.group} · {modalItem.stock} DISP.
                </p>
                <h3 className="text-base font-extrabold text-[#141414] mt-0.5">
                  {modalItem.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setModalItem(null)}
                className="p-1 text-[#666666] hover:text-[#141414]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {previewImageToShow && (
              <div className="relative h-44 rounded-2xl border border-[#f0f0f0] bg-[#fafafa] flex items-center justify-center overflow-hidden p-2">
                <img
                  src={previewImageToShow}
                  alt={chosenOption || modalItem.title}
                  onError={(e) => {
                    e.currentTarget.style.display = "none";
                  }}
                  className="max-h-full max-w-full object-contain"
                />
                {activeOptionObj && (
                  <span className="absolute bottom-2 right-2 rounded-full bg-[#141414]/85 text-white px-2.5 py-0.5 text-[10px] font-extrabold">
                    ${unitPriceToCharge.toFixed(2)} USD
                  </span>
                )}
              </div>
            )}

            {modalError && (
              <div className="bg-red-50 border border-red-200 text-red-700 rounded-xl p-3 font-bold">
                {modalError}
              </div>
            )}

            <div className="space-y-2">
              <label className="block font-extrabold text-[#141414]">
                {modalOptions.length > 1
                  ? "Escoge la opción que deseas reclamar:"
                  : "Opción disponible:"}
              </label>

              <select
                value={chosenOption}
                onChange={(e) => {
                  const nextOpt = e.target.value;
                  setChosenOption(nextOpt);
                  const found = modalOptions.find((o) => o.label === nextOpt);
                  const limit = Math.max(
                    1,
                    found && found.stock > 0
                      ? Math.min(Number(modalItem.stock || 1), found.stock)
                      : Number(modalItem.stock || 1)
                  );
                  setChosenQty((q) => Math.min(q, limit));
                }}
                className="w-full rounded-xl border border-[#dcdcdc] bg-[#fafafa] px-3.5 py-2.5 text-xs font-extrabold text-[#141414] focus:border-[#e89bb9] focus:bg-white focus:outline-none"
              >
                {modalOptions.map((opt) => (
                  <option
                    key={opt.label}
                    value={opt.label}
                    disabled={opt.stock <= 0}
                  >
                    {opt.label} — ${opt.price.toFixed(2)} USD{" "}
                    {opt.stock > 0 ? `(${opt.stock} disp.)` : "(Agotado)"}
                  </option>
                ))}
              </select>

              <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1 pt-1">
                {modalOptions.map((opt) => {
                  const active = chosenOption === opt.label;
                  const disabledOpt = opt.stock <= 0;
                  return (
                    <button
                      key={opt.label}
                      type="button"
                      disabled={disabledOpt}
                      onClick={() => {
                        setChosenOption(opt.label);
                        const limit = Math.max(
                          1,
                          Math.min(Number(modalItem.stock || 1), opt.stock)
                        );
                        setChosenQty((q) => Math.min(q, limit));
                      }}
                      className={`w-full text-left px-3 py-2 rounded-xl border font-bold flex items-center justify-between gap-2 transition-colors ${
                        disabledOpt
                          ? "bg-[#f5f5f5] border-[#eaeaea] text-[#999999] line-through cursor-not-allowed"
                          : active
                          ? "bg-[#f9d8e6]/50 border-[#e89bb9] text-[#7a2648]"
                          : "bg-[#fafafa] border-[#eaeaea] text-[#333333] hover:border-[#141414]"
                      }`}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        {opt.image && (
                          <img
                            src={opt.image}
                            alt={opt.label}
                            onError={(e) => {
                              e.currentTarget.style.display = "none";
                            }}
                            className="w-7 h-7 rounded-lg object-cover border border-[#eaeaea] bg-white flex-shrink-0"
                          />
                        )}
                        <span className="truncate">{opt.label}</span>
                      </span>
                      <span className="flex items-center gap-1.5 flex-shrink-0">
                        <span className="text-[11px] font-black">
                          ${opt.price.toFixed(2)}
                        </span>
                        {active && <Check className="w-4 h-4 text-[#7a2648]" />}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center justify-between gap-4 pt-1">
              <label className="font-bold text-[#444444]">
                Cantidad (máx. {maxSelectableQty})
              </label>
              <input
                type="number"
                min={1}
                max={maxSelectableQty}
                value={chosenQty}
                onChange={(e) =>
                  setChosenQty(
                    Math.max(1, Math.min(maxSelectableQty, Number(e.target.value) || 1))
                  )
                }
                className="w-24 border border-[#dcdcdc] rounded-xl px-3 py-2 font-extrabold text-right"
              />
            </div>

            <div className="bg-[#fafafa] border border-[#eaeaea] rounded-xl p-3.5 space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-[#666666] font-bold">Opción seleccionada:</span>
                <span className="font-extrabold text-[#141414]">{chosenOption}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#666666] font-bold">Total a pagar:</span>
                <span className="text-base font-black text-[#7a2648]">
                  ${(unitPriceToCharge * chosenQty).toFixed(2)} USD
                </span>
              </div>
              <p className="text-[11px] text-[#777777] pt-1">
                Al confirmar, el pedido quedará registrado como compromiso no cancelable.
              </p>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setModalItem(null)}
                className="border border-[#eaeaea] rounded-xl px-4 py-2.5 font-bold text-[#555555]"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={claimingId === modalItem.id}
                className="bg-[#141414] hover:bg-[#333333] text-white rounded-xl px-5 py-2.5 font-extrabold uppercase tracking-wider"
              >
                {claimingId === modalItem.id ? "Confirmando..." : "Confirmar pedido"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
