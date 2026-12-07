"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  User,
} from "firebase/auth";
import { collection, query, where, getDocs } from "firebase/firestore";
import { firebaseAuth, firebaseDb } from "@/lib/firebaseClient";
import {
  JoinerProfile,
  ClaimRecord,
  SHIPPING_RATES,
  ShippingZone,
  getWarehouseDaysLeft,
} from "@/lib/types";
import {
  Shield,
  CreditCard,
  Truck,
  AlertCircle,
  Send,
  ArrowRightLeft,
  LogOut,
  Sparkles,
  CheckCircle2,
  Clock,
} from "lucide-react";

export default function CuentaPage() {
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<JoinerProfile | null>(null);
  const [claims, setClaims] = useState<ClaimRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const [isRegisterMode, setIsRegisterMode] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [authError, setAuthError] = useState("");

  const [showBanks, setShowBanks] = useState(false);
  const [activeModal, setActiveModal] = useState<"payment" | "shipment" | "transfer" | null>(null);
  const [selectedClaimIds, setSelectedClaimIds] = useState<string[]>([]);

  const [receiptNumber, setReceiptNumber] = useState("");
  const [payerName, setPayerName] = useState("");
  const [paymentAmount, setPaymentAmount] = useState("");
  const [isInstallment, setIsInstallment] = useState(false);
  const [receiptImageUrl, setReceiptImageUrl] = useState("");
  const [actionMessage, setActionMessage] = useState("");

  const [shipZone, setShipZone] = useState<ShippingZone>("Quito");
  const [waitForAll, setWaitForAll] = useState(false);
  const [sharedWithCode, setSharedWithCode] = useState("");
  const [recipientName, setRecipientName] = useState("");
  const [cedula, setCedula] = useState("");
  const [shipPhone, setShipPhone] = useState("");
  const [shipAddress, setShipAddress] = useState("");
  const [shipNotes, setShipNotes] = useState("");

  const [transferClaimId, setTransferClaimId] = useState("");
  const [transferTargetCode, setTransferTargetCode] = useState("");

    useEffect(() => {
    const unsub = onAuthStateChanged(firebaseAuth, async (user) => {
      setAuthUser(user);
      if (user) {
        if (user.email?.toLowerCase() === "liahwang1852@gmail.com") {
          window.location.href = "/admin";
          return;
        }
        await loadJoinerData(user);
      } else {

        setProfile(null);
        setClaims([]);
      }
      setLoading(false);
    });
    return () => unsub();
  }, []);

  const loadJoinerData = async (user: User) => {
    const token = await user.getIdToken();
    const res = await fetch("/api/joiner", {
      headers: { Authorization: `Bearer ${token}` },
    });
    const data = await res.json();
    if (data.profile) {
      setProfile(data.profile);
      const q = query(collection(firebaseDb, "claims"), where("userId", "==", user.uid));
      const snap = await getDocs(q);
      const list = snap.docs.map((d) => ({ id: d.id, ...d.data() } as ClaimRecord));
      setClaims(list);
    }
  };

  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError("");
    try {
      if (isRegisterMode) {
        if (!name.trim() || !whatsapp.trim()) {
          setAuthError("Ingresa tu nombre completo y tu WhatsApp.");
          return;
        }
        const cred = await createUserWithEmailAndPassword(firebaseAuth, email, password);
        const token = await cred.user.getIdToken();
        await fetch("/api/joiner", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ name, whatsapp }),
        });
        await loadJoinerData(cred.user);
      } else {
        await signInWithEmailAndPassword(firebaseAuth, email, password);
      }
    } catch (err: any) {
      setAuthError(err?.message || "No se pudo iniciar sesión. Revisa tus datos.");
    }
  };

  const handleGoogleLogin = async () => {
    setAuthError("");
    try {
      const provider = new GoogleAuthProvider();
      await signInWithPopup(firebaseAuth, provider);
    } catch (err: any) {
      setAuthError("Error al conectar con Google.");
    }
  };

  const handleCompleteGoogleProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authUser || !name.trim() || !whatsapp.trim()) return;
    const token = await authUser.getIdToken();
    await fetch("/api/joiner", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ name, whatsapp }),
    });
    await loadJoinerData(authUser);
  };

  const shopDebt = claims
    .filter((c) => c.source === "shop" && c.status !== "Abandonado")
    .reduce((acc, c) => acc + Math.max(0, c.totalPrice - c.amountPaid), 0);

  const goDebt = claims
    .filter((c) => c.source === "go" && c.status !== "Abandonado")
    .reduce((acc, c) => acc + Math.max(0, c.totalPrice - c.amountPaid), 0);

  const urgentItems = claims.filter(
    (c) =>
      (c.status === "Pendiente de pago" || c.status === "Pagado parcial") &&
      c.totalPrice > c.amountPaid
  );

  if (loading) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center text-xs uppercase tracking-widest text-[#888888]">
        Cargando tu espacio en hyuneatelier...
      </div>
    );
  }
  if (!authUser) {
    return (
      <div className="max-w-md mx-auto px-4 py-16">
        <div className="border border-[#eaeaea] bg-white p-8 space-y-6">
          <div className="text-center space-y-1.5">
            <span className="badge-pink text-[10px] font-bold uppercase tracking-widest px-2.5 py-0.5">
              JOINER DESK · ECUADOR
            </span>
            <h1 className="text-2xl font-extrabold tracking-tight pt-1">
              {isRegisterMode ? "Crear Cuenta de Joiner ♡" : "Iniciar Sesión ♡"}
            </h1>
            <p className="text-xs text-[#666666]">
              {isRegisterMode
                ? "Recibirás tu código único HYU-XXX al instante."
                : "Accede a tus GOs, pagos, bodega y envíos."}
            </p>
          </div>

          {authError && (
            <div className="bg-[#f9d8e6]/50 text-[#7a2648] text-xs p-3 border border-[#f9d8e6]">
              {authError}
            </div>
          )}

          <form onSubmit={handleEmailAuth} className="space-y-4">
            {isRegisterMode && (
              <>
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider mb-1">
                    Nombre y Apellido
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Ej: Camila Pérez"
                    className="w-full border border-[#dcdcdc] px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#6ba5d6]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider mb-1">
                    Teléfono WhatsApp (Ecuador)
                  </label>
                  <input
                    type="tel"
                    required
                    value={whatsapp}
                    onChange={(e) => setWhatsapp(e.target.value)}
                    placeholder="Ej: 0991234567"
                    className="w-full border border-[#dcdcdc] px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#6ba5d6]"
                  />
                </div>
              </>
            )}

            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider mb-1">
                Correo Electrónico
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="tucorreo@ejemplo.com"
                className="w-full border border-[#dcdcdc] px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#6ba5d6]"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider mb-1">
                Contraseña
              </label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full border border-[#dcdcdc] px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#6ba5d6]"
              />
            </div>

            <button
              type="submit"
              className="w-full bg-[#f9d8e6] hover:bg-[#f2c4d8] text-[#7a2648] font-bold text-xs uppercase tracking-widest py-3.5 transition-colors"
            >
              {isRegisterMode ? "Registrarme y obtener mi código" : "Ingresar"}
            </button>
          </form>

          <div className="relative flex py-1 items-center">
            <div className="flex-grow border-t border-[#eaeaea]" />
            <span className="flex-shrink mx-3 text-[10px] uppercase text-[#999999]">o</span>
            <div className="flex-grow border-t border-[#eaeaea]" />
          </div>

          <button
            type="button"
            onClick={handleGoogleLogin}
            className="w-full border border-[#dcdcdc] hover:border-[#141414] bg-white py-3 text-xs font-bold uppercase tracking-wider transition-colors"
          >
            Continuar con Google
          </button>

          <p className="text-center text-xs text-[#666666]">
            {isRegisterMode ? "¿Ya tienes cuenta?" : "¿Aún no tienes código de joiner?"}{" "}
            <button
              type="button"
              onClick={() => setIsRegisterMode(!isRegisterMode)}
              className="font-bold text-[#141414] underline"
            >
              {isRegisterMode ? "Inicia sesión" : "Regístrate aquí"}
            </button>
          </p>
        </div>
      </div>
    );
  }
  if (!profile) {
    return (
      <div className="max-w-md mx-auto px-4 py-16">
        <form
          onSubmit={handleCompleteGoogleProfile}
          className="border border-[#eaeaea] bg-white p-8 space-y-4"
        >
          <span className="badge-mint text-[10px] font-bold uppercase px-2 py-0.5">
            ÚLTIMO PASO
          </span>
          <h1 className="text-xl font-extrabold">Activa tu Código de Joiner ♡</h1>
          <p className="text-xs text-[#666666]">
            Necesitamos tu nombre y WhatsApp para asignarte tu código único HYU-XXX y
            enviarte avisos de tus pedidos.
          </p>
          <div>
            <label className="block text-[11px] font-bold uppercase mb-1">
              Nombre Completo
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full border border-[#dcdcdc] px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold uppercase mb-1">
              WhatsApp (Ecuador)
            </label>
            <input
              type="tel"
              required
              value={whatsapp}
              onChange={(e) => setWhatsapp(e.target.value)}
              placeholder="0991234567"
              className="w-full border border-[#dcdcdc] px-3 py-2 text-sm"
            />
          </div>
          <button
            type="submit"
            className="w-full bg-[#141414] text-white text-xs font-bold uppercase tracking-widest py-3.5"
          >
            Generar mi código HYU
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-8 py-10 space-y-10">
      <div className="border border-[#eaeaea] bg-[#fafafa] p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="bg-[#141414] text-white text-xs font-extrabold px-3 py-1 tracking-wider">
              {profile.joinerCode}
            </span>
            <span className="badge-mint text-[10px] font-bold uppercase px-2.5 py-1">
              JOINER VERIFICADA
            </span>
            {profile.role === "admin" && (
              <Link
                href="/admin"
                className="bg-[#f9d8e6] text-[#7a2648] text-[10px] font-extrabold uppercase px-3 py-1 flex items-center gap-1 hover:opacity-85"
              >
                <Shield className="w-3.5 h-3.5" />
                <span>ABRIR PANEL DE ADMIN</span>
              </Link>
            )}
          </div>

          <h1 className="text-2xl sm:text-3xl font-extrabold pt-1">
            Hola, {profile.name} ♡
          </h1>
          <p className="text-xs text-[#666666]">
            {profile.email} · WhatsApp: <strong>{profile.whatsapp}</strong>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={() => setShowBanks(!showBanks)}
            className="border border-[#eaeaea] bg-white hover:border-[#141414] px-4 py-2.5 text-xs font-bold uppercase tracking-wider flex items-center gap-1.5"
          >
            <CreditCard className="w-4 h-4 text-[#6ba5d6]" />
            <span>Datos Bancarios</span>
          </button>

          <button
            onClick={() => {
              setSelectedClaimIds(urgentItems.map((i) => i.id));
              setActiveModal("payment");
            }}
            className="bg-[#f9d8e6] hover:bg-[#f2c4d8] text-[#7a2648] px-4 py-2.5 text-xs font-bold uppercase tracking-wider flex items-center gap-1.5"
          >
            <Sparkles className="w-4 h-4" />
            <span>Registrar Pago</span>
          </button>

          <button
            onClick={() => setActiveModal("shipment")}
            className="bg-[#d7f3ea] hover:bg-[#c3eadc] text-[#1c5946] px-4 py-2.5 text-xs font-bold uppercase tracking-wider flex items-center gap-1.5"
          >
            <Truck className="w-4 h-4" />
            <span>Solicitar Envío</span>
          </button>

          <button
            onClick={() => signOut(firebaseAuth)}
            className="p-2.5 border border-[#eaeaea] bg-white text-[#777777] hover:text-[#141414]"
            title="Cerrar sesión"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>

      {showBanks && (
        <div className="border border-[#d8ecfa] bg-[#d8ecfa]/20 p-6 grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          <div>
            <p className="font-extrabold text-sm text-[#1e4e79]">Banco Pichincha · Ahorros</p>
            <p className="mt-1">Cuenta: 0000000000 · Titular: Hyuneatelier</p>
          </div>
          <div>
            <p className="font-extrabold text-sm text-[#1c5946]">
              Banco Guayaquil / Produbanco · Ahorros
            </p>
            <p className="mt-1">Cuenta: 0000000000 · Titular: Hyuneatelier</p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="border border-[#eaeaea] p-6">
          <span className="badge-pink text-[10px] font-bold uppercase px-2 py-0.5">
            SALDO PENDIENTE EN GOs
          </span>
          <p className="text-3xl font-extrabold mt-2">${goDebt.toFixed(2)}</p>
          <p className="text-[11px] text-[#777777] mt-1">
            Preórdenes y compras grupales en curso
          </p>
        </div>

        <div className="border border-[#eaeaea] p-6">
          <span className="badge-mint text-[10px] font-bold uppercase px-2 py-0.5">
            SALDO PENDIENTE EN SHOP
          </span>
          <p className="text-3xl font-extrabold mt-2">${shopDebt.toFixed(2)}</p>
          <p className="text-[11px] text-[#777777] mt-1">
            Photocards y merch en stock Ecuador
          </p>
        </div>

        <div className="border border-[#eaeaea] p-6">
          <span className="badge-sky text-[10px] font-bold uppercase px-2 py-0.5">
            RECARGOS / MULTAS ATRASO
          </span>
          <p className="text-3xl font-extrabold mt-2">
            ${(profile.lateFees || 0).toFixed(2)}
          </p>
          <p className="text-[11px] text-[#777777] mt-1">
            Acumulado por pagos fuera de fecha límite
          </p>
        </div>
      </div>

      {urgentItems.length > 0 && (
        <div className="border border-[#f9d8e6] bg-[#f9d8e6]/20 p-5 space-y-3">
          <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[#7a2648]">
            <AlertCircle className="w-4 h-4" />
            <span>Tienes {urgentItems.length} ítem(s) con saldo pendiente por cubrir</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {urgentItems.map((item) => (
              <div
                key={item.id}
                className="bg-white border border-[#eaeaea] p-3 flex items-center gap-3"
              >
                <img
                  src={item.itemImage}
                  alt={item.itemTitle}
                  className="w-12 h-12 object-cover border border-[#eaeaea]"
                />
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold truncate">{item.itemTitle}</p>
                  <p className="text-[11px] text-[#7a2648] font-semibold">
                    Falta: ${(item.totalPrice - item.amountPaid).toFixed(2)}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
      <div className="space-y-4">
        <div className="flex items-center justify-between border-b border-[#eaeaea] pb-3">
          <h2 className="text-xl font-bold">Mis Compras y Group Orders ({claims.length})</h2>
          <div className="flex gap-3 text-xs font-bold">
            <Link href="/gos" className="text-[#6ba5d6] hover:underline">
              + Unirme a un GO
            </Link>
            <Link href="/tienda" className="text-[#68b89e] hover:underline">
              + Ir a la Tienda
            </Link>
          </div>
        </div>

        {claims.length === 0 ? (
          <div className="border border-[#eaeaea] bg-[#fafafa] p-10 text-center text-sm text-[#666666]">
            Aún no tienes pedidos ni claims registrados en tu cuenta.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {claims.map((claim) => {
              const progress = Math.min(
                100,
                Math.round((claim.amountPaid / Math.max(1, claim.totalPrice)) * 100)
              );
              const warehouse = getWarehouseDaysLeft(claim.arrivedAtWarehouse);

              return (
                <div
                  key={claim.id}
                  className="border border-[#eaeaea] bg-white p-5 flex gap-4 items-start"
                >
                  <img
                    src={claim.itemImage}
                    alt={claim.itemTitle}
                    className="w-20 h-24 object-cover border border-[#eaeaea] flex-shrink-0"
                  />
                  <div className="flex-1 min-w-0 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`${
                          claim.source === "go" ? "badge-pink" : "badge-mint"
                        } text-[9px] font-bold uppercase px-2 py-0.5`}
                      >
                        {claim.source === "go" ? "GROUP ORDER" : "SHOP ECUADOR"}
                      </span>
                      <span className="text-[10px] font-bold uppercase text-[#555555]">
                        {warehouse.isAbandoned ? "ABANDONADO (+30 DÍAS)" : claim.status}
                      </span>
                    </div>

                    <h3 className="text-sm font-bold leading-snug">{claim.itemTitle}</h3>

                    <div>
                      <div className="flex justify-between text-[11px] mb-1">
                        <span>
                          Pagado: <strong>${claim.amountPaid.toFixed(2)}</strong> / $
                          {claim.totalPrice.toFixed(2)}
                        </span>
                        <span className="font-bold">{progress}%</span>
                      </div>
                      <div className="w-full h-2 bg-[#f0f0f0] overflow-hidden">
                        <div
                          className="h-full bg-[#68b89e] transition-all"
                          style={{ width: `${progress}%` }}
                        />
                      </div>
                    </div>

                    {claim.arrivedAtWarehouse && !warehouse.isAbandoned && (
                      <p className="text-[11px] text-[#1e4e79] flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        <span>
                          En bodega: te quedan <strong>{warehouse.daysLeft} días</strong>{" "}
                          para pedir envío.
                        </span>
                      </p>
                    )}

                    <div className="pt-1 flex flex-wrap items-center gap-3 text-[11px] font-bold">
                      {claim.source === "go" && claim.goId && (
                        <Link
                          href={`/gos/${claim.goId}`}
                          className="text-[#6ba5d6] hover:underline"
                        >
                          Abrir Sala del GO →
                        </Link>
                      )}
                      {!warehouse.isAbandoned && claim.status !== "Enviado" && (
                        <button
                          onClick={() => {
                            setTransferClaimId(claim.id);
                            setActiveModal("transfer");
                          }}
                          className="text-[#777777] hover:text-[#141414] flex items-center gap-1"
                        >
                          <ArrowRightLeft className="w-3 h-3" />
                          <span>Ceder ítem</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
      {activeModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white border border-[#eaeaea] max-w-lg w-full max-h-[90vh] overflow-y-auto p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-[#eaeaea] pb-3">
              <h3 className="text-base font-extrabold uppercase tracking-wider">
                {activeModal === "payment" && "Registrar Pago (Comprobante Único)"}
                {activeModal === "shipment" && "Solicitar Envío Ecuador"}
                {activeModal === "transfer" && "Ceder Ítem a otra Joiner"}
              </h3>
              <button
                onClick={() => {
                  setActiveModal(null);
                  setActionMessage("");
                }}
                className="text-xs font-bold text-[#888888] hover:text-[#141414]"
              >
                CERRAR ✕
              </button>
            </div>

            {actionMessage && (
              <div className="bg-[#d7f3ea] text-[#1c5946] p-3 text-xs font-semibold flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4" />
                <span>{actionMessage}</span>
              </div>
            )}

            {activeModal === "payment" && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!authUser) return;
                  const token = await authUser.getIdToken();
                  const res = await fetch("/api/payments", {
                    method: "POST",
                    headers: {
                      "Content-Type": "application/json",
                      Authorization: `Bearer ${token}`,
                    },
                    body: JSON.stringify({
                      receiptNumber,
                      payerName,
                      amount: Number(paymentAmount),
                      isInstallment,
                      claimIds: selectedClaimIds,
                      receiptImage: receiptImageUrl,
                    }),
                  });
                  const data = await res.json();
                  if (!res.ok) {
                    setActionMessage(`Error: ${data.error}`);
                  } else {
                    setActionMessage(
                      "Comprobante enviado correctamente. Queda pendiente de aprobación."
                    );
                  }
                }}
                className="space-y-3 text-xs"
              >
                <div>
                  <label className="font-bold block mb-1">
                    Selecciona los ítems que cubre este pago:
                  </label>
                  <div className="max-h-32 overflow-y-auto border border-[#eaeaea] p-2 space-y-1.5">
                    {urgentItems.map((it) => (
                      <label key={it.id} className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={selectedClaimIds.includes(it.id)}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setSelectedClaimIds([...selectedClaimIds, it.id]);
                            } else {
                              setSelectedClaimIds(
                                selectedClaimIds.filter((id) => id !== it.id)
                              );
                            }
                          }}
                        />
                        <span>
                          {it.itemTitle} (Falta $
                          {(it.totalPrice - it.amountPaid).toFixed(2)})
                        </span>
                      </label>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="font-bold block mb-1">
                      N° de Comprobante (Único)
                    </label>
                    <input
                      type="text"
                      required
                      value={receiptNumber}
                      onChange={(e) => setReceiptNumber(e.target.value)}
                      placeholder="Ej: 09482716"
                      className="w-full border border-[#dcdcdc] px-3 py-2"
                    />
                  </div>
                  <div>
                    <label className="font-bold block mb-1">Monto Transferido ($)</label>
                    <input
                      type="number"
                      step="0.01"
                      required
                      value={paymentAmount}
                      onChange={(e) => setPaymentAmount(e.target.value)}
                      placeholder="15.00"
                      className="w-full border border-[#dcdcdc] px-3 py-2"
                    />
                  </div>
                </div>

                <div>
                  <label className="font-bold block mb-1">
                    Nombre de quien realizó la transferencia
                  </label>
                  <input
                    type="text"
                    required
                    value={payerName}
                    onChange={(e) => setPayerName(e.target.value)}
                    placeholder="Titular de la cuenta bancaria"
                    className="w-full border border-[#dcdcdc] px-3 py-2"
                  />
                </div>

                <div>
                  <label className="font-bold block mb-1">
                    Enlace o foto del comprobante
                  </label>
                  <input
                    type="url"
                    required
                    value={receiptImageUrl}
                    onChange={(e) => setReceiptImageUrl(e.target.value)}
                    placeholder="https://..."
                    className="w-full border border-[#dcdcdc] px-3 py-2"
                  />
                </div>

                <label className="flex items-center gap-2 pt-1">
                  <input
                    type="checkbox"
                    checked={isInstallment}
                    onChange={(e) => setIsInstallment(e.target.checked)}
                  />
                  <span>Este pago corresponde a un abono parcial</span>
                </label>

                <button
                  type="submit"
                  className="w-full bg-[#141414] text-white font-bold uppercase tracking-widest py-3 flex items-center justify-center gap-2"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Enviar Comprobante</span>
                </button>
              </form>
            )}
            {activeModal === "shipment" && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!authUser) return;
                  const token = await authUser.getIdToken();
                  const res = await fetch("/api/shipments", {
                    method: "POST",
                    headers: {
                      "Content-Type": "application/json",
                      Authorization: `Bearer ${token}`,
                    },
                    body: JSON.stringify({
                      claimIds: selectedClaimIds,
                      waitForAll,
                      zone: shipZone,
                      shippingCost: SHIPPING_RATES[shipZone],
                      sharedWithCode,
                      recipientName,
                      cedula,
                      phone: shipPhone,
                      address: shipAddress,
                      notes: shipNotes,
                    }),
                  });
                  if (res.ok) {
                    setActionMessage("Solicitud de envío registrada correctamente.");
                  }
                }}
                className="space-y-3 text-xs"
              >
                <div>
                  <label className="font-bold block mb-1">Zona y Tarifa de Envío:</label>
                  <select
                    value={shipZone}
                    onChange={(e) => setShipZone(e.target.value as ShippingZone)}
                    className="w-full border border-[#dcdcdc] px-3 py-2"
                  >
                    <option value="Quito">Quito — $3.50</option>
                    <option value="Provincia">Provincia — $6.50</option>
                    <option value="Selva">Selva / Oriente — $7.50</option>
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <input
                    type="text"
                    required
                    placeholder="Nombre completo quien retira"
                    value={recipientName}
                    onChange={(e) => setRecipientName(e.target.value)}
                    className="border border-[#dcdcdc] px-3 py-2"
                  />
                  <input
                    type="text"
                    required
                    placeholder="Cédula de identidad"
                    value={cedula}
                    onChange={(e) => setCedula(e.target.value)}
                    className="border border-[#dcdcdc] px-3 py-2"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <input
                    type="tel"
                    required
                    placeholder="Teléfono de contacto"
                    value={shipPhone}
                    onChange={(e) => setShipPhone(e.target.value)}
                    className="border border-[#dcdcdc] px-3 py-2"
                  />
                  <input
                    type="text"
                    placeholder="Código envío compartido (ej: HYU-012)"
                    value={sharedWithCode}
                    onChange={(e) => setSharedWithCode(e.target.value)}
                    className="border border-[#dcdcdc] px-3 py-2"
                  />
                </div>

                <input
                  type="text"
                  required
                  placeholder="Dirección exacta (Ciudad, sector, calles, referencia)"
                  value={shipAddress}
                  onChange={(e) => setShipAddress(e.target.value)}
                  className="w-full border border-[#dcdcdc] px-3 py-2"
                />

                <input
                  type="text"
                  placeholder="Notas especiales (opcional)"
                  value={shipNotes}
                  onChange={(e) => setShipNotes(e.target.value)}
                  className="w-full border border-[#dcdcdc] px-3 py-2"
                />

                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={waitForAll}
                    onChange={(e) => setWaitForAll(e.target.checked)}
                  />
                  <span>Esperar a que lleguen todos mis ítems pendientes</span>
                </label>

                <button
                  type="submit"
                  className="w-full bg-[#141414] text-white font-bold uppercase tracking-widest py-3"
                >
                  Confirmar Solicitud de Envío (${SHIPPING_RATES[shipZone].toFixed(2)})
                </button>
              </form>
            )}

            {activeModal === "transfer" && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!authUser) return;
                  const token = await authUser.getIdToken();
                  const res = await fetch("/api/claims/transfer", {
                    method: "POST",
                    headers: {
                      "Content-Type": "application/json",
                      Authorization: `Bearer ${token}`,
                    },
                    body: JSON.stringify({
                      claimId: transferClaimId,
                      targetJoinerCode: transferTargetCode.trim().toUpperCase(),
                    }),
                  });
                  const data = await res.json();
                  setActionMessage(
                    res.ok
                      ? "Solicitud de cesión enviada. La otra joiner debe aceptarla."
                      : `Error: ${data.error}`
                  );
                }}
                className="space-y-3 text-xs"
              >
                <p className="text-[#666666]">
                  Ingresa el código único de la joiner a quien cederás este ítem. El cambio
                  se aplicará cuando ella lo acepte.
                </p>
                <input
                  type="text"
                  required
                  placeholder="Código de la joiner (Ej: HYU-005)"
                  value={transferTargetCode}
                  onChange={(e) => setTransferTargetCode(e.target.value)}
                  className="w-full border border-[#dcdcdc] px-3 py-2 uppercase"
                />
                <button
                  type="submit"
                  className="w-full bg-[#141414] text-white font-bold uppercase tracking-widest py-3"
                >
                  Enviar Solicitud de Cesión
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
