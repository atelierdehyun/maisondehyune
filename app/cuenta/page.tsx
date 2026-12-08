"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  onAuthStateChanged,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signOut,
  User,
} from "firebase/auth";
import { firebaseAuth, googleProvider } from "@/lib/firebaseClient";
import type { JoinerProfile, ClaimRecord, ShipmentRequest } from "@/lib/types";
import JoinerClaimsGrouped from "@/components/JoinerClaimsGrouped";
import JoinerPaymentModal from "@/components/JoinerPaymentModal";
import JoinerWarehouseShipments from "@/components/JoinerWarehouseShipments";
import JoinerGoProposals from "@/components/JoinerGoProposals";
import {
  LayoutGrid,
  ShoppingBag,
  Package,
  Sparkles,
  User as UserIcon,
  Receipt,
  Repeat,
  LogOut,
  Copy,
  Check,
  AlertCircle,
  Eye,
  Mail,
  Lock,
} from "lucide-react";

type JoinerTab = "inicio" | "compras" | "bodega" | "propuestas" | "datos";

export default function JoinerDeskPage() {
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<JoinerProfile | null>(null);
  const [claims, setClaims] = useState<ClaimRecord[]>([]);
  const [shipments, setShipments] = useState<ShipmentRequest[]>([]);
  const [loading, setLoading] = useState(true);

  // Login / Registro con Correo y Contraseña
  const [authMode, setAuthMode] = useState<"login" | "register">("login");
  const [emailInput, setEmailInput] = useState("");
  const [passwordInput, setPasswordInput] = useState("");
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState("");
  const [authInfo, setAuthInfo] = useState("");

  const [activeTab, setActiveTab] = useState<JoinerTab>("inicio");
  const [povUid, setPovUid] = useState<string | null>(null);

  // Registro inicial si es joiner nueva
  const [regName, setRegName] = useState("");
  const [regWhatsapp, setRegWhatsapp] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);

  // Modales
  const [showPayModal, setShowPayModal] = useState(false);
  const [transferClaimId, setTransferClaimId] = useState<string | null>(null);
  const [targetJoinerCode, setTargetJoinerCode] = useState("");
  const [transferring, setTransferring] = useState(false);

  const [copiedCode, setCopiedCode] = useState(false);
  const [bannerMsg, setBannerMsg] = useState("");

  useEffect(() => {
    const paramPov =
      typeof window !== "undefined"
        ? new URLSearchParams(window.location.search).get("pov")
        : null;
    setPovUid(paramPov);

    const unsub = onAuthStateChanged(firebaseAuth, async (user) => {
      setAuthUser(user);
      if (user) {
        setRegName(user.displayName || "");
        await loadJoinerData(user, paramPov);
      } else {
        setProfile(null);
        setClaims([]);
        setShipments([]);
      }
      setLoading(false);
    });
    return () => unsub();
  }, []);

  const loadJoinerData = async (user: User, customPov?: string | null) => {
    const token = await user.getIdToken();
    const url = customPov
      ? `/api/joiner?povUid=${encodeURIComponent(customPov)}`
      : "/api/joiner";

    const [resJoiner, resShip] = await Promise.all([
      fetch(url, { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" }),
      fetch("/api/shipments", {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
      }),
    ]);

    if (resJoiner.ok) {
      const data = await resJoiner.json();
      setProfile(data.profile || null);
      setClaims(data.claims || []);
    }
    if (resShip.ok) {
      const sData = await resShip.json();
      setShipments(sData.shipments || []);
    }
  };

  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError("");
    setAuthInfo("");
    setAuthLoading(true);
    try {
      if (authMode === "login") {
        await signInWithEmailAndPassword(firebaseAuth, emailInput.trim(), passwordInput);
      } else {
        await createUserWithEmailAndPassword(firebaseAuth, emailInput.trim(), passwordInput);
      }
    } catch (err: any) {
      const code = err?.code || "";
      if (code === "auth/user-not-found" || code === "auth/invalid-credential") {
        setAuthError("Correo o contraseña incorrectos. Si eres nueva, crea una cuenta arriba.");
      } else if (code === "auth/email-already-in-use") {
        setAuthError("Este correo ya está registrado. Cambia a 'Iniciar sesión'.");
      } else if (code === "auth/weak-password") {
        setAuthError("La contraseña debe tener al menos 6 caracteres.");
      } else {
        setAuthError("No se pudo iniciar sesión. Verifica tus datos o intenta con Google.");
      }
    } finally {
      setAuthLoading(false);
    }
  };

  const handleForgotPassword = async () => {
    if (!emailInput.trim()) {
      setAuthError("Escribe tu correo arriba primero para enviarte el enlace de recuperación.");
      return;
    }
    setAuthError("");
    try {
      await sendPasswordResetEmail(firebaseAuth, emailInput.trim());
      setAuthInfo("¡Listo! Revisa tu bandeja (o spam) para restablecer tu contraseña ♡");
    } catch {
      setAuthError("No se pudo enviar el correo. Verifica que esté bien escrito.");
    }
  };

  const handleCompleteProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authUser) return;
    setSavingProfile(true);
    try {
      const token = await authUser.getIdToken();
      const res = await fetch("/api/joiner", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ name: regName.trim(), whatsapp: regWhatsapp.trim() }),
      });
      if (res.ok) {
        const data = await res.json();
        setProfile(data.profile);
      }
    } finally {
      setSavingProfile(false);
    }
  };

  const handleTransferClaim = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authUser || !transferClaimId || !targetJoinerCode.trim()) return;
    setTransferring(true);
    try {
      const token = await authUser.getIdToken();
      const res = await fetch("/api/claims/transfer", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          claimId: transferClaimId,
          targetJoinerCode: targetJoinerCode.trim().toUpperCase(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setBannerMsg(data.error || "No se pudo transferir el ítem.");
      } else {
        setBannerMsg("¡Ítem cedido correctamente! ♡");
        setTransferClaimId(null);
        setTargetJoinerCode("");
        await loadJoinerData(authUser, povUid);
      }
    } finally {
      setTransferring(false);
    }
  };
  if (loading) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center text-xs uppercase tracking-widest text-[#888888]">
        Cargando tu Joiner Desk...
      </div>
    );
  }

  // 1. PANTALLA DE INICIO DE SESIÓN / REGISTRO (CORREO + CONTRASEÑA O GOOGLE)
  if (!authUser) {
    return (
      <div className="max-w-md mx-auto my-14 px-4">
        <div className="border border-[#eaeaea] bg-white p-7 sm:p-8 space-y-6">
          <div className="text-center space-y-2">
            <span className="badge-pink text-[10px] font-bold uppercase tracking-widest px-2.5 py-1 inline-block">
              JOINER DESK · HYUNEATELIER
            </span>
            <h1 className="text-2xl font-extrabold">Tu cuenta de Joiner ♡</h1>
            <p className="text-xs text-[#666666] leading-relaxed">
              Ingresa con tu correo electrónico y contraseña (Gmail, Hotmail, Outlook, etc.)
              para ver tus pedidos, pagos y bodega.
            </p>
          </div>

          {/* Selector Iniciar Sesión / Crear Cuenta */}
          <div className="grid grid-cols-2 border border-[#eaeaea] p-1 bg-[#fafafa] text-xs font-bold">
            <button
              type="button"
              onClick={() => {
                setAuthMode("login");
                setAuthError("");
                setAuthInfo("");
              }}
              className={`py-2 uppercase tracking-wider transition-colors ${
                authMode === "login"
                  ? "bg-[#141414] text-white"
                  : "text-[#666666] hover:text-[#141414]"
              }`}
            >
              Iniciar Sesión
            </button>
            <button
              type="button"
              onClick={() => {
                setAuthMode("register");
                setAuthError("");
                setAuthInfo("");
              }}
              className={`py-2 uppercase tracking-wider transition-colors ${
                authMode === "register"
                  ? "bg-[#141414] text-white"
                  : "text-[#666666] hover:text-[#141414]"
              }`}
            >
              Crear Cuenta
            </button>
          </div>

          <form onSubmit={handleEmailAuth} className="space-y-4 text-xs">
            <div>
              <label className="block font-bold mb-1">Correo electrónico</label>
              <div className="relative">
                <Mail className="w-4 h-4 text-[#888888] absolute left-3 top-2.5" />
                <input
                  type="email"
                  required
                  value={emailInput}
                  onChange={(e) => setEmailInput(e.target.value)}
                  placeholder="tucorreo@hotmail.com o gmail.com"
                  className="w-full border border-[#dcdcdc] pl-9 pr-3 py-2.5"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="font-bold">Contraseña</label>
                {authMode === "login" && (
                  <button
                    type="button"
                    onClick={handleForgotPassword}
                    className="text-[11px] text-[#7a2648] hover:underline font-semibold"
                  >
                    ¿Olvidaste tu contraseña?
                  </button>
                )}
              </div>
              <div className="relative">
                <Lock className="w-4 h-4 text-[#888888] absolute left-3 top-2.5" />
                <input
                  type="password"
                  required
                  minLength={6}
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  placeholder="Mínimo 6 caracteres"
                  className="w-full border border-[#dcdcdc] pl-9 pr-3 py-2.5"
                />
              </div>
            </div>

            {authError && (
              <div className="bg-red-50 border border-red-200 text-red-700 p-3 text-[11px]">
                {authError}
              </div>
            )}

            {authInfo && (
              <div className="bg-[#d7f3ea] border border-[#68b89e] text-[#1c5946] p-3 text-[11px] font-semibold">
                {authInfo}
              </div>
            )}

            <button
              type="submit"
              disabled={authLoading}
              className="w-full bg-[#141414] hover:bg-[#333333] text-white font-extrabold uppercase tracking-widest py-3.5 text-xs transition-colors"
            >
              {authLoading
                ? "Procesando..."
                : authMode === "login"
                ? "Entrar a mi cuenta"
                : "Crear mi cuenta"}
            </button>
          </form>

          <div className="relative flex items-center justify-center">
            <div className="border-t border-[#eaeaea] w-full" />
            <span className="bg-white px-3 text-[10px] uppercase tracking-widest text-[#888888]">
              o también
            </span>
          </div>

          <button
            type="button"
            onClick={() => signInWithPopup(firebaseAuth, googleProvider)}
            className="w-full border border-[#141414] hover:bg-[#fafafa] text-[#141414] font-bold uppercase tracking-widest py-3 text-xs transition-colors"
          >
            Continuar con Google
          </button>
        </div>
      </div>
    );
  }

  // 2. COMPLETAR PERFIL DE JOINER SI ES NUEVA
  if (!profile && !povUid) {
    return (
      <div className="max-w-md mx-auto my-14 px-4">
        <form
          onSubmit={handleCompleteProfile}
          className="border border-[#eaeaea] bg-white p-8 space-y-5 text-xs"
        >
          <div>
            <span className="badge-mint text-[10px] font-bold uppercase px-2.5 py-0.5">
              PASO ÚNICO · REGISTRO
            </span>
            <h1 className="text-xl font-extrabold mt-2">Completa tus datos de Joiner ♡</h1>
            <p className="text-[#666666] mt-1">
              El sistema asignará automáticamente un código interno para organizar tus pedidos
              y envíos en Ecuador.
            </p>
          </div>

          <div>
            <label className="block font-bold mb-1">Nombre y Apellido *</label>
            <input
              type="text"
              required
              value={regName}
              onChange={(e) => setRegName(e.target.value)}
              placeholder="Ej: Camila Torres"
              className="w-full border border-[#dcdcdc] px-3 py-2.5"
            />
          </div>

          <div>
            <label className="block font-bold mb-1">WhatsApp Ecuador *</label>
            <input
              type="tel"
              required
              value={regWhatsapp}
              onChange={(e) => setRegWhatsapp(e.target.value)}
              placeholder="Ej: 0991234567"
              className="w-full border border-[#dcdcdc] px-3 py-2.5"
            />
          </div>

          <button
            type="submit"
            disabled={savingProfile}
            className="w-full bg-[#141414] text-white font-extrabold uppercase tracking-widest py-3.5"
          >
            {savingProfile ? "Creando cuenta..." : "Guardar y Entrar"}
          </button>
        </form>
      </div>
    );
  }
  const pendingClaims = claims.filter(
    (c) => c.status === "Pendiente de pago" || c.status === "Pagado parcial"
  );
  const totalOwed = pendingClaims.reduce(
    (acc, c) => acc + Math.max(0, c.totalPrice - c.amountPaid),
    0
  );
  const warehouseCount = claims.filter(
    (c) => c.status === "En bodega" || c.status === "Listo para envío"
  ).length;

  const copyCode = () => {
    if (!profile?.joinerCode) return;
    navigator.clipboard.writeText(profile.joinerCode);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  };

  return (
    <div className="bg-white text-[#141414] max-w-7xl mx-auto px-4 sm:px-8 py-10">
      {povUid && (
        <div className="mb-6 bg-[#d8ecfa] border border-[#6ba5d6] px-4 py-3 text-xs font-bold text-[#1e4e79] flex items-center justify-between">
          <span className="flex items-center gap-2">
            <Eye className="w-4 h-4" />
            <span>
              Modo Vista Admin (POV): Viendo el Joiner Desk de {profile?.name} (
              {profile?.joinerCode})
            </span>
          </span>
          <Link href="/admin" className="underline">
            Volver a Admin
          </Link>
        </div>
      )}

      {bannerMsg && (
        <div className="mb-6 bg-[#f9d8e6] border border-[#e89bb9] px-4 py-3 text-xs font-bold text-[#7a2648] flex items-center justify-between">
          <span>{bannerMsg}</span>
          <button onClick={() => setBannerMsg("")} className="underline">
            Cerrar
          </button>
        </div>
      )}

      <div className="border-b border-[#eaeaea] pb-6 mb-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="badge-pink text-[10px] font-bold uppercase px-2.5 py-0.5">
              JOINER DESK · ECUADOR
            </span>
            {profile?.joinerCode && (
              <button
                onClick={copyCode}
                className="badge-sky text-[10px] font-extrabold px-2.5 py-0.5 flex items-center gap-1"
                title="Copiar código interno"
              >
                <span>ID: {profile.joinerCode}</span>
                {copiedCode ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
              </button>
            )}
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold mt-2">
            ¡Hola, {profile?.name}! ♡
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {!povUid && pendingClaims.length > 0 && (
            <button
              onClick={() => setShowPayModal(true)}
              className="bg-[#141414] hover:bg-[#333333] text-white text-xs font-bold uppercase tracking-widest px-5 py-3 flex items-center gap-1.5"
            >
              <Receipt className="w-4 h-4" />
              <span>Registrar Pago (${totalOwed.toFixed(2)})</span>
            </button>
          )}
          <button
            onClick={() => signOut(firebaseAuth)}
            className="border border-[#eaeaea] hover:border-[#141414] px-4 py-3 text-xs font-bold uppercase flex items-center gap-1.5"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Salir</span>
          </button>
        </div>
      </div>

      <div className="flex flex-col lg:flex-row gap-8">
        <aside className="lg:w-64 flex-shrink-0 space-y-1.5">
          {[
            { id: "inicio", label: "Resumen General", icon: LayoutGrid },
            {
              id: "compras",
              label: `Mis Compras (${claims.length})`,
              icon: ShoppingBag,
            },
            {
              id: "bodega",
              label: `Bodega & Envíos (${warehouseCount})`,
              icon: Package,
            },
            { id: "propuestas", label: "Proponer un GO", icon: Sparkles },
            { id: "datos", label: "Mis Datos", icon: UserIcon },
          ].map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as JoinerTab)}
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
          {activeTab === "inicio" && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="border border-[#eaeaea] bg-[#fafafa] p-5">
                  <p className="text-[11px] font-bold uppercase text-[#888888]">
                    Saldo Pendiente
                  </p>
                  <p className="text-2xl font-extrabold text-[#7a2648] mt-1">
                    ${totalOwed.toFixed(2)}
                  </p>
                </div>
                <div className="border border-[#eaeaea] bg-[#fafafa] p-5">
                  <p className="text-[11px] font-bold uppercase text-[#888888]">
                    En Bodega Ecuador
                  </p>
                  <p className="text-2xl font-extrabold text-[#1c5946] mt-1">
                    {warehouseCount} ítems
                  </p>
                </div>
                <div className="border border-[#eaeaea] bg-[#fafafa] p-5">
                  <p className="text-[11px] font-bold uppercase text-[#888888]">
                    Total Comprado
                  </p>
                  <p className="text-2xl font-extrabold mt-1">
                    ${(profile?.totalSpent || 0).toFixed(2)}
                  </p>
                </div>
              </div>

              {(profile?.lateFees || 0) > 0 && (
                <div className="bg-red-50 border border-red-200 p-4 text-xs text-red-700 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 flex-shrink-0" />
                  <span>
                    Tienes un recargo acumulado por pago tardío de{" "}
                    <strong>${profile!.lateFees.toFixed(2)}</strong>.
                  </span>
                </div>
              )}

              <JoinerClaimsGrouped
                claims={claims}
                onOpenPayModal={() => setShowPayModal(true)}
                onOpenTransferModal={(id) => setTransferClaimId(id)}
              />
            </div>
          )}

          {activeTab === "compras" && (
            <JoinerClaimsGrouped
              claims={claims}
              onOpenPayModal={() => setShowPayModal(true)}
              onOpenTransferModal={(id) => setTransferClaimId(id)}
            />
          )}

          {activeTab === "bodega" && authUser && (
            <JoinerWarehouseShipments
              authUser={authUser}
              claims={claims}
              shipments={shipments}
              onRefresh={() => loadJoinerData(authUser, povUid)}
            />
          )}
          {activeTab === "propuestas" && (
            <JoinerGoProposals
              joinerName={profile?.name || ""}
              joinerCode={profile?.joinerCode || ""}
            />
          )}

          {activeTab === "datos" && (
            <div className="border border-[#eaeaea] p-6 space-y-3 text-xs max-w-lg">
              <h2 className="text-base font-extrabold">Información de Joiner</h2>
              <p>
                <strong>Nombre:</strong> {profile?.name}
              </p>
              <p>
                <strong>Correo:</strong> {profile?.email}
              </p>
              <p>
                <strong>WhatsApp:</strong> {profile?.whatsapp}
              </p>
              <p>
                <strong>Código Interno de Organización:</strong> {profile?.joinerCode}
              </p>
            </div>
          )}
        </main>
      </div>

      {/* MODAL REGISTRAR PAGO */}
      {showPayModal && authUser && (
        <JoinerPaymentModal
          authUser={authUser}
          claims={claims}
          onClose={() => setShowPayModal(false)}
          onSuccess={() => loadJoinerData(authUser, povUid)}
        />
      )}

      {/* MODAL CEDER ÍTEM A OTRA JOINER */}
      {transferClaimId && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleTransferClaim}
            className="bg-white border border-[#eaeaea] max-w-md w-full p-6 space-y-4 text-xs"
          >
            <div className="flex items-center gap-2 font-extrabold text-sm">
              <Repeat className="w-4 h-4 text-[#e89bb9]" />
              <span>Ceder Ítem a otra Joiner</span>
            </div>
            <p className="text-[#666666]">
              Ingresa el código interno de la joiner que recibirá este pedido (ej:{" "}
              <strong>HYU-004</strong>).
            </p>
            <input
              type="text"
              required
              value={targetJoinerCode}
              onChange={(e) => setTargetJoinerCode(e.target.value)}
              placeholder="HYU-000"
              className="w-full border border-[#dcdcdc] px-3 py-2.5 uppercase font-bold"
            />
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setTransferClaimId(null)}
                className="border border-[#eaeaea] px-4 py-2 font-bold"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={transferring}
                className="bg-[#141414] text-white px-5 py-2 font-bold uppercase"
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
