"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { onAuthStateChanged, signOut, User } from "firebase/auth";
import {
  collection,
  getDocs,
  doc,
  updateDoc,
  deleteDoc,
  addDoc,
} from "firebase/firestore";
import { firebaseAuth, firebaseDb } from "@/lib/firebase";
import {
  LayoutDashboard,
  Users,
  Layers,
  ShoppingBag,
  Truck,
  MoreHorizontal,
  Search,
  Bell,
  LogOut,
  Plus,
  CheckCircle2,
  Clock,
  Package,
  CreditCard,
  Eye,
  Trash2,
  Sparkles,
  Calendar,
} from "lucide-react";

type AdminTab = "inicio" | "joiners" | "gos" | "shop" | "envios" | "mas";

interface AdminUser {
  id: string;
  uid?: string;
  joinerCode?: string;
  name?: string;
  email?: string;
  whatsapp?: string;
  role?: string;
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
  status?: string;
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
  tracking?: string;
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
  const [bannerMsg, setBannerMsg] = useState("");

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
      if (newStatus === "En bodega") {
        payload.arrivedAt = new Date().toISOString();
      }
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
        <Link
          href="/cuenta"
          className="bg-[#141414] text-white text-xs font-bold px-5 py-2.5 rounded-xl"
        >
          Ir a mi Joiner Desk
        </Link>
      </div>
    );
  }

  const verifiedRevenue = payments
    .filter((p) => p.status === "Aprobado")
    .reduce((acc, p) => acc + Number(p.amount || 0), 0);

  const pendingPayments = payments.filter((p) => p.status !== "Aprobado");
  const warehouseClaims = claims.filter(
    (c) => c.status === "En bodega" || c.status === "Listo para envío"
  );

  const groupsList = ["Todos", "SKZ", "EN-", "TXT", "SVT", "Otros"];

  const filteredGos = gos.filter((g) => {
    const matchesSearch =
      !searchQuery ||
      (g.title || "").toLowerCase().includes(searchQuery.toLowerCase()) ||
      (g.group || "").toLowerCase().includes(searchQuery.toLowerCase());
    const matchesGroup =
      groupFilter === "Todos" ||
      (g.group || "").toLowerCase().includes(groupFilter.toLowerCase());
    return matchesSearch && matchesGroup;
  });

  const filteredProducts = products.filter((p) => {
    const matchesSearch =
      !searchQuery ||
      (p.title || "").toLowerCase().includes(searchQuery.toLowerCase()) ||
      (p.group || "").toLowerCase().includes(searchQuery.toLowerCase());
    const matchesGroup =
      groupFilter === "Todos" ||
      (p.group || "").toLowerCase().includes(groupFilter.toLowerCase());
    return matchesSearch && matchesGroup;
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
    { id: "mas", label: "Más", icon: MoreHorizontal },
  ];

  const getDaysInWarehouse = (arrivedAt?: string) => {
    if (!arrivedAt) return 1;
    const diff = Date.now() - new Date(arrivedAt).getTime();
    return Math.max(1, Math.floor(diff / (1000 * 60 * 60 * 24)));
  };
    return (
    <div className="bg-[#faf7f8] min-h-screen text-[#3a1f2b] pb-24 lg:pb-10">
      <header className="sticky top-0 z-30 bg-[#faf7f8]/95 backdrop-blur border-b border-[#f0e3e8] px-4 sm:px-8 py-3">
        <div className="max-w-6xl mx-auto flex items-center justify-between">
          <Link href="/" className="text-[11px] font-bold text-[#8c5a6e] hover:text-[#3a1f2b]">
            ← Tienda
          </Link>

          <div className="text-center">
            <p className="font-serif text-lg sm:text-xl font-bold tracking-tight text-[#4a2234] leading-none">
              hyuneatelier ♡
            </p>
            <p className="text-[9px] font-extrabold tracking-[0.22em] text-[#9b6b7e] uppercase mt-0.5">
              ADMIN PANEL
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveTab("inicio")}
              className="relative p-2 rounded-full bg-white border border-[#f0e3e8] text-[#6e3b50]"
              aria-label="Notificaciones"
            >
              <Bell className="w-4 h-4" />
              {pendingPayments.length > 0 && (
                <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-[#e879a6]" />
              )}
            </button>
            <button
              type="button"
              onClick={() => signOut(firebaseAuth)}
              className="p-2 rounded-full bg-white border border-[#f0e3e8] text-[#6e3b50]"
              aria-label="Cerrar sesión"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      <div className="max-w-6xl mx-auto px-4 sm:px-8 pt-5 space-y-5">
        {bannerMsg && (
          <div className="bg-[#f9d8e6] border border-[#e89bb9] rounded-2xl px-4 py-3 text-xs font-bold text-[#7a2648] flex items-center justify-between">
            <span>{bannerMsg}</span>
            <button onClick={() => setBannerMsg("")} className="underline ml-2">
              Cerrar
            </button>
          </div>
        )}

        <div className="hidden lg:flex items-center gap-2 bg-white border border-[#f0e3e8] rounded-2xl p-2">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className={`flex-1 flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs font-extrabold transition-colors ${
                  active
                    ? "bg-[#f9d8e6]/70 text-[#7a2648]"
                    : "text-[#7c5867] hover:bg-[#faf7f8]"
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
        {activeTab === "inicio" && (
          <div className="space-y-5">
            <div>
              <h1 className="text-2xl font-extrabold text-[#4a2234]">Inicio ♡</h1>
              <p className="text-xs text-[#8c5a6e]">
                Resumen general y pagos pendientes de verificación.
              </p>
            </div>

            <div className="bg-gradient-to-r from-[#f9d8e6]/60 via-white to-[#d8ecfa]/50 border border-[#f0e3e8] rounded-2xl p-5 flex items-center justify-between">
              <div>
                <p className="text-[11px] font-bold text-[#8c5a6e]">
                  Ingresos (pagos verificados)
                </p>
                <p className="text-2xl sm:text-3xl font-extrabold text-[#4a2234] mt-0.5">
                  ${verifiedRevenue.toFixed(2)} USD
                </p>
              </div>
              <div className="w-11 h-11 rounded-2xl bg-white/90 border border-[#f0e3e8] flex items-center justify-center text-[#c95b88]">
                <CreditCard className="w-5 h-5" />
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="bg-white border border-[#f0e3e8] rounded-2xl p-4">
                <p className="text-[11px] text-[#8c5a6e] font-semibold">GOs activos</p>
                <p className="text-xl font-extrabold text-[#4a2234] mt-1">{gos.length}</p>
              </div>
              <div className="bg-white border border-[#f0e3e8] rounded-2xl p-4">
                <p className="text-[11px] text-[#8c5a6e] font-semibold">Productos Shop</p>
                <p className="text-xl font-extrabold text-[#4a2234] mt-1">{products.length}</p>
              </div>
              <div className="bg-white border border-[#f0e3e8] rounded-2xl p-4">
                <p className="text-[11px] text-[#8c5a6e] font-semibold">Joiners</p>
                <p className="text-xl font-extrabold text-[#4a2234] mt-1">{users.length}</p>
              </div>
              <div className="bg-white border border-[#f0e3e8] rounded-2xl p-4">
                <p className="text-[11px] text-[#8c5a6e] font-semibold">En bodega</p>
                <p className="text-xl font-extrabold text-[#4a2234] mt-1">
                  {warehouseClaims.length}
                </p>
              </div>
            </div>

            <div className="bg-white border border-[#f0e3e8] rounded-2xl p-5 space-y-3">
              <h2 className="text-sm font-extrabold text-[#4a2234]">
                Comprobantes pendientes ({pendingPayments.length})
              </h2>

              {pendingPayments.length === 0 ? (
                <p className="text-xs text-[#8c5a6e] py-4 text-center">
                  No hay comprobantes pendientes por aprobar ♡
                </p>
              ) : (
                <div className="space-y-2.5">
                  {pendingPayments.map((pay) => (
                    <div
                      key={pay.id}
                      className="border border-[#f0e3e8] rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#faf7f8]/60"
                    >
                      <div className="space-y-0.5 text-xs">
                        <p className="font-extrabold text-[#4a2234]">
                          {pay.userName || "Joiner"}{" "}
                          <span className="text-[#9b6b7e]">({pay.joinerCode || "HYU"})</span>
                        </p>
                        <p className="text-[#7c5867]">
                          Monto: <strong>${Number(pay.amount || 0).toFixed(2)}</strong> ·{" "}
                          {pay.method || "Transferencia"}
                        </p>
                        {pay.receiptUrl && (
                          <a
                            href={pay.receiptUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-block text-[11px] font-bold text-[#c95b88] underline"
                          >
                            Ver comprobante adjunto ↗
                          </a>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => handleApprovePayment(pay)}
                        className="bg-[#d7f3ea] hover:bg-[#bfe9dc] text-[#1c5946] font-extrabold text-xs px-4 py-2 rounded-xl flex items-center justify-center gap-1.5"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        <span>Aprobar pago</span>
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
                Directorio de joiners y vista directa de su Joiner Desk.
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
                const userClaims = claims.filter(
                  (c) => c.uid === (u.uid || u.id) || c.userId === (u.uid || u.id)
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
                        {u.email} · {userClaims.length} pedidos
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
                <span>Ver web</span>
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
                  className={`px-3.5 py-2 rounded-2xl text-xs font-extrabold flex-shrink-0 border transition-colors ${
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
              {filteredGos.map((go) => {
                const goClaimsCount = claims.filter(
                  (c) => (c.itemTitle || "").toLowerCase() === (go.title || "").toLowerCase()
                ).length;
                return (
                  <div
                    key={go.id}
                    className="bg-white border border-[#f0e3e8] rounded-2xl p-3.5 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      {go.image ? (
                        <img
                          src={go.image}
                          alt={go.title || "GO"}
                          className="w-14 h-14 rounded-xl object-cover flex-shrink-0 border border-[#f0e3e8]"
                        />
                      ) : (
                        <div className="w-14 h-14 rounded-xl bg-[#f9d8e6]/50 flex items-center justify-center text-xs font-extrabold text-[#7a2648] flex-shrink-0">
                          {go.group || "GO"}
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="text-xs sm:text-sm font-extrabold text-[#4a2234] truncate">
                          {go.title || "Sin título"}
                        </p>
                        <p className="text-[11px] text-[#8c5a6e] truncate">
                          {go.group || "K-Pop"} {go.type ? `· ${go.type}` : ""}
                        </p>
                        <div className="flex flex-wrap items-center gap-2 mt-1">
                          <span className="bg-[#d7f3ea] text-[#1c5946] text-[10px] font-extrabold px-2 py-0.5 rounded-full">
                            {go.status || "Activo"}
                          </span>
                          {go.closeDate && (
                            <span className="text-[10px] text-[#8c5a6e] flex items-center gap-1">
                              <Calendar className="w-3 h-3" />
                              Cierre: {go.closeDate}
                            </span>
                          )}
                          <span className="text-[10px] font-bold text-[#6e3b50]">
                            · {goClaimsCount} claims
                          </span>
                        </div>
                      </div>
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
                );
              })}
            </div>
          </div>
        )}

        {activeTab === "shop" && (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h1 className="text-2xl font-extrabold text-[#4a2234]">Tienda (Shop) ♡</h1>
                <p className="text-xs text-[#8c5a6e]">
                  Gestiona los productos en stock, reservas y ventas.
                </p>
              </div>
              <Link
                href="/tienda"
                className="bg-[#f9d8e6] hover:bg-[#e89bb9] hover:text-white text-[#7a2648] text-xs font-extrabold px-3.5 py-2.5 rounded-xl flex items-center gap-1"
              >
                <Plus className="w-4 h-4" />
                <span>Ver tienda</span>
              </Link>
            </div>

            <div className="relative">
              <Search className="w-4 h-4 text-[#9b6b7e] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar producto, grupo o miembro..."
                className="w-full bg-white border border-[#f0e3e8] rounded-2xl pl-10 pr-4 py-3 text-xs"
              />
            </div>

            <div className="space-y-2.5">
              {filteredProducts.map((prod) => (
                <div
                  key={prod.id}
                  className="bg-white border border-[#f0e3e8] rounded-2xl p-3.5 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {prod.image ? (
                      <img
                        src={prod.image}
                        alt={prod.title || "Producto"}
                        className="w-14 h-14 rounded-xl object-cover flex-shrink-0 border border-[#f0e3e8]"
                      />
                    ) : (
                      <div className="w-14 h-14 rounded-xl bg-[#d8ecfa]/50 flex items-center justify-center text-xs font-extrabold text-[#1e4e79] flex-shrink-0">
                        SHOP
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="text-xs sm:text-sm font-extrabold text-[#4a2234] truncate">
                        {prod.title || "Producto"}
                      </p>
                      <p className="text-[11px] text-[#8c5a6e]">
                        {prod.group || "K-Pop"} {prod.category ? `· ${prod.category}` : ""}
                      </p>
                      <p className="text-xs font-extrabold text-[#4a2234] mt-0.5">
                        ${Number(prod.price || 0).toFixed(2)} USD
                      </p>
                      <span
                        className={`inline-block mt-1 text-[10px] font-extrabold px-2 py-0.5 rounded-full ${
                          Number(prod.stock || 0) > 0
                            ? "bg-[#d7f3ea] text-[#1c5946]"
                            : "bg-[#f9d8e6] text-[#7a2648]"
                        }`}
                      >
                        {Number(prod.stock || 0) > 0
                          ? `En stock (${prod.stock})`
                          : "Agotado"}
                      </span>
                    </div>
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
          <div className="space-y-5">
            <div>
              <h1 className="text-2xl font-extrabold text-[#4a2234]">Warehouse y Envíos ♡</h1>
              <p className="text-xs text-[#8c5a6e]">
                Control de paquetes en bodega (30 días) y solicitudes de despacho.
              </p>
            </div>

            <div className="space-y-2.5">
              <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#8c5a6e]">
                En bodega Ecuador ({warehouseClaims.length})
              </h2>
              {warehouseClaims.map((item) => {
                const days = getDaysInWarehouse(item.arrivedAt);
                return (
                  <div
                    key={item.id}
                    className="bg-white border border-[#f0e3e8] rounded-2xl p-4 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-11 h-11 rounded-xl bg-[#f5ebe0] flex items-center justify-center text-[#7c5867] flex-shrink-0">
                        <Package className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-extrabold text-[#4a2234] truncate">
                          {item.joinerCode || "HYU"} · {item.itemTitle || "Ítem"}
                        </p>
                        <p className="text-[11px] text-[#8c5a6e] truncate">
                          {item.userName || "Joiner"}
                        </p>
                        <span
                          className={`inline-block mt-1 text-[10px] font-extrabold px-2 py-0.5 rounded-full ${
                            days > 25
                              ? "bg-[#f9d8e6] text-[#7a2648]"
                              : "bg-[#d7f3ea] text-[#1c5946]"
                          }`}
                        >
                          {days} días en bodega
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleUpdateClaimStatus(item.id, "Enviado")}
                      className="bg-[#faf7f8] border border-[#f0e3e8] text-[11px] font-extrabold px-3 py-2 rounded-xl text-[#4a2234]"
                    >
                      Despachar
                    </button>
                  </div>
                );
              })}
            </div>

            <div className="space-y-2.5">
              <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#8c5a6e]">
                Solicitudes de envío ({shipments.length})
              </h2>
              {shipments.map((sh) => (
                <div
                  key={sh.id}
                  className="bg-white border border-[#f0e3e8] rounded-2xl p-4 flex items-center justify-between gap-3"
                >
                  <div className="text-xs space-y-0.5">
                    <p className="font-extrabold text-[#4a2234]">
                      {sh.userName || "Joiner"} ({sh.joinerCode || "HYU"})
                    </p>
                    <p className="text-[#8c5a6e]">
                      {sh.city || "Ecuador"} · {sh.courier || "Servientrega"}
                    </p>
                    <p className="text-[11px] font-bold text-[#c95b88]">
                      Estado: {sh.status || "Pendiente"}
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

        {activeTab === "mas" && (
          <div className="space-y-4">
            <div>
              <h1 className="text-2xl font-extrabold text-[#4a2234]">Reportes ♡</h1>
              <p className="text-xs text-[#8c5a6e]">Estadísticas y resumen de tu gestión.</p>
            </div>

            <div className="bg-gradient-to-r from-[#f9d8e6]/60 via-white to-[#d8ecfa]/50 border border-[#f0e3e8] rounded-2xl p-5">
              <p className="text-xs font-bold text-[#8c5a6e]">Ingresos (pagos verificados)</p>
              <p className="text-3xl font-extrabold text-[#4a2234] mt-1">
                ${verifiedRevenue.toFixed(2)} USD
              </p>
            </div>

            <div className="bg-white border border-[#f0e3e8] rounded-2xl divide-y divide-[#f0e3e8] text-xs">
              <div className="p-4 flex items-center justify-between">
                <span className="font-bold text-[#6e3b50] flex items-center gap-2">
                  <Layers className="w-4 h-4 text-[#c95b88]" /> GOs creados
                </span>
                <span className="text-base font-extrabold text-[#4a2234]">{gos.length}</span>
              </div>
              <div className="p-4 flex items-center justify-between">
                <span className="font-bold text-[#6e3b50] flex items-center gap-2">
                  <ShoppingBag className="w-4 h-4 text-[#c95b88]" /> Productos en Shop
                </span>
                <span className="text-base font-extrabold text-[#4a2234]">{products.length}</span>
              </div>
              <div className="p-4 flex items-center justify-between">
                <span className="font-bold text-[#6e3b50] flex items-center gap-2">
                  <Users className="w-4 h-4 text-[#c95b88]" /> Joiners registrados
                </span>
                <span className="text-base font-extrabold text-[#4a2234]">{users.length}</span>
              </div>
              <div className="p-4 flex items-center justify-between">
                <span className="font-bold text-[#6e3b50] flex items-center gap-2">
                  <Truck className="w-4 h-4 text-[#c95b88]" /> Envíos registrados
                </span>
                <span className="text-base font-extrabold text-[#4a2234]">{shipments.length}</span>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* BARRA INFERIOR ESTILO APP (6 ICONOS) */}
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
                className={`flex flex-col items-center justify-center py-1.5 rounded-xl text-[10px] font-bold transition-colors ${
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
