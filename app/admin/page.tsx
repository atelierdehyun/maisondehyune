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
  addDoc,
} from "firebase/firestore";
import {
  LayoutDashboard,
  Users,
  Layers,
  ShoppingBag,
  Truck,
  Settings,
  Search,
  Bell,
  LogOut,
  Plus,
  CheckCircle2,
  Package,
  CreditCard,
  Eye,
  Trash2,
  Calendar,
  BarChart3,
  ChevronRight,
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

type AdminTab = "inicio" | "joiners" | "gos" | "shop" | "envios" | "ajustes";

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
  const [homeGoFilter, setHomeGoFilter] = useState("Activo");
  const [bannerMsg, setBannerMsg] = useState("");

  const [showNewGoModal, setShowNewGoModal] = useState(false);
  const [goTitle, setGoTitle] = useState("");
  const [goGroup, setGoGroup] = useState("Stray Kids");
  const [goType, setGoType] = useState("Álbum + POB");
  const [goCloseDate, setGoCloseDate] = useState("");
  const [goPrice, setGoPrice] = useState("");
  const [goImage, setGoImage] = useState("");

  const [showNewProdModal, setShowNewProdModal] = useState(false);
  const [prodTitle, setProdTitle] = useState("");
  const [prodGroup, setProdGroup] = useState("Stray Kids");
  const [prodCategory, setProdCategory] = useState("Photocards");
  const [prodPrice, setProdPrice] = useState("");
  const [prodStock, setProdStock] = useState("1");
  const [prodImage, setProdImage] = useState("");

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
    const safeFetch = async (colName: string) => {
      try {
        const snap = await getDocs(collection(firebaseDb, colName));
        return { docs: snap.docs, error: null };
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        console.error(`Error en ${colName}:`, err);
        return { docs: [], error: `${colName} (${msg})` };
      }
    };

    const [uRes, gRes, pRes, cRes, payRes, sRes] = await Promise.all([
      safeFetch("users"),
      safeFetch("gos"),
      safeFetch("products"),
      safeFetch("claims"),
      safeFetch("payments"),
      safeFetch("shipments"),
    ]);

    setUsers(uRes.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AdminUser, "id">) })));
    setGos(gRes.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AdminGO, "id">) })));
    setProducts(pRes.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AdminProduct, "id">) })));
    setClaims(cRes.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AdminClaim, "id">) })));
    setPayments(payRes.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AdminPayment, "id">) })));
    setShipments(sRes.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AdminShipment, "id">) })));

    const errors = [uRes.error, gRes.error, pRes.error, cRes.error, payRes.error, sRes.error].filter(Boolean);
    if (errors.length > 0) {
      setBannerMsg(`Firestore: ${errors.join(" | ")}`);
    }
  };


  const notify = (msg: string) => {
    setBannerMsg(msg);
    setTimeout(() => setBannerMsg(""), 3500);
  };

  const handleCreateGo = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await addDoc(collection(firebaseDb, "gos"), {
        title: goTitle,
        group: goGroup,
        type: goType,
        closeDate: goCloseDate,
        price: Number(goPrice || 0),
        image: goImage,
        status: "Activo",
        createdAt: new Date().toISOString(),
      });
      setShowNewGoModal(false);
      setGoTitle("");
      setGoPrice("");
      setGoImage("");
      notify("GO creado con éxito ♡");
      await loadAllAdminData();
    } catch {
      notify("Error al crear el GO");
    }
  };

  const handleCreateProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await addDoc(collection(firebaseDb, "products"), {
        title: prodTitle,
        group: prodGroup,
        category: prodCategory,
        price: Number(prodPrice || 0),
        stock: Number(prodStock || 1),
        image: prodImage,
        createdAt: new Date().toISOString(),
      });
      setShowNewProdModal(false);
      setProdTitle("");
      setProdPrice("");
      setProdImage("");
      notify("Producto agregado a Shop ♡");
      await loadAllAdminData();
    } catch {
      notify("Error al agregar producto");
    }
  };

  const handleApprovePayment = async (payment: AdminPayment) => {
    try {
      await updateDoc(doc(firebaseDb, "payments", payment.id), { status: "Aprobado" });
      notify(`Pago de $${Number(payment.amount || 0).toFixed(2)} aprobado ♡`);
      await loadAllAdminData();
    } catch {
      notify("Error al aprobar el pago");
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
      <div className="min-h-screen flex items-center justify-center bg-[#faf7f8] text-xs font-bold text-[#7a2648]">
        Cargando Admin Panel ♡...
      </div>
    );
  }

  if (!authUser || authUser.email?.toLowerCase() !== ADMIN_EMAIL) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[#faf7f8] p-6 text-center space-y-3">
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
    .filter((p) => p.status === "Aprobado")
    .reduce((acc, p) => acc + Number(p.amount || 0), 0);
  const pendingPayments = payments.filter((p) => p.status !== "Aprobado");
  const pendingShipments = shipments.filter((s) => s.status !== "Enviado");
  const warehouseClaims = claims.filter(
    (c) => c.status === "En bodega" || c.status === "Listo para envío"
  );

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
  const filteredProducts = products.filter((p) => {
    const mSearch =
      !searchQuery ||
      (p.title || "").toLowerCase().includes(searchQuery.toLowerCase()) ||
      (p.group || "").toLowerCase().includes(searchQuery.toLowerCase());
    return mSearch;
  });
  const filteredUsers = users.filter(
    (u) =>
      !searchQuery ||
      (u.name || "").toLowerCase().includes(searchQuery.toLowerCase()) ||
      (u.joinerCode || "").toLowerCase().includes(searchQuery.toLowerCase()) ||
      (u.email || "").toLowerCase().includes(searchQuery.toLowerCase())
  );

  const navItems: { id: AdminTab; label: string; icon: React.ElementType }[] = [
    { id: "inicio", label: "Inicio", icon: LayoutDashboard },
    { id: "joiners", label: "Joiners", icon: Users },
    { id: "gos", label: "GOs", icon: Layers },
    { id: "shop", label: "Shop", icon: ShoppingBag },
    { id: "envios", label: "Envíos", icon: Truck },
    { id: "ajustes", label: "Ajustes", icon: Settings },
  ];

  const getDaysInWarehouse = (arrivedAt?: string) => {
    if (!arrivedAt) return 1;
    return Math.max(1, Math.floor((Date.now() - new Date(arrivedAt).getTime()) / 86400000));
  };
    return (
    <div className="min-h-screen bg-[#faf7f8] text-[#4a2234] pb-24 lg:pb-10">
      <div className="max-w-5xl mx-auto px-4 pt-5 space-y-5">
        <header className="bg-white border border-[#f0e3e8] rounded-2xl px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="text-sm font-extrabold tracking-tight text-[#4a2234]">
              hyuneatelier ♡
            </span>
            <span className="bg-[#f9d8e6] text-[#7a2648] text-[10px] font-extrabold px-2.5 py-0.5 rounded-full">
              ADMIN PANEL
            </span>
          </div>

          <div className="hidden lg:flex items-center gap-1.5">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-extrabold transition ${
                    active
                      ? "bg-[#f9d8e6]/80 text-[#7a2648]"
                      : "text-[#8c5a6e] hover:bg-[#faf7f8]"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2">
            <Link
              href="/cuenta"
              className="text-[11px] font-extrabold text-[#7a2648] bg-[#faf7f8] border border-[#f0e3e8] px-3 py-1.5 rounded-xl"
            >
              Ver Desk
            </Link>
            <button
              type="button"
              onClick={() => signOut(firebaseAuth)}
              className="p-2 text-[#8c5a6e] hover:text-[#4a2234]"
              aria-label="Cerrar sesión"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </header>

        {bannerMsg && (
          <div className="bg-[#f9d8e6] border border-[#e89bb9] text-[#7a2648] text-xs font-extrabold px-4 py-2.5 rounded-2xl text-center">
            {bannerMsg}
          </div>
        )}

        {activeTab === "inicio" && (
          <div className="space-y-4">
            <div>
              <h1 className="text-2xl font-extrabold text-[#4a2234]">Hola, Admin ♡</h1>
              <p className="text-xs text-[#8c5a6e]">
                Resumen general de pagos, pedidos y bodega en tiempo real.
              </p>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="bg-white border border-[#f0e3e8] rounded-2xl p-4">
                <p className="text-[11px] font-bold text-[#8c5a6e]">Pagos por revisar</p>
                <p className="text-2xl font-extrabold text-[#7a2648] mt-1">
                  {pendingPayments.length}
                </p>
              </div>
              <div className="bg-white border border-[#f0e3e8] rounded-2xl p-4">
                <p className="text-[11px] font-bold text-[#8c5a6e]">Saldo por cobrar</p>
                <p className="text-2xl font-extrabold text-[#4a2234] mt-1">
                  ${totalDebt.toFixed(2)}
                </p>
              </div>
              <div className="bg-white border border-[#f0e3e8] rounded-2xl p-4">
                <p className="text-[11px] font-bold text-[#8c5a6e]">En bodega</p>
                <p className="text-2xl font-extrabold text-[#4a2234] mt-1">
                  {warehouseClaims.length}
                </p>
              </div>
              <div className="bg-white border border-[#f0e3e8] rounded-2xl p-4">
                <p className="text-[11px] font-bold text-[#8c5a6e]">Envíos pendientes</p>
                <p className="text-2xl font-extrabold text-[#4a2234] mt-1">
                  {pendingShipments.length}
                </p>
              </div>
            </div>

            <div className="bg-white border border-[#f0e3e8] rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-extrabold text-[#4a2234]">
                  Comprobantes pendientes ({pendingPayments.length})
                </h2>
                <CreditCard className="w-4 h-4 text-[#9b6b7e]" />
              </div>

              {pendingPayments.length === 0 ? (
                <p className="text-xs text-[#8c5a6e]">No hay comprobantes pendientes por aprobar ♡</p>
              ) : (
                <div className="space-y-2.5">
                  {pendingPayments.map((pay) => (
                    <div
                      key={pay.id}
                      className="bg-[#faf7f8] border border-[#f0e3e8] rounded-xl p-3 flex items-center justify-between gap-3"
                    >
                      <div className="text-xs min-w-0">
                        <p className="font-extrabold text-[#4a2234] truncate">
                          {pay.userName || "Joiner"} ({pay.joinerCode || "HYU"}) · $
                          {Number(pay.amount || 0).toFixed(2)}
                        </p>
                        <p className="text-[#8c5a6e] truncate">
                          {pay.method || "Transferencia"}
                          {pay.receiptUrl && (
                            <span>
                              {" · "}
                              <a
                                href={pay.receiptUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="underline text-[#7a2648] font-bold"
                              >
                                Ver recibo
                              </a>
                            </span>
                          )}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleApprovePayment(pay)}
                        className="bg-[#d7f3ea] hover:bg-[#bce8da] text-[#1c5946] text-xs font-extrabold px-3 py-1.5 rounded-xl flex items-center gap-1 flex-shrink-0"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Aprobar</span>
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
        {activeTab === "joiners" && (
          <div className="space-y-4">
            <div>
              <h1 className="text-2xl font-extrabold text-[#4a2234]">Joiners ♡</h1>
              <p className="text-xs text-[#8c5a6e]">
                Directorio de joiners, saldos pendientes y vista directa de su Desk.
              </p>
            </div>

            <div className="relative">
              <Search className="w-4 h-4 text-[#9b6b7e] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar joiner por nombre, código HYU o correo..."
                className="w-full bg-white border border-[#f0e3e8] rounded-2xl pl-10 pr-4 py-3 text-xs"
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
                    className="bg-white border border-[#f0e3e8] rounded-2xl p-4 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="bg-[#f9d8e6]/70 text-[#7a2648] text-[10px] font-extrabold px-2.5 py-0.5 rounded-full">
                          {u.joinerCode || "HYU"}
                        </span>
                        <p className="text-sm font-extrabold text-[#4a2234] truncate">
                          {u.name || "Sin nombre"}
                        </p>
                      </div>
                      <p className="text-[11px] text-[#8c5a6e] truncate mt-0.5">
                        {uClaims.length} pedidos · Pendiente: ${uOwed.toFixed(2)}
                      </p>
                    </div>
                    <Link
                      href={`/cuenta?pov=${u.uid || u.id}`}
                      className="flex-shrink-0 bg-[#faf7f8] hover:bg-[#f9d8e6]/50 border border-[#f0e3e8] text-[#6e3b50] text-xs font-extrabold px-3.5 py-2 rounded-xl flex items-center gap-1.5"
                    >
                      <Eye className="w-3.5 h-3.5" />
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
            <div className="flex items-center justify-between gap-2">
              <div>
                <h1 className="text-2xl font-extrabold text-[#4a2234]">Group Orders (GOs) ♡</h1>
                <p className="text-xs text-[#8c5a6e]">Administra y da seguimiento a los GOs.</p>
              </div>
              <Link
                href="/gos"
                className="bg-[#f9d8e6] hover:bg-[#e89bb9] hover:text-white text-[#7a2648] text-xs font-extrabold px-3.5 py-2.5 rounded-xl flex items-center gap-1"
              >
                <Plus className="w-4 h-4" />
                <span>Ver GOs</span>
              </Link>
            </div>

            <div className="relative">
              <Search className="w-4 h-4 text-[#9b6b7e] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar GO, grupo o producto..."
                className="w-full bg-white border border-[#f0e3e8] rounded-2xl pl-10 pr-4 py-3 text-xs"
              />
            </div>

            <div className="flex gap-2 overflow-x-auto pb-1">
              {groupsList.map((grp) => (
                <button
                  key={grp}
                  type="button"
                  onClick={() => setGroupFilter(grp)}
                  className={`px-3.5 py-2 rounded-2xl text-xs font-extrabold flex-shrink-0 border ${
                    groupFilter === grp
                      ? "bg-[#f9d8e6]/80 border-[#e89bb9] text-[#7a2648]"
                      : "bg-white border-[#f0e3e8] text-[#7c5867]"
                  }`}
                >
                  {grp === "Todos" ? "Todos ♡" : grp}
                </button>
              ))}
            </div>

            <div className="space-y-2.5">
              {filteredGos.map((go) => (
                <div
                  key={go.id}
                  className="bg-white border border-[#f0e3e8] rounded-2xl p-3.5 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-xs sm:text-sm font-extrabold text-[#4a2234] truncate">
                      {go.title || "Sin título"}
                    </p>
                    <p className="text-[11px] text-[#8c5a6e]">
                      {go.group || "K-Pop"} {go.type ? `· ${go.type}` : ""} · {go.status || "Activo"}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteDoc("gos", go.id)}
                    className="p-2 text-[#b8869b] hover:text-red-600"
                    aria-label="Eliminar GO"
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
            <div className="flex items-center justify-between gap-2">
              <div>
                <h1 className="text-2xl font-extrabold text-[#4a2234]">Tienda (Shop) ♡</h1>
                <p className="text-xs text-[#8c5a6e]">Productos en stock, reservas y ventas.</p>
              </div>
              <Link
                href="/tienda"
                className="bg-[#f9d8e6] hover:bg-[#e89bb9] hover:text-white text-[#7a2648] text-xs font-extrabold px-3.5 py-2.5 rounded-xl flex items-center gap-1"
              >
                <Plus className="w-4 h-4" />
                <span>Ver tienda</span>
              </Link>
            </div>

            <div className="space-y-2.5">
              {filteredProducts.map((prod) => (
                <div
                  key={prod.id}
                  className="bg-white border border-[#f0e3e8] rounded-2xl p-3.5 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-xs sm:text-sm font-extrabold text-[#4a2234] truncate">
                      {prod.title || "Producto"}
                    </p>
                    <p className="text-[11px] text-[#8c5a6e]">
                      {prod.group || "K-Pop"} · ${Number(prod.price || 0).toFixed(2)} USD · Stock:{" "}
                      {prod.stock ?? 0}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteDoc("products", prod.id)}
                    className="p-2 text-[#b8869b] hover:text-red-600"
                    aria-label="Eliminar producto"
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
            <div>
              <h1 className="text-2xl font-extrabold text-[#4a2234]">Warehouse y Envíos ♡</h1>
              <p className="text-xs text-[#8c5a6e]">
                Paquetes en bodega y solicitudes de despacho.
              </p>
            </div>

            <div className="space-y-2.5">
              {warehouseClaims.map((item) => (
                <div
                  key={item.id}
                  className="bg-white border border-[#f0e3e8] rounded-2xl p-4 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-extrabold text-[#4a2234] truncate">
                      {item.joinerCode || "HYU"} · {item.itemTitle || "Ítem"}
                    </p>
                    <p className="text-[11px] text-[#8c5a6e]">
                      {getDaysInWarehouse(item.arrivedAt)} días en bodega
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleUpdateClaimStatus(item.id, "Enviado")}
                    className="bg-[#d7f3ea] text-[#1c5946] text-[11px] font-extrabold px-3 py-2 rounded-xl"
                  >
                    Despachar
                  </button>
                </div>
              ))}

              {shipments.map((sh) => (
                <div
                  key={sh.id}
                  className="bg-white border border-[#f0e3e8] rounded-2xl p-4 flex items-center justify-between gap-3"
                >
                  <div className="text-xs">
                    <p className="font-extrabold text-[#4a2234]">
                      {sh.userName || "Joiner"} ({sh.joinerCode || "HYU"})
                    </p>
                    <p className="text-[#8c5a6e]">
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
        {activeTab === "ajustes" && (
          <div className="space-y-4">
            <div>
              <h1 className="text-2xl font-extrabold text-[#4a2234]">Reportes y Ajustes ♡</h1>
              <p className="text-xs text-[#8c5a6e]">Resumen general de ingresos y gestión.</p>
            </div>

            <div className="bg-gradient-to-r from-[#f9d8e6]/60 via-white to-[#d8ecfa]/50 border border-[#f0e3e8] rounded-2xl p-5">
              <p className="text-xs font-bold text-[#8c5a6e]">Ingresos (pagos verificados)</p>
              <p className="text-3xl font-extrabold text-[#4a2234] mt-1">
                ${verifiedRevenue.toFixed(2)} USD
              </p>
            </div>

            <div className="bg-white border border-[#f0e3e8] rounded-2xl divide-y divide-[#f0e3e8] text-xs">
              <div className="p-4 flex items-center justify-between">
                <span className="font-bold text-[#6e3b50]">GOs creados</span>
                <span className="font-extrabold text-[#4a2234]">{gos.length}</span>
              </div>
              <div className="p-4 flex items-center justify-between">
                <span className="font-bold text-[#6e3b50]">Productos en Shop</span>
                <span className="font-extrabold text-[#4a2234]">{products.length}</span>
              </div>
              <div className="p-4 flex items-center justify-between">
                <span className="font-bold text-[#6e3b50]">Joiners registrados</span>
                <span className="font-extrabold text-[#4a2234]">{users.length}</span>
              </div>
              <div className="p-4 flex items-center justify-between">
                <span className="font-bold text-[#6e3b50]">Envíos registrados</span>
                <span className="font-extrabold text-[#4a2234]">{shipments.length}</span>
              </div>
            </div>
          </div>
        )}
      </div>

      <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur border-t border-[#f0e3e8] px-1.5 py-1.5">
        <div className="grid grid-cols-6 gap-0.5">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`flex flex-col items-center justify-center py-1.5 rounded-xl text-[10px] font-bold ${
                  active ? "bg-[#f9d8e6]/70 text-[#7a2648]" : "text-[#8c5a6e]"
                }`}
              >
                <Icon className="w-4 h-4 mb-0.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
