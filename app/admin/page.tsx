"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { initializeApp, getApps } from "firebase/app";
import { getAuth, onAuthStateChanged, signOut, User } from "firebase/auth";
import {
  getFirestore,
  collection,
  getDocs,
  doc,
  updateDoc,
  deleteDoc,
} from "firebase/firestore";
import {
  Users,
  Search,
  LogOut,
  Plus,
  CheckCircle2,
  Package,
  Eye,
  Trash2,
  Calendar,
  ChevronRight,
  Home,
  Store,
  Truck,
  Receipt,
  Sliders,
  Wallet,
  Menu,
  X,
} from "lucide-react";

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};

const app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
const firebaseAuth = getAuth(app);
const firebaseDb = getFirestore(app);

type AdminTab = "inicio" | "joiners" | "gos" | "shop" | "envios" | "pagos" | "ajustes";

interface AdminUser {
  id: string;
  uid?: string;
  joinerCode?: string;
  name?: string;
  email?: string;
  whatsapp?: string;
}

interface AdminGO {
  id: string;
  title?: string;
  group?: string;
  type?: string;
  status?: string;
  closeDate?: string;
  image?: string;
  price?: number;
}

interface AdminProduct {
  id: string;
  title?: string;
  group?: string;
  category?: string;
  price?: number;
  stock?: number;
  image?: string;
}

interface AdminClaim {
  id: string;
  uid?: string;
  userId?: string;
  userName?: string;
  joinerCode?: string;
  itemTitle?: string;
  group?: string;
  source?: string;
  totalPrice?: number;
  amountPaid?: number;
  status?: string;
  arrivedAt?: string;
  createdAt?: string;
}

interface AdminPayment {
  id: string;
  uid?: string;
  userId?: string;
  userName?: string;
  joinerCode?: string;
  amount?: number;
  method?: string;
  receiptUrl?: string;
  receiptNumber?: string;
  status?: string;
  createdAt?: string;
}

interface AdminShipment {
  id: string;
  uid?: string;
  userId?: string;
  userName?: string;
  joinerCode?: string;
  city?: string;
  courier?: string;
  status?: string;
  createdAt?: string;
}

