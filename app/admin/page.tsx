"use client";

import React, { useEffect, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import {
  collection,
  getDocs,
  doc,
  getDoc,
  updateDoc,
  addDoc,
  deleteDoc,
  increment,
} from "firebase/firestore";
import { firebaseAuth, firebaseDb } from "@/lib/firebaseClient";
import {
  JoinerProfile,
  PaymentRecord,
  ClaimRecord,
  ShipmentRequest,
  GroupOrder,
  ShopItem,
  GoVariant,
  buildWhatsAppUrl,
} from "@/lib/types";
import {
  Shield,
  CheckCircle2,
  XCircle,
  Package,
  Truck,
  ShoppingBag,
  Sparkles,
  Plus,
  Trash2,
  MessageCircle,
  ExternalLink,
  Warehouse,
  Send,
  Lightbulb,
  Sliders,
} from "lucide-react";
import AdminSiteEditor from "@/components/AdminSiteEditor";

const ADMIN_EMAILS = ["liahwang1852@gmail.com"];

type AdminTab = "pagos" | "claims" | "envios" | "gos" | "tienda" | "propuestas" | "sitio";

export default function AdminDashboardPage() {
  const [profile, setProfile] = useState<JoinerProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<AdminTab>("pagos");

  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [claims, setClaims] = useState<ClaimRecord[]>([]);
  const [shipments, setShipments] = useState<ShipmentRequest[]>([]);
  const [gos, setGos] = useState<GroupOrder[]>([]);
  const [shopItems, setShopItems] = useState<ShopItem[]>([]);
  const [usersMap, setUsersMap] = useState<Record<string, JoinerProfile>>({});
  const [proposals, setProposals] = useState<any[]>([]);

  const [newGoGroup, setNewGoGroup] = useState("Stray Kids");
  const [newGoTitle, setNewGoTitle] = useState("");
  const [newGoCover, setNewGoCover] = useState("");
  const [newGoDesc, setNewGoDesc] = useState("");
  const [newGoDeadline, setNewGoDeadline] = useState("");
  const [newGoVariants, setNewGoVariants] = useState<GoVariant[]>([
    { id: "v1", label: "Bang Chan", price: 15, stock: 5 },
  ]);

  const [updateTextMap, setUpdateTextMap] = useState<Record<string, string>>({});
  const [updateImgMap, setUpdateImgMap] = useState<Record<string, string>>({});

  const [itemGroup, setItemGroup] = useState("Stray Kids");
  const [itemMember, setItemMember] = useState("Hyunjin");
  const [itemCat, setItemCat] = useState<ShopItem["category"]>("Photocard");
  const [itemTitle, setItemTitle] = useState("");
  const [itemPrice, setItemPrice] = useState("");
  const [itemStock, setItemStock] = useState("1");
  const [itemImg, setItemImg] = useState("");

    useEffect(() => {
    const unsub = onAuthStateChanged(firebaseAuth, async (user) => {
      if (!user) {
        setLoading(false);
        return;
      }

      try {
        const isEmailAdmin = Boolean(
          user.email && ADMIN_EMAILS.includes(user.email.toLowerCase())
        );

        let data: JoinerProfile | null = null;
        try {
          const snap = await getDoc(doc(firebaseDb, "users", user.uid));
          data = snap.exists() ? (snap.data() as JoinerProfile) : null;
        } catch {}

        if (isEmailAdmin || data?.role === "admin") {
          setProfile(
            data || {
              uid: user.uid,
              joinerCode: "HYU-ADMIN",
              name: "Admin HyuneAtelier",
              email: user.email || "",
              whatsapp: "",
              role: "admin",
              totalSpent: 0,
              lateFees: 0,
              wishlist: [],
              createdAt: new Date().toISOString(),
            }
          );
          try {
            await loadAllAdminData();
          } catch {}
        }
      } finally {
        setLoading(false);
      }
    });
    return () => unsub();
  }, []);


  const loadAllAdminData = async () => {
    const [pSnap, cSnap, sSnap, gSnap, iSnap, uSnap, propSnap] = await Promise.all([
      getDocs(collection(firebaseDb, "payments")),
      getDocs(collection(firebaseDb, "claims")),
      getDocs(collection(firebaseDb, "shipments")),
      getDocs(collection(firebaseDb, "gos")),
      getDocs(collection(firebaseDb, "shop_items")),
      getDocs(collection(firebaseDb, "users")),
      getDocs(collection(firebaseDb, "go_proposals")),
    ]);

    const uMap: Record<string, JoinerProfile> = {};
    uSnap.docs.forEach((d) => {
      uMap[d.id] = d.data() as JoinerProfile;
    });
    setUsersMap(uMap);

    setPayments(
      pSnap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<PaymentRecord, "id">) }))
        .sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || ""))
    );
    setClaims(
      cSnap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<ClaimRecord, "id">) }))
        .sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || ""))
    );
    setShipments(
      sSnap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<ShipmentRequest, "id">) }))
        .sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || ""))
    );
    setGos(gSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<GroupOrder, "id">) })));
    setShopItems(
      iSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ShopItem, "id">) }))
    );
    setProposals(propSnap.docs.map((d) => ({ id: d.id, ...(d.data() as any) })));
  };

  const handleApprovePayment = async (pay: PaymentRecord) => {
    await updateDoc(doc(firebaseDb, "payments", pay.id), { status: "Aprobado" });
    await updateDoc(doc(firebaseDb, "users", pay.userId), {
      totalSpent: increment(pay.amount),
    });

    let remaining = pay.amount;
    for (const cId of pay.claimIds) {
      const claim = claims.find((c) => c.id === cId);
      if (!claim) continue;
      const owed = Math.max(0, claim.totalPrice - claim.amountPaid);
      const applied = Math.min(remaining, owed);
      remaining -= applied;
      const newPaid = claim.amountPaid + applied;
      const newStatus =
        newPaid >= claim.totalPrice ? "Pagado completo" : "Pagado parcial";
      await updateDoc(doc(firebaseDb, "claims", cId), {
        amountPaid: newPaid,
        status: newStatus,
      });
    }
    await loadAllAdminData();
  };

  const handleRejectPayment = async (pay: PaymentRecord) => {
    const reason = prompt("Motivo del rechazo:");
    if (reason === null) return;
    await updateDoc(doc(firebaseDb, "payments", pay.id), {
      status: "Rechazado",
      rejectionReason: reason || "Comprobante inválido o ilegible.",
    });
    await loadAllAdminData();
  };

  const handleMarkArrivedWarehouse = async (claimId: string) => {
    await updateDoc(doc(firebaseDb, "claims", claimId), {
      status: "En bodega",
      arrivedAtWarehouse: new Date().toISOString(),
    });
    await loadAllAdminData();
  };

  const handleUpdateShipmentStatus = async (
    ship: ShipmentRequest,
    newStatus: "Empacado" | "Enviado"
  ) => {
    const photoUrl =
      newStatus === "Empacado"
        ? prompt("Pega URL de la foto del paquete empacado (opcional):") || ""
        : ship.packingPhoto || "";

    await updateDoc(doc(firebaseDb, "shipments", ship.id), {
      status: newStatus,
      packingPhoto: photoUrl,
    });

    if (newStatus === "Enviado") {
      for (const cId of ship.claimIds) {
        await updateDoc(doc(firebaseDb, "claims", cId), { status: "Enviado" });
      }
    }
    await loadAllAdminData();
  };

  const handleCreateGo = async (e: React.FormEvent) => {
    e.preventDefault();
    await addDoc(collection(firebaseDb, "gos"), {
      group: newGoGroup.trim(),
      title: newGoTitle.trim(),
      coverImage: newGoCover.trim(),
      description: newGoDesc.trim(),
      status: "Abierto",
      deadline: newGoDeadline || new Date(Date.now() + 7 * 86400000).toISOString(),
      items: newGoVariants.filter((v) => v.label.trim()),
      updates: [],
      createdAt: new Date().toISOString(),
    });
    setNewGoTitle("");
    setNewGoCover("");
    setNewGoDesc("");
    await loadAllAdminData();
  };

  const handleUpdateGoStatus = async (goId: string, status: GroupOrder["status"]) => {
    await updateDoc(doc(firebaseDb, "gos", goId), { status });
    await loadAllAdminData();
  };

  const handlePostGoUpdate = async (go: GroupOrder) => {
    const txt = (updateTextMap[go.id] || "").trim();
    if (!txt) return;
    const newUpd = {
      id: `upd_${Date.now()}`,
      text: txt,
      image: (updateImgMap[go.id] || "").trim(),
      createdAt: new Date().toISOString(),
    };
    await updateDoc(doc(firebaseDb, "gos", go.id), {
      updates: [...(go.updates || []), newUpd],
    });
    setUpdateTextMap({ ...updateTextMap, [go.id]: "" });
    setUpdateImgMap({ ...updateImgMap, [go.id]: "" });
    await loadAllAdminData();
  };

  const handleCreateShopItem = async (e: React.FormEvent) => {
    e.preventDefault();
    await addDoc(collection(firebaseDb, "shop_items"), {
      group: itemGroup.trim(),
      member: itemMember.trim(),
      category: itemCat,
      title: itemTitle.trim(),
      price: Number(itemPrice),
      stock: Number(itemStock),
      image: itemImg.trim(),
      createdAt: new Date().toISOString(),
    });
    setItemTitle("");
    setItemPrice("");
    setItemImg("");
    await loadAllAdminData();
  };

  const handleUnlockProposalCoupon = async (propId: string) => {
    const code = prompt("Escribe el código de descuento para la joiner (ej: HYU10OFF):");
    if (!code) return;
    await updateDoc(doc(firebaseDb, "go_proposals", propId), {
      opened: true,
      rewardCode: code.trim().toUpperCase(),
    });
    await loadAllAdminData();
  };

  if (loading) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center text-xs uppercase tracking-widest text-[#888888]">
        Verificando permisos de administradora...
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="max-w-md mx-auto my-20 border border-[#eaeaea] p-8 text-center space-y-3">
        <Shield className="w-8 h-8 mx-auto text-[#e89bb9]" />
        <h1 className="text-lg font-extrabold">Acceso Restringido · Admin</h1>
        <p className="text-xs text-[#666666]">
          Inicia sesión con tu cuenta autorizada de administradora (heily280610@gmail.com).
        </p>
      </div>
    );
  }

  const pendingPayments = payments.filter((p) => p.status === "Pendiente");

  return (
    <div className="bg-white text-[#141414] max-w-7xl mx-auto px-4 sm:px-8 py-10">
      <div className="border-b border-[#eaeaea] pb-6 mb-8 flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="badge-pink text-[10px] font-bold uppercase tracking-widest px-2.5 py-0.5">
            PANEL DE ADMINISTRACIÓN · HYUNEATELIER
          </span>
          <h1 className="text-2xl sm:text-3xl font-extrabold mt-2">
            Control Central de Órdenes, Bodega y Contenido ♡
          </h1>
        </div>

        <div className="flex items-center gap-3 text-xs">
          <div className="border border-[#eaeaea] px-4 py-2 bg-[#fafafa]">
            <span className="text-[#777777]">Pagos pendientes: </span>
            <strong className="text-[#7a2648]">{pendingPayments.length}</strong>
          </div>
          <div className="border border-[#eaeaea] px-4 py-2 bg-[#fafafa]">
            <span className="text-[#777777]">Envíos por despachar: </span>
            <strong>{shipments.filter((s) => s.status !== "Enviado").length}</strong>
          </div>
        </div>
      </div>

      <div className="flex flex-col lg:flex-row gap-8">
        <aside className="lg:w-64 flex-shrink-0 space-y-1.5">
          {[
            { id: "pagos", label: `Comprobantes (${pendingPayments.length})`, icon: CheckCircle2 },
            { id: "claims", label: "Claims & Bodega", icon: Warehouse },
            { id: "envios", label: "Envíos Ecuador", icon: Truck },
            { id: "gos", label: "Gestionar GOs", icon: Sparkles },
            { id: "tienda", label: "Tienda en Stock", icon: ShoppingBag },
            { id: "propuestas", label: "Propuestas GO", icon: Lightbulb },
            { id: "sitio", label: "Editar Sitio / Banco", icon: Sliders },
          ].map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as AdminTab)}
                className={`w-full flex items-center gap-2.5 px-4 py-3 text-xs font-bold uppercase tracking-wider border text-left transition-colors ${
                  activeTab === tab.id
                    ? "bg-[#141414] text-white border-[#141414]"
                    : "bg-white text-[#444444] border-[#eaeaea] hover:border-[#141414]"
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </aside>

        <main className="flex-1 min-w-0">
          {activeTab === "sitio" && <AdminSiteEditor />}

          {activeTab === "pagos" && (
            <div className="space-y-4">
              <h2 className="text-lg font-bold">Validación de Comprobantes</h2>
              {payments.map((pay) => {
                const user = usersMap[pay.userId];
                const waUrl = user?.whatsapp
                  ? buildWhatsAppUrl(
                      user.whatsapp,
                      `¡Hola ${pay.joinerName}! Tu pago de $${pay.amount.toFixed(
                        2
                      )} (Comp. #${pay.receiptNumber}) en HyuneAtelier ha sido APROBADO ♡`
                    )
                  : "";

                return (
                  <div
                    key={pay.id}
                    className="border border-[#eaeaea] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="font-extrabold text-sm">
                          {pay.joinerName} ({pay.joinerCode})
                        </span>
                        <span className="badge-sky px-2 py-0.5 font-bold">
                          Comp. #{pay.receiptNumber}
                        </span>
                        <span
                          className={`px-2 py-0.5 font-bold ${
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
                      <p>
                        Monto: <strong>${pay.amount.toFixed(2)}</strong> · Titular cuenta:{" "}
                        {pay.payerName} · {pay.isInstallment ? "Abono parcial" : "Pago total"}
                      </p>
                      <a
                        href={pay.receiptImage}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-[#1e4e79] underline font-semibold"
                      >
                        <span>Ver foto del comprobante</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {pay.status === "Pendiente" && (
                        <>
                          <button
                            onClick={() => handleApprovePayment(pay)}
                            className="bg-[#d7f3ea] hover:bg-[#bce8da] text-[#1c5946] font-extrabold px-4 py-2 flex items-center gap-1"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Aprobar</span>
                          </button>
                          <button
                            onClick={() => handleRejectPayment(pay)}
                            className="bg-red-50 hover:bg-red-100 text-red-700 font-extrabold px-4 py-2 flex items-center gap-1"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            <span>Rechazar</span>
                          </button>
                        </>
                      )}
                      {waUrl && (
                        <a
                          href={waUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="border border-[#eaeaea] hover:border-[#141414] px-3 py-2 font-bold flex items-center gap-1"
                        >
                          <MessageCircle className="w-3.5 h-3.5 text-green-600" />
                          <span>WhatsApp</span>
                        </a>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {activeTab === "claims" && (
            <div className="space-y-4">
              <h2 className="text-lg font-bold">Claims y Control de Bodega (30 días)</h2>
              <div className="border border-[#eaeaea] divide-y divide-[#eaeaea]">
                {claims.map((c) => {
                  const user = usersMap[c.userId];
                  const waUrl = user?.whatsapp
                    ? buildWhatsAppUrl(
                        user.whatsapp,
                        `¡Hola ${c.joinerName}! Tu ítem "${c.itemTitle}" ya llegó a Bodega Ecuador en HyuneAtelier. Recuerda que tienes 30 días para solicitar envío ♡`
                      )
                    : "";

                  return (
                    <div
                      key={c.id}
                      className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                    >
                      <div>
                        <p className="font-bold">
                          {c.joinerName} ({c.joinerCode}) — {c.itemTitle}
                        </p>
                        <p className="text-[#666666]">
                          Pagado: ${c.amountPaid.toFixed(2)} / ${c.totalPrice.toFixed(2)} ·
                          Estado actual: <strong>{c.status}</strong>
                        </p>
                      </div>

                      <div className="flex items-center gap-2">
                        {c.status !== "En bodega" && c.status !== "Enviado" && (
                          <button
                            onClick={() => handleMarkArrivedWarehouse(c.id)}
                            className="bg-[#d8ecfa] hover:bg-[#c3e1f7] text-[#1e4e79] font-extrabold px-3.5 py-2 flex items-center gap-1"
                          >
                            <Package className="w-3.5 h-3.5" />
                            <span>Marcar Llegó a Bodega</span>
                          </button>
                        )}
                        {waUrl && (
                          <a
                            href={waUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="border border-[#eaeaea] px-3 py-2 font-bold flex items-center gap-1"
                          >
                            <MessageCircle className="w-3.5 h-3.5 text-green-600" />
                            <span>Avisar WA</span>
                          </a>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {activeTab === "envios" && (
            <div className="space-y-4">
              <h2 className="text-lg font-bold">Solicitudes de Despacho Nacional</h2>
              {shipments.map((s) => {
                const waUrl = s.phone
                  ? buildWhatsAppUrl(
                      s.phone,
                      `¡Hola ${s.recipientName}! Tu paquete de HyuneAtelier ha sido ${s.status.toUpperCase()} ♡`
                    )
                  : "";

                return (
                  <div key={s.id} className="border border-[#eaeaea] p-5 space-y-3 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="font-extrabold text-sm">
                          {s.joinerName} ({s.joinerCode})
                        </span>
                        {s.sharedWithCode && (
                          <span className="ml-2 badge-pink px-2 py-0.5 font-bold">
                            Compartido con {s.sharedWithCode}
                          </span>
                        )}
                      </div>
                      <span className="badge-sky px-2.5 py-0.5 font-bold uppercase">
                        {s.status} · {s.zone} (${s.shippingCost.toFixed(2)})
                      </span>
                    </div>

                    <div className="bg-[#fafafa] p-3 border border-[#eaeaea] space-y-1">
                      <p>
                        <strong>Destinatario:</strong> {s.recipientName} ·{" "}
                        <strong>CI:</strong> {s.cedula} · <strong>Tel:</strong> {s.phone}
                      </p>
                      <p>
                        <strong>Dirección:</strong> {s.address}
                      </p>
                      {s.notes && (
                        <p className="text-[#666666]">
                          <strong>Notas:</strong> {s.notes}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        onClick={() => handleUpdateShipmentStatus(s, "Empacado")}
                        className="border border-[#141414] px-4 py-2 font-bold uppercase"
                      >
                        Marcar Empacado (+ Foto)
                      </button>
                      <button
                        onClick={() => handleUpdateShipmentStatus(s, "Enviado")}
                        className="bg-[#141414] text-white px-4 py-2 font-bold uppercase"
                      >
                        Marcar Enviado
                      </button>
                      {waUrl && (
                        <a
                          href={waUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="border border-[#eaeaea] px-3 py-2 font-bold flex items-center gap-1"
                        >
                          <MessageCircle className="w-3.5 h-3.5 text-green-600" />
                          <span>Notificar WA</span>
                        </a>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {activeTab === "gos" && (
            <div className="space-y-8">
              <form
                onSubmit={handleCreateGo}
                className="border border-[#eaeaea] bg-[#fafafa] p-6 space-y-4 text-xs"
              >
                <h2 className="text-base font-extrabold">Publicar Nuevo Group Order (GO)</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="text"
                    required
                    placeholder="Grupo (ej: Stray Kids)"
                    value={newGoGroup}
                    onChange={(e) => setNewGoGroup(e.target.value)}
                    className="border border-[#dcdcdc] bg-white px-3 py-2"
                  />
                  <input
                    type="text"
                    required
                    placeholder="Título del GO"
                    value={newGoTitle}
                    onChange={(e) => setNewGoTitle(e.target.value)}
                    className="border border-[#dcdcdc] bg-white px-3 py-2"
                  />
                  <input
                    type="text"
                    required
                    placeholder="URL de portada del GO"
                    value={newGoCover}
                    onChange={(e) => setNewGoCover(e.target.value)}
                    className="border border-[#dcdcdc] bg-white px-3 py-2"
                  />
                  <input
                    type="date"
                    required
                    value={newGoDeadline}
                    onChange={(e) => setNewGoDeadline(e.target.value)}
                    className="border border-[#dcdcdc] bg-white px-3 py-2"
                  />
                </div>
                <textarea
                  rows={2}
                  placeholder="Descripción e incluye..."
                  value={newGoDesc}
                  onChange={(e) => setNewGoDesc(e.target.value)}
                  className="w-full border border-[#dcdcdc] bg-white px-3 py-2"
                />

                <div className="space-y-2">
                  <p className="font-bold">Variantes / Cupos por Integrante:</p>
                  {newGoVariants.map((v, idx) => (
                    <div key={v.id} className="flex gap-2">
                      <input
                        type="text"
                        placeholder="Integrante / Versión"
                        value={v.label}
                        onChange={(e) => {
                          const copy = [...newGoVariants];
                          copy[idx].label = e.target.value;
                          setNewGoVariants(copy);
                        }}
                        className="flex-1 border border-[#dcdcdc] bg-white px-3 py-1.5"
                      />
                      <input
                        type="number"
                        step="0.01"
                        placeholder="Precio $"
                        value={v.price}
                        onChange={(e) => {
                          const copy = [...newGoVariants];
                          copy[idx].price = Number(e.target.value);
                          setNewGoVariants(copy);
                        }}
                        className="w-24 border border-[#dcdcdc] bg-white px-3 py-1.5"
                      />
                      <input
                        type="number"
                        placeholder="Cupos"
                        value={v.stock}
                        onChange={(e) => {
                          const copy = [...newGoVariants];
                          copy[idx].stock = Number(e.target.value);
                          setNewGoVariants(copy);
                        }}
                        className="w-20 border border-[#dcdcdc] bg-white px-3 py-1.5"
                      />
                    </div>
                  ))}
                  <button
                    type="button"
                    onClick={() =>
                      setNewGoVariants([
                        ...newGoVariants,
                        { id: `v_${Date.now()}`, label: "", price: 15, stock: 5 },
                      ])
                    }
                    className="text-[11px] font-bold underline flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Agregar otra variante</span>
                  </button>
                </div>

                <button
                  type="submit"
                  className="bg-[#141414] text-white font-bold uppercase tracking-widest px-6 py-3"
                >
                  Publicar GO Ahora
                </button>
              </form>

              <div className="space-y-4">
                <h3 className="text-base font-bold">
                  GOs Activos y Sala Privada de Proofs
                </h3>
                {gos.map((g) => (
                  <div key={g.id} className="border border-[#eaeaea] p-5 space-y-3 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="font-extrabold text-sm">
                          [{g.group}] {g.title}
                        </span>
                      </div>
                      <select
                        value={g.status}
                        onChange={(e) =>
                          handleUpdateGoStatus(
                            g.id,
                            e.target.value as GroupOrder["status"]
                          )
                        }
                        className="border border-[#dcdcdc] px-3 py-1.5 font-bold"
                      >
                        <option value="Abierto">Abierto</option>
                        <option value="Cerrado">Cerrado</option>
                        <option value="Comprado en Corea">Comprado en Corea</option>
                        <option value="En camino">En camino</option>
                        <option value="En bodega">En bodega</option>
                      </select>
                    </div>

                    <div className="flex flex-col sm:flex-row gap-2 pt-2 border-t border-[#eaeaea]">
                      <input
                        type="text"
                        placeholder="Escribir actualización o proof para la sala privada..."
                        value={updateTextMap[g.id] || ""}
                        onChange={(e) =>
                          setUpdateTextMap({ ...updateTextMap, [g.id]: e.target.value })
                        }
                        className="flex-1 border border-[#dcdcdc] px-3 py-2"
                      />
                      <input
                        type="text"
                        placeholder="URL foto proof (opcional)"
                        value={updateImgMap[g.id] || ""}
                        onChange={(e) =>
                          setUpdateImgMap({ ...updateImgMap, [g.id]: e.target.value })
                        }
                        className="sm:w-56 border border-[#dcdcdc] px-3 py-2"
                      />
                      <button
                        type="button"
                        onClick={() => handlePostGoUpdate(g)}
                        className="bg-[#141414] text-white px-4 py-2 font-bold flex items-center gap-1"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>Publicar</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeTab === "tienda" && (
            <div className="space-y-8 text-xs">
              <form
                onSubmit={handleCreateShopItem}
                className="border border-[#eaeaea] bg-[#fafafa] p-6 space-y-4"
              >
                <h2 className="text-base font-extrabold">
                  Agregar Ítem en Stock Ecuador
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <input
                    type="text"
                    required
                    placeholder="Grupo (ej: Stray Kids)"
                    value={itemGroup}
                    onChange={(e) => setItemGroup(e.target.value)}
                    className="border border-[#dcdcdc] bg-white px-3 py-2"
                  />
                  <input
                    type="text"
                    required
                    placeholder="Integrante (ej: Hyunjin)"
                    value={itemMember}
                    onChange={(e) => setItemMember(e.target.value)}
                    className="border border-[#dcdcdc] bg-white px-3 py-2"
                  />
                  <select
                    value={itemCat}
                    onChange={(e) =>
                      setItemCat(e.target.value as ShopItem["category"])
                    }
                    className="border border-[#dcdcdc] bg-white px-3 py-2"
                  >
                    <option value="Photocard">Photocard</option>
                    <option value="Álbum">Álbum</option>
                    <option value="Merch">Merch</option>
                    <option value="Lightstick">Lightstick</option>
                  </select>
                  <input
                    type="text"
                    required
                    placeholder="Título del producto"
                    value={itemTitle}
                    onChange={(e) => setItemTitle(e.target.value)}
                    className="border border-[#dcdcdc] bg-white px-3 py-2 sm:col-span-2"
                  />
                  <input
                    type="number"
                    step="0.01"
                    required
                    placeholder="Precio USD"
                    value={itemPrice}
                    onChange={(e) => setItemPrice(e.target.value)}
                    className="border border-[#dcdcdc] bg-white px-3 py-2"
                  />
                  <input
                    type="number"
                    required
                    placeholder="Stock"
                    value={itemStock}
                    onChange={(e) => setItemStock(e.target.value)}
                    className="border border-[#dcdcdc] bg-white px-3 py-2"
                  />
                  <input
                    type="text"
                    required
                    placeholder="URL de imagen"
                    value={itemImg}
                    onChange={(e) => setItemImg(e.target.value)}
                    className="border border-[#dcdcdc] bg-white px-3 py-2 sm:col-span-2"
                  />
                </div>
                <button
                  type="submit"
                  className="bg-[#141414] text-white font-bold uppercase tracking-widest px-6 py-3"
                >
                  Subir a Tienda
                </button>
              </form>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {shopItems.map((it) => (
                  <div
                    key={it.id}
                    className="border border-[#eaeaea] p-4 flex items-center justify-between"
                  >
                    <div>
                      <p className="font-bold">
                        [{it.group} · {it.member}] {it.title}
                      </p>
                      <p className="text-[#666666]">
                        ${it.price.toFixed(2)} · Stock: {it.stock}
                      </p>
                    </div>
                    <button
                      onClick={async () => {
                        await deleteDoc(doc(firebaseDb, "shop_items", it.id));
                        await loadAllAdminData();
                      }}
                      className="text-red-500 p-2 hover:bg-red-50"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeTab === "propuestas" && (
            <div className="space-y-4 text-xs">
              <h2 className="text-lg font-bold">Propuestas de GOs por Joiners</h2>
              {proposals.map((p) => (
                <div
                  key={p.id}
                  className="border border-[#eaeaea] p-4 flex flex-wrap items-center justify-between gap-3"
                >
                  <div>
                    <p className="font-extrabold">
                      [{p.group}] {p.ideaTitle}
                    </p>
                    <p className="text-[#666666]">
                      Propuesto por {p.authorName} ({p.authorCode}) · Votos:{" "}
                      <strong>
                        {p.voters?.length || 0} / {p.minVotes || 10}
                      </strong>
                    </p>
                  </div>
                  <button
                    onClick={() => handleUnlockProposalCoupon(p.id)}
                    className="bg-[#f9d8e6] text-[#7a2648] font-extrabold px-4 py-2"
                  >
                    {p.rewardCode
                      ? `Cupón: ${p.rewardCode}`
                      : "Aprobar GO y Generar Cupón"}
                  </button>
                </div>
              ))}
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
