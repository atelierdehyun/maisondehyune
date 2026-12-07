"use client";

import React, { useEffect, useState } from "react";
import { onAuthStateChanged, User } from "firebase/auth";
import {
  collection,
  getDocs,
  doc,
  updateDoc,
  arrayUnion,
  arrayRemove,
  getDoc,
} from "firebase/firestore";
import { firebaseAuth, firebaseDb } from "@/lib/firebaseClient";
import type { ShopItem, JoinerProfile } from "@/lib/types";
import {
  Heart,
  Sparkles,
  Tablet,
  ShoppingBag,
  CheckCircle2,
  Filter,
} from "lucide-react";

const CATEGORIES = ["Todos", "Photocard", "Álbum", "Merch", "Lightstick"];

export default function TiendaPage() {
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<JoinerProfile | null>(null);
  const [items, setItems] = useState<ShopItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [selectedGroup, setSelectedGroup] = useState("Todos");
  const [selectedMember, setSelectedMember] = useState("Todos");
  const [selectedCategory, setSelectedCategory] = useState("Todos");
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
        const snap = await getDoc(doc(firebaseDb, "users", user.uid));
        if (snap.exists()) setProfile(snap.data() as JoinerProfile);
      }
    });
    loadShopItems();
    return () => unsub();
  }, []);

    const loadShopItems = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/datos-reales", { cache: "no-store" });
      const data = await res.json();
      if (Array.isArray(data.shopItems)) {
        setItems(data.shopItems);
      }
    } finally {
      setLoading(false);
    }
  };


  const groupsList = ["Todos", ...Array.from(new Set(items.map((i) => i.group)))];
  const membersList = [
    "Todos",
    ...Array.from(
      new Set(
        items
          .filter((i) => selectedGroup === "Todos" || i.group === selectedGroup)
          .map((i) => i.member)
          .filter(Boolean)
      )
    ),
  ];

  const toggleWishlist = async (itemId: string) => {
    if (!authUser || !profile) {
      setFeedback("Inicia sesión para guardar photocards en tu Wishlist.");
      return;
    }
    const userRef = doc(firebaseDb, "users", authUser.uid);
    const isSaved = profile.wishlist?.includes(itemId);
    await updateDoc(userRef, {
      wishlist: isSaved ? arrayRemove(itemId) : arrayUnion(itemId),
    });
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
      setFeedback("Inicia sesión en Mi Cuenta para reclamar ítems.");
      return;
    }
    if (fairMode && !fairBuyerName.trim()) {
      setFeedback("Escribe el nombre del comprador en la barra de Modo Feria.");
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
  // Filtrado y ordenamiento automático: disponibles arriba, Sold Out al fondo
  const filteredItems = items
    .filter((item) => {
      if (selectedGroup !== "Todos" && item.group !== selectedGroup) return false;
      if (selectedMember !== "Todos" && item.member !== selectedMember) return false;
      if (selectedCategory !== "Todos" && item.category !== selectedCategory) return false;
      if (onlyWishlist && !profile?.wishlist?.includes(item.id)) return false;
      return true;
    })
    .sort((a, b) => {
      if (a.stock > 0 && b.stock <= 0) return -1;
      if (a.stock <= 0 && b.stock > 0) return 1;
      return 0;
    });

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-8 py-10 space-y-8">
      {/* Cabecera estilo Pocamarket + Interruptor Modo Feria */}
      <div className="border-b border-[#eaeaea] pb-6 flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <span className="badge-mint text-[10px] font-bold uppercase tracking-widest px-2.5 py-0.5">
            STOCK EN ECUADOR · ENTREGA INMEDIATA
          </span>
          <h1 className="text-3xl font-extrabold tracking-tight mt-2">
            Catálogo Tienda ♡
          </h1>
          <p className="text-xs text-[#666666] mt-1">
            Photocards oficiales, POBs, álbumes y merch disponibles para envío o bodega.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            onClick={() => setOnlyWishlist(!onlyWishlist)}
            className={`px-4 py-2.5 text-xs font-bold uppercase tracking-wider border flex items-center gap-1.5 transition-colors ${
              onlyWishlist
                ? "bg-[#f9d8e6] border-[#e89bb9] text-[#7a2648]"
                : "bg-white border-[#eaeaea] hover:border-[#141414]"
            }`}
          >
            <Heart className="w-3.5 h-3.5" />
            <span>Mi Wishlist ({profile?.wishlist?.length || 0})</span>
          </button>

          {profile?.role === "admin" && (
            <button
              onClick={() => setFairMode(!fairMode)}
              className={`px-4 py-2.5 text-xs font-bold uppercase tracking-wider border flex items-center gap-1.5 transition-colors ${
                fairMode
                  ? "bg-[#141414] text-white border-[#141414]"
                  : "bg-[#d8ecfa]/40 border-[#6ba5d6] text-[#1e4e79]"
              }`}
            >
              <Tablet className="w-3.5 h-3.5" />
              <span>{fairMode ? "Modo Feria ACTIVO" : "Activar Modo Feria (Tablet)"}</span>
            </button>
          )}
        </div>
      </div>

      {/* Barra especial cuando Modo Feria está encendido */}
      {fairMode && (
        <div className="bg-[#141414] text-white p-5 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="text-xs space-y-0.5">
            <p className="font-extrabold uppercase tracking-wider text-[#f9d8e6]">
              Modo Feria K-Pop Activado (Venta Rápida en Tablet)
            </p>
            <p className="text-white/80">
              Pasa la tablet al cliente, escribe su nombre y al tocar "Entregar ahora" se
              descuenta el stock al instante.
            </p>
          </div>
          <input
            type="text"
            value={fairBuyerName}
            onChange={(e) => setFairBuyerName(e.target.value)}
            placeholder="Nombre o @IG del cliente en feria..."
            className="w-full sm:w-72 bg-white text-[#141414] px-3.5 py-2 text-xs font-medium focus:outline-none"
          />
        </div>
      )}

      {feedback && (
        <div className="bg-[#d7f3ea] border border-[#68b89e] text-[#1c5946] px-4 py-3 text-xs font-bold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" />
          <span>{feedback}</span>
        </div>
      )}

      {/* Barra de Filtros: Grupo, Integrante y Tipo de Ítem */}
      <div className="bg-[#fafafa] border border-[#eaeaea] p-4 grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
        <div>
          <label className="font-bold uppercase tracking-wider text-[10px] text-[#777777] flex items-center gap-1 mb-1">
            <Filter className="w-3 h-3" />
            <span>Grupo</span>
          </label>
          <select
            value={selectedGroup}
            onChange={(e) => {
              setSelectedGroup(e.target.value);
              setSelectedMember("Todos");
            }}
            className="w-full bg-white border border-[#dcdcdc] px-3 py-2 font-medium"
          >
            {groupsList.map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="font-bold uppercase tracking-wider text-[10px] text-[#777777] block mb-1">
            Integrante
          </label>
          <select
            value={selectedMember}
            onChange={(e) => setSelectedMember(e.target.value)}
            className="w-full bg-white border border-[#dcdcdc] px-3 py-2 font-medium"
          >
            {membersList.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="font-bold uppercase tracking-wider text-[10px] text-[#777777] block mb-1">
            Tipo de Ítem
          </label>
          <select
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            className="w-full bg-white border border-[#dcdcdc] px-3 py-2 font-medium"
          >
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Cuadrícula de Productos Estilo Pocamarket */}
      {loading ? (
        <div className="py-16 text-center text-xs uppercase tracking-widest text-[#888888]">
          Cargando catálogo en stock...
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="border border-[#eaeaea] p-12 text-center text-sm text-[#666666]">
          No hay ítems que coincidan con esos filtros por ahora.
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
          {filteredItems.map((item) => {
            const isSoldOut = item.stock <= 0;
            const isWished = profile?.wishlist?.includes(item.id);

            return (
              <div
                key={item.id}
                className={`border border-[#eaeaea] bg-white flex flex-col justify-between transition-opacity ${
                  isSoldOut ? "opacity-60" : ""
                }`}
              >
                <div className="relative aspect-[3/4] bg-[#fafafa] overflow-hidden border-b border-[#eaeaea]">
                  <img
                    src={item.image}
                    alt={item.title}
                    className="w-full h-full object-contain p-2"
                  />

                  <span
                    className={`absolute top-2.5 left-2.5 text-[9px] font-bold uppercase px-2 py-0.5 ${
                      isSoldOut ? "bg-[#141414] text-white" : "badge-sky"
                    }`}
                  >
                    {isSoldOut ? "SOLD OUT" : `${item.stock} DISP.`}
                  </span>

                  <button
                    onClick={() => toggleWishlist(item.id)}
                    className="absolute top-2 right-2 p-1.5 bg-white/90 rounded-full hover:scale-110 transition-transform"
                    title="Guardar en Wishlist"
                  >
                    <Heart
                      className={`w-4 h-4 ${
                        isWished ? "fill-[#e89bb9] text-[#e89bb9]" : "text-[#555555]"
                      }`}
                    />
                  </button>
                </div>

                <div className="p-3.5 space-y-2 flex-1 flex flex-col justify-between">
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-wider text-[#888888]">
                      {item.group} {item.member ? `· ${item.member}` : ""}
                    </p>
                    <h3 className="text-xs font-bold leading-snug mt-0.5 line-clamp-2">
                      {item.title}
                    </h3>
                  </div>

                  <div className="pt-2 space-y-2">
                    <p className="text-base font-extrabold">${item.price.toFixed(2)}</p>
                    <button
                      disabled={isSoldOut || claimingId === item.id}
                      onClick={() => handleClaimItem(item)}
                      className={`w-full py-2 text-[11px] font-bold uppercase tracking-wider flex items-center justify-center gap-1.5 transition-colors ${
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
