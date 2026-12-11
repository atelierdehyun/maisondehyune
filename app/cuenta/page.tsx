"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  onAuthStateChanged,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  updateProfile,
  GoogleAuthProvider,
  signOut,
  User,
} from "firebase/auth";
import {
  doc,
  setDoc,
  updateDoc,
  collection,
  query,
  where,
  getDocs,
} from "firebase/firestore";
import { firebaseAuth, firebaseDb } from "@/lib/firebaseClient";
import type {
  JoinerProfile,
  ClaimRecord,
  ShipmentRequest,
} from "@/lib/types";
import JoinerClaimsGrouped from "@/components/JoinerClaimsGrouped";
import JoinerWarehouseShipments from "@/components/JoinerWarehouseShipments";
import JoinerPaymentModal from "@/components/JoinerPaymentModal";
import JoinerGoProposals from "@/components/JoinerGoProposals";
import {
  Home,
  ShoppingBag,
  Package,
  Sparkles,
  User as UserIcon,
  LogOut,
  Copy,
  Check,
  Receipt,
  Repeat,
  Eye,
  Mail,
  Lock,
  Phone,
  MessageCircle,
  CreditCard,
  Bell,
  ArrowRight,
  Layers,
  X,
  Wallet,
} from "lucide-react";

type JoinerTab = "inicio" | "compras" | "bodega" | "propuestas" | "datos";

const ADMIN_WHATSAPP = "593999530327";

