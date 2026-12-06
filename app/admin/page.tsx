"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { onAuthStateChanged, User } from "firebase/auth";
import {
  collection,
  getDocs,
  doc,
  setDoc,
  updateDoc,
  addDoc,
} from "firebase/firestore";
import { firebaseAuth, firebaseDb } from "@/lib/firebaseClient";
import {
  GroupOrder,
  ShopItem,
  ClaimRecord,
  PaymentRecord,
  ShipmentRequest,
  JoinerProfile,
  GoVariant,
  buildWhatsAppUrl,
} from "@/lib/types";
import {
  Eye,
  Plus,
  Check,
  X,
  MessageCircle,
  Trophy,
  Package,
  CreditCard,
  ShoppingBag,
  Users,
  Trash2,
} from "lucide-react";

type AdminTab = "gos" | "shop" | "payments" | "shipments" | "joiners";

export default function AdminPage() {
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<AdminTab>("payments");

  const [gos, setGos] = useState<GroupOrder[]>([]);
  const [shopItems, setShopItems] = useState<ShopItem[]>([]);
  const [claims, setClaims] = useState<ClaimRecord[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [shipments, setShipments] = useState<ShipmentRequest[]>([]);
  const [users, setUsers] = useState<JoinerProfile[]>([]);

  // Vista dividida de Comprobantes
  const [selectedPayment, setSelectedPayment] = useState<PaymentRecord | null>(null);

  // Modal Ficha Especial de Joiner (CRM)
  const [inspectedUser, setInspectedUser] = useState<JoinerProfile | null>(null);

  // Formulario Nuevo GO
  const [goGroup, setGoGroup] = useState("Stray Kids");
  const [goTitle, setGoTitle] = useState("");
  const [goCover, setGoCover] = useState("");
  const [goDesc, setGoDesc] = useState("");
  const [goDeadline, setGoDeadline] = useState("");
  const [goStatus, setGoStatus] = useState<GroupOrder["status"]>("Abierto");
  const [variants, setVariants] = useState<GoVariant[]>([
    { id: "v1", label: "", price: 0, stock: 1, image: "" },
  ]);

  // Formulario Nuevo Ítem Shop
  const [shopGroup, setShopGroup] = useState("Stray Kids");
  const [shopMember, setShopMember] = useState("");
  const [shopCat, setShopCat] = useState<ShopItem["category"]>("Photocard");
  const [shopTitle, setShopTitle] = useState("");
  const [shopPrice, setShopPrice] = useState("");
  const [shopStock, setShopStock] = useState("1");
  const [shopImage, setShopImage] = useState("");

  // Foto de empaque en Envíos
  const [packingPhotos, setPackingPhotos] = useState<Record<string, string>>({});

  useEffect(() => {
    const unsub = onAuthStateChanged(firebaseAuth, async (user) => {
      setAuthUser(user);
      if (user && user.email?.toLowerCase() === "liahwang1852@gmail.com") {
        setIsAdmin(true);
        await refreshAllData();
      } else {
        setIsAdmin(false);
      }
      setLoading(false);
    });
    return () => unsub();
  }, []);

  const refreshAllData = async () => {
    const [gSnap, sSnap, cSnap, pSnap, shSnap, uSnap] = await Promise.all([
      getDocs(collection(firebaseDb, "group_orders")),
      getDocs(collection(firebaseDb, "shop_items")),
      getDocs(collection(firebaseDb, "claims")),
      getDocs(collection(firebaseDb, "payments")),
      getDocs(collection(firebaseDb, "shipments")),
      getDocs(collection(firebaseDb, "users")),
    ]);

    setGos(gSnap.docs.map((d) => ({ id: d.id, ...d.data() } as GroupOrder)));
    setShopItems(sSnap.docs.map((d) => ({ id: d.id, ...d.data() } as ShopItem)));
    setClaims(
      cSnap.docs
        .map((d) => ({ id: d.id, ...d.data() } as ClaimRecord))
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    );
    const payList = pSnap.docs
      .map((d) => ({ id: d.id, ...d.data() } as PaymentRecord))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    setPayments(payList);
    if (!selectedPayment && payList.length > 0) setSelectedPayment(payList[0]);

    setShipments(shSnap.docs.map((d) => ({ id: d.id, ...d.data() } as ShipmentRequest)));
    setUsers(uSnap.docs.map((d) => d.data() as JoinerProfile));
  };

  const handleCreateGo = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanVariants = variants.filter((v) => v.label.trim());
    if (!goTitle || !goCover || !goDeadline || cleanVariants.length === 0) return;

    const newRef = doc(collection(firebaseDb, "group_orders"));
    const payload: GroupOrder = {
      id: newRef.id,
      group: goGroup.trim(),
      title: goTitle.trim(),
      coverImage: goCover.trim(),
      description: goDesc.trim(),
      status: goStatus,
      deadline: new Date(goDeadline).toISOString(),
      items: cleanVariants.map((v, i) => ({
        ...v,
        id: `var_${Date.now()}_${i}`,
        price: Number(v.price),
        stock: Number(v.stock),
      })),
      updates: [],
      createdAt: new Date().toISOString(),
    };
    await setDoc(newRef, payload);
    setGoTitle("");
    setGoCover("");
    setGoDesc("");
    setVariants([{ id: "v1", label: "", price: 0, stock: 1, image: "" }]);
    await refreshAllData();
  };

  const handleCreateShopItem = async (e: React.FormEvent) => {
    e.preventDefault();
    const newRef = doc(collection(firebaseDb, "shop_items"));
    const payload: ShopItem = {
      id: newRef.id,
      group: shopGroup.trim(),
      member: shopMember.trim(),
      category: shopCat,
      title: shopTitle.trim(),
      price: Number(shopPrice),
      stock: Number(shopStock),
      image: shopImage.trim(),
      createdAt: new Date().toISOString(),
    };
    await setDoc(newRef, payload);
    setShopTitle("");
    setShopPrice("");
    setShopImage("");
    await refreshAllData();
  };

  const handlePaymentDecision = async (payment: PaymentRecord, approve: boolean) => {
    await updateDoc(doc(firebaseDb, "payments", payment.id), {
      status: approve ? "Aprobado" : "Rechazado",
    });

    if (approve && payment.claimIds.length > 0) {
      let remaining = payment.amount;
      for (const cid of payment.claimIds) {
        if (remaining <= 0) break;
        const target = claims.find((c) => c.id === cid);
        if (!target) continue;
        const needed = Math.max(0, target.totalPrice - target.amountPaid);
        const applied = Math.min(remaining, needed);
        const newPaid = target.amountPaid + applied;
        remaining -= applied;

        await updateDoc(doc(firebaseDb, "claims", cid), {
          amountPaid: newPaid,
          status: newPaid >= target.totalPrice ? "Pagado completo" : "Pagado parcial",
        });
      }

      const payerUser = users.find((u) => u.uid === payment.userId);
      if (payerUser) {
        await updateDoc(doc(firebaseDb, "users", payerUser.uid), {
          totalSpent: (payerUser.totalSpent || 0) + payment.amount,
        });
      }
    }
    await refreshAllData();
  };
  if (loading) {
    return (
      <div className="py-20 text-center text-xs uppercase tracking-widest text-[#888888]">
        Verificando credenciales de administración...
      </div>
    );
  }

  if (!authUser || !isAdmin) {
    return (
      <div className="max-w-md mx-auto py-20 px-4 text-center space-y-3">
        <p className="text-lg font-extrabold">Acceso Restringido</p>
        <p className="text-xs text-[#666666]">
          Inicia sesión con tu cuenta de administradora para entrar aquí.
        </p>
        <Link
          href="/cuenta"
          className="inline-block bg-[#141414] text-white text-xs font-bold uppercase px-6 py-3"
        >
          Ir a Iniciar Sesión
        </Link>
      </div>
    );
  }

  // Métricas financieras de Shop (Total vendido vs Falta por cobrar)
  const shopClaims = claims.filter((c) => c.source === "shop");
  const shopTotalSold = shopClaims.reduce((acc, c) => acc + c.totalPrice, 0);
  const shopPendingCollect = shopClaims.reduce(
    (acc, c) => acc + Math.max(0, c.totalPrice - c.amountPaid),
    0
  );

  // Ranking VIP de Joiners que más compran
  const vipRanking = [...users].sort(
    (a, b) => (b.totalSpent || 0) - (a.totalSpent || 0)
  );

  const openJoinerCard = (uid: string) => {
    const found = users.find((u) => u.uid === uid);
    if (found) setInspectedUser(found);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-8 py-8 space-y-8">
      {/* Barra Superior de Control + Botón POV Joiner */}
      <div className="border border-[#eaeaea] bg-[#fafafa] p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <span className="badge-pink text-[10px] font-extrabold uppercase tracking-widest px-2.5 py-0.5">
            PANEL DE CONTROL · HYUNEATELIER
          </span>
          <h1 className="text-2xl sm:text-3xl font-extrabold mt-1">
            Administración General ♡
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Link
            href="/cuenta"
            className="bg-[#141414] text-white hover:bg-[#333333] px-5 py-2.5 text-xs font-bold uppercase tracking-wider flex items-center gap-2"
          >
            <Eye className="w-4 h-4 text-[#f9d8e6]" />
            <span>Ver POV Joiner</span>
          </Link>
        </div>
      </div>

      {/* Pestañas Separadas: GOs, Shop, Comprobar Pagos, Envíos, Joiners VIP */}
      <div className="flex items-center gap-2 overflow-x-auto border-b border-[#eaeaea] pb-3">
        {[
          { id: "payments", label: `Comprobar Pagos (${payments.filter((p) => p.status === "Pendiente").length})`, icon: CreditCard },
          { id: "gos", label: `Group Orders (${gos.length})`, icon: Users },
          { id: "shop", label: `Tienda Shop (${shopItems.length})`, icon: ShoppingBag },
          { id: "shipments", label: `Envíos (${shipments.filter((s) => s.status !== "Enviado").length})`, icon: Package },
          { id: "joiners", label: `Joiners & Ranking VIP (${users.length})`, icon: Trophy },
        ].map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as AdminTab)}
              className={`px-4 py-2.5 text-xs font-bold uppercase tracking-wider whitespace-nowrap flex items-center gap-1.5 border transition-colors ${
                activeTab === tab.id
                  ? "bg-[#141414] text-white border-[#141414]"
                  : "bg-white text-[#444444] border-[#eaeaea] hover:border-[#141414]"
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* PESTAÑA 1: COMPROBAR PAGOS (PANTALLA DIVIDIDA / SPLIT VIEW) */}
      {activeTab === "payments" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Izquierda: Lista de comprobantes */}
          <div className="lg:col-span-5 border border-[#eaeaea] divide-y divide-[#eaeaea] bg-white max-h-[75vh] overflow-y-auto">
            {payments.length === 0 ? (
              <p className="p-8 text-center text-xs text-[#777777]">
                No hay comprobantes registrados todavía.
              </p>
            ) : (
              payments.map((pay) => {
                const payerUser = users.find((u) => u.uid === pay.userId);
                return (
                  <div
                    key={pay.id}
                    onClick={() => setSelectedPayment(pay)}
                    className={`p-4 cursor-pointer transition-colors space-y-2 ${
                      selectedPayment?.id === pay.id
                        ? "bg-[#d8ecfa]/30"
                        : "hover:bg-[#fafafa]"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          openJoinerCard(pay.userId);
                        }}
                        className="text-xs font-extrabold text-[#1e4e79] hover:underline"
                      >
                        {pay.joinerCode} · {pay.joinerName}
                      </button>
                      <span
                        className={`text-[10px] font-bold uppercase px-2 py-0.5 ${
                          pay.status === "Aprobado"
                            ? "badge-mint"
                            : pay.status === "Rechazado"
                            ? "bg-red-100 text-red-700"
                            : "badge-pink"
                        }`}
                      >
                        {pay.status}
                      </span>
                    </div>

                    <div className="text-xs text-[#444444] flex justify-between">
                      <span>
                        Comprobante: <strong>#{pay.receiptNumber}</strong>
                      </span>
                      <span className="font-extrabold text-sm">
                        ${pay.amount.toFixed(2)} {pay.isInstallment ? "(Abono)" : ""}
                      </span>
                    </div>

                    <p className="text-[11px] text-[#777777]">
                      Titular: {pay.payerName} · {pay.claimIds.length} ítem(s)
                    </p>

                    {payerUser?.whatsapp && (
                      <a
                        href={buildWhatsAppUrl(
                          payerUser.whatsapp,
                          `Hola ${pay.joinerName} (${pay.joinerCode}) ♡ Te escribo de hyuneatelier sobre tu comprobante #${pay.receiptNumber}:`
                        )}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className="inline-flex items-center gap-1 text-[11px] font-bold text-[#1c5946] hover:underline"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        <span>Escribir por WhatsApp</span>
                      </a>
                    )}
                  </div>
                );
              })
            )}
          </div>

          {/* Derecha: Visor inmediato del comprobante y botones Aprobar/Rechazar */}
          <div className="lg:col-span-7 border border-[#eaeaea] bg-[#fafafa] p-6 space-y-4 sticky top-24">
            {!selectedPayment ? (
              <p className="py-20 text-center text-xs text-[#888888]">
                Selecciona un pago de la lista izquierda para ver su comprobante aquí mismo.
              </p>
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#eaeaea] pb-3">
                  <div>
                    <p className="text-xs font-extrabold">
                      Comprobante #{selectedPayment.receiptNumber} — $
                      {selectedPayment.amount.toFixed(2)}
                    </p>
                    <p className="text-[11px] text-[#666666]">
                      Enviado por {selectedPayment.joinerCode} ({selectedPayment.joinerName}) · Titular: {selectedPayment.payerName}
                    </p>
                  </div>

                  {selectedPayment.status === "Pendiente" && (
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => handlePaymentDecision(selectedPayment, true)}
                        className="bg-[#68b89e] text-white px-4 py-2 text-xs font-bold uppercase flex items-center gap-1"
                      >
                        <Check className="w-4 h-4" />
                        <span>Aprobar Pago</span>
                      </button>
                      <button
                        onClick={() => handlePaymentDecision(selectedPayment, false)}
                        className="bg-red-500 text-white px-4 py-2 text-xs font-bold uppercase flex items-center gap-1"
                      >
                        <X className="w-4 h-4" />
                        <span>Rechazar</span>
                      </button>
                    </div>
                  )}
                </div>

                <div className="bg-white border border-[#eaeaea] p-2 flex justify-center">
                  <img
                    src={selectedPayment.receiptImage}
                    alt="Comprobante de pago"
                    className="max-h-[55vh] w-auto object-contain"
                  />
                </div>
              </>
            )}
          </div>
        </div>
      )}
      {activeTab === "gos" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <form
            onSubmit={handleCreateGo}
            className="lg:col-span-6 border border-[#eaeaea] bg-[#fafafa] p-6 space-y-4 text-xs"
          >
            <h2 className="text-base font-extrabold uppercase tracking-wider">
              Publicar Nuevo Group Order ♡
            </h2>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="font-bold block mb-1">Grupo K-pop</label>
                <input
                  type="text"
                  required
                  value={goGroup}
                  onChange={(e) => setGoGroup(e.target.value)}
                  placeholder="Ej: Stray Kids"
                  className="w-full bg-white border border-[#dcdcdc] px-3 py-2"
                />
              </div>
              <div>
                <label className="font-bold block mb-1">Estado del GO</label>
                <select
                  value={goStatus}
                  onChange={(e) => setGoStatus(e.target.value as GroupOrder["status"])}
                  className="w-full bg-white border border-[#dcdcdc] px-3 py-2"
                >
                  <option value="Abierto">Abierto</option>
                  <option value="Cerrado">Cerrado</option>
                  <option value="Comprado en Corea">Comprado en Corea</option>
                  <option value="En camino">En camino</option>
                  <option value="En bodega">En bodega</option>
                </select>
              </div>
            </div>

            <div>
              <label className="font-bold block mb-1">Nombre del GO</label>
              <input
                type="text"
                required
                value={goTitle}
                onChange={(e) => setGoTitle(e.target.value)}
                placeholder="Ej: SKZOO Magic School Merch Oficial"
                className="w-full bg-white border border-[#dcdcdc] px-3 py-2"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="font-bold block mb-1">Foto Principal (URL)</label>
                <input
                  type="url"
                  required
                  value={goCover}
                  onChange={(e) => setGoCover(e.target.value)}
                  placeholder="https://..."
                  className="w-full bg-white border border-[#dcdcdc] px-3 py-2"
                />
              </div>
              <div>
                <label className="font-bold block mb-1">Fecha Límite</label>
                <input
                  type="date"
                  required
                  value={goDeadline}
                  onChange={(e) => setGoDeadline(e.target.value)}
                  className="w-full bg-white border border-[#dcdcdc] px-3 py-2"
                />
              </div>
            </div>

            <div>
              <label className="font-bold block mb-1">Descripción General</label>
              <textarea
                rows={2}
                required
                value={goDesc}
                onChange={(e) => setGoDesc(e.target.value)}
                placeholder="Incluye detalles de precios, pagos, tiempos..."
                className="w-full bg-white border border-[#dcdcdc] p-2.5"
              />
            </div>

            <div className="space-y-2 border-t border-[#eaeaea] pt-3">
              <div className="flex items-center justify-between">
                <span className="font-extrabold uppercase">
                  Opciones / Integrantes del GO
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setVariants([
                      ...variants,
                      { id: `v_${Date.now()}`, label: "", price: 0, stock: 1, image: "" },
                    ])
                  }
                  className="bg-white border border-[#141414] px-2.5 py-1 font-bold flex items-center gap-1"
                >
                  <Plus className="w-3 h-3" />
                  <span>Agregar opción</span>
                </button>
              </div>

              {variants.map((v, idx) => (
                <div
                  key={v.id}
                  className="bg-white border border-[#eaeaea] p-2.5 grid grid-cols-12 gap-2 items-center"
                >
                  <input
                    type="text"
                    required
                    placeholder="Integrante / Ítem"
                    value={v.label}
                    onChange={(e) => {
                      const copy = [...variants];
                      copy[idx].label = e.target.value;
                      setVariants(copy);
                    }}
                    className="col-span-4 border border-[#dcdcdc] px-2 py-1.5"
                  />
                  <input
                    type="number"
                    step="0.01"
                    required
                    placeholder="Precio $"
                    value={v.price || ""}
                    onChange={(e) => {
                      const copy = [...variants];
                      copy[idx].price = Number(e.target.value);
                      setVariants(copy);
                    }}
                    className="col-span-2 border border-[#dcdcdc] px-2 py-1.5"
                  />
                  <input
                    type="number"
                    required
                    placeholder="Stock"
                    value={v.stock}
                    onChange={(e) => {
                      const copy = [...variants];
                      copy[idx].stock = Number(e.target.value);
                      setVariants(copy);
                    }}
                    className="col-span-2 border border-[#dcdcdc] px-2 py-1.5"
                  />
                  <input
                    type="url"
                    placeholder="Foto opcional"
                    value={v.image || ""}
                    onChange={(e) => {
                      const copy = [...variants];
                      copy[idx].image = e.target.value;
                      setVariants(copy);
                    }}
                    className="col-span-3 border border-[#dcdcdc] px-2 py-1.5"
                  />
                  <button
                    type="button"
                    onClick={() => setVariants(variants.filter((_, i) => i !== idx))}
                    className="col-span-1 text-red-500 flex justify-center"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>

            <button
              type="submit"
              className="w-full bg-[#141414] text-white font-bold uppercase tracking-widest py-3"
            >
              Publicar Group Order
            </button>
          </form>

          <div className="lg:col-span-6 space-y-3">
            <h2 className="text-base font-extrabold uppercase tracking-wider">
              GOs Activos ({gos.length})
            </h2>
            {gos.map((g) => (
              <div
                key={g.id}
                className="border border-[#eaeaea] bg-white p-4 flex items-center justify-between gap-4"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <img
                    src={g.coverImage}
                    alt={g.title}
                    className="w-14 h-14 object-cover border border-[#eaeaea]"
                  />
                  <div className="min-w-0">
                    <span className="badge-pink text-[9px] font-bold px-2 py-0.5">
                      {g.group} · {g.status}
                    </span>
                    <p className="text-xs font-extrabold truncate mt-1">{g.title}</p>
                    <p className="text-[11px] text-[#777777]">
                      Cierre: {new Date(g.deadline).toLocaleDateString("es-EC")}
                    </p>
                  </div>
                </div>
                <Link
                  href={`/gos/${g.id}`}
                  className="bg-[#d8ecfa] text-[#1e4e79] px-3 py-2 text-[11px] font-bold uppercase flex-shrink-0"
                >
                  Entrar a Sala →
                </Link>
              </div>
            ))}
          </div>
        </div>
      )}
      {activeTab === "shop" && (
        <div className="space-y-8">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="border border-[#eaeaea] p-5 bg-[#d7f3ea]/25">
              <p className="text-[10px] font-extrabold uppercase text-[#1c5946]">
                TOTAL VENDIDO EN SHOP
              </p>
              <p className="text-3xl font-extrabold mt-1">${shopTotalSold.toFixed(2)}</p>
            </div>
            <div className="border border-[#eaeaea] p-5 bg-[#f9d8e6]/25">
              <p className="text-[10px] font-extrabold uppercase text-[#7a2648]">
                FALTA POR COBRAR EN SHOP
              </p>
              <p className="text-3xl font-extrabold mt-1">
                ${shopPendingCollect.toFixed(2)}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <form
              onSubmit={handleCreateShopItem}
              className="lg:col-span-5 border border-[#eaeaea] bg-[#fafafa] p-6 space-y-3 text-xs"
            >
              <h3 className="text-sm font-extrabold uppercase">Subir Ítem en Stock</h3>
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="text"
                  required
                  placeholder="Grupo (ej: ENHYPEN)"
                  value={shopGroup}
                  onChange={(e) => setShopGroup(e.target.value)}
                  className="bg-white border border-[#dcdcdc] px-3 py-2"
                />
                <input
                  type="text"
                  placeholder="Integrante (ej: Sunghoon)"
                  value={shopMember}
                  onChange={(e) => setShopMember(e.target.value)}
                  className="bg-white border border-[#dcdcdc] px-3 py-2"
                />
              </div>
              <div className="grid grid-cols-3 gap-3">
                <select
                  value={shopCat}
                  onChange={(e) => setShopCat(e.target.value as ShopItem["category"])}
                  className="bg-white border border-[#dcdcdc] px-2 py-2"
                >
                  <option value="Photocard">Photocard</option>
                  <option value="Álbum">Álbum</option>
                  <option value="Merch">Merch</option>
                  <option value="Lightstick">Lightstick</option>
                </select>
                <input
                  type="number"
                  step="0.01"
                  required
                  placeholder="Precio $"
                  value={shopPrice}
                  onChange={(e) => setShopPrice(e.target.value)}
                  className="bg-white border border-[#dcdcdc] px-3 py-2"
                />
                <input
                  type="number"
                  required
                  placeholder="Stock"
                  value={shopStock}
                  onChange={(e) => setShopStock(e.target.value)}
                  className="bg-white border border-[#dcdcdc] px-3 py-2"
                />
              </div>
              <input
                type="text"
                required
                placeholder="Título del producto"
                value={shopTitle}
                onChange={(e) => setShopTitle(e.target.value)}
                className="w-full bg-white border border-[#dcdcdc] px-3 py-2"
              />
              <input
                type="url"
                required
                placeholder="Foto URL"
                value={shopImage}
                onChange={(e) => setShopImage(e.target.value)}
                className="w-full bg-white border border-[#dcdcdc] px-3 py-2"
              />
              <button
                type="submit"
                className="w-full bg-[#141414] text-white font-bold uppercase py-3"
              >
                Agregar a Tienda
              </button>
            </form>

            <div className="lg:col-span-7 space-y-3">
              <h3 className="text-sm font-extrabold uppercase">
                Orden Cronológico de Pedidos ({claims.length})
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
                        className="w-10 h-10 object-cover border border-[#eaeaea]"
                      />
                      <div className="min-w-0">
                        <button
                          type="button"
                          onClick={() => openJoinerCard(c.userId)}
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
      )}
      {activeTab === "shipments" && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {shipments.map((sh) => {
            const itemsToPack = claims.filter((c) => sh.claimIds.includes(c.id));
            return (
              <div
                key={sh.id}
                className="border border-[#eaeaea] bg-white p-5 space-y-3 text-xs"
              >
                <div className="flex items-center justify-between">
                  <button
                    onClick={() => openJoinerCard(sh.userId)}
                    className="font-extrabold text-sm text-[#1e4e79] hover:underline"
                  >
                    {sh.joinerCode} · {sh.joinerName}
                  </button>
                  <span className="badge-sky font-bold uppercase px-2 py-0.5">
                    {sh.zone} (${sh.shippingCost.toFixed(2)}) · {sh.status}
                  </span>
                </div>

                <div className="space-y-1 text-[#444444]">
                  <p>
                    <strong>Recibe:</strong> {sh.recipientName} (CI: {sh.cedula})
                  </p>
                  <p>
                    <strong>Teléfono:</strong> {sh.phone}
                  </p>
                  <p>
                    <strong>Dirección:</strong> {sh.address}
                  </p>
                  {sh.sharedWithCode && (
                    <p className="text-[#7a2648] font-bold">
                      Envío compartido con: {sh.sharedWithCode}
                    </p>
                  )}
                </div>

                <div>
                  <p className="font-bold mb-1.5">Ítems a empacar ({itemsToPack.length}):</p>
                  <div className="flex gap-2 overflow-x-auto pb-1">
                    {itemsToPack.map((it) => (
                      <img
                        key={it.id}
                        src={it.itemImage}
                        alt={it.itemTitle}
                        title={it.itemTitle}
                        className="w-14 h-16 object-cover border border-[#eaeaea]"
                      />
                    ))}
                  </div>
                </div>

                <div className="flex gap-2 pt-2">
                  <input
                    type="url"
                    placeholder="URL foto del paquete armado..."
                    value={packingPhotos[sh.id] || sh.packingPhoto || ""}
                    onChange={(e) =>
                      setPackingPhotos({ ...packingPhotos, [sh.id]: e.target.value })
                    }
                    className="flex-1 border border-[#dcdcdc] px-2.5 py-1.5"
                  />
                  <button
                    onClick={async () => {
                      await updateDoc(doc(firebaseDb, "shipments", sh.id), {
                        packingPhoto: packingPhotos[sh.id] || "",
                        status: "Enviado",
                      });
                      await refreshAllData();
                    }}
                    className="bg-[#141414] text-white font-bold uppercase px-4 py-2"
                  >
                    Marcar Enviado
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {activeTab === "joiners" && (
        <div className="border border-[#eaeaea] divide-y divide-[#eaeaea] bg-white">
          {vipRanking.map((u, idx) => (
            <div
              key={u.uid}
              onClick={() => setInspectedUser(u)}
              className="p-4 flex items-center justify-between hover:bg-[#fafafa] cursor-pointer text-xs"
            >
              <div className="flex items-center gap-3">
                <span className="font-black text-sm w-6 text-[#e89bb9]">#{idx + 1}</span>
                <div>
                  <p className="font-extrabold">
                    {u.joinerCode} · {u.name}
                  </p>
                  <p className="text-[#777777]">
                    {u.email} · {u.whatsapp}
                  </p>
                </div>
              </div>
              <div className="text-right">
                <p className="font-extrabold text-sm">
                  ${(u.totalSpent || 0).toFixed(2)} comprados
                </p>
                <span className="text-[10px] text-[#6ba5d6] font-bold">
                  Ver expediente →
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
      {inspectedUser && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white border border-[#eaeaea] max-w-2xl w-full max-h-[85vh] overflow-y-auto p-6 space-y-4 text-xs">
            <div className="flex items-center justify-between border-b border-[#eaeaea] pb-3">
              <div>
                <span className="bg-[#141414] text-white font-bold px-2 py-0.5">
                  {inspectedUser.joinerCode}
                </span>
                <h3 className="text-lg font-extrabold mt-1">{inspectedUser.name}</h3>
                <p className="text-[#666666]">
                  {inspectedUser.email} · WhatsApp: {inspectedUser.whatsapp}
                </p>
              </div>
              <button
                onClick={() => setInspectedUser(null)}
                className="font-bold text-[#888888] hover:text-[#141414]"
              >
                CERRAR ✕
              </button>
            </div>

            <div className="flex gap-2">
              <a
                href={buildWhatsAppUrl(
                  inspectedUser.whatsapp,
                  `Hola ${inspectedUser.name} (${inspectedUser.joinerCode}) ♡ Te escribo de hyuneatelier:`
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="bg-[#d7f3ea] text-[#1c5946] font-bold px-4 py-2 flex items-center gap-1.5"
              >
                <MessageCircle className="w-4 h-4" />
                <span>Abrir WhatsApp Directo</span>
              </a>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="border border-[#eaeaea] p-3">
                <p className="text-[10px] text-[#777777]">DEUDA EN GOs</p>
                <p className="text-lg font-extrabold">
                  $
                  {claims
                    .filter((c) => c.userId === inspectedUser.uid && c.source === "go")
                    .reduce((a, c) => a + Math.max(0, c.totalPrice - c.amountPaid), 0)
                    .toFixed(2)}
                </p>
              </div>
              <div className="border border-[#eaeaea] p-3">
                <p className="text-[10px] text-[#777777]">DEUDA EN SHOP</p>
                <p className="text-lg font-extrabold">
                  $
                  {claims
                    .filter((c) => c.userId === inspectedUser.uid && c.source === "shop")
                    .reduce((a, c) => a + Math.max(0, c.totalPrice - c.amountPaid), 0)
                    .toFixed(2)}
                </p>
              </div>
              <div className="border border-[#eaeaea] p-3">
                <p className="text-[10px] text-[#777777]">RECARGOS ATRASO</p>
                <p className="text-lg font-extrabold">
                  ${(inspectedUser.lateFees || 0).toFixed(2)}
                </p>
              </div>
            </div>

            <div className="space-y-1.5">
              <p className="font-extrabold uppercase">
                Historial de GOs y Compras ({claims.filter((c) => c.userId === inspectedUser.uid).length})
              </p>
              <div className="border border-[#eaeaea] divide-y divide-[#eaeaea]">
                {claims
                  .filter((c) => c.userId === inspectedUser.uid)
                  .map((c) => (
                    <div key={c.id} className="p-2.5 flex justify-between">
                      <span>
                        [{c.source.toUpperCase()}] {c.itemTitle}
                      </span>
                      <span className="font-bold">
                        Pagado ${c.amountPaid.toFixed(2)} / ${c.totalPrice.toFixed(2)}
                      </span>
                    </div>
                  ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
