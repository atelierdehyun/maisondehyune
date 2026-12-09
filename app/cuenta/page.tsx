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
  getDoc,
  setDoc,
  updateDoc,
  collection,
  query,
  where,
  getDocs,
  addDoc,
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

  const loadJoinerData = async (
    currentUser: User,
    targetPovUid: string | null
  ) => {
    const uidToLoad = targetPovUid || currentUser.uid;

    try {
      // MODO POV ADMIN
      if (
        targetPovUid &&
        currentUser.email?.toLowerCase() === "liahwang1852@gmail.com"
      ) {
        const token = await currentUser.getIdToken();

        const res = await fetch("/api/admin/todo", {
          headers: { Authorization: `Bearer ${token}` },
          cache: "no-store",
        });

        if (res.ok) {
          const data = await res.json();
          const allUsers: JoinerProfile[] = data.users || [];

          const foundProfile =
            allUsers.find((u) => u.uid === targetPovUid) ||
            ({
              uid: targetPovUid,
              joinerCode: "HYU",
              name: "Joiner",
              email: "",
              whatsapp: "",
              role: "joiner",
              totalSpent: 0,
              lateFees: 0,
              wishlist: [],
              createdAt: new Date().toISOString(),
            } as JoinerProfile);

          setProfile(foundProfile);
          setEditName(foundProfile.name || "");
          setEditWhatsapp(foundProfile.whatsapp || "");

          const allClaims: any[] = data.claims || [];

          const userClaims = allClaims.filter(
            (c) =>
              c.userId === targetPovUid ||
              c.uid === targetPovUid ||
              (foundProfile.joinerCode &&
                c.joinerCode === foundProfile.joinerCode)
          );

          setClaims(
            userClaims.sort((a, b) =>
              (b.createdAt || "").localeCompare(a.createdAt || "")
            )
          );

          const allShips: any[] = data.shipments || [];

          const userShips = allShips.filter(
            (s) =>
              s.userId === targetPovUid ||
              s.uid === targetPovUid ||
              (foundProfile.joinerCode &&
                s.joinerCode === foundProfile.joinerCode)
          );

          setShipments(
            userShips.sort((a, b) =>
              (b.createdAt || "").localeCompare(a.createdAt || "")
            )
          );

          return;
        }
      }

      // FLUJO NORMAL DE JOINER
      const userRef = doc(firebaseDb, "users", uidToLoad);
      const userSnap = await getDoc(userRef);

      let loadedProfile: JoinerProfile;

      if (userSnap.exists()) {
        loadedProfile = userSnap.data() as JoinerProfile;
      } else {
        const allUsersSnap = await getDocs(collection(firebaseDb, "users"));
        const nextNum = String(allUsersSnap.size + 1).padStart(3, "0");

        loadedProfile = {
          uid: currentUser.uid,
          joinerCode: `HYU-${nextNum}`,
          name:
            currentUser.displayName ||
            currentUser.email?.split("@")[0] ||
            "Joiner",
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

        await setDoc(userRef, loadedProfile);
      }

      setProfile(loadedProfile);
      setEditName(loadedProfile.name || "");
      setEditWhatsapp(loadedProfile.whatsapp || "");

      // Cargar claims nuevos e históricos mediante la API.
      const token = await currentUser.getIdToken();

      const joinerUrl =
        targetPovUid &&
        currentUser.email?.toLowerCase() === "liahwang1852@gmail.com"
          ? `/api/joiner?povUid=${encodeURIComponent(targetPovUid)}`
          : "/api/joiner";

      const joinerRes = await fetch(joinerUrl, {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
      });

      if (!joinerRes.ok) {
        const payload = await joinerRes.json().catch(() => ({}));
        throw new Error(
          payload.error || "No se pudieron cargar tus pedidos."
        );
      }

      const joinerData = await joinerRes.json();

      if (joinerData.profile) {
        loadedProfile = { ...loadedProfile, ...joinerData.profile };
        setProfile(loadedProfile);
        setEditName(loadedProfile.name || "");
        setEditWhatsapp(loadedProfile.whatsapp || "");
      }

      const normalizedClaims = (
        Array.isArray(joinerData.claims) ? joinerData.claims : []
      )
        .filter(
          (claim: any) => claim && claim.status !== "Abandonado"
        )
        .map((claim: any) => ({
          ...claim,
          id: String(claim.id || claim.claimId || ""),
          userId: String(claim.userId || uidToLoad),
          joinerCode: String(
            claim.joinerCode || loadedProfile.joinerCode || ""
          ),
          joinerName: String(
            claim.joinerName || loadedProfile.name || "Joiner"
          ),
          source: claim.source === "shop" ? "shop" : "go",
          itemTitle: String(
            claim.itemTitle ||
              claim.productTitle ||
              claim.goTitle ||
              "Ítem sin nombre"
          ),
          itemImage: String(
            claim.itemImage ||
              claim.image ||
              claim.coverImage ||
              ""
          ),
          totalPrice: Number(claim.totalPrice || 0),
          amountPaid: Number(claim.amountPaid || 0),
        }))
        .filter((claim: any) => claim.id);

      const uniqueClaims = new Map<string, ClaimRecord>();

      normalizedClaims.forEach((claim: ClaimRecord) =>
        uniqueClaims.set(claim.id, claim)
      );

      setClaims(
        Array.from(uniqueClaims.values()).sort((a, b) =>
          (b.createdAt || "").localeCompare(a.createdAt || "")
        )
      );

      const [sByUid, sByUserId] = await Promise.all([
        getDocs(
          query(
            collection(firebaseDb, "shipments"),
            where("uid", "==", uidToLoad)
          )
        ),
        getDocs(
          query(
            collection(firebaseDb, "shipments"),
            where("userId", "==", uidToLoad)
          )
        ),
      ]);

      const shipsMap = new Map<string, ShipmentRequest>();

      [...sByUid.docs, ...sByUserId.docs].forEach((d) => {
        shipsMap.set(d.id, {
          id: d.id,
          ...(d.data() as Omit<ShipmentRequest, "id">),
        });
      });

      setShipments(
        Array.from(shipsMap.values()).sort((a, b) =>
          (b.createdAt || "").localeCompare(a.createdAt || "")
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
        await signInWithEmailAndPassword(
          firebaseAuth,
          loginEmail.trim(),
          loginPassword
        );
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

        await updateProfile(cred.user, {
          displayName: regName.trim(),
        });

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

        await setDoc(
          doc(firebaseDb, "users", cred.user.uid),
          newProfile
        );
      }
    } catch (err: any) {
      const code = err?.code || "";

      if (
        code.includes("invalid-credential") ||
        code.includes("wrong-password")
      ) {
        setAuthError("Correo o contraseña incorrectos.");
      } else if (code.includes("email-already-in-use")) {
        setAuthError(
          "Este correo ya está registrado. Inicia sesión."
        );
      } else if (code.includes("weak-password")) {
        setAuthError(
          "La contraseña debe tener al menos 6 caracteres."
        );
      } else {
        setAuthError(
          err?.message || "No se pudo completar el acceso."
        );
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
      setAuthError(
        "No se pudo iniciar con Google. Usa tu correo y contraseña."
      );
    }
  };

  const handleTransferClaim = async (e: React.FormEvent) => {
    e.preventDefault();

    if (
      !transferClaimId ||
      !targetJoinerCode.trim() ||
      !authUser ||
      !profile
    ) {
      return;
    }

    setTransferring(true);

    try {
      const codeUpper = targetJoinerCode.trim().toUpperCase();

      const targetSnap = await getDocs(
        query(
          collection(firebaseDb, "users"),
          where("joinerCode", "==", codeUpper)
        )
      );

      if (targetSnap.empty) {
        setBannerMsg(
          `No existe ninguna joiner con el código ${codeUpper}.`
        );
      } else {
        const targetDoc = targetSnap.docs[0];
        const targetData = targetDoc.data() as JoinerProfile;

        await addDoc(collection(firebaseDb, "transfers"), {
          claimId: transferClaimId,
          fromUid: profile.uid,
          fromCode: profile.joinerCode,
          toUid: targetDoc.id,
          toCode: codeUpper,
          toName: targetData.name,
          status: "Pendiente",
          createdAt: new Date().toISOString(),
        });

        setBannerMsg(
          `¡Solicitud de cesión enviada a ${targetData.name} (${codeUpper})! ♡`
        );
      }

      setTransferClaimId(null);
      setTargetJoinerCode("");
    } catch {
      setBannerMsg("No se pudo procesar la cesión.");
    } finally {
      setTransferring(false);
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
              {authMode === "login"
                ? "Bienvenida de vuelta ♡"
                : "Crea tu cuenta Joiner ♡"}
            </h1>

            <p className="text-xs text-[#666666]">
              Ingresa con cualquier correo (Gmail, Hotmail, Outlook,
              iCloud) o con Google.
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
                authMode === "login"
                  ? "bg-[#141414] text-white"
                  : "text-[#666666]"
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
                authMode === "register"
                  ? "bg-[#141414] text-white"
                  : "text-[#666666]"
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

          <form
            onSubmit={handleEmailAuth}
            className="space-y-3.5 text-xs"
          >
            {authMode === "register" && (
              <>
                <div>
                  <label className="block font-bold mb-1">
                    Tu nombre o apodo *
                  </label>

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
                  <label className="block font-bold mb-1">
                    WhatsApp (Ecuador)
                  </label>

                  <div className="flex items-center border border-[#dcdcdc] rounded-xl px-3 bg-[#fafafa]">
                    <Phone className="w-4 h-4 text-[#888888] mr-2" />
                    <input
                      type="tel"
                      value={regWhatsapp}
                      onChange={(e) =>
                        setRegWhatsapp(e.target.value)
                      }
                      placeholder="Ej: 0991234567"
                      className="w-full py-2.5 bg-transparent outline-none"
                    />
                  </div>
                </div>
              </>
            )}

            <div>
              <label className="block font-bold mb-1">
                Correo electrónico *
              </label>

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
              <label className="block font-bold mb-1">
                Contraseña *
              </label>

              <div className="flex items-center border border-[#dcdcdc] rounded-xl px-3 bg-[#fafafa]">
                <Lock className="w-4 h-4 text-[#888888] mr-2" />
                <input
                  type="password"
                  required
                  minLength={6}
                  value={loginPassword}
                  onChange={(e) =>
                    setLoginPassword(e.target.value)
                  }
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

  const pendingClaims = claims.filter((c) => {
    const owed = Math.max(
      0,
      Number(c.totalPrice || 0) - Number(c.amountPaid || 0)
    );

    return owed > 0 && c.status !== "Abandonado";
  });

  const totalOwed = pendingClaims.reduce(
    (acc, c) =>
      acc +
      Math.max(
        0,
        Number(c.totalPrice || 0) - Number(c.amountPaid || 0)
      ),
    0
  );

  const goClaimsCount = claims.filter(
    (c) => c.source === "go"
  ).length;

  const warehouseCount = claims.filter(
    (c) =>
      c.status === "En bodega" ||
      c.status === "Listo para envío"
  ).length;

  const copyCode = () => {
    if (!profile?.joinerCode) return;

    navigator.clipboard.writeText(profile.joinerCode);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  };

  const dmUrl = `https://wa.me/${ADMIN_WHATSAPP}?text=${encodeURIComponent(
    `¡Hola Lia! ♡ Soy ${profile?.name || "Joiner"} (${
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
                Modo Vista Admin (POV): {profile?.name} (
                {profile?.joinerCode})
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
            <button
              onClick={() => setBannerMsg("")}
              className="underline"
            >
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
                    {copiedCode ? (
                      <Check className="w-3 h-3" />
                    ) : (
                      <Copy className="w-3 h-3" />
                    )}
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

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-1 gap-1.5 pt-1">
              {[
                { id: "inicio", label: "Inicio", icon: Home },
                {
                  id: "compras",
                  label: `Mis pedidos (${claims.length})`,
                  icon: ShoppingBag,
                },
                {
                  id: "bodega",
                  label: "Warehouse & Envíos",
                  icon: Package,
                },
                {
                  id: "propuestas",
                  label: "Proponer GO",
                  icon: Sparkles,
                },
                {
                  id: "datos",
                  label: "Mi cuenta",
                  icon: UserIcon,
                },
              ].map((tab) => {
                const Icon = tab.icon;
                const active = activeTab === tab.id;

                return (
                  <button
                    key={tab.id}
                    onClick={() =>
                      setActiveTab(tab.id as JoinerTab)
                    }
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
                  Aquí puedes ver el estado de tus pedidos, GOs,
                  pagos y envíos.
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

            {activeTab === "inicio" && (
              <div className="space-y-6">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
                  <div className="bg-white border border-[#eaeaea] rounded-2xl p-4 flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-[#f9d8e6]/55 flex items-center justify-center text-[#7a2648]">
                      <ShoppingBag className="w-5 h-5" />
                    </div>
                    <div>
                      <p className="text-[11px] text-[#777777] font-medium">
                        Pedidos
                      </p>
                      <p className="text-xl font-extrabold">
                        {claims.length}
                      </p>
                    </div>
                  </div>

                  <div className="bg-white border border-[#eaeaea] rounded-2xl p-4 flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-[#d8ecfa]/65 flex items-center justify-center text-[#1e4e79]">
                      <Layers className="w-5 h-5" />
                    </div>
                    <div>
                      <p className="text-[11px] text-[#777777] font-medium">
                        GOs
                      </p>
                      <p className="text-xl font-extrabold">
                        {goClaimsCount}
                      </p>
                    </div>
                  </div>

                  <div className="bg-white border border-[#eaeaea] rounded-2xl p-4 flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-[#d7f3ea]/65 flex items-center justify-center text-[#1c5946]">
                      <Package className="w-5 h-5" />
                    </div>
                    <div>
                      <p className="text-[11px] text-[#777777] font-medium">
                        En bodega
                      </p>
                      <p className="text-xl font-extrabold">
                        {warehouseCount}
                      </p>
                    </div>
                  </div>

                  <div className="bg-white border border-[#eaeaea] rounded-2xl p-4 flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-[#f9d8e6]/55 flex items-center justify-center text-[#7a2648]">
                      <Sparkles className="w-5 h-5" />
                    </div>
                    <div>
                      <p className="text-[11px] text-[#777777] font-medium">
                        Envíos
                      </p>
                      <p className="text-xl font-extrabold">
                        {shipments.length}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="bg-white border border-[#eaeaea] rounded-2xl p-5 flex items-center justify-between gap-4">
                    <div>
                      <p className="text-xs font-extrabold text-[#444444]">
                        Mis pagos
                      </p>
                      <p className="text-[11px] text-[#888888] mt-1">
                        Total pendiente
                      </p>
                      <p className="text-2xl font-extrabold text-[#7a2648]">
                        ${totalOwed.toFixed(2)} USD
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

                  <div className="bg-white border border-[#eaeaea] rounded-2xl p-5 space-y-1.5">
                    <p className="text-xs font-extrabold text-[#444444] flex items-center gap-1.5">
                      <Bell className="w-4 h-4 text-[#e89bb9]" />
                      <span>Información y avisos</span>
                    </p>

                    <p className="text-xs text-[#666666] leading-relaxed">
                      Recuerda registrar tus comprobantes desde aquí
                      y solicitar envío antes de cumplir 30 días en
                      bodega Ecuador ♡
                    </p>
                  </div>
                </div>

                <JoinerClaimsGrouped
                  claims={claims}
                  onOpenPayment={() => setShowPayModal(true)}
                  onOpenTransfer={(id) => setTransferClaimId(id)}
                />
              </div>
            )}

            {activeTab === "compras" && (
              <JoinerClaimsGrouped
                claims={claims}
                onOpenPayment={() => setShowPayModal(true)}
                onOpenTransfer={(id) => setTransferClaimId(id)}
              />
            )}

            {activeTab === "bodega" && authUser && profile && (
              <JoinerWarehouseShipments
                uid={profile.uid || authUser.uid}
                joinerCode={profile.joinerCode || "HYU-001"}
                joinerName={profile.name || "Joiner"}
                defaultEmail={profile.email || authUser.email || ""}
                claims={claims}
                shipments={shipments}
                onRefresh={() =>
                  loadJoinerData(authUser, povUid)
                }
              />
            )}

            {activeTab === "propuestas" && (
              <JoinerGoProposals />
            )}

            {activeTab === "datos" && profile && (
              <form
                onSubmit={handleSaveProfile}
                className="bg-white border border-[#eaeaea] rounded-2xl p-6 space-y-4 text-xs max-w-lg"
              >
                <h2 className="text-base font-extrabold">
                  Mi cuenta y datos ♡
                </h2>

                <div>
                  <label className="block font-bold mb-1">
                    Código Interno de Joiner
                  </label>
                  <input
                    type="text"
                    disabled
                    value={profile.joinerCode || "HYU-001"}
                    className="w-full border border-[#eaeaea] bg-[#fafafa] rounded-xl px-3.5 py-2.5 font-extrabold text-[#7a2648]"
                  />
                </div>

                <div>
                  <label className="block font-bold mb-1">
                    Correo electrónico
                  </label>
                  <input
                    type="text"
                    disabled
                    value={profile.email || ""}
                    className="w-full border border-[#eaeaea] bg-[#fafafa] rounded-xl px-3.5 py-2.5 text-[#666666]"
                  />
                </div>

                <div>
                  <label className="block font-bold mb-1">
                    Nombre o Apodo
                  </label>
                  <input
                    type="text"
                    required
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    className="w-full border border-[#dcdcdc] rounded-xl px-3.5 py-2.5"
                  />
                </div>

                <div>
                  <label className="block font-bold mb-1">
                    WhatsApp (Ecuador)
                  </label>
                  <input
                    type="tel"
                    value={editWhatsapp}
                    onChange={(e) =>
                      setEditWhatsapp(e.target.value)
                    }
                    placeholder="0991234567"
                    className="w-full border border-[#dcdcdc] rounded-xl px-3.5 py-2.5"
                  />
                </div>

                <button
                  type="submit"
                  disabled={savingProfile}
                  className="bg-[#141414] text-white rounded-xl px-6 py-3 font-extrabold uppercase tracking-wider"
                >
                  {savingProfile
                    ? "Guardando..."
                    : "Guardar mis datos ♡"}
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
              Ingresa el código HYU de la joiner que recibirá este
              pedido (ej: <strong>HYU-004</strong>).
            </p>

            <input
              type="text"
              required
              value={targetJoinerCode}
              onChange={(e) =>
                setTargetJoinerCode(e.target.value)
              }
              placeholder="HYU-000"
              className="w-full border border-[#dcdcdc] rounded-xl px-3.5 py-2.5 uppercase font-bold"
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
                {transferring
                  ? "Enviando..."
                  : "Enviar Cesión"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