export default function JoinerDeskPage() {
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<JoinerProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [povUid, setPovUid] = useState<string | null>(null);

  const [authMode, setAuthMode] = useState<"login" | "register">("login");
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [regName, setRegName] = useState("");
  const [regWhatsapp, setRegWhatsapp] = useState("");
  const [authError, setAuthError] = useState("");
  const [authLoading, setAuthLoading] = useState(false);

  const [activeTab, setActiveTab] = useState<JoinerTab>("inicio");
  const [claims, setClaims] = useState<ClaimRecord[]>([]);
  const [shipments, setShipments] = useState<ShipmentRequest[]>([]);
  const [cesiones, setCesiones] = useState<any[]>([]);
  const [respondingCesionId, setRespondingCesionId] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [showPayModal, setShowPayModal] = useState(false);
  const [bannerMsg, setBannerMsg] = useState("");

  const [transferClaimId, setTransferClaimId] = useState<string | null>(null);
  const [targetJoinerCode, setTargetJoinerCode] = useState("");
  const [transferring, setTransferring] = useState(false);

  const [editName, setEditName] = useState("");
  const [editWhatsapp, setEditWhatsapp] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const pov = params.get("pov");
    const tabParam = params.get("tab") as JoinerTab | null;
    if (pov) setPovUid(pov);
    if (tabParam) setActiveTab(tabParam);

    const unsub = onAuthStateChanged(firebaseAuth, async (user) => {
      setAuthUser(user);
      if (!user) {
        setProfile(null);
        setLoading(false);
        return;
      }
      await loadJoinerData(user, pov);
      setLoading(false);
    });
    return () => unsub();
  }, []);

  const loadJoinerData = async (currentUser: User, targetPovUid: string | null) => {
    const uidToLoad = targetPovUid || currentUser.uid;
    try {
      const token = await currentUser.getIdToken();
      const headers = { Authorization: `Bearer ${token}` };
      const isAdminPov =
        Boolean(targetPovUid) &&
        currentUser.email?.toLowerCase() === "liahwang1852@gmail.com";

      const joinerUrl = isAdminPov
        ? `/api/joiner?povUid=${encodeURIComponent(targetPovUid!)}`
        : "/api/joiner";

      const [joinerRes, cesionesRes, shipsByUidSnap, shipsByUserIdSnap] = await Promise.all([
        fetch(joinerUrl, { headers, cache: "no-store" }),
        fetch("/api/cesiones-pedidos", { headers, cache: "no-store" }).catch(() => null),
        getDocs(query(collection(firebaseDb, "shipments"), where("uid", "==", uidToLoad))).catch(
          () => ({ docs: [] } as any)
        ),
        getDocs(query(collection(firebaseDb, "shipments"), where("userId", "==", uidToLoad))).catch(
          () => ({ docs: [] } as any)
        ),
      ]);

      let loadedProfile: JoinerProfile | null = null;
      let loadedClaims: ClaimRecord[] = [];

      if (joinerRes.ok) {
        const data = await joinerRes.json();
        loadedProfile = data.profile || null;
        loadedClaims = Array.isArray(data.claims) ? data.claims : [];
      }

      if (cesionesRes && cesionesRes.ok) {
        const cData = await cesionesRes.json();
        setCesiones(Array.isArray(cData.data) ? cData.data : []);
      }

      if (!loadedProfile && !isAdminPov) {
        const defaultName =
          currentUser.displayName || currentUser.email?.split("@")[0] || "Joiner";
        const createRes = await fetch("/api/joiner", {
          method: "POST",
          headers: {
            ...headers,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            name: defaultName,
            whatsapp: "Sin registrar",
          }),
        });

        if (createRes.ok) {
          const created = await createRes.json();
          loadedProfile = created.profile;
        } else {
          loadedProfile = {
            uid: currentUser.uid,
            joinerCode: "HYU",
            name: defaultName,
            email: currentUser.email || "",
            whatsapp: "",
            role:
              currentUser.email?.toLowerCase() === "liahwang1852@gmail.com"
                ? "admin"
                : "joiner",
            totalSpent: 0,
            lateFees: 0,
            wishlist: [],
            createdAt: new Date().toISOString(),
          };
          await setDoc(doc(firebaseDb, "users", currentUser.uid), loadedProfile);
        }
      } else if (!loadedProfile && isAdminPov) {
        loadedProfile = {
          uid: targetPovUid!,
          joinerCode: "HYU",
          name: "Joiner",
          email: "",
          whatsapp: "",
          role: "joiner",
          totalSpent: 0,
          lateFees: 0,
          wishlist: [],
          createdAt: new Date().toISOString(),
        };
      }

      setProfile(loadedProfile);
      setEditName(loadedProfile?.name || "");
      setEditWhatsapp(
        loadedProfile?.whatsapp === "Sin registrar" ? "" : loadedProfile?.whatsapp || ""
      );

      setClaims(
        loadedClaims.sort((a, b) =>
          String(b.createdAt || "").localeCompare(String(a.createdAt || ""))
        )
      );

      const shipsMap = new Map<string, ShipmentRequest>();
      [...shipsByUidSnap.docs, ...shipsByUserIdSnap.docs].forEach((d: any) => {
        shipsMap.set(d.id, { id: d.id, ...(d.data() as Omit<ShipmentRequest, "id">) });
      });

      if (isAdminPov) {
        const todoRes = await fetch("/api/admin/todo", { headers, cache: "no-store" });
        if (todoRes.ok) {
          const todoData = await todoRes.json();
          const allShips: any[] = todoData.shipments || [];
          allShips
            .filter(
              (s) =>
                s.userId === targetPovUid ||
                s.uid === targetPovUid ||
                (loadedProfile?.joinerCode && s.joinerCode === loadedProfile.joinerCode)
            )
            .forEach((s) => shipsMap.set(s.id, s));
        }
      }

      setShipments(
        Array.from(shipsMap.values()).sort((a, b) =>
          String(b.createdAt || "").localeCompare(String(a.createdAt || ""))
        )
      );
    } catch (err) {
      console.error("Error cargando Joiner Desk:", err);
    }
  };

  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError("");
    setAuthLoading(true);
    try {
      if (authMode === "login") {
        await signInWithEmailAndPassword(firebaseAuth, loginEmail.trim(), loginPassword);
      } else {
        if (!regName.trim()) {
          setAuthError("Ingresa tu nombre o apodo.");
          setAuthLoading(false);
          return;
        }
        const cred = await createUserWithEmailAndPassword(
          firebaseAuth,
          loginEmail.trim(),
          loginPassword
        );
        await updateProfile(cred.user, { displayName: regName.trim() });

        const allUsersSnap = await getDocs(collection(firebaseDb, "users"));
        const nextNum = String(allUsersSnap.size + 1).padStart(3, "0");
        const newProfile: JoinerProfile = {
          uid: cred.user.uid,
          joinerCode: `HYU-${nextNum}`,
          name: regName.trim(),
          email: loginEmail.trim(),
          whatsapp: regWhatsapp.trim(),
          role:
            loginEmail.trim().toLowerCase() === "liahwang1852@gmail.com"
              ? "admin"
              : "joiner",
          totalSpent: 0,
          lateFees: 0,
          wishlist: [],
          createdAt: new Date().toISOString(),
        };
        await setDoc(doc(firebaseDb, "users", cred.user.uid), newProfile);
      }
    } catch (err: any) {
      const code = err?.code || "";
      if (code.includes("invalid-credential") || code.includes("wrong-password")) {
        setAuthError("Correo o contraseña incorrectos.");
      } else if (code.includes("email-already-in-use")) {
        setAuthError("Este correo ya está registrado. Inicia sesión.");
      } else if (code.includes("weak-password")) {
        setAuthError("La contraseña debe tener al menos 6 caracteres.");
      } else {
        setAuthError(err?.message || "No se pudo completar el acceso.");
      }
    } finally {
      setAuthLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    setAuthError("");
    try {
      const provider = new GoogleAuthProvider();
      await signInWithPopup(firebaseAuth, provider);
    } catch {
      setAuthError("No se pudo iniciar con Google. Usa tu correo y contraseña.");
    }
  };

  const handleTransferClaim = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!transferClaimId || !targetJoinerCode.trim() || !authUser) return;
    const selectedClaim: any = claims.find((c) => c.id === transferClaimId);
    if (!selectedClaim) {
      setBannerMsg("No se encontró el artículo seleccionado.");
      setTransferClaimId(null);
      return;
    }

    setTransferring(true);
    try {
      const token = await authUser.getIdToken();
      const isShop = String(selectedClaim.source || "").toLowerCase() === "shop";
      const res = await fetch("/api/cesiones-pedidos", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          action: "create",
          recipient_email: targetJoinerCode.trim(),
          item: {
            origen: isShop ? "SHOP" : "GO",
            idUnico: selectedClaim.id,
            shop_order_id: isShop ? String(selectedClaim.id).replace(/^shop-/, "") : undefined,
            claim_key: !isShop ? selectedClaim.id : undefined,
            slot: selectedClaim.member || "",
            productoNombre: selectedClaim.itemTitle || "Artículo",
            goTitulo: selectedClaim.goTitle || "",
            cantidad: selectedClaim.quantity || 1,
            totalPrice: selectedClaim.totalPrice || 0,
            montoAbonado: selectedClaim.amountPaid || 0,
            estadoPago: selectedClaim.status || "Pendiente de pago",
          },
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setBannerMsg(json.error || "No se pudo enviar la solicitud de cesión.");
      } else {
        setBannerMsg(
          `¡Solicitud de cesión enviada a ${json.data?.recipient_name || targetJoinerCode.trim()}! Debe aceptarla desde su Joiner Desk ♡`
        );
        await loadJoinerData(authUser, povUid);
      }
      setTransferClaimId(null);
      setTargetJoinerCode("");
    } catch {
      setBannerMsg("No se pudo procesar la cesión.");
    } finally {
      setTransferring(false);
    }
  };

  const handleRespondCesion = async (cesionId: string, accept: boolean) => {
    if (!authUser) return;
    setRespondingCesionId(cesionId);
    try {
      const token = await authUser.getIdToken();
      const res = await fetch("/api/cesiones-pedidos", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          action: "respond",
          id: cesionId,
          accept,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setBannerMsg(json.error || "No se pudo procesar la respuesta.");
      } else {
        setBannerMsg(
          accept
            ? "¡Cesión aceptada! El artículo ya está en tu lista de pedidos ♡"
            : "Has rechazado la solicitud de cesión."
        );
        await loadJoinerData(authUser, povUid);
      }
    } catch {
      setBannerMsg("Error al responder la cesión.");
    } finally {
      setRespondingCesionId(null);
    }
  };

  const handleCancelCesion = async (cesionId: string) => {
    if (!authUser) return;
    setRespondingCesionId(cesionId);
    try {
      const token = await authUser.getIdToken();
      const res = await fetch("/api/cesiones-pedidos", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          action: "cancel",
          id: cesionId,
        }),
      });
      if (res.ok) {
        setBannerMsg("Solicitud de cesión cancelada.");
        await loadJoinerData(authUser, povUid);
      }
    } finally {
      setRespondingCesionId(null);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    setSavingProfile(true);
    try {
      await updateDoc(doc(firebaseDb, "users", profile.uid), {
        name: editName.trim() || profile.name,
        whatsapp: editWhatsapp.trim(),
      });
      setProfile({
        ...profile,
        name: editName.trim() || profile.name,
        whatsapp: editWhatsapp.trim(),
      });
      setBannerMsg("¡Tus datos han sido actualizados! ♡");
    } catch {
      setBannerMsg("No se pudieron guardar los datos.");
    } finally {
      setSavingProfile(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center text-xs uppercase tracking-widest text-[#888888]">
        Cargando tu Joiner Desk...
      </div>
    );
  }

  if (!authUser) {
    return (
      <div className="max-w-md mx-auto my-14 px-4">
        <div className="border border-[#eaeaea] bg-white rounded-2xl p-7 sm:p-9 space-y-6">
          <div className="text-center space-y-2">
            <span className="badge-pink text-[10px] font-bold uppercase tracking-widest px-3 py-1 rounded-full">
              JOINER DESK · ECUADOR
            </span>
            <h1 className="text-2xl font-extrabold pt-1">
              {authMode === "login" ? "Bienvenida de vuelta ♡" : "Crea tu cuenta Joiner ♡"}
            </h1>
            <p className="text-xs text-[#666666]">
              Ingresa con cualquier correo (Gmail, Hotmail, Outlook, iCloud) o con Google.
            </p>
          </div>

          <div className="grid grid-cols-2 border border-[#eaeaea] rounded-xl bg-[#fafafa] p-1 text-xs font-bold">
            <button
              type="button"
              onClick={() => {
                setAuthMode("login");
                setAuthError("");
              }}
              className={`py-2 rounded-lg transition-colors ${
                authMode === "login" ? "bg-[#141414] text-white" : "text-[#666666]"
              }`}
            >
              Iniciar Sesión
            </button>
            <button
              type="button"
              onClick={() => {
                setAuthMode("register");
                setAuthError("");
              }}
              className={`py-2 rounded-lg transition-colors ${
                authMode === "register" ? "bg-[#141414] text-white" : "text-[#666666]"
              }`}
            >
              Crear Cuenta
            </button>
          </div>

          {authError && (
            <div className="bg-red-50 border border-red-200 text-red-700 rounded-xl px-3.5 py-2.5 text-xs font-medium">
              {authError}
            </div>
          )}

          <form onSubmit={handleEmailAuth} className="space-y-3.5 text-xs">
            {authMode === "register" && (
              <>
                <div>
                  <label className="block font-bold mb-1">Tu nombre o apodo *</label>
                  <div className="flex items-center border border-[#dcdcdc] rounded-xl px-3 bg-[#fafafa]">
                    <UserIcon className="w-4 h-4 text-[#888888] mr-2" />
                    <input
                      type="text"
                      required
                      value={regName}
                      onChange={(e) => setRegName(e.target.value)}
                      placeholder="Ej: Isa Morales"
                      className="w-full py-2.5 bg-transparent outline-none"
                    />
                  </div>
                </div>
                <div>
                  <label className="block font-bold mb-1">WhatsApp (Ecuador)</label>
                  <div className="flex items-center border border-[#dcdcdc] rounded-xl px-3 bg-[#fafafa]">
                    <Phone className="w-4 h-4 text-[#888888] mr-2" />
                    <input
                      type="tel"
                      value={regWhatsapp}
                      onChange={(e) => setRegWhatsapp(e.target.value)}
                      placeholder="Ej: 0991234567"
                      className="w-full py-2.5 bg-transparent outline-none"
                    />
                  </div>
                </div>
              </>
            )}

            <div>
              <label className="block font-bold mb-1">Correo electrónico *</label>
              <div className="flex items-center border border-[#dcdcdc] rounded-xl px-3 bg-[#fafafa]">
                <Mail className="w-4 h-4 text-[#888888] mr-2" />
                <input
                  type="email"
                  required
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                  placeholder="tucorreo@hotmail.com / gmail.com"
                  className="w-full py-2.5 bg-transparent outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block font-bold mb-1">Contraseña *</label>
              <div className="flex items-center border border-[#dcdcdc] rounded-xl px-3 bg-[#fafafa]">
                <Lock className="w-4 h-4 text-[#888888] mr-2" />
                <input
                  type="password"
                  required
                  minLength={6}
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  placeholder="Mínimo 6 caracteres"
                  className="w-full py-2.5 bg-transparent outline-none"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={authLoading}
              className="w-full bg-[#141414] hover:bg-[#333333] text-white rounded-xl font-bold uppercase tracking-widest py-3.5 transition-colors"
            >
              {authLoading
                ? "Procesando..."
                : authMode === "login"
                ? "Entrar a mi Desk ♡"
                : "Registrarme y obtener mi código HYU"}
            </button>
          </form>

          <div className="relative flex items-center justify-center">
            <div className="border-t border-[#eaeaea] w-full" />
            <span className="bg-white px-3 text-[10px] uppercase tracking-widest text-[#888888]">
              o también
            </span>
            <div className="border-t border-[#eaeaea] w-full" />
          </div>

          <button
            type="button"
            onClick={handleGoogleLogin}
            className="w-full border border-[#dcdcdc] hover:border-[#141414] bg-white rounded-xl py-3 text-xs font-bold flex items-center justify-center gap-2 transition-colors"
          >
            <span>Continuar con Google</span>
          </button>
        </div>
      </div>
    );
  }

  const currentEmail = (profile?.email || authUser.email || "").trim().toLowerCase();
  const incomingPendingCesiones = cesiones.filter(
    (c) =>
      c.status === "PENDIENTE" &&
      String(c.recipient_email || "").trim().toLowerCase() === currentEmail
  );
  const outgoingPendingCesiones = cesiones.filter(
    (c) =>
      c.status === "PENDIENTE" &&
      String(c.requester_email || "").trim().toLowerCase() === currentEmail
  );

  const creditBalance = Math.max(0, Number((profile as any)?.creditBalance || 0));
  const walletHistory: any[] = Array.isArray((profile as any)?.walletHistory)
    ? (profile as any).walletHistory
    : [];

  const pendingClaims = claims.filter((c) => {
    const owed = Math.max(0, Number(c.totalPrice || 0) - Number(c.amountPaid || 0));
    return owed > 0.001 && c.status !== "Abandonado" && c.status !== "Cancelado";
  });
  const totalOwed = pendingClaims.reduce(
    (acc, c) => acc + Math.max(0, Number(c.totalPrice || 0) - Number(c.amountPaid || 0)),
    0
  );
  const owedGo = claims
    .filter((c) => c.source === "go" && c.status !== "Abandonado" && c.status !== "Cancelado")
    .reduce((acc, c) => acc + Math.max(0, Number(c.totalPrice || 0) - Number(c.amountPaid || 0)), 0);
  const owedShop = claims
    .filter((c) => c.source !== "go" && c.status !== "Abandonado" && c.status !== "Cancelado")
    .reduce((acc, c) => acc + Math.max(0, Number(c.totalPrice || 0) - Number(c.amountPaid || 0)), 0);

  const goClaims = claims.filter((c) => c.source === "go");
  const shopClaims = claims.filter((c) => c.source !== "go");
  const goClaimsCount = goClaims.length;
  const warehouseCount = claims.filter(
    (c) => c.status === "En bodega" || c.status === "Listo para envío"
  ).length;

  const copyCode = () => {
    if (!profile?.joinerCode) return;
    navigator.clipboard.writeText(profile.joinerCode);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  };

  const dmUrl = `https://wa.me/${ADMIN_WHATSAPP}?text=${encodeURIComponent(
    `¡Hola HyuneAtelier! ♡ Soy ${profile?.name || "Joiner"} (${
      profile?.joinerCode || "HYU"
    }). Te escribo desde mi Joiner Desk para consultar sobre mis pedidos:`
  )}`;

  return (
    <div className="bg-[#fafafa]/50 min-h-screen text-[#141414]">
      <div className="max-w-7xl mx-auto px-4 sm:px-8 pt-20 sm:pt-12 space-y-5">
        {povUid && (
          <div className="bg-[#d8ecfa] border border-[#6ba5d6] rounded-xl px-4 py-3 text-xs font-bold text-[#1e4e79] flex items-center justify-between">
            <span className="flex items-center gap-2">
              <Eye className="w-4 h-4" />
              <span>
                Modo Vista Admin (POV): {profile?.name} ({profile?.joinerCode})
              </span>
            </span>
            <Link href="/admin" className="underline">
              Volver a Admin
            </Link>
          </div>
        )}

        {bannerMsg && (
          <div className="bg-[#f9d8e6] border border-[#e89bb9] rounded-xl px-4 py-3 text-xs font-bold text-[#7a2648] flex items-center justify-between">
            <span>{bannerMsg}</span>
            <button onClick={() => setBannerMsg("")} className="underline">
              Cerrar
            </button>
          </div>
        )}

        <div className="flex flex-col lg:flex-row gap-6 items-start">
          <aside className="w-full lg:w-64 flex-shrink-0 bg-white border border-[#eaeaea] rounded-2xl p-4 space-y-2">
            <div className="px-2 pb-3 border-b border-[#f2f2f2] flex items-center justify-between">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-widest text-[#888888]">
                  JOINER DESK
                </p>
                {profile?.joinerCode && (
                  <button
                    onClick={copyCode}
                    className="mt-1 badge-sky text-[11px] font-extrabold px-2.5 py-0.5 rounded-full inline-flex items-center gap-1"
                  >
                    <span>{profile.joinerCode}</span>
                    {copiedCode ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                  </button>
                )}
              </div>
              <button
                onClick={() => signOut(firebaseAuth)}
                className="text-[11px] font-bold text-[#888888] hover:text-[#141414] flex items-center gap-1"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Salir</span>
              </button>
            </div>

            <div className="bg-[#d7f3ea]/50 border border-[#7ec8b0]/60 rounded-xl px-3 py-2.5 flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#1c5946]">
                <Wallet className="w-3.5 h-3.5" />
                <span>Saldo a favor</span>
              </div>
              <span className="text-xs font-black text-[#1c5946]">
                ${creditBalance.toFixed(2)}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-1 gap-1.5 pt-1">
              {[
                { id: "inicio", label: "Inicio", icon: Home },
                { id: "compras", label: `Mis pedidos (${claims.length})`, icon: ShoppingBag },
                { id: "bodega", label: "Warehouse & Envíos", icon: Package },
                { id: "propuestas", label: "Proponer GO", icon: Sparkles },
                { id: "datos", label: "Mi cuenta", icon: UserIcon },
              ].map((tab) => {
                const Icon = tab.icon;
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    onClick={() => setActiveTab(tab.id as JoinerTab)}
                    className={`flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-colors text-left ${
                      active
                        ? "bg-[#f9d8e6]/60 text-[#7a2648]"
                        : "text-[#555555] hover:bg-[#fafafa]"
                    }`}
                  >
                    <Icon className="w-4 h-4 flex-shrink-0" />
                    <span className="truncate">{tab.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="pt-3 border-t border-[#f2f2f2] space-y-2">
              <button
                type="button"
                onClick={() => setShowPayModal(true)}
                className="w-full bg-[#e89bb9] hover:bg-[#dc84a7] text-white rounded-xl py-2.5 px-3 text-xs font-extrabold flex items-center justify-center gap-1.5 transition-colors"
              >
                <Receipt className="w-4 h-4" />
                <span>Realizar pago ♡</span>
              </button>

              <a
                href={dmUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full bg-[#d7f3ea]/60 hover:bg-[#d7f3ea] text-[#1c5946] rounded-xl py-2.5 px-3 text-xs font-extrabold flex items-center justify-center gap-1.5 transition-colors"
              >
                <MessageCircle className="w-4 h-4" />
                <span>Enviar DM a Admin ♡</span>
              </a>
            </div>
          </aside>

          <main className="flex-1 min-w-0 w-full space-y-6">
            <div className="bg-white border border-[#eaeaea] rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h1 className="text-2xl sm:text-3xl font-extrabold">
                  ¡Hola, {profile?.name || "Joiner"}! ♡
                </h1>
                <p className="text-xs text-[#666666] mt-1">
                  Aquí puedes ver el estado de tus pedidos, GOs, pagos y envíos.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setShowPayModal(true)}
                  className="bg-[#141414] hover:bg-[#333333] text-white rounded-xl px-4 py-2.5 text-xs font-bold flex items-center gap-1.5"
                >
                  <CreditCard className="w-4 h-4" />
                  <span>Registrar pago</span>
                </button>
                <a
                  href={dmUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="border border-[#eaeaea] hover:border-[#141414] bg-white rounded-xl px-4 py-2.5 text-xs font-bold flex items-center gap-1.5"
                >
                  <MessageCircle className="w-4 h-4 text-[#1c5946]" />
                  <span>DM Admin</span>
                </a>
              </div>
            </div>

            {/* BANDEJA DE CESIONES PENDIENTES (RECIBIDAS Y ENVIADAS) */}
            {(incomingPendingCesiones.length > 0 || outgoingPendingCesiones.length > 0) && (
              <div className="space-y-3">
                {incomingPendingCesiones.map((ces) => (
                  <div
                    key={ces.id}
                    className="bg-[#fff7fb] border-2 border-[#e89bb9] rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="space-y-1">
                      <span className="inline-flex items-center gap-1.5 bg-[#f9d8e6] text-[#7a2648] text-[10px] font-extrabold uppercase px-2.5 py-0.5 rounded-full">
                        <Repeat className="w-3 h-3" />
                        <span>Solicitud de cesión recibida</span>
                      </span>
                      <p className="text-sm font-extrabold text-[#141414] pt-1">
                        {ces.product_name} {ces.slot ? `(${ces.slot})` : ""}
                      </p>
                      <p className="text-xs text-[#666666]">
                        Te lo cede <strong>{ces.requester_name || ces.requester_email}</strong> ·{" "}
                        {ces.origen === "SHOP" ? "Tienda" : "Group Order"} · Abonado previo:{" "}
                        <strong>${Number(ces.amount_paid || 0).toFixed(2)} USD</strong>
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={respondingCesionId === ces.id}
                        onClick={() => handleRespondCesion(ces.id, false)}
                        className="border border-[#dcdcdc] bg-white hover:border-red-400 hover:text-red-600 rounded-xl px-3.5 py-2 text-xs font-bold flex items-center gap-1"
                      >
                        <X className="w-3.5 h-3.5" />
                        <span>Rechazar</span>
                      </button>
                      <button
                        type="button"
                        disabled={respondingCesionId === ces.id}
                        onClick={() => handleRespondCesion(ces.id, true)}
                        className="bg-[#b84c78] hover:bg-[#9e3c64] text-white rounded-xl px-4 py-2 text-xs font-extrabold flex items-center gap-1"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>
                          {respondingCesionId === ces.id ? "Procesando..." : "Aceptar cesión ♡"}
                        </span>
                      </button>
                    </div>
                  </div>
                ))}

                {outgoingPendingCesiones.map((ces) => (
                  <div
                    key={ces.id}
                    className="bg-white border border-[#eaeaea] rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs"
                  >
                    <span className="text-[#555555]">
                      <Repeat className="w-3.5 h-3.5 inline mr-1.5 text-[#e89bb9]" />
                      Cesión enviada de <strong>{ces.product_name}</strong> a{" "}
                      <strong>{ces.recipient_name || ces.recipient_email}</strong> · Esperando que
                      acepte
                    </span>
                    <button
                      type="button"
                      disabled={respondingCesionId === ces.id}
                      onClick={() => handleCancelCesion(ces.id)}
                      className="text-[11px] font-bold text-red-600 underline"
                    >
                      Cancelar solicitud
                    </button>
                  </div>
                ))}
              </div>
            )}

            {activeTab === "inicio" && (
              <div className="space-y-6">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
                  <div className="bg-white border border-[#eaeaea] rounded-2xl p-4 flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-[#f9d8e6]/55 flex items-center justify-center text-[#7a2648]">
                      <ShoppingBag className="w-5 h-5" />
                    </div>
                    <div>
                      <p className="text-[11px] text-[#777777] font-medium">Pedidos</p>
                      <p className="text-xl font-extrabold">{claims.length}</p>
                    </div>
                  </div>

                  <div className="bg-white border border-[#eaeaea] rounded-2xl p-4 flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-[#d8ecfa]/65 flex items-center justify-center text-[#1e4e79]">
                      <Layers className="w-5 h-5" />
                    </div>
                    <div>
                      <p className="text-[11px] text-[#777777] font-medium">GOs</p>
                      <p className="text-xl font-extrabold">{goClaimsCount}</p>
                    </div>
                  </div>

                  <div className="bg-white border border-[#eaeaea] rounded-2xl p-4 flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-[#d7f3ea]/65 flex items-center justify-center text-[#1c5946]">
                      <Package className="w-5 h-5" />
                    </div>
                    <div>
                      <p className="text-[11px] text-[#777777] font-medium">En bodega</p>
                      <p className="text-xl font-extrabold">{warehouseCount}</p>
                    </div>
                  </div>

                  <div className="bg-white border border-[#eaeaea] rounded-2xl p-4 flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-[#f9d8e6]/55 flex items-center justify-center text-[#7a2648]">
                      <Sparkles className="w-5 h-5" />
                    </div>
                    <div>
                      <p className="text-[11px] text-[#777777] font-medium">Envíos</p>
                      <p className="text-xl font-extrabold">{shipments.length}</p>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="bg-white border border-[#eaeaea] rounded-2xl p-5 flex items-center justify-between gap-4">
                    <div>
                      <p className="text-xs font-extrabold text-[#444444]">Mis pagos</p>
                      <p className="text-[11px] text-[#888888] mt-1">Total pendiente</p>
                      <p className="text-2xl font-extrabold text-[#7a2648]">
                        ${totalOwed.toFixed(2)} USD
                      </p>
                      <p className="text-[11px] text-[#666666] mt-1">
                        GOs: <strong>${owedGo.toFixed(2)}</strong> · Shop:{" "}
                        <strong>${owedShop.toFixed(2)}</strong>
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowPayModal(true)}
                      className="bg-[#f9d8e6] hover:bg-[#e89bb9] hover:text-white text-[#7a2648] rounded-xl px-4 py-2.5 text-xs font-extrabold flex items-center gap-1 transition-colors"
                    >
                      <span>Realizar pago</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="bg-white border border-[#eaeaea] rounded-2xl p-5 flex flex-col justify-between gap-3">
                    <div>
                      <p className="text-xs font-extrabold text-[#1c5946] flex items-center gap-1.5">
                        <Wallet className="w-4 h-4" />
                        <span>Billetera / Saldo a favor</span>
                      </p>
                      <p className="text-2xl font-extrabold text-[#1c5946] mt-1">
                        ${creditBalance.toFixed(2)} USD
                      </p>
                      <p className="text-[11px] text-[#666666] mt-1">
                        Disponible para descontar en tus próximos pagos de GOs o Shop.
                      </p>
                    </div>
                    {walletHistory.length > 0 && (
                      <p className="text-[11px] text-[#1c5946] bg-[#d7f3ea]/40 rounded-lg px-2.5 py-1.5 truncate">
                        Último: {walletHistory[0]?.description || "Crédito por GO cancelado"}
                      </p>
                    )}
                  </div>

                  <div className="bg-white border border-[#eaeaea] rounded-2xl p-5 space-y-1.5">
                    <p className="text-xs font-extrabold text-[#444444] flex items-center gap-1.5">
                      <Bell className="w-4 h-4 text-[#e89bb9]" />
                      <span>Información y avisos</span>
                    </p>
                    <p className="text-xs text-[#666666] leading-relaxed">
                      Recuerda registrar tus comprobantes desde aquí y solicitar envío antes de cumplir 30 días en bodega Ecuador ♡
                    </p>
                  </div>
                </div>

                <div className="space-y-6">
                  {goClaims.length > 0 && (
                    <div className="space-y-2">
                      <h2 className="text-sm font-black uppercase tracking-wider text-[#7a2648]">
                        Group Orders (GOs) · ${owedGo.toFixed(2)} USD pendiente
                      </h2>
                      <JoinerClaimsGrouped
                        claims={goClaims}
                        onOpenPayment={() => setShowPayModal(true)}
                        onOpenTransfer={(id) => setTransferClaimId(id)}
                      />
                    </div>
                  )}

                  {shopClaims.length > 0 && (
                    <div className="space-y-2">
                      <h2 className="text-sm font-black uppercase tracking-wider text-[#1e4e79]">
                        Tienda (Shop) · ${owedShop.toFixed(2)} USD pendiente
                      </h2>
                      <JoinerClaimsGrouped
                        claims={shopClaims}
                        onOpenPayment={() => setShowPayModal(true)}
                        onOpenTransfer={(id) => setTransferClaimId(id)}
                      />
                    </div>
                  )}

                  {goClaims.length === 0 && shopClaims.length === 0 && (
                    <JoinerClaimsGrouped
                      claims={claims}
                      onOpenPayment={() => setShowPayModal(true)}
                      onOpenTransfer={(id) => setTransferClaimId(id)}
                    />
                  )}
                </div>
              </div>
            )}

            {activeTab === "compras" && (
              <div className="space-y-6">
                {goClaims.length > 0 && (
                  <div className="space-y-2">
                    <h2 className="text-sm font-black uppercase tracking-wider text-[#7a2648]">
                      Group Orders (GOs) ({goClaims.length}) · ${owedGo.toFixed(2)} USD pendiente
                    </h2>
                    <JoinerClaimsGrouped
                      claims={goClaims}
                      onOpenPayment={() => setShowPayModal(true)}
                      onOpenTransfer={(id) => setTransferClaimId(id)}
                    />
                  </div>
                )}

                {shopClaims.length > 0 && (
                  <div className="space-y-2">
                    <h2 className="text-sm font-black uppercase tracking-wider text-[#1e4e79]">
                      Tienda (Shop) ({shopClaims.length}) · ${owedShop.toFixed(2)} USD pendiente
                    </h2>
                    <JoinerClaimsGrouped
                      claims={shopClaims}
                      onOpenPayment={() => setShowPayModal(true)}
                      onOpenTransfer={(id) => setTransferClaimId(id)}
                    />
                  </div>
                )}

                {goClaims.length === 0 && shopClaims.length === 0 && (
                  <JoinerClaimsGrouped
                    claims={claims}
                    onOpenPayment={() => setShowPayModal(true)}
                    onOpenTransfer={(id) => setTransferClaimId(id)}
                  />
                )}
              </div>
            )}

            {activeTab === "bodega" && authUser && profile && (
              <JoinerWarehouseShipments
                uid={profile.uid || authUser.uid}
                joinerCode={profile.joinerCode || "HYU-001"}
                joinerName={profile.name || "Joiner"}
                defaultEmail={profile.email || authUser.email || ""}
                claims={claims}
                shipments={shipments}
                onRefresh={() => loadJoinerData(authUser, povUid)}
              />
            )}

            {activeTab === "propuestas" && <JoinerGoProposals />}

            {activeTab === "datos" && profile && (
              <form
                onSubmit={handleSaveProfile}
                className="bg-white border border-[#eaeaea] rounded-2xl p-6 space-y-4 text-xs max-w-lg"
              >
                <h2 className="text-base font-extrabold">Mi cuenta y datos ♡</h2>
                <div>
                  <label className="block font-bold mb-1">Código Interno de Joiner</label>
                  <input
                    type="text"
                    disabled
                    value={profile.joinerCode || "HYU-001"}
                    className="w-full border border-[#eaeaea] bg-[#fafafa] rounded-xl px-3.5 py-2.5 font-extrabold text-[#7a2648]"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">Correo electrónico</label>
                  <input
                    type="text"
                    disabled
                    value={profile.email || ""}
                    className="w-full border border-[#eaeaea] bg-[#fafafa] rounded-xl px-3.5 py-2.5 text-[#666666]"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">Saldo a favor (Billetera)</label>
                  <input
                    type="text"
                    disabled
                    value={`$${creditBalance.toFixed(2)} USD`}
                    className="w-full border border-[#eaeaea] bg-[#d7f3ea]/30 rounded-xl px-3.5 py-2.5 font-extrabold text-[#1c5946]"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">Nombre o Apodo</label>
                  <input
                    type="text"
                    required
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    className="w-full border border-[#dcdcdc] rounded-xl px-3.5 py-2.5"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">WhatsApp (Ecuador)</label>
                  <input
                    type="tel"
                    value={editWhatsapp}
                    onChange={(e) => setEditWhatsapp(e.target.value)}
                    placeholder="0991234567"
                    className="w-full border border-[#dcdcdc] rounded-xl px-3.5 py-2.5"
                  />
                </div>
                <button
                  type="submit"
                  disabled={savingProfile}
                  className="bg-[#141414] text-white rounded-xl px-6 py-3 font-extrabold uppercase tracking-wider"
                >
                  {savingProfile ? "Guardando..." : "Guardar mis datos ♡"}
                </button>
              </form>
            )}
          </main>
        </div>
      </div>

      {showPayModal && authUser && (
        <JoinerPaymentModal
          authUser={authUser}
          claims={claims}
          creditBalance={creditBalance}
          onClose={() => setShowPayModal(false)}
          onSuccess={() => loadJoinerData(authUser, povUid)}
        />
      )}

      {transferClaimId && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleTransferClaim}
            className="bg-white border border-[#eaeaea] rounded-2xl max-w-md w-full p-6 space-y-4 text-xs"
          >
            <div className="flex items-center gap-2 font-extrabold text-sm">
              <Repeat className="w-4 h-4 text-[#e89bb9]" />
              <span>Ceder Ítem a otra Joiner ♡</span>
            </div>
            <p className="text-[#666666]">
              Ingresa el código HYU (ej: <strong>HYU-004</strong>) o el correo de la joiner que
              recibirá este pedido:
            </p>
            <input
              type="text"
              required
              value={targetJoinerCode}
              onChange={(e) => setTargetJoinerCode(e.target.value)}
              placeholder="HYU-000 o correo@gmail.com"
              className="w-full border border-[#dcdcdc] rounded-xl px-3.5 py-2.5 font-bold"
            />
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setTransferClaimId(null)}
                className="border border-[#eaeaea] rounded-xl px-4 py-2 font-bold"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={transferring}
                className="bg-[#141414] text-white rounded-xl px-5 py-2 font-bold uppercase"
              >
                {transferring ? "Enviando..." : "Enviar Cesión"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
