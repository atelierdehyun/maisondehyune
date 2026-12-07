"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { onAuthStateChanged, User } from "firebase/auth";
import {
  doc,
  getDoc,
  collection,
  query,
  where,
  getDocs,
  updateDoc,
  arrayUnion,
} from "firebase/firestore";
import { firebaseAuth, firebaseDb } from "@/lib/firebaseClient";
import type { GroupOrder, ClaimRecord, JoinerProfile } from "@/lib/types";
import {
  Clock,
  Share2,
  Check,
  Lock,
  Sparkles,
  CheckCircle2,
  ImagePlus,
  Users,
} from "lucide-react";

export default function GoDetailClient({ goId }: { goId: string }) {
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<JoinerProfile | null>(null);
  const [go, setGo] = useState<GroupOrder | null>(null);
  const [goClaims, setGoClaims] = useState<ClaimRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const [copied, setCopied] = useState(false);
  const [claimingVariantId, setClaimingVariantId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState("");

  // Controles rápidos de Admin dentro de la sala del GO
  const [updateText, setUpdateText] = useState("");
  const [updateImage, setUpdateImage] = useState("");

  useEffect(() => {
    const unsub = onAuthStateChanged(firebaseAuth, async (user) => {
      setAuthUser(user);
      if (user) {
        const uSnap = await getDoc(doc(firebaseDb, "users", user.uid));
        if (uSnap.exists()) setProfile(uSnap.data() as JoinerProfile);
      } else {
        setProfile(null);
      }
    });
    loadGoData();
    return () => unsub();
  }, [goId]);

    const loadGoData = async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/gos/${goId}`, { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setGo(data.go || null);
        setGoClaims(Array.isArray(data.claims) ? data.claims : []);
      } else {
        setGo(null);
      }
    } finally {
      setLoading(false);
    }
  };


  const handleClaim = async (variantId: string) => {
    if (!authUser) {
      setFeedback("Inicia sesión en Mi Cuenta para hacer claim al instante.");
      return;
    }
    setClaimingVariantId(variantId);
    setFeedback("");
    try {
      const token = await authUser.getIdToken();
      const res = await fetch("/api/gos/claim", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ goId, variantId }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback(`Error: ${data.error}`);
      } else {
        setFeedback("¡Claim realizado! Ya pasaste a la lista y se desbloqueó tu sala privada.");
        await loadGoData();
      }
    } finally {
      setClaimingVariantId(null);
    }
  };

    const handlePostUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!go || !updateText.trim() || !authUser) return;
    const token = await authUser.getIdToken();
    await fetch(`/api/gos/${go.id}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        text: updateText.trim(),
        image: updateImage.trim(),
      }),
    });
    setUpdateText("");
    setUpdateImage("");
    await loadGoData();
  };

  if (loading) {
    return (
      <div className="py-20 text-center text-xs uppercase tracking-widest text-[#888888]">
        Cargando detalles del Group Order...
      </div>
    );
  }

  if (!go) {
    return (
      <div className="max-w-xl mx-auto py-20 text-center space-y-3">
        <p className="text-lg font-bold">Group Order no encontrado</p>
        <Link href="/gos" className="text-xs underline">
          Volver a todos los GOs
        </Link>
      </div>
    );
  }

    const isJoined =
    authUser?.email?.toLowerCase() === "liahwang1852@gmail.com" ||
    profile?.role === "admin" ||
    (authUser && goClaims.some((c) => c.userId === authUser.uid));


  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-8 py-10 space-y-12">
      <div className="grid grid-cols-1 md:grid-cols-12 gap-8 items-start">
                <div className="md:col-span-5 border border-[#eaeaea] bg-[#fafafa] p-3 flex items-center justify-center">
          <img
            src={go.coverImage}
            alt={go.title}
            className="w-full h-auto max-h-[520px] object-contain"
          />
        </div>


        <div className="md:col-span-7 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="badge-pink text-[10px] font-extrabold uppercase px-2.5 py-1">
                {go.group}
              </span>
              <span className="badge-mint text-[10px] font-extrabold uppercase px-2.5 py-1">
                {go.status}
              </span>
            </div>

            <button
              onClick={() => {
                navigator.clipboard.writeText(window.location.href);
                setCopied(true);
                setTimeout(() => setCopied(false), 2000);
              }}
              className="border border-[#eaeaea] hover:border-[#141414] px-3.5 py-1.5 text-xs font-bold flex items-center gap-1.5"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-[#1c5946]" /> : <Share2 className="w-3.5 h-3.5" />}
              <span>{copied ? "Enlace copiado" : "Compartir GO"}</span>
            </button>
          </div>

          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">{go.title}</h1>
          <p className="text-sm text-[#555555] leading-relaxed whitespace-pre-line">
            {go.description}
          </p>

          <div className="border-2 border-[#f9d8e6] bg-[#f9d8e6]/25 p-4 flex items-center justify-between">
            <div className="flex items-center gap-2 text-[#7a2648]">
              <Clock className="w-5 h-5" />
              <span className="text-xs font-extrabold uppercase tracking-wider">
                Fecha Límite de Claim / Pago
              </span>
            </div>
            <span className="text-lg sm:text-xl font-black text-[#7a2648]">
              {new Date(go.deadline).toLocaleDateString("es-EC", {
                day: "2-digit",
                month: "long",
                year: "numeric",
              })}
            </span>
          </div>

          {feedback && (
            <div className="bg-[#d7f3ea] border border-[#68b89e] text-[#1c5946] p-3.5 text-xs font-bold flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
              <span>{feedback}</span>
            </div>
          )}

          <div className="space-y-3 pt-2">
            <h2 className="text-xs font-extrabold uppercase tracking-widest text-[#777777]">
              Selecciona tu ítem / integrante para hacer Claim
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {go.items?.map((variant) => {
                const out = (variant.stock || 0) <= 0;
                return (
                  <div
                    key={variant.id}
                    className="border border-[#eaeaea] p-3.5 flex items-center justify-between gap-3 bg-white"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      {variant.image && (
                        <img
                          src={variant.image}
                          alt={variant.label}
                          className="w-12 h-12 object-cover border border-[#eaeaea] flex-shrink-0"
                        />
                      )}
                                            <div className="min-w-0">
                        <p className="text-xs font-extrabold leading-snug text-[#141414]">
                          {variant.label}
                        </p>
                        <p className="text-sm font-extrabold text-[#7a2648]">

                          ${variant.price.toFixed(2)}
                        </p>
                        <p className="text-[10px] text-[#777777]">
                          {out ? "Sin cupos" : `${variant.stock} cupo(s) disp.`}
                        </p>
                      </div>
                    </div>

                    <button
                      disabled={out || go.status !== "Abierto" || claimingVariantId === variant.id}
                      onClick={() => handleClaim(variant.id)}
                      className={`px-4 py-2 text-[11px] font-bold uppercase tracking-wider flex-shrink-0 ${
                        out || go.status !== "Abierto"
                          ? "bg-[#f0f0f0] text-[#999999] cursor-not-allowed"
                          : "bg-[#141414] text-white hover:bg-[#333333]"
                      }`}
                    >
                      {out ? "Agotado" : "Claim"}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
      <section className="border-t border-[#eaeaea] pt-10">
        {!isJoined ? (
          <div className="border border-[#eaeaea] bg-[#fafafa] p-10 text-center space-y-2">
            <Lock className="w-6 h-6 mx-auto text-[#888888]" />
            <h3 className="text-base font-extrabold">Sala Privada de Participantes</h3>
            <p className="text-xs text-[#666666] max-w-md mx-auto">
              Solo las joiners que reclamen un cupo en este GO (y la administradora) pueden
              ver las pruebas de compra (proofs), llegadas, anuncios especiales y la lista
              de participantes.
            </p>
          </div>
        ) : (
          <div className="space-y-8">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="badge-sky text-[10px] font-extrabold uppercase px-2.5 py-0.5">
                  ACCESO EXCLUSIVO · PARTICIPANTES DEL GO
                </span>
                <h2 className="text-2xl font-extrabold mt-1">
                  Sala Privada del Pedido ♡
                </h2>
              </div>
              <Link
                href="/cuenta"
                className="bg-[#f9d8e6] text-[#7a2648] px-4 py-2 text-xs font-bold uppercase tracking-wider"
              >
                Ir a Pagar en mi Joiner Desk →
              </Link>
            </div>

                        {(profile?.role === "admin" ||
              authUser?.email?.toLowerCase() === "liahwang1852@gmail.com") && (
              <form
                onSubmit={handlePostUpdate}

                className="border border-[#d8ecfa] bg-[#d8ecfa]/20 p-5 space-y-3 text-xs"
              >
                <p className="font-extrabold uppercase tracking-wider text-[#1e4e79] flex items-center gap-1.5">
                  <ImagePlus className="w-4 h-4" />
                  <span>Publicar Anuncio o Proof de Compra/Llegada en esta Sala</span>
                </p>
                <textarea
                  required
                  rows={2}
                  value={updateText}
                  onChange={(e) => setUpdateText(e.target.value)}
                  placeholder="Ej: ¡Ya compramos en Weverse Corea! Aquí está el proof..."
                  className="w-full bg-white border border-[#dcdcdc] p-3"
                />
                <div className="flex flex-col sm:flex-row gap-3">
                  <input
                    type="url"
                    value={updateImage}
                    onChange={(e) => setUpdateImage(e.target.value)}
                    placeholder="URL de la foto proof (opcional)"
                    className="flex-1 bg-white border border-[#dcdcdc] px-3 py-2"
                  />
                  <button
                    type="submit"
                    className="bg-[#141414] text-white font-bold uppercase tracking-wider px-6 py-2.5"
                  >
                    Publicar en Sala
                  </button>
                </div>
              </form>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
              <div className="lg:col-span-7 space-y-4">
                <h3 className="text-sm font-extrabold uppercase tracking-wider flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-[#e89bb9]" />
                  <span>Anuncios y Proofs de Compra / Llegada</span>
                </h3>

                {!go.updates || go.updates.length === 0 ? (
                  <p className="border border-[#eaeaea] p-6 text-xs text-[#777777]">
                    Aún no hay anuncios ni proofs publicados en este GO.
                  </p>
                ) : (
                  <div className="space-y-4">
                    {[...go.updates].reverse().map((up) => (
                      <div
                        key={up.id}
                        className="border border-[#eaeaea] bg-white p-5 space-y-3"
                      >
                        <p className="text-[10px] text-[#888888] font-bold">
                          {new Date(up.createdAt).toLocaleString("es-EC")}
                        </p>
                        <p className="text-xs sm:text-sm text-[#222222] whitespace-pre-line">
                          {up.text}
                        </p>
                        {up.image && (
                          <img
                            src={up.image}
                            alt="Proof"
                            className="max-h-80 w-auto border border-[#eaeaea]"
                          />
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="lg:col-span-5 space-y-4">
                <h3 className="text-sm font-extrabold uppercase tracking-wider flex items-center gap-1.5">
                  <Users className="w-4 h-4 text-[#68b89e]" />
                  <span>Joiners en este GO ({goClaims.length})</span>
                </h3>

                <div className="border border-[#eaeaea] divide-y divide-[#eaeaea] bg-white">
                  {goClaims.map((c) => {
                    const pending = Math.max(0, c.totalPrice - c.amountPaid);
                    return (
                      <div key={c.id} className="p-3.5 text-xs flex items-center justify-between gap-2">
                        <div>
                          <p className="font-bold">
                            <span className="text-[#6ba5d6]">{c.joinerCode}</span> ·{" "}
                            {c.joinerName}
                          </p>
                          <p className="text-[11px] text-[#666666]">{c.itemTitle}</p>
                        </div>
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 ${
                            pending <= 0 ? "badge-mint" : "badge-pink"
                          }`}
                        >
                          {pending <= 0 ? "PAGADO" : `DEBE $${pending.toFixed(2)}`}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
