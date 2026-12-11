"use client";

import React, { useEffect, useMemo, useState } from "react";
import { firebaseAuth } from "@/lib/firebaseClient";
import {
  Search,
  ShoppingBag,
  Banknote,
  Smartphone,
  CheckCircle2,
  Lock,
  Plus,
  Minus,
  X,
} from "lucide-react";

type FeriaVariant = {
  nombre: string;
  codigoFeria: string;
  precio: number;
  stockFeria: number;
  imagen: string;
};

type FeriaProduct = {
  id: string;
  titulo: string;
  codigoFeria: string;
  grupo: string;
  integrante: string;
  precioBase: number;
  stockFeria: number;
  imagen: string;
  variantes: FeriaVariant[];
};

type CartEntry = {
  key: string;
  productId: string;
  codigoFeria: string;
  titulo: string;
  grupo: string;
  opcion: string;
  precioUnitario: number;
  stockDisponible: number;
  cantidad: number;
  imagen: string;
};

const ADMIN_PIN_FERIA = "1234";

function getFeriaStockFromItem(raw: any): number {
  const candidates = [
    raw?.stock_feria,
    raw?.feria_stock,
    raw?.stockFeria,
    raw?.feriaStock,
  ];
  for (const val of candidates) {
    if (val !== undefined && val !== null && val !== "") {
      const n = Number(val);
      if (Number.isFinite(n)) return Math.max(0, Math.floor(n));
    }
  }
  return 0;
}

function parseFeriaProduct(raw: any): FeriaProduct | null {
  const baseImg = String(raw?.imagen_producto || raw?.image || "").trim();
  const basePrice = Number(raw?.precio ?? raw?.price ?? 0);
  const baseCode = String(raw?.codigo_feria || raw?.codigoFeria || "").trim();
  const rawVars = Array.isArray(raw?.variantes)
    ? raw.variantes
    : Array.isArray(raw?.variants)
    ? raw.variants
    : [];

  const variantes: FeriaVariant[] = rawVars
    .map((v: any, idx: number) => {
      const vStock = Math.max(
        0,
        Math.floor(
          Number(v?.stock_feria ?? v?.feria_stock ?? v?.stockFeria ?? 0)
        )
      );
      if (vStock <= 0) return null;
      return {
        nombre: String(
          v?.nombre || v?.name || v?.label || `Opción ${idx + 1}`
        ).trim(),
        codigoFeria: String(
          v?.codigo_feria || v?.codigoFeria || baseCode || ""
        ).trim(),
        precio: Number(v?.precio ?? v?.price ?? basePrice),
        stockFeria: vStock,
        imagen: String(v?.imagen || v?.image || baseImg).trim(),
      };
    })
    .filter(Boolean) as FeriaVariant[];

  const itemFeriaStock = getFeriaStockFromItem(raw);
  const totalFeria =
    variantes.length > 0
      ? variantes.reduce((acc, v) => acc + v.stockFeria, 0)
      : itemFeriaStock;

  if (totalFeria <= 0) return null;

  return {
    id: String(raw?.id ?? ""),
    titulo: String(
      raw?.nombre_producto || raw?.title || "Photocard / Set"
    ).trim(),
    codigoFeria: baseCode,
    grupo: String(raw?.grupo || raw?.group || "K-POP").trim(),
    integrante: String(raw?.integrante || raw?.member || "").trim(),
    precioBase: Number.isFinite(basePrice) ? basePrice : 0,
    stockFeria: totalFeria,
    imagen: baseImg,
    variantes,
  };
}