const ADMIN_EMAIL = "liahwang1852@gmail.com";
export default function AdminPage() {
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<AdminTab>("inicio");

  const [users, setUsers] = useState<AdminUser[]>([]);
  const [gos, setGos] = useState<AdminGO[]>([]);
  const [products, setProducts] = useState<AdminProduct[]>([]);
  const [claims, setClaims] = useState<AdminClaim[]>([]);
  const [payments, setPayments] = useState<AdminPayment[]>([]);
  const [shipments, setShipments] = useState<AdminShipment[]>([]);

  const [searchQuery, setSearchQuery] = useState("");
  const [groupFilter, setGroupFilter] = useState("Todos");
  const [goStatusTab, setGoStatusTab] = useState("Activo");
  const [bannerMsg, setBannerMsg] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const [povPickerOpen, setPovPickerOpen] = useState(false);

  useEffect(() => {
    const unsub = onAuthStateChanged(firebaseAuth, async (user) => {
      setAuthUser(user);
      if (user && user.email?.toLowerCase() === ADMIN_EMAIL) {
        await loadAllAdminData();
      }
      setLoading(false);
    });
    return () => unsub();
  }, []);

  const loadAllAdminData = async () => {
    try {
      const [uSnap, gSnap, pSnap, cSnap, paySnap, sSnap] = await Promise.all([
        getDocs(collection(firebaseDb, "users")),
        getDocs(collection(firebaseDb, "gos")),
        getDocs(collection(firebaseDb, "products")),
        getDocs(collection(firebaseDb, "claims")),
        getDocs(collection(firebaseDb, "payments")),
        getDocs(collection(firebaseDb, "shipments")),
      ]);

      setUsers(uSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AdminUser, "id">) })));
      setGos(gSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AdminGO, "id">) })));
      setProducts(
        pSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AdminProduct, "id">) }))
      );
      setClaims(cSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AdminClaim, "id">) })));
      setPayments(
        paySnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AdminPayment, "id">) }))
      );
      setShipments(
        sSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AdminShipment, "id">) }))
      );
    } catch (error) {
      console.error("Error cargando datos admin:", error);
    }
  };

  const notify = (msg: string) => {
    setBannerMsg(msg);
    setTimeout(() => setBannerMsg(""), 3500);
  };

  const handlePaymentDecision = async (payment: AdminPayment, approve: boolean) => {
    try {
      await updateDoc(doc(firebaseDb, "payments", payment.id), {
        status: approve ? "Aprobado" : "Rechazado",
      });
      notify(
        approve
          ? `Pago de $${Number(payment.amount || 0).toFixed(2)} aprobado ♡`
          : "Comprobante rechazado."
      );
      await loadAllAdminData();
    } catch {
      notify("Error al actualizar el pago");
    }
  };

  const handleUpdateClaimStatus = async (claimId: string, newStatus: string) => {
    try {
      const payload: Record<string, string> = { status: newStatus };
      if (newStatus === "En bodega") payload.arrivedAt = new Date().toISOString();
      await updateDoc(doc(firebaseDb, "claims", claimId), payload);
      notify(`Estado actualizado a "${newStatus}" ♡`);
      await loadAllAdminData();
    } catch {
      notify("Error al actualizar estado");
    }
  };

  const handleUpdateShipmentStatus = async (shipId: string, newStatus: string) => {
    try {
      await updateDoc(doc(firebaseDb, "shipments", shipId), { status: newStatus });
      notify(`Envío marcado como "${newStatus}" ♡`);
      await loadAllAdminData();
    } catch {
      notify("Error al actualizar envío");
    }
  };

  const handleDeleteDoc = async (colName: string, docId: string) => {
    if (!confirm("¿Seguro que deseas eliminar este registro?")) return;
    try {
      await deleteDoc(doc(firebaseDb, colName, docId));
      notify("Registro eliminado");
      await loadAllAdminData();
    } catch {
      notify("Error al eliminar");
    }
  };
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#fafafa] text-xs font-bold text-[#7a2648]">
        Cargando Admin Panel ♡...
      </div>
    );
  }

  if (!authUser || authUser.email?.toLowerCase() !== ADMIN_EMAIL) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[#fafafa] p-6 text-center space-y-3">
        <p className="text-base font-extrabold text-[#141414]">Acceso restringido</p>
        <p className="text-xs text-[#666666]">Esta sección es exclusiva para HyuneAtelier Admin.</p>
        <Link href="/cuenta" className="bg-[#141414] text-white text-xs font-bold px-5 py-2.5 rounded-xl">
          Ir a mi Joiner Desk
        </Link>
      </div>
    );
  }

  const totalDebt = claims.reduce(
    (acc, c) => acc + Math.max(0, Number(c.totalPrice || 0) - Number(c.amountPaid || 0)),
    0
  );
  const verifiedRevenue = payments
    .filter((p) => p.status === "Aprobado" || p.status === "Verificado")
    .reduce((acc, p) => acc + Number(p.amount || 0), 0);
  const pendingPayments = payments.filter(
    (p) => p.status !== "Aprobado" && p.status !== "Verificado" && p.status !== "Rechazado"
  );
  const pendingShipments = shipments.filter((s) => s.status !== "Enviado");
  const warehouseClaims = claims.filter(
    (c) => c.status === "En bodega" || c.status === "Listo para envío"
  );

  const activeGos = gos.filter((g) => (g.status || "Activo") === "Activo");
  const closingSoonGos = gos.filter((g) => g.status === "Por cerrar");
  const inStockProducts = products.filter((p) => Number(p.stock || 0) > 0);

  const groupsList = ["Todos", "SKZ", "EN-", "TXT", "SVT", "Otros"];
  const filteredGos = gos.filter((g) => {
    const mSearch =
      !searchQuery ||
      (g.title || "").toLowerCase().includes(searchQuery.toLowerCase()) ||
      (g.group || "").toLowerCase().includes(searchQuery.toLowerCase());
    const mGroup =
      groupFilter === "Todos" || (g.group || "").toLowerCase().includes(groupFilter.toLowerCase());
    return mSearch && mGroup;
  });

  const filteredProducts = products.filter(
    (p) =>
      !searchQuery ||
      (p.title || "").toLowerCase().includes(searchQuery.toLowerCase()) ||
      (p.group || "").toLowerCase().includes(searchQuery.toLowerCase())
  );

  const filteredUsers = users.filter(
    (u) =>
      !searchQuery ||
      (u.name || "").toLowerCase().includes(searchQuery.toLowerCase()) ||
      (u.joinerCode || "").toLowerCase().includes(searchQuery.toLowerCase()) ||
      (u.email || "").toLowerCase().includes(searchQuery.toLowerCase())
  );

  const todayLabel = new Date().toLocaleDateString("es-EC", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  });

  const navItems: {
    id: AdminTab;
    label: string;
    fullLabel: string;
    badge?: number;
    icon: React.ElementType;
  }[] = [
    { id: "inicio", label: "Inicio", fullLabel: "Resumen & Métricas", icon: Home },
    { id: "joiners", label: "Joiners", fullLabel: "Directorio Joiners", badge: users.length, icon: Users },
    { id: "gos", label: "GOs", fullLabel: "Group Orders (GOs)", badge: gos.length, icon: Package },
    { id: "shop", label: "Shop", fullLabel: "Tienda Stock", badge: products.length, icon: Store },
    { id: "envios", label: "Envíos", fullLabel: "Bodega & Envíos", badge: pendingShipments.length, icon: Truck },
    { id: "pagos", label: "Pagos", fullLabel: "Comprobantes de Pago", badge: pendingPayments.length, icon: Receipt },
    { id: "ajustes", label: "Ajustes", fullLabel: "Reportes & Ajustes", icon: Sliders },
  ];

  const getDaysInWarehouse = (arrivedAt?: string) => {
    if (!arrivedAt) return 1;
    return Math.max(1, Math.floor((Date.now() - new Date(arrivedAt).getTime()) / 86400000));
  };
  return (
    <div className="min-h-screen bg-[#fafafa] text-[#141414] pb-12">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-5 space-y-5">
        <div className="bg-gradient-to-r from-[#f9d8e6]/45 via-white to-[#d8ecfa]/40 border border-[#eaeaea] rounded-3xl p-5 sm:p-6 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="inline-flex items-center gap-2 mb-1">
                <span className="bg-[#f9d8e6] text-[#7a2648] text-[10px] font-extrabold uppercase tracking-wider px-2.5 py-0.5 rounded-full">
                  Admin Panel ♡
                </span>
                <span className="text-[11px] font-bold text-[#666666] inline-flex items-center gap-1 capitalize">
                  <Calendar className="w-3 h-3 text-[#7a2648]" />
                  {todayLabel}
                </span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#141414]">
                ¡Hola, admin! ♡
              </h1>
              <p className="text-xs text-[#666666] mt-0.5">
                Bienvenida al panel de administración de Hyuneatelier.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setPovPickerOpen(!povPickerOpen);
                    setMenuOpen(false);
                  }}
                  className="bg-white hover:bg-[#141414] hover:text-white border border-[#eaeaea] rounded-full px-3 py-2 text-[11px] font-extrabold inline-flex items-center gap-1.5 transition"
                >
                  <Eye className="w-3.5 h-3.5 text-[#7a2648]" />
                  <span>POV Joiner</span>
                </button>

                {povPickerOpen && (
                  <div className="absolute right-0 top-full mt-2 w-72 bg-white border border-[#eaeaea] rounded-2xl shadow-xl p-3 z-40 max-h-72 overflow-y-auto space-y-1 text-xs">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-[#888888] px-2 pb-1">
                      Ver perfil como joiner:
                    </p>
                    {users.map((u) => (
                      <Link
                        key={u.id}
                        href={`/cuenta?pov=${encodeURIComponent(u.uid || u.id)}`}
                        className="block px-3 py-2 rounded-xl hover:bg-[#fafafa] border-b border-[#f5f5f5]"
                      >
                        <p className="font-bold text-[#141414]">{u.name || "Sin nombre"}</p>
                        <p className="text-[10px] text-[#777777]">
                          {u.joinerCode || "HYU"} · {u.email}
                        </p>
                      </Link>
                    ))}
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => {
                  setMenuOpen(!menuOpen);
                  setPovPickerOpen(false);
                }}
                className="bg-[#141414] text-white rounded-full px-3.5 py-2 text-xs font-extrabold inline-flex items-center gap-1.5"
              >
                {menuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
                <span>Menú</span>
              </button>

              <button
                type="button"
                onClick={() => signOut(firebaseAuth)}
                className="p-2 bg-white border border-[#eaeaea] rounded-full text-[#666666] hover:text-[#141414]"
                aria-label="Cerrar sesión"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          </div>

          {menuOpen && (
            <div className="bg-white border border-[#eaeaea] rounded-2xl p-2.5 shadow-sm grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-1.5">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      setMenuOpen(false);
                    }}
                    className={`flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-extrabold ${
                      active
                        ? "bg-[#f9d8e6]/75 text-[#7a2648]"
                        : "bg-[#fafafa] hover:bg-[#d8ecfa]/40 text-[#141414]"
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      <Icon className="w-4 h-4" />
                      <span>{item.fullLabel}</span>
                    </span>
                    {typeof item.badge === "number" && (
                      <span className="bg-white border border-[#eaeaea] text-[10px] font-extrabold px-2 py-0.5 rounded-full">
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}

          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`flex items-center gap-1.5 px-3.5 py-2 rounded-2xl text-xs font-extrabold flex-shrink-0 border transition ${
                    active
                      ? "bg-[#141414] border-[#141414] text-white"
                      : "bg-white border-[#eaeaea] text-[#555555] hover:border-[#f9d8e6]"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{item.label}</span>
                  {typeof item.badge === "number" && item.badge > 0 && (
                    <span className="bg-[#f9d8e6] text-[#7a2648] text-[10px] px-1.5 py-0.5 rounded-full font-extrabold">
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {bannerMsg && (
          <div className="bg-[#d7f3ea] border border-[#68b89e] text-[#1c5946] text-xs font-extrabold px-4 py-2.5 rounded-2xl text-center">
            {bannerMsg}
          </div>
        )}
        {activeTab === "inicio" && (
          <div className="space-y-5">
            <button
              type="button"
              onClick={() => setActiveTab("joiners")}
              className="w-full text-left bg-gradient-to-r from-[#f9d8e6]/60 via-white to-[#d8ecfa]/45 border border-[#eaeaea] rounded-3xl p-5 flex items-center justify-between gap-4"
            >
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 rounded-2xl bg-white border border-[#f9d8e6] flex items-center justify-center text-[#7a2648]">
                  <Wallet className="w-6 h-6" />
                </div>
                <div>
                  <p className="text-xs font-bold text-[#666666]">Deuda total por cobrar</p>
                  <p className="text-2xl sm:text-3xl font-extrabold text-[#141414] mt-0.5">
                    ${totalDebt.toFixed(2)} USD
                  </p>
                  <p className="text-[11px] font-semibold text-[#7a2648] mt-0.5">
                    Shop & GOs · {users.length} joiners registrados
                  </p>
                </div>
              </div>
              <ChevronRight className="w-5 h-5 text-[#666666]" />
            </button>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <button
                type="button"
                onClick={() => setActiveTab("gos")}
                className="bg-white border border-[#eaeaea] rounded-2xl p-4 text-left"
              >
                <p className="text-xs font-bold text-[#666666]">GOs activos</p>
                <p className="text-2xl font-extrabold mt-1">{activeGos.length}</p>
                <span className="inline-block mt-1.5 bg-[#f9d8e6]/70 text-[#7a2648] text-[10px] font-extrabold px-2.5 py-0.5 rounded-full">
                  {closingSoonGos.length} por cerrar
                </span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab("shop")}
                className="bg-white border border-[#eaeaea] rounded-2xl p-4 text-left"
              >
                <p className="text-xs font-bold text-[#666666]">Productos (Shop)</p>
                <p className="text-2xl font-extrabold mt-1">{products.length}</p>
                <span className="inline-block mt-1.5 bg-[#d7f3ea] text-[#1c5946] text-[10px] font-extrabold px-2.5 py-0.5 rounded-full">
                  {inStockProducts.length} en stock
                </span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab("joiners")}
                className="bg-white border border-[#eaeaea] rounded-2xl p-4 text-left"
              >
                <p className="text-xs font-bold text-[#666666]">Joiners</p>
                <p className="text-2xl font-extrabold mt-1">{users.length}</p>
                <span className="inline-block mt-1.5 bg-[#d8ecfa] text-[#235c85] text-[10px] font-extrabold px-2.5 py-0.5 rounded-full">
                  Activos ♡
                </span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab("envios")}
                className="bg-white border border-[#eaeaea] rounded-2xl p-4 text-left"
              >
                <p className="text-xs font-bold text-[#666666]">Envíos pendientes</p>
                <p className="text-2xl font-extrabold mt-1">{pendingShipments.length}</p>
                <span className="inline-block mt-1.5 bg-[#f9d8e6]/70 text-[#7a2648] text-[10px] font-extrabold px-2.5 py-0.5 rounded-full">
                  {warehouseClaims.length} en bodega
                </span>
              </button>
            </div>

            <div className="bg-white border border-[#eaeaea] rounded-3xl p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-extrabold">Group Orders ♡</h2>
                <button
                  type="button"
                  onClick={() => setActiveTab("gos")}
                  className="text-xs font-extrabold text-[#7a2648]"
                >
                  Ver todos →
                </button>
              </div>
              <div className="flex gap-2">
                {["Activo", "Por cerrar", "En compra"].map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setGoStatusTab(st)}
                    className={`px-3 py-1.5 rounded-full text-xs font-extrabold ${
                      goStatusTab === st
                        ? "bg-[#141414] text-white"
                        : "bg-[#fafafa] border border-[#eaeaea] text-[#666666]"
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
              <div className="space-y-2">
                {gos
                  .filter((g) => (g.status || "Activo") === goStatusTab)
                  .slice(0, 4)
                  .map((go) => (
                    <div
                      key={go.id}
                      onClick={() => setActiveTab("gos")}
                      className="bg-[#fafafa] border border-[#eaeaea] rounded-2xl p-3 flex items-center justify-between cursor-pointer"
                    >
                      <div>
                        <p className="text-xs font-extrabold">{go.title || "Sin título"}</p>
                        <p className="text-[11px] text-[#666666]">
                          {go.group || "K-Pop"} {go.type ? `· ${go.type}` : ""}
                        </p>
                      </div>
                      <span className="bg-[#d7f3ea] text-[#1c5946] text-[10px] font-extrabold px-2.5 py-1 rounded-full">
                        {go.status || "Activo"}
                      </span>
                    </div>
                  ))}
              </div>
            </div>
          </div>
        )}
        {activeTab === "joiners" && (
          <div className="space-y-4">
            <h2 className="text-xl font-extrabold">Joiners ({users.length}) ♡</h2>
            <div className="relative">
              <Search className="w-4 h-4 text-[#888888] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar joiner por nombre, código HYU o correo..."
                className="w-full bg-white border border-[#eaeaea] rounded-2xl pl-10 pr-4 py-3 text-xs"
              />
            </div>
            <div className="space-y-2.5">
              {filteredUsers.map((u) => {
                const uClaims = claims.filter(
                  (c) => c.uid === (u.uid || u.id) || c.userId === (u.uid || u.id)
                );
                const uOwed = uClaims.reduce(
                  (acc, c) =>
                    acc + Math.max(0, Number(c.totalPrice || 0) - Number(c.amountPaid || 0)),
                  0
                );
                return (
                  <div
                    key={u.id}
                    className="bg-white border border-[#eaeaea] rounded-2xl p-4 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="bg-[#f9d8e6] text-[#7a2648] text-[10px] font-extrabold px-2.5 py-0.5 rounded-full">
                          {u.joinerCode || "HYU"}
                        </span>
                        <p className="text-sm font-extrabold truncate">{u.name || "Sin nombre"}</p>
                      </div>
                      <p className="text-[11px] text-[#666666] mt-0.5">
                        {uClaims.length} pedidos · Pendiente: ${uOwed.toFixed(2)} USD
                      </p>
                    </div>
                    <Link
                      href={`/cuenta?pov=${u.uid || u.id}`}
                      className="bg-[#fafafa] hover:bg-[#f9d8e6]/60 border border-[#eaeaea] text-xs font-extrabold px-3.5 py-2 rounded-xl flex items-center gap-1.5 flex-shrink-0"
                    >
                      <Eye className="w-3.5 h-3.5 text-[#7a2648]" />
                      <span>Ver Desk</span>
                    </Link>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {activeTab === "gos" && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-extrabold">Group Orders ({gos.length}) ♡</h2>
              <Link
                href="/gos"
                className="bg-[#f9d8e6] text-[#7a2648] text-xs font-extrabold px-3.5 py-2 rounded-xl inline-flex items-center gap-1"
              >
                <Plus className="w-4 h-4" />
                <span>Ver GOs</span>
              </Link>
            </div>
            <div className="flex gap-2 overflow-x-auto pb-1">
              {groupsList.map((grp) => (
                <button
                  key={grp}
                  type="button"
                  onClick={() => setGroupFilter(grp)}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-extrabold ${
                    groupFilter === grp
                      ? "bg-[#141414] text-white"
                      : "bg-white border border-[#eaeaea] text-[#666666]"
                  }`}
                >
                  {grp}
                </button>
              ))}
            </div>
            <div className="space-y-2.5">
              {filteredGos.map((go) => (
                <div
                  key={go.id}
                  className="bg-white border border-[#eaeaea] rounded-2xl p-3.5 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-xs sm:text-sm font-extrabold truncate">
                      {go.title || "Sin título"}
                    </p>
                    <p className="text-[11px] text-[#666666]">
                      {go.group || "K-Pop"} {go.type ? `· ${go.type}` : ""} · {go.status || "Activo"}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteDoc("gos", go.id)}
                    className="p-2 text-[#888888] hover:text-red-600"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {activeTab === "shop" && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-extrabold">Tienda Shop ({products.length}) ♡</h2>
              <Link
                href="/tienda"
                className="bg-[#f9d8e6] text-[#7a2648] text-xs font-extrabold px-3.5 py-2 rounded-xl inline-flex items-center gap-1"
              >
                <Plus className="w-4 h-4" />
                <span>Ver tienda</span>
              </Link>
            </div>
            <div className="space-y-2.5">
              {filteredProducts.map((prod) => (
                <div
                  key={prod.id}
                  className="bg-white border border-[#eaeaea] rounded-2xl p-3.5 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-xs sm:text-sm font-extrabold truncate">
                      {prod.title || "Producto"}
                    </p>
                    <p className="text-[11px] text-[#666666]">
                      {prod.group || "K-Pop"} · ${Number(prod.price || 0).toFixed(2)} USD · Stock:{" "}
                      {prod.stock ?? 0}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteDoc("products", prod.id)}
                    className="p-2 text-[#888888] hover:text-red-600"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
        {activeTab === "envios" && (
          <div className="space-y-4">
            <h2 className="text-xl font-extrabold">Warehouse y Envíos ♡</h2>
            <div className="space-y-2.5">
              {warehouseClaims.map((item) => (
                <div
                  key={item.id}
                  className="bg-white border border-[#eaeaea] rounded-2xl p-4 flex items-center justify-between gap-3"
                >
                  <div>
                    <p className="text-xs font-extrabold">
                      {item.joinerCode || "HYU"} · {item.itemTitle || "Ítem"}
                    </p>
                    <p className="text-[11px] text-[#666666]">
                      {getDaysInWarehouse(item.arrivedAt)} días en bodega
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleUpdateClaimStatus(item.id, "Enviado")}
                    className="bg-[#d7f3ea] text-[#1c5946] text-xs font-extrabold px-3.5 py-2 rounded-xl"
                  >
                    Despachar
                  </button>
                </div>
              ))}

              {shipments.map((sh) => (
                <div
                  key={sh.id}
                  className="bg-white border border-[#eaeaea] rounded-2xl p-4 flex items-center justify-between gap-3"
                >
                  <div className="text-xs">
                    <p className="font-extrabold">
                      {sh.userName || "Joiner"} ({sh.joinerCode || "HYU"})
                    </p>
                    <p className="text-[#666666]">
                      {sh.city || "Ecuador"} · {sh.status || "Pendiente"}
                    </p>
                  </div>
                  {sh.status !== "Enviado" && (
                    <button
                      type="button"
                      onClick={() => handleUpdateShipmentStatus(sh.id, "Enviado")}
                      className="bg-[#d7f3ea] text-[#1c5946] text-xs font-extrabold px-3.5 py-2 rounded-xl"
                    >
                      Marcar enviado
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {activeTab === "pagos" && (
          <div className="space-y-4">
            <h2 className="text-xl font-extrabold">
              Comprobantes de Pago ({pendingPayments.length} pendientes) ♡
            </h2>
            {payments.length === 0 ? (
              <p className="text-xs text-[#666666]">No hay comprobantes registrados.</p>
            ) : (
              <div className="space-y-2.5">
                {payments.map((pay) => {
                  const isPending =
                    pay.status !== "Aprobado" &&
                    pay.status !== "Verificado" &&
                    pay.status !== "Rechazado";
                  return (
                    <div
                      key={pay.id}
                      className="bg-white border border-[#eaeaea] rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="text-xs space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="font-extrabold text-sm">
                            {pay.userName || "Joiner"} ({pay.joinerCode || "HYU"})
                          </span>
                          <span
                            className={`text-[10px] font-extrabold px-2.5 py-0.5 rounded-full ${
                              isPending
                                ? "bg-[#f9d8e6] text-[#7a2648]"
                                : "bg-[#d7f3ea] text-[#1c5946]"
                            }`}
                          >
                            {pay.status || "Pendiente"}
                          </span>
                        </div>
                        <p className="text-[#666666]">
                          Monto:{" "}
                          <strong className="text-[#141414]">
                            ${Number(pay.amount || 0).toFixed(2)} USD
                          </strong>{" "}
                          · {pay.method || "Transferencia"}
                          {pay.receiptUrl && (
                            <>
                              {" · "}
                              <a
                                href={pay.receiptUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="underline text-[#7a2648] font-bold"
                              >
                                Ver comprobante
                              </a>
                            </>
                          )}
                        </p>
                      </div>
                      {isPending && (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handlePaymentDecision(pay, true)}
                            className="bg-[#d7f3ea] text-[#1c5946] text-xs font-extrabold px-3.5 py-2 rounded-xl inline-flex items-center gap-1"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Aprobar</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handlePaymentDecision(pay, false)}
                            className="bg-[#fafafa] border border-[#eaeaea] text-[#666666] text-xs font-extrabold px-3 py-2 rounded-xl"
                          >
                            Rechazar
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {activeTab === "ajustes" && (
          <div className="space-y-4">
            <h2 className="text-xl font-extrabold">Reportes y Ajustes ♡</h2>
            <div className="bg-gradient-to-r from-[#f9d8e6]/60 via-white to-[#d8ecfa]/50 border border-[#eaeaea] rounded-2xl p-5">
              <p className="text-xs font-bold text-[#666666]">Ingresos (pagos verificados)</p>
              <p className="text-3xl font-extrabold mt-1">${verifiedRevenue.toFixed(2)} USD</p>
            </div>
            <div className="bg-white border border-[#eaeaea] rounded-2xl divide-y divide-[#eaeaea] text-xs">
              <div className="p-4 flex items-center justify-between">
                <span className="font-bold text-[#666666]">GOs creados</span>
                <span className="font-extrabold">{gos.length}</span>
              </div>
              <div className="p-4 flex items-center justify-between">
                <span className="font-bold text-[#666666]">Productos en Shop</span>
                <span className="font-extrabold">{products.length}</span>
              </div>
              <div className="p-4 flex items-center justify-between">
                <span className="font-bold text-[#666666]">Joiners registrados</span>
                <span className="font-extrabold">{users.length}</span>
              </div>
              <div className="p-4 flex items-center justify-between">
                <span className="font-bold text-[#666666]">Envíos registrados</span>
                <span className="font-extrabold">{shipments.length}</span>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
