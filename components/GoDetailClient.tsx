"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { onAuthStateChanged, User } from "firebase/auth";
import { doc, getDoc } from "firebase/firestore";
import { firebaseAuth, firebaseDb } from "@/lib/firebaseClient";
import type { GroupOrder, ClaimRecord, JoinerProfile } from "@/lib/types";
import PhotoUploader from "@/components/PhotoUploader";
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Clock,
  Lock,
  Send,
  ShoppingBag,
  Users,
  FileText,
  Sparkles,
  Receipt,
} from "lucide-react";

const LOGISTIC_STEPS = [
  { key: "Abierto", title: "GO abierto", desc: "Puedes unirte y reclamar slots." },
  { key: "Cerrado", title: "Cierre de claims", desc: "Consolidando lista final." },
  { key: "Comprado en Corea", title: "Comprado en Corea", desc: "Pedido realizado en tienda oficial." },
  { key: "En camino a Ecuador", title: "En camino a Ecuador", desc: "Envío internacional en tránsito." },
  { key: "En bodega Ecuador", title: "Recibido en bodega EC", desc: "Listo para entrega o envío nacional." },
];

export default function GoDetailClient({ goId }: { goId: string }) {
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<JoinerProfile | null>(null);
  const [go, setGo] = useState<GroupOrder | null>(null);
  const [goClaims, setGoClaims] = useState<ClaimRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const [activeTab, setActiveTab] = useState<"participacion" | "detalles" | "joiners" | "updates">(
    "participacion"
  );
  const [claimingItemId, setClaimingItemId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState("");

  // Formulario Admin para Proofs / Actualizaciones
  const [updateText, setUpdateText] = useState("");
  const [updateImage, setUpdateImage] = useState("");
  const [postingUpdate, setPostingUpdate] = useState(false);

  useEffect(() => {
    const unsub = onAuthStateChanged(firebaseAuth, async (user) => {
      setAuthUser(user);
      if (user) {
        try {
          const snap = await getDoc(doc(firebaseDb, "users", user.uid));
          if (snap.exists()) setProfile(snap.data() as JoinerProfile);
        } catch {}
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
        setGo(data.go);
        setGoClaims(data.claims || []);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleClaimSlot = async (itemId: string) => {
    if (!authUser) {
      setFeedback("Inicia sesión en Joiner Desk para reclamar un slot.");
      return;
    }
    setClaimingItemId(itemId);
    setFeedback("");
    try {
      const token = await authUser.getIdToken();
      const res = await fetch("/api/gos/claim", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ goId, itemId }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback(`Error: ${data.error}`);
      } else {
        setFeedback("¡Slot reclamado! Ya aparece en tu tarjeta 'Mi claim' y en tu Joiner Desk.");
        await loadGoData();
      }
    } finally {
      setClaimingItemId(null);
    }
  };

  const handlePostUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authUser || !updateText.trim()) return;
    setPostingUpdate(true);
    try {
      const token = await authUser.getIdToken();
      const res = await fetch(`/api/gos/${goId}`, {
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
      if (res.ok) {
        setUpdateText("");
        setUpdateImage("");
        await loadGoData();
      }
    } finally {
      setPostingUpdate(false);
    }
  };

  if (loading) {
    return (
      <div className="max-w-6xl mx-auto px-6 py-24 text-center text-xs uppercase tracking-widest text-[#888888]">
        Cargando Group Order...
      </div>
    );
  }

  if (!go) {
    return (
      <div className="max-w-4xl mx-auto px-6 py-24 text-center space-y-4">
        <h1 className="text-2xl font-extrabold">Group Order no encontrado</h1>
        <Link href="/gos" className="underline text-xs font-bold">
          ← Volver a Group Orders
        </Link>
      </div>
    );
  }

  const isAdmin =
    authUser?.email?.toLowerCase() === "liahwang1852@gmail.com" ||
    profile?.role === "admin";

  const myClaims = authUser
    ? goClaims.filter(
        (c) =>
          c.userId === authUser.uid ||
          (authUser.email && c.joinerCode?.toLowerCase() === authUser.email.toLowerCase())
      )
    : [];

  const isJoined = isAdmin || myClaims.length > 0;
  const isClosed = go.status !== "Abierto";

  const myTotal = myClaims.reduce((s, c) => s + c.totalPrice, 0);
  const myPaid = myClaims.reduce((s, c) => s + c.amountPaid, 0);
  const myRemaining = Math.max(0, myTotal - myPaid);
  const myPct = myTotal > 0 ? Math.min(100, Math.round((myPaid / myTotal) * 100)) : 0;
  "use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { onAuthStateChanged, User } from "firebase/auth";
import { doc, getDoc } from "firebase/firestore";
import { firebaseAuth, firebaseDb } from "@/lib/firebaseClient";
import type { GroupOrder, ClaimRecord, JoinerProfile } from "@/lib/types";
import PhotoUploader from "@/components/PhotoUploader";
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Clock,
  Lock,
  Send,
  ShoppingBag,
  Users,
  FileText,
  Sparkles,
  Receipt,
} from "lucide-react";

const LOGISTIC_STEPS = [
  { key: "Abierto", title: "GO abierto", desc: "Puedes unirte y reclamar slots." },
  { key: "Cerrado", title: "Cierre de claims", desc: "Consolidando lista final." },
  { key: "Comprado en Corea", title: "Comprado en Corea", desc: "Pedido realizado en tienda oficial." },
  { key: "En camino a Ecuador", title: "En camino a Ecuador", desc: "Envío internacional en tránsito." },
  { key: "En bodega Ecuador", title: "Recibido en bodega EC", desc: "Listo para entrega o envío nacional." },
];

export default function GoDetailClient({ goId }: { goId: string }) {
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<JoinerProfile | null>(null);
  const [go, setGo] = useState<GroupOrder | null>(null);
  const [goClaims, setGoClaims] = useState<ClaimRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const [activeTab, setActiveTab] = useState<"participacion" | "detalles" | "joiners" | "updates">(
    "participacion"
  );
  const [claimingItemId, setClaimingItemId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState("");

  // Formulario Admin para Proofs / Actualizaciones
  const [updateText, setUpdateText] = useState("");
  const [updateImage, setUpdateImage] = useState("");
  const [postingUpdate, setPostingUpdate] = useState(false);

  useEffect(() => {
    const unsub = onAuthStateChanged(firebaseAuth, async (user) => {
      setAuthUser(user);
      if (user) {
        try {
          const snap = await getDoc(doc(firebaseDb, "users", user.uid));
          if (snap.exists()) setProfile(snap.data() as JoinerProfile);
        } catch {}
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
        setGo(data.go);
        setGoClaims(data.claims || []);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleClaimSlot = async (itemId: string) => {
    if (!authUser) {
      setFeedback("Inicia sesión en Joiner Desk para reclamar un slot.");
      return;
    }
    setClaimingItemId(itemId);
    setFeedback("");
    try {
      const token = await authUser.getIdToken();
      const res = await fetch("/api/gos/claim", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ goId, itemId }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback(`Error: ${data.error}`);
      } else {
        setFeedback("¡Slot reclamado! Ya aparece en tu tarjeta 'Mi claim' y en tu Joiner Desk.");
        await loadGoData();
      }
    } finally {
      setClaimingItemId(null);
    }
  };

  const handlePostUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authUser || !updateText.trim()) return;
    setPostingUpdate(true);
    try {
      const token = await authUser.getIdToken();
      const res = await fetch(`/api/gos/${goId}`, {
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
      if (res.ok) {
        setUpdateText("");
        setUpdateImage("");
        await loadGoData();
      }
    } finally {
      setPostingUpdate(false);
    }
  };

  if (loading) {
    return (
      <div className="max-w-6xl mx-auto px-6 py-24 text-center text-xs uppercase tracking-widest text-[#888888]">
        Cargando Group Order...
      </div>
    );
  }

  if (!go) {
    return (
      <div className="max-w-4xl mx-auto px-6 py-24 text-center space-y-4">
        <h1 className="text-2xl font-extrabold">Group Order no encontrado</h1>
        <Link href="/gos" className="underline text-xs font-bold">
          ← Volver a Group Orders
        </Link>
      </div>
    );
  }

  const isAdmin =
    authUser?.email?.toLowerCase() === "liahwang1852@gmail.com" ||
    profile?.role === "admin";

  const myClaims = authUser
    ? goClaims.filter(
        (c) =>
          c.userId === authUser.uid ||
          (authUser.email && c.joinerCode?.toLowerCase() === authUser.email.toLowerCase())
      )
    : [];

  const isJoined = isAdmin || myClaims.length > 0;
  const isClosed = go.status !== "Abierto";

  const myTotal = myClaims.reduce((s, c) => s + c.totalPrice, 0);
  const myPaid = myClaims.reduce((s, c) => s + c.amountPaid, 0);
  const myRemaining = Math.max(0, myTotal - myPaid);
  const myPct = myTotal > 0 ? Math.min(100, Math.round((myPaid / myTotal) * 100)) : 0;
  <div className="border border-[#eaeaea] bg-white p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-extrabold">
                    Artículos y Slots del GO ({go.items?.length || 0})
                  </h3>
                  <span className="text-[11px] text-[#777777]">
                    Reclama tu opción en un toque
                  </span>
                </div>

                {!go.items || go.items.length === 0 ? (
                  <p className="text-xs text-[#777777] py-6 text-center">
                    Este GO no tiene variantes individuales configuradas.
                  </p>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                    {go.items.map((item) => {
                      const soldOut = item.stock <= 0 || isClosed;
                      return (
                        <div
                          key={item.id}
                          className={`border border-[#eaeaea] bg-white flex flex-col justify-between ${
                            item.stock <= 0 ? "opacity-55" : ""
                          }`}
                        >
                          <div className="relative aspect-[3/4] bg-[#fafafa] border-b border-[#eaeaea] flex items-center justify-center p-2">
                            <img
                              src={item.image || go.coverImage}
                              alt={item.label}
                              className="w-full h-full object-contain"
                            />
                            <span
                              className={`absolute top-2 left-2 text-[9px] font-extrabold uppercase px-2 py-0.5 ${
                                item.stock <= 0 ? "bg-[#141414] text-white" : "badge-sky"
                              }`}
                            >
                              {item.stock <= 0 ? "AGOTADO" : `${item.stock} DISP.`}
                            </span>
                          </div>

                          <div className="p-3 space-y-2 flex-1 flex flex-col justify-between">
                            <div>
                              <h4 className="text-xs font-extrabold leading-snug line-clamp-2">
                                {item.label}
                              </h4>
                              <p className="text-sm font-black mt-1">
                                ${item.price.toFixed(2)} USD
                              </p>
                            </div>
                            <button
                              disabled={soldOut || claimingItemId === item.id}
                              onClick={() => handleClaimSlot(item.id)}
                              className={`w-full py-2 text-[11px] font-bold uppercase tracking-wider flex items-center justify-center gap-1.5 ${
                                soldOut
                                  ? "bg-[#f0f0f0] text-[#999999] cursor-not-allowed"
                                  : "bg-[#141414] text-white hover:bg-[#333333]"
                              }`}
                            >
                              <ShoppingBag className="w-3.5 h-3.5" />
                              <span>
                                {item.stock <= 0
                                  ? "Sin stock"
                                  : isClosed
                                  ? "Cerrado"
                                  : "Reclamar"}
                              </span>
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </>
          )}
  {activeTab === "detalles" && (
            <div className="border border-[#eaeaea] bg-white p-6 space-y-4 text-xs leading-relaxed">
              <h3 className="text-base font-extrabold">Información y Condiciones del GO</h3>
              <p className="text-[#444444] whitespace-pre-line">{go.description}</p>
              <div className="border-t border-[#f0f0f0] pt-3 space-y-1.5 text-[#666666]">
                <p>• Al reclamar un slot adquieres un compromiso formal de compra.</p>
                <p>• Recuerda registrar tu comprobante en tu Joiner Desk antes de la fecha límite.</p>
                <p>• Una vez llegado a bodega Ecuador tienes 30 días de almacenamiento gratuito.</p>
              </div>
            </div>
          )}

          {activeTab === "joiners" && (
            <div className="border border-[#eaeaea] bg-white p-6 space-y-4">
              <h3 className="text-base font-extrabold">
                Joiners Participantes ({goClaims.length})
              </h3>
              {!isJoined ? (
                <div className="bg-[#fafafa] border border-[#eaeaea] p-8 text-center space-y-2">
                  <Lock className="w-6 h-6 mx-auto text-[#888888]" />
                  <p className="text-xs font-bold">Sala Privada de Participantes</p>
                  <p className="text-xs text-[#666666]">
                    Únete a este GO reclamando un slot para ver la lista de participantes.
                  </p>
                </div>
              ) : goClaims.length === 0 ? (
                <p className="text-xs text-[#777777]">Aún no hay joiners registradas.</p>
              ) : (
                <div className="divide-y divide-[#f0f0f0] border border-[#eaeaea]">
                  {goClaims.map((c) => {
                    const pending = Math.max(0, c.totalPrice - c.amountPaid);
                    return (
                      <div
                        key={c.id}
                        className="p-3.5 flex items-center justify-between gap-3 text-xs"
                      >
                        <div>
                          <p className="font-extrabold">
                            {c.joinerName}{" "}
                            <span className="text-[#888888] font-normal">({c.joinerCode})</span>
                          </p>
                          <p className="text-[#555555] mt-0.5">{c.itemTitle}</p>
                        </div>
                        <span
                          className={`text-[10px] font-bold px-2.5 py-1 rounded-full ${
                            pending <= 0 ? "badge-mint" : "badge-pink"
                          }`}
                        >
                          {pending <= 0 ? "Pagado" : `Debe $${pending.toFixed(2)}`}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {activeTab === "updates" && (
            <div className="border border-[#eaeaea] bg-white p-6 space-y-5">
              <h3 className="text-base font-extrabold">Actualizaciones y Proofs del GO</h3>

              {isAdmin && (
                <form
                  onSubmit={handlePostUpdate}
                  className="bg-[#fafafa] border border-[#eaeaea] p-4 space-y-3 text-xs"
                >
                  <p className="font-extrabold uppercase text-[#7a2648]">
                    Publicar nueva actualización o foto de compra / llegada
                  </p>
                  <textarea
                    rows={2}
                    required
                    placeholder="Ej: ¡Comprado en Weverse Shop! Aquí está el comprobante..."
                    value={updateText}
                    onChange={(e) => setUpdateText(e.target.value)}
                    className="w-full bg-white border border-[#dcdcdc] px-3 py-2"
                  />
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <PhotoUploader
                      label="Subir foto de proof desde galería"
                      onUploaded={(url) => setUpdateImage(url)}
                    />
                    <button
                      type="submit"
                      disabled={postingUpdate}
                      className="bg-[#141414] text-white font-bold uppercase px-5 py-2 flex items-center gap-1.5"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>{postingUpdate ? "Publicando..." : "Publicar Proof"}</span>
                    </button>
                  </div>
                  {updateImage && (
                    <img
                      src={updateImage}
                      alt="Preview proof"
                      className="h-24 object-contain border border-[#eaeaea] bg-white p-1"
                    />
                  )}
                </form>
              )}

              {!isJoined ? (
                <div className="bg-[#fafafa] border border-[#eaeaea] p-8 text-center space-y-2">
                  <Lock className="w-6 h-6 mx-auto text-[#888888]" />
                  <p className="text-xs text-[#666666]">
                    Solo las joiners unidas a este GO pueden ver las fotos de proofs.
                  </p>
                </div>
              ) : !go.updates || go.updates.length === 0 ? (
                <p className="text-xs text-[#777777]">
                  Aún no hay proofs publicados para este GO.
                </p>
              ) : (
                <div className="space-y-4">
                  {go.updates.map((u) => (
                    <div key={u.id} className="border border-[#eaeaea] p-4 space-y-2 text-xs">
                      <p className="text-[10px] font-bold text-[#888888]">
                        {new Date(u.createdAt).toLocaleString("es-EC")}
                      </p>
                      <p className="font-medium leading-relaxed">{u.text}</p>
                      {u.image && (
                        <img
                          src={u.image}
                          alt="Proof"
                          className="max-h-72 object-contain border border-[#eaeaea] bg-[#fafafa] p-1"
                        />
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
           {/* COLUMNA DERECHA (4 cols): ESTADO DEL GO (TIMELINE) + INFORMACIÓN RÁPIDA */}
        <div className="lg:col-span-4 space-y-5 text-xs">
          <div className="border border-[#eaeaea] bg-white p-5 space-y-4">
            <h3 className="text-sm font-extrabold">Estado del GO</h3>
            <div className="space-y-3.5">
              {LOGISTIC_STEPS.map((st, idx) => {
                const isCurrent = go.status === st.key;
                const currentIdx = LOGISTIC_STEPS.findIndex((s) => s.key === go.status);
                const isDone = currentIdx >= idx;

                return (
                  <div key={st.key} className="flex items-start gap-3">
                    <div
                      className={`w-6 h-6 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5 text-[10px] font-black ${
                        isCurrent
                          ? "bg-[#e89bb9] text-white"
                          : isDone
                          ? "bg-[#d7f3ea] text-[#1c5946]"
                          : "bg-[#f2f2f2] text-[#999999]"
                      }`}
                    >
                      {isDone ? "✓" : idx + 1}
                    </div>
                    <div>
                      <p
                        className={`font-extrabold ${
                          isCurrent ? "text-[#7a2648]" : "text-[#141414]"
                        }`}
                      >
                        {st.title}
                      </p>
                      <p className="text-[11px] text-[#777777]">{st.desc}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="border border-[#eaeaea] bg-white p-5 space-y-3">
            <h3 className="text-sm font-extrabold">Información rápida</h3>
            <div className="divide-y divide-[#f2f2f2]">
              <div className="py-2.5 flex justify-between">
                <span className="text-[#666666] flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-[#888888]" />
                  <span>Cierre del GO</span>
                </span>
                <span className="font-bold">
                  {new Date(go.deadline).toLocaleDateString("es-EC", {
                    day: "2-digit",
                    month: "short",
                    year: "numeric",
                  })}
                </span>
              </div>

              <div className="py-2.5 flex justify-between">
                <span className="text-[#666666] flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-[#888888]" />
                  <span>Estado actual</span>
                </span>
                <span className="font-bold text-[#7a2648]">{go.status}</span>
              </div>

              <div className="py-2.5 flex justify-between">
                <span className="text-[#666666] flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5 text-[#888888]" />
                  <span>Participantes</span>
                </span>
                <span className="font-bold">{goClaims.length} claims</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