export default function FeriaIpadPage() {
  const [products, setProducts] = useState<FeriaProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [selectedGroup, setSelectedGroup] = useState("TODOS");
  const [cart, setCart] = useState<CartEntry[]>([]);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [buyerName, setBuyerName] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<"EFECTIVO" | "TRANSFERENCIA">(
    "EFECTIVO"
  );
  const [submitting, setSubmitting] = useState(false);
  const [lastOrderSummary, setLastOrderSummary] = useState<{
    code: string;
    method: string;
    items: CartEntry[];
  } | null>(null);
  const [errorMsg, setErrorMsg] = useState("");
  const [pinModalOpen, setPinModalOpen] = useState(false);
  const [pinInput, setPinInput] = useState("");
  const [kioskUnlocked, setKioskUnlocked] = useState(false);

  const loadFeriaProducts = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/datos-reales", { cache: "no-store" });
      const data = await res.json();
      const rawList = Array.isArray(data.shopItems) ? data.shopItems : [];
      const parsed = rawList
        .map(parseFeriaProduct)
        .filter(Boolean) as FeriaProduct[];
      setProducts(parsed);
    } catch {
      setErrorMsg("No se pudo cargar el catálogo de feria.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadFeriaProducts();
  }, []);

  const groups = useMemo(() => {
    const set = new Set<string>();
    products.forEach((p) => {
      if (p.grupo) set.add(p.grupo.toUpperCase());
    });
    return ["TODOS", ...Array.from(set).sort()];
  }, [products]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      const matchGroup =
        selectedGroup === "TODOS" || p.grupo.toUpperCase() === selectedGroup;
      if (!matchGroup) return false;
      if (!q) return true;
      const varMatch = p.variantes.some(
        (v) =>
          v.nombre.toLowerCase().includes(q) ||
          v.codigoFeria.toLowerCase().includes(q)
      );
      return (
        p.titulo.toLowerCase().includes(q) ||
        p.codigoFeria.toLowerCase().includes(q) ||
        p.grupo.toLowerCase().includes(q) ||
        p.integrante.toLowerCase().includes(q) ||
        varMatch
      );
    });
  }, [products, search, selectedGroup]);

  const addToCart = (
    prod: FeriaProduct,
    opcion: string,
    codigoFeria: string,
    precioUnitario: number,
    stockDisponible: number,
    imagen: string
  ) => {
    setLastOrderSummary(null);
    setErrorMsg("");
    const key = `${prod.id}__${opcion}__${codigoFeria}`;
    setCart((prev) => {
      const idx = prev.findIndex((c) => c.key === key);
      if (idx >= 0) {
        const current = prev[idx];
        if (current.cantidad >= stockDisponible) return prev;
        const copy = [...prev];
        copy[idx] = { ...current, cantidad: current.cantidad + 1 };
        return copy;
      }
      if (stockDisponible <= 0) return prev;
      return [
        ...prev,
        {
          key,
          productId: prod.id,
          codigoFeria,
          titulo: prod.titulo,
          grupo: prod.grupo,
          opcion,
          precioUnitario,
          stockDisponible,
          cantidad: 1,
          imagen,
        },
      ];
    });
  };

  const changeQty = (key: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((c) => {
          if (c.key !== key) return c;
          const next = c.cantidad + delta;
          if (next <= 0) return null;
          return { ...c, cantidad: Math.min(c.stockDisponible, next) };
        })
        .filter(Boolean) as CartEntry[]
    );
  };

  const totalItems = cart.reduce((s, c) => s + c.cantidad, 0);
  const subtotal = cart.reduce((s, c) => s + c.cantidad * c.precioUnitario, 0);

  const handleConfirmFeriaOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cart.length === 0) return;
    setSubmitting(true);
    setErrorMsg("");

    try {
      const token = await firebaseAuth.currentUser?.getIdToken().catch(() => "");
      const code = `FER-${Date.now().toString().slice(-4)}`;
      const purchasedSnapshot = [...cart];

      for (const entry of purchasedSnapshot) {
        const optionWithSticker = entry.codigoFeria
          ? `[#${entry.codigoFeria}] ${entry.opcion}`
          : entry.opcion;

        const res = await fetch("/api/shop/claim", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify({
            itemId: entry.productId,
            quantity: entry.cantidad,
            selectedOption: optionWithSticker,
            option: optionWithSticker,
            unitPrice: entry.precioUnitario,
            fairMode: true,
            fairBuyerName:
              buyerName.trim() || `${code} · ${paymentMethod}`,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(
            data.error || `No se pudo registrar "${entry.titulo}".`
          );
        }
      }

      setLastOrderSummary({
        code,
        method: paymentMethod,
        items: purchasedSnapshot,
      });
      setCart([]);
      setBuyerName("");
      setCheckoutOpen(false);
      await loadFeriaProducts();
    } catch (err: any) {
      setErrorMsg(err?.message || "No se pudo completar la venta de feria.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#121216] text-white pb-28">
      <header className="bg-gradient-to-r from-[#f8d7e6] via-[#fce8f1] to-[#f8d7e6] text-[#141414] px-5 py-4 flex items-center justify-between gap-3">
        <div>
          <p className="text-[10px] font-black uppercase tracking-[0.2em] text-[#9e3561]">
            Offline Shopping · Feria
          </p>
          <h1 className="text-xl sm:text-2xl font-black tracking-tight">
            hyuneatelier ♡
          </h1>
          <span className="inline-block mt-0.5 text-[11px] font-extrabold bg-[#dcf5e7] text-[#196b3e] px-2.5 py-0.5 rounded-full">
            Feria abierta
          </span>
        </div>

        <button
          type="button"
          onClick={() => setPinModalOpen(true)}
          className="rounded-2xl bg-white/90 hover:bg-white border border-[#e7bfd2] px-3.5 py-2 text-xs font-extrabold text-[#3a2a32] inline-flex items-center gap-1.5"
        >
          <Lock className="w-3.5 h-3.5 text-[#b34c80]" />
          <span>{kioskUnlocked ? "Admin listo" : "PIN"}</span>
        </button>
      </header>

      <div className="max-w-5xl mx-auto px-4 sm:px-6 pt-5 space-y-5">
        {lastOrderSummary && (
          <div className="rounded-3xl bg-[#163324] border border-[#357a55] text-[#b9f2d2] p-4 space-y-2.5">
            <div className="flex items-center gap-2 text-sm font-black text-white">
              <CheckCircle2 className="w-5 h-5 text-[#5ce09a] flex-shrink-0" />
              <span>
                ¡Pedido listo! {lastOrderSummary.code} · {lastOrderSummary.method}
              </span>
            </div>
            <p className="text-xs text-[#a5e8c4]">
              Entregar los siguientes stickers / artículos:
            </p>
            <div className="flex flex-wrap gap-2">
              {lastOrderSummary.items.map((it) => (
                <span
                  key={it.key}
                  className="rounded-xl bg-[#0e2217] border border-[#357a55] px-3 py-1.5 text-xs font-black text-white"
                >
                  {it.codigoFeria ? `🏷️ #${it.codigoFeria} · ` : ""}
                  {it.opcion} (x{it.cantidad})
                </span>
              ))}
            </div>
          </div>
        )}

        {errorMsg && (
          <div className="rounded-2xl bg-[#3b1722] border border-[#9e3556] text-[#ffc4d6] px-4 py-3 text-xs sm:text-sm font-bold">
            {errorMsg}
          </div>
        )}

        <div className="space-y-3">
          <h2 className="text-lg sm:text-xl font-black">¿Qué estás buscando?</h2>

          <div className="relative">
            <Search className="w-4 h-4 text-[#9999a6] absolute left-4 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Busca grupo, idol, photocard o #número..."
              className="w-full rounded-2xl bg-[#1d1d24] border border-[#2f2f3a] focus:border-[#f4a8c7] pl-11 pr-4 py-3 text-sm text-white placeholder-[#888896] focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {groups.map((grp) => {
              const active = selectedGroup === grp;
              return (
                <button
                  key={grp}
                  type="button"
                  onClick={() => setSelectedGroup(grp)}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-extrabold whitespace-nowrap transition ${
                    active
                      ? "bg-[#f4a8c7] text-[#141414]"
                      : "bg-[#1d1d24] text-[#c7c7d1] hover:bg-[#272730]"
                  }`}
                >
                  {grp === "TODOS" ? "Todos" : grp}
                </button>
              );
            })}
          </div>
        </div>

        {loading ? (
          <p className="py-12 text-center text-xs uppercase tracking-widest text-[#9999a6]">
            Cargando selección de feria...
          </p>
        ) : filteredProducts.length === 0 ? (
          <div className="rounded-3xl border border-[#2a2a34] bg-[#191920] p-10 text-center space-y-2">
            <p className="text-sm font-bold text-white">
              No hay artículos asignados a feria en este momento.
            </p>
            <p className="text-xs text-[#9999a6]">
              Asigna Stock Feria desde tu panel de Admin Shop a los ítems que llevarás.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
            {filteredProducts.map((prod) => (
              <div
                key={prod.id}
                className="rounded-3xl bg-[#191920] border border-[#2a2a34] overflow-hidden flex flex-col justify-between"
              >
                <div>
                  <div className="relative aspect-[4/3] bg-[#22222b] flex items-center justify-center p-2 overflow-hidden">
                    {prod.imagen ? (
                      <img
                        src={prod.imagen}
                        alt={prod.titulo}
                        onError={(e) => {
                          e.currentTarget.style.display = "none";
                        }}
                        className="w-full h-full object-contain rounded-xl"
                      />
                    ) : (
                      <span className="text-xs font-bold text-[#888896]">
                        Sin foto
                      </span>
                    )}
                    {prod.codigoFeria && (
                      <span className="absolute top-2.5 left-2.5 rounded-full bg-[#f4a8c7] text-[#141414] px-2.5 py-0.5 text-[11px] font-black shadow">
                        #{prod.codigoFeria}
                      </span>
                    )}
                  </div>

                  <div className="p-3.5 space-y-1">
                    <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#f4a8c7]">
                      {prod.grupo} {prod.integrante ? `· ${prod.integrante}` : ""}
                    </p>
                    <h3 className="text-sm font-extrabold text-white line-clamp-2">
                      {prod.titulo}
                    </h3>
                    <p className="text-base font-black text-white pt-0.5">
                      ${prod.precioBase.toFixed(2)}
                    </p>
                    <p className="text-[11px] font-bold text-[#5ce09a]">
                      Disponible en feria: {prod.stockFeria}
                    </p>
                  </div>
                </div>

                <div className="px-3.5 pb-3.5 pt-1 space-y-1.5">
                  {prod.variantes.length > 0 ? (
                    prod.variantes.map((v) => (
                      <button
                        key={`${v.nombre}-${v.codigoFeria}`}
                        type="button"
                        onClick={() =>
                          addToCart(
                            prod,
                            v.nombre,
                            v.codigoFeria,
                            v.precio,
                            v.stockFeria,
                            v.imagen || prod.imagen
                          )
                        }
                        className="w-full rounded-xl bg-[#262631] hover:bg-[#323240] border border-[#383846] px-2.5 py-2 text-left flex items-center justify-between gap-2 text-xs font-bold"
                      >
                        <span className="truncate">
                          {v.codigoFeria ? (
                            <strong className="text-[#f4a8c7] mr-1">
                              #{v.codigoFeria}
                            </strong>
                          ) : (
                            "+ "
                          )}
                          {v.nombre} ({v.stockFeria})
                        </span>
                        <span className="text-[#f4a8c7] font-black flex-shrink-0">
                          ${v.precio.toFixed(2)}
                        </span>
                      </button>
                    ))
                  ) : (
                    <button
                      type="button"
                      onClick={() =>
                        addToCart(
                          prod,
                          prod.integrante || prod.titulo,
                          prod.codigoFeria,
                          prod.precioBase,
                          prod.stockFeria,
                          prod.imagen
                        )
                      }
                      className="w-full rounded-xl bg-[#f4a8c7] hover:bg-[#f7bfd6] text-[#141414] py-2.5 text-xs font-black uppercase tracking-wider"
                    >
                      {prod.codigoFeria
                        ? `+ Agregar (#${prod.codigoFeria})`
                        : "+ Agregar"}
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="fixed bottom-0 inset-x-0 z-30 bg-[#17171d]/95 backdrop-blur border-t border-[#2c2c38] px-4 py-3">
        <div className="max-w-5xl mx-auto flex items-center justify-between gap-4">
          <div>
            <p className="text-xs font-extrabold text-[#c7c7d1]">
              Tu selección ·{" "}
              <span className="text-[#9bb8ff]">{totalItems} artículos</span>
            </p>
            <p className="text-lg font-black text-white">
              Subtotal: ${subtotal.toFixed(2)} USD
            </p>
          </div>

          <button
            type="button"
            disabled={cart.length === 0}
            onClick={() => setCheckoutOpen(true)}
            className="rounded-2xl bg-[#f3d4e2] hover:bg-[#f8e2ec] disabled:bg-[#2a2a34] disabled:text-[#6e6e7a] text-[#7a2648] px-5 py-3 text-xs sm:text-sm font-black inline-flex items-center gap-2 transition"
          >
            <ShoppingBag className="w-4 h-4" />
            <span>Continuar con mi compra</span>
          </button>
        </div>
      </div>

      {checkoutOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <form
            onSubmit={handleConfirmFeriaOrder}
            className="bg-[#1b1b22] border border-[#323240] rounded-3xl max-w-md w-full p-5 sm:p-6 space-y-4 text-xs text-white shadow-2xl max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between border-b border-[#2c2c38] pb-3">
              <h3 className="text-base font-black">Resumen de compra en feria</h3>
              <button
                type="button"
                onClick={() => setCheckoutOpen(false)}
                className="p-1 text-[#9999a6] hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-2">
              {cart.map((entry) => (
                <div
                  key={entry.key}
                  className="rounded-2xl bg-[#24242e] p-3 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <p className="font-extrabold truncate">
                      {entry.codigoFeria && (
                        <span className="text-[#f4a8c7] mr-1.5">
                          #{entry.codigoFeria}
                        </span>
                      )}
                      {entry.titulo} — {entry.opcion}
                    </p>
                    <p className="text-[11px] text-[#a6a6b5]">
                      ${entry.precioUnitario.toFixed(2)} c/u
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 flex-shrink-0">
                    <button
                      type="button"
                      onClick={() => changeQty(entry.key, -1)}
                      className="w-7 h-7 rounded-lg bg-[#323240] flex items-center justify-center"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="w-5 text-center font-black">
                      {entry.cantidad}
                    </span>
                    <button
                      type="button"
                      onClick={() => changeQty(entry.key, 1)}
                      className="w-7 h-7 rounded-lg bg-[#323240] flex items-center justify-center"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div className="space-y-1.5">
              <label className="font-bold text-[#c7c7d1]">
                Nombre o @IG (opcional)
              </label>
              <input
                type="text"
                value={buyerName}
                onChange={(e) => setBuyerName(e.target.value)}
                placeholder="Ej: @camila_stay o Camila"
                className="w-full rounded-xl bg-[#24242e] border border-[#363645] px-3.5 py-2.5 text-white placeholder-[#7c7c8c]"
              />
            </div>

            <div className="space-y-1.5">
              <label className="font-bold text-[#c7c7d1]">
                ¿Cómo vas a pagar?
              </label>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setPaymentMethod("EFECTIVO")}
                  className={`rounded-2xl border py-3 px-3 font-extrabold flex items-center justify-center gap-2 ${
                    paymentMethod === "EFECTIVO"
                      ? "bg-[#f4a8c7] text-[#141414] border-[#f4a8c7]"
                      : "bg-[#24242e] text-white border-[#363645]"
                  }`}
                >
                  <Banknote className="w-4 h-4" />
                  <span>Efectivo</span>
                </button>

                <button
                  type="button"
                  onClick={() => setPaymentMethod("TRANSFERENCIA")}
                  className={`rounded-2xl border py-3 px-3 font-extrabold flex items-center justify-center gap-2 ${
                    paymentMethod === "TRANSFERENCIA"
                      ? "bg-[#f4a8c7] text-[#141414] border-[#f4a8c7]"
                      : "bg-[#24242e] text-white border-[#363645]"
                  }`}
                >
                  <Smartphone className="w-4 h-4" />
                  <span>Transferencia</span>
                </button>
              </div>
            </div>

            <div className="rounded-2xl bg-[#141419] border border-[#2c2c38] p-3.5 flex items-center justify-between">
              <span className="font-bold text-[#b4b4c4]">Total a pagar</span>
              <span className="text-lg font-black text-[#f4a8c7]">
                ${subtotal.toFixed(2)} USD
              </span>
            </div>

            <button
              type="submit"
              disabled={submitting || cart.length === 0}
              className="w-full rounded-2xl bg-[#f4a8c7] hover:bg-[#f7bfd6] disabled:bg-[#3a3a46] text-[#141414] py-3 text-xs sm:text-sm font-black uppercase tracking-wider"
            >
              {submitting ? "Registrando venta..." : "Confirmar compra en feria"}
            </button>
          </form>
        </div>
      )}

      {pinModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <div className="bg-[#1b1b22] border border-[#323240] rounded-3xl max-w-xs w-full p-5 space-y-3 text-xs text-white">
            <h3 className="text-sm font-black">PIN de administración</h3>
            <input
              type="password"
              value={pinInput}
              onChange={(e) => setPinInput(e.target.value)}
              placeholder="Ingresa el PIN"
              className="w-full rounded-xl bg-[#24242e] border border-[#363645] px-3 py-2 text-white"
            />
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setPinModalOpen(false);
                  setPinInput("");
                }}
                className="rounded-xl px-3 py-2 bg-[#2a2a34] font-bold"
              >
                Cerrar
              </button>
              <button
                type="button"
                onClick={() => {
                  if (pinInput === ADMIN_PIN_FERIA) {
                    setKioskUnlocked(true);
                    setPinModalOpen(false);
                    setPinInput("");
                  } else {
                    setErrorMsg("PIN incorrecto.");
                    setPinModalOpen(false);
                  }
                }}
                className="rounded-xl px-4 py-2 bg-[#f4a8c7] text-[#141414] font-black"
              >
                Entrar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
