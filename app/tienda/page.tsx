"use client";

import React, { useEffect, useState } from "react";
import { onAuthStateChanged, User } from "firebase/auth";
import { doc, updateDoc, arrayUnion, arrayRemove, getDoc } from "firebase/firestore";
import { firebaseAuth, firebaseDb } from "@/lib/firebaseClient";
import type { ShopItem, JoinerProfile } from "@/lib/types";
import {
  Heart,
  Tablet,
  ShoppingBag,
  CheckCircle2,
  Sparkles,
  Layers,
} from "lucide-react";

const ITEM_TYPES = ["Todos", "Photocard", "Set", "Merch", "Álbum"];

export default function TiendaPocamarketPage() {
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<JoinerProfile | null>(null);
  const [items, setItems] = useState<ShopItem[]>([]);
    const [customAvatars, setCustomAvatars] = useState<{
    groups: Record<string, string>;
    members: Record<string, string>;
  }>({ groups: {}, members: {} });

  const [loading, setLoading] = useState(true);

  // Pestaña principal: Originales vs Fanmade
  const [lineTab, setLineTab] = useState<"original" | "fanmade">("original");
  const [selectedGroup, setSelectedGroup] = useState("Todos");
  const [selectedMember, setSelectedMember] = useState("Todos");
  const [selectedType, setSelectedType] = useState("Todos");
  const [onlyWishlist, setOnlyWishlist] = useState(false);

  // Modo Feria K-pop (Tablet)
  const [fairMode, setFairMode] = useState(false);
  const [fairBuyerName, setFairBuyerName] = useState("");
  const [claimingId, setClaimingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState("");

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


  // Separar Originales vs Fanmade
  const lineItems = items.filter((item: any) => {
    const isFanmade =
      Boolean(item.isFanmade) ||
      String(item.category || "").toLowerCase().includes("fanmade") ||
      String(item.title || "").toLowerCase().includes("fanmade");
    return lineTab === "fanmade" ? isFanmade : !isFanmade;
  });

  // Grupos con avatar representativo (primera foto del grupo)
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
          .map((part) => part.trim().toUpperCase())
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

  const handleClaimItem = async (item: ShopItem) => {
    if (item.stock <= 0) return;
    if (!fairMode && !authUser) {
      setFeedback("Inicia sesión en Joiner Desk para reclamar ítems.");
      return;
    }
    if (fairMode && !fairBuyerName.trim()) {
      setFeedback("Escribe el nombre del cliente en la barra de Modo Feria.");
      return;
    }

    setClaimingId(item.id);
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
          itemId: item.id,
          fairMode,
          fairBuyerName: fairBuyerName.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback(`Error: ${data.error}`);
      } else {
        setFeedback(
          fairMode
            ? `¡Vendido en feria a ${fairBuyerName}! Stock descontado.`
            : `¡Reclamado! "${item.title}" ya está en tu Joiner Desk.`
        );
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
      if (selectedGroup !== "Todos" && (item.group || "").toUpperCase() !== selectedGroup)
        return false;
            if (selectedMember !== "Todos") {
        const itemMembers = (item.member || "")
          .split(",")
          .map((part) => part.trim().toUpperCase());
        if (!itemMembers.includes(selectedMember)) return false;
      }

      if (selectedType !== "Todos") {
        const cat = String(item.category || "").toLowerCase();
        const title = String(item.title || "").toLowerCase();
        const target = selectedType.toLowerCase();
        if (!cat.includes(target) && !title.includes(target)) return false;
      }
      if (onlyWishlist && !profile?.wishlist?.includes(item.id)) return false;
      return true;
    })
    .sort((a, b) => {
      if (a.stock > 0 && b.stock <= 0) return -1;
      if (a.stock <= 0 && b.stock > 0) return 1;
      return 0;
    });

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-8 py-8 space-y-6">
      <div className="border-b border-[#eaeaea] pb-5 flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <span className="badge-mint text-[10px] font-extrabold uppercase tracking-widest px-2.5 py-0.5">
            CATÁLOGO EN STOCK · ECUADOR
          </span>
          <h1 className="text-3xl font-extrabold tracking-tight mt-2">
            Tienda hyuneatelier ♡
          </h1>

          <div className="flex items-center gap-2 mt-4">
            <button
              onClick={() => {
                setLineTab("original");
                setSelectedGroup("Todos");
                setSelectedMember("Todos");
              }}
              className={`px-5 py-2 text-xs font-extrabold uppercase tracking-wider border transition-colors ${
                lineTab === "original"
                  ? "bg-[#141414] text-white border-[#141414]"
                  : "bg-white text-[#444444] border-[#eaeaea] hover:border-[#141414]"
              }`}
            >
              Originales (Oficial)
            </button>
            <button
              onClick={() => {
                setLineTab("fanmade");
                setSelectedGroup("Todos");
                setSelectedMember("Todos");
              }}
              className={`px-5 py-2 text-xs font-extrabold uppercase tracking-wider border flex items-center gap-1.5 transition-colors ${
                lineTab === "fanmade"
                  ? "bg-[#f9d8e6] text-[#7a2648] border-[#e89bb9]"
                  : "bg-white text-[#444444] border-[#eaeaea] hover:border-[#e89bb9]"
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Fanmade (Hecho por mí)</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={() => setOnlyWishlist(!onlyWishlist)}
            className={`px-4 py-2 text-xs font-bold uppercase tracking-wider border flex items-center gap-1.5 ${
              onlyWishlist
                ? "bg-[#f9d8e6] border-[#e89bb9] text-[#7a2648]"
                : "bg-white border-[#eaeaea] hover:border-[#141414]"
            }`}
          >
            <Heart className="w-3.5 h-3.5" />
            <span>Wishlist ({profile?.wishlist?.length || 0})</span>
          </button>

          {isAdmin && (
            <button
              onClick={() => setFairMode(!fairMode)}
              className={`px-4 py-2 text-xs font-bold uppercase tracking-wider border flex items-center gap-1.5 ${
                fairMode
                  ? "bg-[#141414] text-white border-[#141414]"
                  : "bg-[#d8ecfa]/40 border-[#6ba5d6] text-[#1e4e79]"
              }`}
            >
              <Tablet className="w-3.5 h-3.5" />
              <span>{fairMode ? "Modo Feria ACTIVO" : "Modo Feria (Tablet)"}</span>
            </button>
          )}
        </div>
      </div>

      {fairMode && (
        <div className="bg-[#141414] text-white p-4 flex flex-col sm:flex-row items-center justify-between gap-3">
          <p className="text-xs font-bold text-[#f9d8e6]">
            MODO FERIA: Escribe el nombre del cliente y entrega al instante descontando stock.
          </p>
          <input
            type="text"
            value={fairBuyerName}
            onChange={(e) => setFairBuyerName(e.target.value)}
            placeholder="Nombre o @IG del cliente..."
            className="w-full sm:w-72 bg-white text-[#141414] px-3 py-1.5 text-xs font-medium"
          />
        </div>
      )}

      {feedback && (
        <div className="bg-[#d7f3ea] border border-[#68b89e] text-[#1c5946] px-4 py-3 text-xs font-bold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" />
          <span>{feedback}</span>
        </div>
      )}
      <div className="bg-[#fafafa] border border-[#eaeaea] p-4 space-y-4">
        <div>
          <p className="text-[10px] font-extrabold uppercase tracking-widest text-[#888888] mb-2.5">
            1. Elige Grupo
          </p>
          <div className="flex items-center gap-4 overflow-x-auto pb-1">
            <button
              onClick={() => {
                setSelectedGroup("Todos");
                setSelectedMember("Todos");
              }}
              className="flex flex-col items-center gap-1.5 flex-shrink-0"
            >
              <div
                className={`w-14 h-14 rounded-full border-2 flex items-center justify-center text-xs font-extrabold transition-all ${
                  selectedGroup === "Todos"
                    ? "border-[#141414] bg-[#141414] text-white"
                    : "border-[#dcdcdc] bg-white text-[#444444]"
                }`}
              >
                ALL
              </div>
              <span className="text-[10px] font-bold">Todos</span>
            </button>

            {groupBubbles.map(([groupName, avatar]) => (
              <button
                key={groupName}
                onClick={() => {
                  setSelectedGroup(groupName);
                  setSelectedMember("Todos");
                }}
                className="flex flex-col items-center gap-1.5 flex-shrink-0"
              >
                <div
                  className={`w-14 h-14 rounded-full border-2 overflow-hidden bg-white p-0.5 transition-all ${
                    selectedGroup === groupName
                      ? "border-[#e89bb9] ring-2 ring-[#f9d8e6]"
                      : "border-[#eaeaea]"
                  }`}
                >
                  <img
                    src={avatar}
                    alt={groupName}
                    className="w-full h-full object-cover rounded-full"
                  />
                </div>
                <span
                  className={`text-[10px] font-bold max-w-[68px] truncate ${
                    selectedGroup === groupName ? "text-[#7a2648]" : "text-[#555555]"
                  }`}
                >
                  {groupName}
                </span>
              </button>
            ))}
          </div>
        </div>

        {memberBubbles.length > 0 && (
          <div className="border-t border-[#eaeaea] pt-3">
            <p className="text-[10px] font-extrabold uppercase tracking-widest text-[#888888] mb-2.5">
              2. Filtra por Idol / Integrante
            </p>
            <div className="flex items-center gap-3.5 overflow-x-auto pb-1">
              <button
                onClick={() => setSelectedMember("Todos")}
                className={`px-3 py-1.5 rounded-full text-[11px] font-bold border flex-shrink-0 ${
                  selectedMember === "Todos"
                    ? "bg-[#d8ecfa] border-[#6ba5d6] text-[#1e4e79]"
                    : "bg-white border-[#dcdcdc] text-[#555555]"
                }`}
              >
                Todos los integrantes
              </button>

              {memberBubbles.map(([memberName, photo]) => (
                <button
                  key={memberName}
                  onClick={() => setSelectedMember(memberName)}
                  className={`flex items-center gap-2 pr-3 pl-1 py-1 rounded-full border flex-shrink-0 transition-colors ${
                    selectedMember === memberName
                      ? "bg-[#f9d8e6] border-[#e89bb9] text-[#7a2648]"
                      : "bg-white border-[#eaeaea] hover:border-[#141414]"
                  }`}
                >
                  <img
                    src={photo}
                    alt={memberName}
                    className="w-7 h-7 rounded-full object-cover"
                  />
                  <span className="text-[11px] font-bold">{memberName}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="border-t border-[#eaeaea] pt-3 flex flex-wrap items-center gap-2">
          <span className="text-[10px] font-extrabold uppercase tracking-widest text-[#888888] mr-1 flex items-center gap-1">
            <Layers className="w-3 h-3" />
            <span>Formato:</span>
          </span>
          {ITEM_TYPES.map((t) => (
            <button
              key={t}
              onClick={() => setSelectedType(t)}
              className={`px-3 py-1 text-[11px] font-bold uppercase tracking-wider border ${
                selectedType === t
                  ? "bg-[#141414] text-white border-[#141414]"
                  : "bg-white text-[#555555] border-[#eaeaea] hover:border-[#141414]"
              }`}
            >
              {t}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="py-16 text-center text-xs uppercase tracking-widest text-[#888888]">
          Cargando catálogo...
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="border border-[#eaeaea] p-12 text-center text-sm text-[#666666]">
          No hay artículos disponibles con estos filtros por ahora.
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
          {filteredItems.map((item) => {
            const isSoldOut = item.stock <= 0;
            const isWished = profile?.wishlist?.includes(item.id);

            return (
              <div
                key={item.id}
                className={`border border-[#eaeaea] bg-white flex flex-col justify-between transition-all hover:shadow-sm ${
                  isSoldOut ? "opacity-55" : ""
                }`}
              >
                <div className="relative aspect-[3/4] bg-[#fafafa] border-b border-[#eaeaea] flex items-center justify-center p-2">
                  <img
                    src={item.image}
                    alt={item.title}
                    className="w-full h-full object-contain"
                  />

                  <span
                    className={`absolute top-2 left-2 text-[9px] font-extrabold uppercase px-2 py-0.5 ${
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
                    <p className="text-base font-extrabold">${item.price.toFixed(2)}</p>
                    <button
                      disabled={isSoldOut || claimingId === item.id}
                      onClick={() => handleClaimItem(item)}
                      className={`w-full py-2 text-[11px] font-bold uppercase tracking-wider flex items-center justify-center gap-1.5 ${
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
    </div>
  );
}
