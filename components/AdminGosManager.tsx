"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { doc, updateDoc, addDoc, collection } from "firebase/firestore";
import { firebaseAuth, firebaseDb } from "@/lib/firebaseClient";
import type { GroupOrder, ClaimRecord } from "@/lib/types";
import PhotoUploader from "@/components/PhotoUploader";
import {
  Plus,
  Trash2,
  Search,
  Users,
  ExternalLink,
  CheckCircle2,
  FolderOpen,
  ShoppingCart,
  Truck,
  PackageCheck,
  Clock,
  Send,
  Edit3,
  LayoutGrid,
  Archive,
  Save,
  Image as ImageIcon,
} from "lucide-react";

interface Props {
  gos: GroupOrder[];
  claims: ClaimRecord[];
  onRefresh: () => Promise<void>;
  onOpenJoiner: (uid: string) => void;
}

interface VariantDraft {
  id: string;
  label: string;
  price: string;
  stock: string;
  image: string;
}

interface ClaimEditDraft {
  itemTitle: string;
  member: string;
  itemImage: string;
}

const GO_STAGES = [
  { key: "Abierto", label: "Activo" },
  { key: "Cerrado", label: "Por cerrar" },
  { key: "Comprado en Corea", label: "En compra" },
  { key: "En camino a Ecuador", label: "En tránsito" },
  { key: "En bodega Ecuador", label: "Recibido" },
  { key: "Cancelado", label: "Cancelado" },
  { key: "Guardado", label: "Guardado" },
];

function toDatetimeLocalValue(iso?: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

export default function AdminGosManager({
  gos,
  claims,
  onRefresh,
  onOpenJoiner,
}: Props) {
  const [viewMode, setViewMode] = useState<"manage" | "create">("manage");
  const [statusFilter, setStatusFilter] = useState<string>("Todos");
  const [groupFilter, setGroupFilter] = useState<string>("TODOS");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedGoId, setSelectedGoId] = useState<string>(gos[0]?.id || "");
  const [detailTab, setDetailTab] = useState<
    "resumen" | "claims" | "editar" | "updates"
  >("resumen");
  const [feedback, setFeedback] = useState("");

  const [editingNote, setEditingNote] = useState(false);
  const [adminNote, setAdminNote] = useState("");
  const [proofText, setProofText] = useState("");
  const [proofImg, setProofImg] = useState("");
  const [postingProof, setPostingProof] = useState(false);

  // Estados para CREAR nuevo GO
  const [goGroup, setGoGroup] = useState("Stray Kids");
  const [goTitle, setGoTitle] = useState("");
  const [goCover, setGoCover] = useState("");
  const [goDeadline, setGoDeadline] = useState("");
  const [goStatus, setGoStatus] = useState<string>("Abierto");
  const [goDesc, setGoDesc] = useState("");
  const [goVariants, setGoVariants] = useState<VariantDraft[]>([
    { id: "v1", label: "", price: "", stock: "1", image: "" },
  ]);
  const [saving, setSaving] = useState(false);

  // Estados para EDITAR GO existente y su stock/fotos
  const [editGroup, setEditGroup] = useState("");
  const [editTitle, setEditTitle] = useState("");
  const [editCover, setEditCover] = useState("");
  const [editDeadline, setEditDeadline] = useState("");
  const [editDesc, setEditDesc] = useState("");
  const [editVariants, setEditVariants] = useState<VariantDraft[]>([]);
  const [savingEdit, setSavingEdit] = useState(false);

  // Estados para EDITAR CLAIMS EXISTENTES directamente
  const [claimEdits, setClaimEdits] = useState<Record<string, ClaimEditDraft>>({});
  const [savingClaimId, setSavingClaimId] = useState<string | null>(null);
  const [savingAllClaims, setSavingAllClaims] = useState(false);

  const uniqueGroups = Array.from(
    new Set(
      gos
        .filter((g) => (g.status as string) !== "Guardado")
        .map((g) => (g.group || "OTROS GRUPOS").trim().toUpperCase())
    )
  ).sort((a, b) => a.localeCompare(b));

  const visibleBaseGos = gos.filter((g) => (g.status as string) !== "Guardado");
  const activeCount = gos.filter((g) => g.status === "Abierto").length;
  const closingCount = gos.filter((g) => g.status === "Cerrado").length;
  const buyingCount = gos.filter((g) => g.status === "Comprado en Corea").length;
  const transitCount = gos.filter((g) => g.status === "En camino a Ecuador").length;
  const receivedCount = gos.filter((g) => g.status === "En bodega Ecuador").length;
  const savedCount = gos.filter((g) => (g.status as string) === "Guardado").length;

  const filteredGos = gos.filter((g) => {
    const st = (g.status as string) || "Abierto";
    if (statusFilter === "Todos" && st === "Guardado") return false;
    if (statusFilter !== "Todos" && st !== statusFilter) return false;

    const normalizedGrp = (g.group || "OTROS GRUPOS").trim().toUpperCase();
    if (groupFilter !== "TODOS" && normalizedGrp !== groupFilter) return false;

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return (
        (g.title || "").toLowerCase().includes(q) ||
        (g.group || "").toLowerCase().includes(q)
      );
    }
    return true;
  });

  const currentGo: any =
    filteredGos.find((g) => g.id === selectedGoId) || filteredGos[0] || null;

  const currentGoClaims = currentGo
    ? claims.filter(
        (c: any) =>
          c.goId === currentGo.id ||
          (c.source === "go" &&
            (c.goTitle || c.itemTitle || "")
              .toUpperCase()
              .includes((currentGo.title || "").toUpperCase()))
      )
    : [];

  // Inicializar borradores de edición para los claims del GO seleccionado
  useEffect(() => {
    if (!currentGo) return;
    const nextDrafts: Record<string, ClaimEditDraft> = {};
    currentGoClaims.forEach((c: any) => {
      nextDrafts[c.id] = {
        itemTitle: String(c.itemTitle || ""),
        member: String(c.member || c.integrante || c.variant || ""),
        itemImage: String(c.itemImage || c.image || ""),
      };
    });
    setClaimEdits(nextDrafts);
  }, [currentGo?.id, claims.length]);

  // Cargar opciones/stock existentes del GO (incluyendo GOs migrados)
  useEffect(() => {
    if (!currentGo) return;
    let active = true;

    const coverStr = String(
      currentGo.coverImage ||
        currentGo.imagen_general ||
        currentGo.image ||
        ""
    );

    setEditGroup(String(currentGo.group || ""));
    setEditTitle(String(currentGo.title || ""));
    setEditCover(coverStr);
    setEditDeadline(toDatetimeLocalValue(currentGo.deadline));
    setEditDesc(String(currentGo.description || currentGo.descripcion || ""));

    const rawItems: any[] = Array.isArray(currentGo.items)
      ? currentGo.items
      : Array.isArray(currentGo.variants)
      ? currentGo.variants
      : Array.isArray(currentGo.productos)
      ? currentGo.productos
      : [];

    if (rawItems.length > 0) {
      setEditVariants(
        rawItems.map((it: any, idx: number) => ({
          id: String(it.id || `item_${idx}_${Date.now()}`),
          label: String(it.label || it.name || it.nombre_producto || ""),
          price:
            it.price !== undefined && it.price !== null
              ? String(it.price)
              : it.precio !== undefined
              ? String(it.precio)
              : "",
          stock:
            it.stock !== undefined && it.stock !== null
              ? String(it.stock)
              : "1",
          image: String(it.image || it.imagen || it.imagen_producto || ""),
        }))
      );
      return;
    }

    // Si el GO viene de colección migrada (sin array items directo), buscar en /api/datos-reales o reconstruir desde sus claims
    const loadMigratedVariants = async () => {
      try {
        const token = await firebaseAuth.currentUser?.getIdToken().catch(() => undefined);
        const res = await fetch("/api/datos-reales", {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
          cache: "no-store",
        });
        if (res.ok && active) {
          const data = await res.json();
          const gosList: any[] = Array.isArray(data.gos) ? data.gos : [];
          const matched = gosList.find(
            (g: any) =>
              String(g.id) === String(currentGo.id) ||
              String(g.title || "").trim().toLowerCase() ===
                String(currentGo.title || "").trim().toLowerCase()
          );
          const subItems = Array.isArray(matched?.items)
            ? matched.items
            : Array.isArray(matched?.productos)
            ? matched.productos
            : [];
          if (subItems.length > 0) {
            setEditVariants(
              subItems.map((it: any, idx: number) => ({
                id: String(it.id || `mig_${idx}`),
                label: String(it.label || it.name || it.nombre_producto || ""),
                price: String(it.price ?? it.precio ?? ""),
                stock: String(it.stock ?? "1"),
                image: String(it.image || it.imagen || it.imagen_producto || ""),
              }))
            );
            return;
          }
        }
      } catch {}

      if (!active) return;

      // Fallback: agrupar opciones únicas desde los claims existentes del GO
      if (currentGoClaims.length > 0) {
        const mapByLabel = new Map<string, VariantDraft>();
        currentGoClaims.forEach((c: any, idx: number) => {
          const lbl = String(
            c.member || c.integrante || c.variant || c.itemTitle || `Opción ${idx + 1}`
          ).trim();
          const key = lbl.toLowerCase();
          if (!mapByLabel.has(key)) {
            mapByLabel.set(key, {
              id: String(c.itemId || `claim_opt_${idx}`),
              label: lbl,
              price: String(c.totalPrice || ""),
              stock: "1",
              image: String(c.itemImage || ""),
            });
          } else {
            const prev = mapByLabel.get(key)!;
            prev.stock = String(Number(prev.stock || 1) + 1);
            if (!prev.image && c.itemImage) prev.image = String(c.itemImage);
          }
        });
        setEditVariants(Array.from(mapByLabel.values()));
      } else {
        setEditVariants([
          { id: `item_0_${Date.now()}`, label: "", price: "", stock: "1", image: "" },
        ]);
      }
    };

    loadMigratedVariants();

    return () => {
      active = false;
    };
  }, [currentGo?.id]);

  const uniqueJoinersCount = new Set(currentGoClaims.map((c) => c.userId)).size;
  const goTotalUsd = currentGoClaims.reduce((s, c) => s + Number(c.totalPrice || 0), 0);
  const goPaidUsd = currentGoClaims.reduce((s, c) => s + Number(c.amountPaid || 0), 0);
  const goPendingUsd = Math.max(0, goTotalUsd - goPaidUsd);
  const goPaidPct =
    goTotalUsd > 0 ? Math.min(100, Math.round((goPaidUsd / goTotalUsd) * 100)) : 0;

  const persistSingleClaimEdit = async (claimObj: any) => {
    const draft = claimEdits[claimObj.id];
    if (!draft) return;

    const cleanMember = draft.member.trim();
    const cleanTitle = draft.itemTitle.trim() || claimObj.itemTitle;
    const cleanImg = draft.itemImage.trim();

    const updatePayload: Record<string, any> = {
      itemTitle: cleanTitle,
      member: cleanMember,
      integrante: cleanMember,
      itemImage: cleanImg,
      image: cleanImg,
    };

    // 1. Intentar actualizar en colección 'claims'
    try {
      await updateDoc(doc(firebaseDb, "claims", claimObj.id), updatePayload);
    } catch {}

    // 2. Intentar actualizar en colección 'seguimiento_claims' (datos migrados)
    try {
      await updateDoc(doc(firebaseDb, "seguimiento_claims", claimObj.id), {
        producto_nombre: cleanTitle,
        integrante: cleanMember,
        slot: cleanMember,
        imagen_producto: cleanImg,
      });
    } catch {}

    // 3. Intentar actualizar en colección 'pedidos' si viene con prefijo shop-
    if (String(claimObj.id).startsWith("shop-")) {
      const rawPedidoId = String(claimObj.id).replace(/^shop-/, "");
      try {
        await updateDoc(doc(firebaseDb, "pedidos", rawPedidoId), {
          producto_nombre: cleanTitle,
          integrante: cleanMember,
          imagen_producto: cleanImg,
        });
      } catch {}
    }

    // 4. Intentar también vía endpoint admin si existe
    try {
      const token = await firebaseAuth.currentUser?.getIdToken().catch(() => undefined);
      if (token) {
        await fetch("/api/admin/claims-manage", {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            claimId: claimObj.id,
            ...updatePayload,
          }),
        }).catch(() => {});
      }
    } catch {}
  };

  const handleSaveSingleClaim = async (claimObj: any) => {
    setSavingClaimId(claimObj.id);
    try {
      await persistSingleClaimEdit(claimObj);
      setFeedback(`Claim de ${claimObj.joinerName} actualizado ♡`);
      await onRefresh();
    } finally {
      setSavingClaimId(null);
    }
  };

  const handleSaveAllClaims = async () => {
    if (currentGoClaims.length === 0) return;
    setSavingAllClaims(true);
    try {
      await Promise.all(currentGoClaims.map((c: any) => persistSingleClaimEdit(c)));
      setFeedback(`¡Los ${currentGoClaims.length} claims fueron actualizados ♡!`);
      await onRefresh();
    } finally {
      setSavingAllClaims(false);
    }
  };

  const handleStatusChange = async (newStatus: string) => {
    if (!currentGo) return;
    try {
      await updateDoc(doc(firebaseDb, "group_orders", currentGo.id), {
        status: newStatus,
      });
    } catch {}
    try {
      await updateDoc(doc(firebaseDb, "gos", currentGo.id), {
        status: newStatus,
        estado: newStatus,
      });
    } catch {}
    setFeedback(
      newStatus === "Guardado"
        ? "GO archivado en Guardados (ya no aparece en la lista activa) ♡"
        : `Estado actualizado a "${newStatus}" ♡`
    );
    await onRefresh();
  };

  const handleSaveNote = async () => {
    if (!currentGo) return;
    try {
      await updateDoc(doc(firebaseDb, "group_orders", currentGo.id), {
        adminNotes: adminNote.trim(),
      });
    } catch {}
    setEditingNote(false);
    setFeedback("Nota interna guardada.");
  };

  const handleSaveGoEdits = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentGo || !editTitle.trim()) return;
    setSavingEdit(true);
    try {
      const cleanCover = editCover.trim();
      const formattedItems = editVariants
        .filter((v) => v.label.trim() && v.price !== "")
        .map((v, i) => ({
          id: v.id || `${Date.now()}_${i}`,
          label: v.label.trim(),
          price: Number(v.price),
          stock: Math.max(0, Number(v.stock || 0)),
          image: v.image.trim() || cleanCover,
        }));

      const payload: Record<string, any> = {
        group: editGroup.trim() || "OTROS GRUPOS",
        title: editTitle.trim(),
        coverImage: cleanCover,
        description: editDesc.trim(),
        items: formattedItems,
      };

      if (editDeadline) {
        const parsedDate = new Date(editDeadline);
        if (!Number.isNaN(parsedDate.getTime())) {
          payload.deadline = parsedDate.toISOString();
        }
      }

      try {
        await updateDoc(doc(firebaseDb, "group_orders", currentGo.id), payload);
      } catch {}

      try {
        await updateDoc(doc(firebaseDb, "gos", currentGo.id), {
          grupo: payload.group,
          titulo: payload.title,
          title: payload.title,
          imagen_general: cleanCover,
          coverImage: cleanCover,
          descripcion: payload.description,
          items: formattedItems,
        });
      } catch {}

      setFeedback("¡Cambios del GO, stock y fotos guardados exitosamente ♡!");
      await onRefresh();
    } finally {
      setSavingEdit(false);
    }
  };

  const handlePublishUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentGo || !proofText.trim()) return;
    const user = firebaseAuth.currentUser;
    if (!user) return;
    setPostingProof(true);
    try {
      const token = await user.getIdToken();
      const res = await fetch(`/api/gos/${currentGo.id}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ text: proofText.trim(), image: proofImg.trim() }),
      });
      if (res.ok) {
        setProofText("");
        setProofImg("");
        setFeedback("Actualización / proof publicado en el GO ♡");
        await onRefresh();
      }
    } finally {
      setPostingProof(false);
    }
  };

  const handleCreateGo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!goTitle.trim() || !goCover.trim() || !goDeadline) return;
    setSaving(true);
    try {
      const formattedItems = goVariants
        .filter((v) => v.label.trim() && v.price)
        .map((v, i) => ({
          id: `${Date.now()}_${i}`,
          label: v.label.trim(),
          price: Number(v.price),
          stock: Number(v.stock || 1),
          image: v.image.trim() || goCover.trim(),
        }));

      await addDoc(collection(firebaseDb, "group_orders"), {
        group: goGroup.trim(),
        title: goTitle.trim(),
        coverImage: goCover.trim(),
        description: goDesc.trim(),
        status: goStatus,
        deadline: new Date(goDeadline).toISOString(),
        items: formattedItems,
        updates: [],
        createdAt: new Date().toISOString(),
      });

      setGoTitle("");
      setGoCover("");
      setGoDesc("");
      setGoVariants([{ id: "v1", label: "", price: "", stock: "1", image: "" }]);
      setFeedback("¡Group Order publicado exitosamente ♡!");
      setViewMode("manage");
      await onRefresh();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5 text-[#141414]">
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
        <button
          type="button"
          onClick={() => {
            setViewMode("manage");
            setStatusFilter("Abierto");
          }}
          className="rounded-2xl border border-[#eaeaea] bg-[#f9d8e6]/35 hover:border-[#e89bb9] p-3.5 text-left transition"
        >
          <p className="text-[11px] font-bold text-[#7a2648] flex items-center gap-1">
            <FolderOpen className="w-3.5 h-3.5" />
            <span>GOs activos</span>
          </p>
          <p className="text-2xl font-black mt-1">{activeCount}</p>
        </button>

        <button
          type="button"
          onClick={() => {
            setViewMode("manage");
            setStatusFilter("Cerrado");
          }}
          className="rounded-2xl border border-[#eaeaea] bg-[#fff8e6] hover:border-[#e6b84c] p-3.5 text-left transition"
        >
          <p className="text-[11px] font-bold text-[#8a5a00] flex items-center gap-1">
            <Clock className="w-3.5 h-3.5" />
            <span>Por cerrar</span>
          </p>
          <p className="text-2xl font-black mt-1">{closingCount}</p>
        </button>

        <button
          type="button"
          onClick={() => {
            setViewMode("manage");
            setStatusFilter("Comprado en Corea");
          }}
          className="rounded-2xl border border-[#eaeaea] bg-[#f9d8e6]/20 hover:border-[#e89bb9] p-3.5 text-left transition"
        >
          <p className="text-[11px] font-bold text-[#7a2648] flex items-center gap-1">
            <ShoppingCart className="w-3.5 h-3.5" />
            <span>En compra</span>
          </p>
          <p className="text-2xl font-black mt-1">{buyingCount}</p>
        </button>

        <button
          type="button"
          onClick={() => {
            setViewMode("manage");
            setStatusFilter("En camino a Ecuador");
          }}
          className="rounded-2xl border border-[#eaeaea] bg-[#d8ecfa]/40 hover:border-[#6ba5d6] p-3.5 text-left transition"
        >
          <p className="text-[11px] font-bold text-[#1e4e79] flex items-center gap-1">
            <Truck className="w-3.5 h-3.5" />
            <span>En tránsito</span>
          </p>
          <p className="text-2xl font-black mt-1">{transitCount}</p>
        </button>

        <button
          type="button"
          onClick={() => {
            setViewMode("manage");
            setStatusFilter("En bodega Ecuador");
          }}
          className="rounded-2xl border border-[#eaeaea] bg-[#d7f3ea]/40 hover:border-[#68b89e] p-3.5 text-left transition"
        >
          <p className="text-[11px] font-bold text-[#1c5946] flex items-center gap-1">
            <PackageCheck className="w-3.5 h-3.5" />
            <span>Recibidos</span>
          </p>
          <p className="text-2xl font-black mt-1">{receivedCount}</p>
        </button>

        <button
          type="button"
          onClick={() => {
            setViewMode("manage");
            setStatusFilter("Todos");
          }}
          className="rounded-2xl border border-[#eaeaea] bg-white hover:border-[#141414] p-3.5 text-left transition"
        >
          <p className="text-[11px] font-bold text-[#555555] flex items-center gap-1">
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>Total visibles</span>
          </p>
          <p className="text-2xl font-black mt-1">{visibleBaseGos.length}</p>
        </button>
      </div>

      {feedback && (
        <div className="bg-[#d7f3ea] border border-[#68b89e] text-[#1c5946] rounded-2xl px-4 py-2.5 text-xs font-bold flex items-center justify-between gap-2">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4" />
            <span>{feedback}</span>
          </span>
          <button type="button" onClick={() => setFeedback("")} className="underline">
            Cerrar
          </button>
        </div>
      )}

      {viewMode === "create" ? (
        <div className="space-y-4">
          <button
            type="button"
            onClick={() => setViewMode("manage")}
            className="text-xs font-bold underline"
          >
            ← Volver a Gestión de Group Orders
          </button>

          <form
            onSubmit={handleCreateGo}
            className="max-w-3xl mx-auto border border-[#eaeaea] bg-white rounded-3xl p-6 sm:p-8 space-y-5 text-xs"
          >
            <h3 className="text-base font-extrabold uppercase border-b border-[#eaeaea] pb-3">
              Publicar Nuevo Group Order ♡
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block font-bold mb-1">Grupo K-Pop</label>
                <input
                  type="text"
                  required
                  value={goGroup}
                  onChange={(e) => setGoGroup(e.target.value)}
                  className="w-full bg-[#fafafa] border border-[#dcdcdc] rounded-xl px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-bold mb-1">Estado inicial</label>
                <select
                  value={goStatus}
                  onChange={(e) => setGoStatus(e.target.value)}
                  className="w-full bg-[#fafafa] border border-[#dcdcdc] rounded-xl px-3 py-2"
                >
                  <option value="Abierto">Abierto</option>
                  <option value="Cerrado">Cerrado</option>
                  <option value="Comprado en Corea">Comprado en Corea</option>
                  <option value="Cancelado">Cancelado</option>
                  <option value="Guardado">Guardado</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block font-bold mb-1">Nombre del Group Order</label>
              <input
                type="text"
                required
                value={goTitle}
                onChange={(e) => setGoTitle(e.target.value)}
                className="w-full bg-[#fafafa] border border-[#dcdcdc] rounded-xl px-3 py-2"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
              <div>
                <label className="block font-bold mb-1">Foto principal del GO</label>
                <input
                  type="url"
                  required
                  value={goCover}
                  onChange={(e) => setGoCover(e.target.value)}
                  className="w-full bg-[#fafafa] border border-[#dcdcdc] rounded-xl px-3 py-2 mb-2"
                />
                <PhotoUploader
                  label="Subir foto de galería"
                  onUploaded={(url) => setGoCover(url)}
                />
              </div>
              <div>
                <label className="block font-bold mb-1 text-[#7a2648]">Fecha límite</label>
                <input
                  type="datetime-local"
                  required
                  value={goDeadline}
                  onChange={(e) => setGoDeadline(e.target.value)}
                  className="w-full bg-[#fafafa] border border-[#e89bb9] rounded-xl px-3 py-2 font-bold"
                />
              </div>
            </div>

            <div>
              <label className="block font-bold mb-1">Descripción y reglas</label>
              <textarea
                rows={3}
                value={goDesc}
                onChange={(e) => setGoDesc(e.target.value)}
                className="w-full bg-[#fafafa] border border-[#dcdcdc] rounded-xl px-3 py-2"
              />
            </div>

            <div className="space-y-2.5 border-t border-[#eaeaea] pt-3">
              <div className="flex justify-between items-center">
                <p className="font-extrabold uppercase">Opciones / Integrantes</p>
                <button
                  type="button"
                  onClick={() =>
                    setGoVariants([
                      ...goVariants,
                      { id: Date.now().toString(), label: "", price: "", stock: "1", image: "" },
                    ])
                  }
                  className="bg-white border border-[#141414] rounded-full px-3 py-1 text-[11px] font-bold"
                >
                  + Añadir opción
                </button>
              </div>

              {goVariants.map((v, idx) => (
                <div
                  key={v.id}
                  className="bg-[#fafafa] p-3 rounded-2xl border border-[#eaeaea] space-y-2"
                >
                  <div className="grid grid-cols-12 gap-2 items-center">
                    <input
                      type="text"
                      required
                      placeholder="Integrante / Ítem"
                      value={v.label}
                      onChange={(e) => {
                        const copy = [...goVariants];
                        copy[idx].label = e.target.value;
                        setGoVariants(copy);
                      }}
                      className="col-span-6 sm:col-span-5 bg-white border border-[#dcdcdc] rounded-lg px-2.5 py-1.5"
                    />
                    <input
                      type="number"
                      step="0.01"
                      required
                      placeholder="Precio $"
                      value={v.price}
                      onChange={(e) => {
                        const copy = [...goVariants];
                        copy[idx].price = e.target.value;
                        setGoVariants(copy);
                      }}
                      className="col-span-3 sm:col-span-2 bg-white border border-[#dcdcdc] rounded-lg px-2 py-1.5"
                    />
                    <input
                      type="number"
                      required
                      placeholder="Stock"
                      value={v.stock}
                      onChange={(e) => {
                        const copy = [...goVariants];
                        copy[idx].stock = e.target.value;
                        setGoVariants(copy);
                      }}
                      className="col-span-2 bg-white border border-[#dcdcdc] rounded-lg px-2 py-1.5"
                    />
                    <input
                      type="url"
                      placeholder="Foto URL (opcional)"
                      value={v.image}
                      onChange={(e) => {
                        const copy = [...goVariants];
                        copy[idx].image = e.target.value;
                        setGoVariants(copy);
                      }}
                      className="col-span-11 sm:col-span-2 bg-white border border-[#dcdcdc] rounded-lg px-2 py-1.5"
                    />
                    <button
                      type="button"
                      onClick={() => setGoVariants(goVariants.filter((_, i) => i !== idx))}
                      className="col-span-1 text-red-500 flex justify-center items-center"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <PhotoUploader
                      label="Subir foto de integrante"
                      onUploaded={(url) => {
                        const copy = [...goVariants];
                        copy[idx].image = url;
                        setGoVariants(copy);
                      }}
                    />
                    {v.image && (
                      <div className="flex items-center gap-2">
                        <img
                          src={v.image}
                          alt={v.label || "Vista previa"}
                          className="w-9 h-9 rounded-lg object-cover border border-[#eaeaea] bg-white"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const copy = [...goVariants];
                            copy[idx].image = "";
                            setGoVariants(copy);
                          }}
                          className="text-[10px] text-red-600 underline"
                        >
                          Quitar foto
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>

            <button
              type="submit"
              disabled={saving}
              className="w-full bg-[#141414] hover:bg-[#b84c78] text-white rounded-full font-extrabold uppercase tracking-widest py-3 transition"
            >
              {saving ? "Publicando..." : "Publicar Group Order ♡"}
            </button>
          </form>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-5 border border-[#eaeaea] bg-white rounded-3xl p-4 sm:p-5 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-extrabold">Mis Group Orders ♡</h3>
              <button
                type="button"
                onClick={() => setViewMode("create")}
                className="bg-[#d67a9e] hover:bg-[#c5678b] text-white text-xs font-extrabold px-3.5 py-1.5 rounded-full flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Crear GO</span>
              </button>
            </div>

            <div className="relative">
              <Search className="w-4 h-4 text-[#888888] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar GO por grupo, nombre o era..."
                className="w-full bg-[#fafafa] border border-[#dcdcdc] rounded-full pl-9 pr-3 py-2 text-xs"
              />
            </div>

            <div className="flex gap-1.5 overflow-x-auto pb-1">
              <button
                type="button"
                onClick={() => setGroupFilter("TODOS")}
                className={`px-3 py-1 rounded-full text-[10px] font-extrabold border whitespace-nowrap ${
                  groupFilter === "TODOS"
                    ? "bg-[#141414] border-[#141414] text-white"
                    : "bg-[#fafafa] border-[#eaeaea] text-[#555555]"
                }`}
              >
                Todos los grupos ({uniqueGroups.length})
              </button>
              {uniqueGroups.map((grp) => (
                <button
                  key={grp}
                  type="button"
                  onClick={() => setGroupFilter(grp)}
                  className={`px-3 py-1 rounded-full text-[10px] font-extrabold border whitespace-nowrap ${
                    groupFilter === grp
                      ? "bg-[#7a2648] border-[#7a2648] text-white"
                      : "bg-white border-[#eaeaea] text-[#555555] hover:border-[#e89bb9]"
                  }`}
                >
                  {grp}
                </button>
              ))}
            </div>

            <div className="flex gap-1.5 overflow-x-auto pb-1">
              {[
                { key: "Todos", label: "Todos" },
                { key: "Abierto", label: "Activos" },
                { key: "Cerrado", label: "Por cerrar" },
                { key: "Comprado en Corea", label: "Comprado" },
                { key: "Cancelado", label: "Cancelado" },
                { key: "Guardado", label: `Guardados (${savedCount})` },
              ].map((st) => (
                <button
                  key={st.key}
                  type="button"
                  onClick={() => setStatusFilter(st.key)}
                  className={`px-2.5 py-1 rounded-full text-[10px] font-bold border whitespace-nowrap ${
                    statusFilter === st.key
                      ? "bg-[#f9d8e6] border-[#e89bb9] text-[#7a2648]"
                      : "bg-white border-[#eaeaea] text-[#555555]"
                  }`}
                >
                  {st.label}
                </button>
              ))}
            </div>

            <div className="space-y-3.5 max-h-[65vh] overflow-y-auto pr-0.5">
              {filteredGos.length === 0 ? (
                <p className="text-xs text-[#888888] text-center py-6">
                  No hay Group Orders con este filtro ♡
                </p>
              ) : (
                Object.entries(
                  filteredGos.reduce((acc: Record<string, GroupOrder[]>, go) => {
                    const grp = (go.group || "OTROS GRUPOS").trim().toUpperCase();
                    if (!acc[grp]) acc[grp] = [];
                    acc[grp].push(go);
                    return acc;
                  }, {})
                )
                  .sort(([a], [b]) => a.localeCompare(b))
                  .map(([groupName, groupGos]) => (
                    <div
                      key={groupName}
                      className="border border-[#eaeaea] bg-white rounded-2xl overflow-hidden"
                    >
                      <div className="bg-[#fafafa] border-b border-[#eaeaea] px-3.5 py-2 flex items-center justify-between">
                        <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#7a2648]">
                          {groupName}
                        </span>
                        <span className="bg-[#f9d8e6] text-[#7a2648] text-[10px] font-extrabold px-2.5 py-0.5 rounded-full">
                          {groupGos.length} GO{groupGos.length > 1 ? "s" : ""}
                        </span>
                      </div>

                      <div className="divide-y divide-[#f2f2f2]">
                        {groupGos.map((go) => {
                          const isSelected = currentGo?.id === go.id;
                          const count = claims.filter(
                            (c: any) =>
                              c.goId === go.id ||
                              (c.source === "go" &&
                                (c.goTitle || c.itemTitle || "")
                                  .toUpperCase()
                                  .includes((go.title || "").toUpperCase()))
                          ).length;
                          const st = (go.status as string) || "Abierto";

                          return (
                            <button
                              key={go.id}
                              type="button"
                              onClick={() => {
                                setSelectedGoId(go.id);
                                setAdminNote((go as any).adminNotes || "");
                              }}
                              className={`w-full p-3 flex items-center justify-between gap-3 text-left transition-colors ${
                                isSelected ? "bg-[#f9d8e6]/25" : "hover:bg-[#fafafa]"
                              }`}
                            >
                              <div className="flex items-center gap-3 min-w-0">
                                <img
                                  src={go.coverImage}
                                  alt={go.title}
                                  className="w-11 h-12 rounded-xl object-contain border border-[#eaeaea] bg-[#fafafa] flex-shrink-0"
                                />
                                <div className="min-w-0">
                                  <p className="text-xs font-extrabold text-[#141414] truncate">
                                    {go.title}
                                  </p>
                                  <p className="text-[10px] text-[#777777] truncate">
                                    {go.group}
                                  </p>
                                </div>
                              </div>

                              <div className="flex items-center gap-2 flex-shrink-0">
                                <span className="text-[11px] font-bold text-[#555555] flex items-center gap-1">
                                  <Users className="w-3 h-3" />
                                  <span>{count}</span>
                                </span>
                                <span
                                  className={`text-[9px] font-extrabold px-2.5 py-0.5 rounded-full ${
                                    st === "Cancelado"
                                      ? "bg-[#fff3d6] text-[#8a5a00]"
                                      : st === "Guardado"
                                      ? "bg-[#eaeaea] text-[#555555]"
                                      : "bg-[#d7f3ea] text-[#1c5946]"
                                  }`}
                                >
                                  {st === "Abierto" ? "Activo" : st}
                                </span>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))
              )}
            </div>
          </div>

          <div className="lg:col-span-7">
            {!currentGo ? (
              <div className="border border-[#eaeaea] bg-white rounded-3xl p-14 text-center text-xs text-[#888888]">
                Selecciona un Group Order de la izquierda.
              </div>
            ) : (
              <div className="border border-[#eaeaea] bg-white rounded-3xl p-5 sm:p-6 space-y-5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#f0f0f0] pb-4">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <img
                      src={currentGo.coverImage}
                      alt={currentGo.title}
                      className="w-14 h-16 rounded-xl object-contain border border-[#eaeaea] bg-[#fafafa]"
                    />
                    <div className="min-w-0">
                      <h3 className="text-base font-extrabold truncate">
                        {currentGo.title} ♡
                      </h3>
                      <div className="flex items-center gap-2 mt-1">
                        <span className="text-[#666666]">{currentGo.group}</span>
                        <span className="bg-[#d7f3ea] text-[#1c5946] text-[10px] font-bold px-2.5 py-0.5 rounded-full">
                          {currentGo.status}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleStatusChange("Guardado")}
                      className="border border-[#eaeaea] hover:border-[#141414] rounded-full px-3 py-1.5 text-[11px] font-extrabold inline-flex items-center gap-1"
                    >
                      <Archive className="w-3.5 h-3.5 text-[#7a2648]" />
                      <span>Guardar GO</span>
                    </button>

                    <Link
                      href={`/gos/${currentGo.id}`}
                      className="border border-[#141414] hover:bg-[#141414] hover:text-white rounded-full px-3 py-1.5 text-[11px] font-bold flex items-center gap-1.5"
                    >
                      <span>Vista pública</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 border-b border-[#eaeaea] pb-2">
                  {[
                    { id: "resumen", label: "Resumen", icon: LayoutGrid },
                    { id: "claims", label: `Claims (${currentGoClaims.length})`, icon: Users },
                    { id: "editar", label: "Editar / Stock", icon: Edit3 },
                    {
                      id: "updates",
                      label: `Actualizaciones (${currentGo.updates?.length || 0})`,
                      icon: Send,
                    },
                  ].map((t) => {
                    const Icon = t.icon;
                    const active = detailTab === t.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setDetailTab(t.id as any)}
                        className={`px-3 py-1.5 rounded-full font-bold flex items-center gap-1.5 ${
                          active
                            ? "bg-[#f9d8e6] text-[#7a2648]"
                            : "text-[#666666] hover:bg-[#fafafa]"
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        <span>{t.label}</span>
                      </button>
                    );
                  })}
                </div>

                {detailTab === "resumen" && (
                  <div className="space-y-4">
                    <div className="border border-[#eaeaea] rounded-2xl p-4 space-y-3">
                      <p className="font-extrabold">Estado general del GO (toca para cambiar)</p>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                        {GO_STAGES.map((st) => {
                          const active = currentGo.status === st.key;
                          return (
                            <button
                              key={st.key}
                              type="button"
                              onClick={() => handleStatusChange(st.key)}
                              className={`py-2 px-2 rounded-xl text-center border text-[10px] font-extrabold transition-colors ${
                                active
                                  ? "bg-[#b84c78] text-white border-[#b84c78]"
                                  : "bg-[#fafafa] text-[#555555] border-[#eaeaea] hover:border-[#141414]"
                              }`}
                            >
                              {st.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="border border-[#eaeaea] rounded-2xl p-4 space-y-2">
                        <p className="font-extrabold">Resumen de participación</p>
                        <div className="grid grid-cols-3 text-center pt-1">
                          <div>
                            <p className="text-base font-black">{uniqueJoinersCount}</p>
                            <p className="text-[10px] text-[#777777]">Joiners</p>
                          </div>
                          <div>
                            <p className="text-base font-black">{currentGoClaims.length}</p>
                            <p className="text-[10px] text-[#777777]">Claims</p>
                          </div>
                          <div>
                            <p className="text-base font-black">${goTotalUsd.toFixed(2)}</p>
                            <p className="text-[10px] text-[#777777]">Total GO</p>
                          </div>
                        </div>
                      </div>

                      <div className="border border-[#eaeaea] rounded-2xl p-4 space-y-1.5">
                        <p className="font-extrabold">Fechas del GO</p>
                        <p className="text-[11px] flex justify-between">
                          <span className="text-[#777777]">Cierre límite</span>
                          <span className="font-bold">
                            {new Date(currentGo.deadline).toLocaleDateString("es-EC", {
                              day: "2-digit",
                              month: "short",
                              year: "numeric",
                            })}
                          </span>
                        </p>
                        <p className="text-[11px] flex justify-between">
                          <span className="text-[#777777]">Estado actual</span>
                          <span className="font-bold text-[#7a2648]">{currentGo.status}</span>
                        </p>
                      </div>
                    </div>

                    <div className="border border-[#eaeaea] rounded-2xl p-4 space-y-2">
                      <div className="flex items-center justify-between">
                        <p className="font-extrabold">Progreso de pagos</p>
                        <button
                          type="button"
                          onClick={() => setDetailTab("claims")}
                          className="text-[11px] font-bold text-[#7a2648] hover:underline"
                        >
                          Editar claims →
                        </button>
                      </div>
                      <div className="w-full h-2.5 bg-[#f2f2f2] rounded-full overflow-hidden">
                        <div
                          className="h-full bg-[#e89bb9] rounded-full"
                          style={{ width: `${goPaidPct}%` }}
                        />
                      </div>
                      <div className="flex justify-between text-[11px] font-bold">
                        <span className="text-[#1c5946]">
                          ✓ Pagado: ${goPaidUsd.toFixed(2)} USD ({goPaidPct}%)
                        </span>
                        <span className="text-[#7a2648]">
                          Pendiente: ${goPendingUsd.toFixed(2)} USD
                        </span>
                      </div>
                    </div>

                    <div className="border border-[#eaeaea] rounded-2xl p-4 space-y-2">
                      <div className="flex items-center justify-between">
                        <p className="font-extrabold">Notas internas (solo admin)</p>
                        <button
                          type="button"
                          onClick={() => setEditingNote(!editingNote)}
                          className="text-[#666666] hover:text-black"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      {editingNote ? (
                        <div className="space-y-2">
                          <textarea
                            rows={2}
                            value={adminNote}
                            onChange={(e) => setAdminNote(e.target.value)}
                            placeholder="Ej: Compra en Weverse Global. Confirmar stock..."
                            className="w-full border border-[#dcdcdc] rounded-xl p-2 text-xs"
                          />
                          <button
                            type="button"
                            onClick={handleSaveNote}
                            className="bg-[#141414] text-white rounded-full px-3 py-1 text-[11px] font-bold"
                          >
                            Guardar nota
                          </button>
                        </div>
                      ) : (
                        <p className="text-[11px] text-[#666666]">
                          {adminNote ||
                            currentGo.adminNotes ||
                            "Sin notas internas. Toca el lápiz para anotar recordatorios de compra."}
                        </p>
                      )}
                    </div>
                  </div>
                )}

                {detailTab === "claims" && (
                  <div className="space-y-3">
                    {currentGoClaims.length > 0 && (
                      <div className="flex flex-wrap items-center justify-between gap-2 bg-[#fafafa] border border-[#eaeaea] rounded-2xl px-3.5 py-2.5">
                        <span className="text-[11px] font-bold text-[#555555]">
                          Edita aquí el integrante, título o foto de cada claim existente:
                        </span>
                        <button
                          type="button"
                          disabled={savingAllClaims}
                          onClick={handleSaveAllClaims}
                          className="bg-[#141414] hover:bg-[#b84c78] text-white rounded-full px-3.5 py-1.5 text-[11px] font-extrabold inline-flex items-center gap-1.5"
                        >
                          <Save className="w-3.5 h-3.5" />
                          <span>
                            {savingAllClaims
                              ? "Guardando todos..."
                              : `Guardar todos (${currentGoClaims.length})`}
                          </span>
                        </button>
                      </div>
                    )}

                    <div className="space-y-2.5 max-h-[62vh] overflow-y-auto pr-0.5">
                      {currentGoClaims.length === 0 ? (
                        <p className="text-[#888888] py-4 text-center">
                          Aún no hay claims registrados en este GO.
                        </p>
                      ) : (
                        currentGoClaims.map((c: any) => {
                          const pending = Math.max(
                            0,
                            Number(c.totalPrice || 0) - Number(c.amountPaid || 0)
                          );
                          const draft = claimEdits[c.id] || {
                            itemTitle: String(c.itemTitle || ""),
                            member: String(c.member || c.integrante || ""),
                            itemImage: String(c.itemImage || ""),
                          };
                          const previewSrc = draft.itemImage || currentGo.coverImage;

                          return (
                            <div
                              key={c.id}
                              className="border border-[#eaeaea] bg-[#fafafa]/50 rounded-2xl p-3.5 space-y-2.5"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-2.5 min-w-0">
                                  {previewSrc ? (
                                    <img
                                      src={previewSrc}
                                      alt={draft.itemTitle}
                                      className="w-11 h-11 rounded-xl object-cover border border-[#eaeaea] bg-white flex-shrink-0"
                                    />
                                  ) : (
                                    <div className="w-11 h-11 rounded-xl border border-[#eaeaea] bg-white flex items-center justify-center flex-shrink-0">
                                      <ImageIcon className="w-4 h-4 text-[#999999]" />
                                    </div>
                                  )}
                                  <div className="min-w-0">
                                    <button
                                      type="button"
                                      onClick={() => onOpenJoiner(c.userId)}
                                      className="font-extrabold text-[#1e4e79] hover:underline truncate block text-left"
                                    >
                                      {c.joinerName} ({c.joinerCode})
                                    </button>
                                    <p className="text-[10px] text-[#777777]">
                                      Total: ${Number(c.totalPrice || 0).toFixed(2)} · Abonado: $
                                      {Number(c.amountPaid || 0).toFixed(2)}
                                    </p>
                                  </div>
                                </div>

                                <span
                                  className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full flex-shrink-0 ${
                                    pending <= 0
                                      ? "bg-[#d7f3ea] text-[#1c5946]"
                                      : "bg-[#f9d8e6] text-[#7a2648]"
                                  }`}
                                >
                                  {pending <= 0 ? "Pagado" : `Debe $${pending.toFixed(2)}`}
                                </span>
                              </div>

                              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                                <div className="sm:col-span-5">
                                  <label className="block text-[10px] font-bold text-[#666666] mb-0.5">
                                    Integrante que pidió
                                  </label>
                                  <input
                                    type="text"
                                    placeholder="Ej: Sunoo, Jake, Ni-ki..."
                                    value={draft.member}
                                    onChange={(e) =>
                                      setClaimEdits((prev) => ({
                                        ...prev,
                                        [c.id]: { ...draft, member: e.target.value },
                                      }))
                                    }
                                    className="w-full bg-white border border-[#dcdcdc] rounded-lg px-2.5 py-1.5 text-xs font-bold"
                                  />
                                </div>

                                <div className="sm:col-span-7">
                                  <label className="block text-[10px] font-bold text-[#666666] mb-0.5">
                                    Nombre / Versión del ítem
                                  </label>
                                  <input
                                    type="text"
                                    placeholder="Ej: SOLO POB"
                                    value={draft.itemTitle}
                                    onChange={(e) =>
                                      setClaimEdits((prev) => ({
                                        ...prev,
                                        [c.id]: { ...draft, itemTitle: e.target.value },
                                      }))
                                    }
                                    className="w-full bg-white border border-[#dcdcdc] rounded-lg px-2.5 py-1.5 text-xs"
                                  />
                                </div>
                              </div>

                              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <PhotoUploader
                                    label="Subir foto"
                                    onUploaded={(url) =>
                                      setClaimEdits((prev) => ({
                                        ...prev,
                                        [c.id]: { ...draft, itemImage: url },
                                      }))
                                    }
                                  />
                                  {currentGo.coverImage && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setClaimEdits((prev) => ({
                                          ...prev,
                                          [c.id]: {
                                            ...draft,
                                            itemImage: currentGo.coverImage,
                                          },
                                        }))
                                      }
                                      className="border border-[#dcdcdc] bg-white hover:border-[#141414] rounded-full px-2.5 py-1 text-[10px] font-bold"
                                    >
                                      Usar foto del GO
                                    </button>
                                  )}
                                </div>

                                <button
                                  type="button"
                                  disabled={savingClaimId === c.id}
                                  onClick={() => handleSaveSingleClaim(c)}
                                  className="bg-[#7a2648] hover:bg-[#5e1b37] text-white rounded-full px-3.5 py-1.5 text-[11px] font-bold inline-flex items-center gap-1"
                                >
                                  <Save className="w-3 h-3" />
                                  <span>
                                    {savingClaimId === c.id ? "Guardando..." : "Guardar claim"}
                                  </span>
                                </button>
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>
                )}

                {detailTab === "editar" && (
                  <form onSubmit={handleSaveGoEdits} className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block font-bold mb-1">Grupo K-Pop</label>
                        <input
                          type="text"
                          required
                          value={editGroup}
                          onChange={(e) => setEditGroup(e.target.value)}
                          className="w-full bg-[#fafafa] border border-[#dcdcdc] rounded-xl px-3 py-2"
                        />
                      </div>
                      <div>
                        <label className="block font-bold mb-1">Fecha límite</label>
                        <input
                          type="datetime-local"
                          value={editDeadline}
                          onChange={(e) => setEditDeadline(e.target.value)}
                          className="w-full bg-[#fafafa] border border-[#dcdcdc] rounded-xl px-3 py-2"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block font-bold mb-1">Nombre del GO</label>
                      <input
                        type="text"
                        required
                        value={editTitle}
                        onChange={(e) => setEditTitle(e.target.value)}
                        className="w-full bg-[#fafafa] border border-[#dcdcdc] rounded-xl px-3 py-2"
                      />
                    </div>

                    <div>
                      <label className="block font-bold mb-1">
                        Foto principal del GO
                      </label>
                      <input
                        type="url"
                        value={editCover}
                        onChange={(e) => setEditCover(e.target.value)}
                        placeholder="https://..."
                        className="w-full bg-[#fafafa] border border-[#dcdcdc] rounded-xl px-3 py-2 mb-2"
                      />
                      <PhotoUploader
                        label="Subir nueva foto principal desde galería"
                        onUploaded={(url) => setEditCover(url)}
                      />
                    </div>

                    <div>
                      <label className="block font-bold mb-1">Descripción y reglas</label>
                      <textarea
                        rows={2}
                        value={editDesc}
                        onChange={(e) => setEditDesc(e.target.value)}
                        className="w-full bg-[#fafafa] border border-[#dcdcdc] rounded-xl px-3 py-2"
                      />
                    </div>

                    <div className="space-y-2.5 border-t border-[#eaeaea] pt-3">
                      <div className="flex items-center justify-between">
                        <p className="font-extrabold uppercase">
                          Opciones / Integrantes y Stock ({editVariants.length})
                        </p>
                        <button
                          type="button"
                          onClick={() =>
                            setEditVariants([
                              ...editVariants,
                              {
                                id: `${Date.now()}_${editVariants.length}`,
                                label: "",
                                price: "",
                                stock: "1",
                                image: "",
                              },
                            ])
                          }
                          className="bg-white border border-[#141414] rounded-full px-3 py-1 text-[11px] font-bold"
                        >
                          + Añadir integrante / ítem
                        </button>
                      </div>

                      {editVariants.map((v, idx) => (
                        <div
                          key={v.id}
                          className="bg-[#fafafa] p-3 rounded-2xl border border-[#eaeaea] space-y-2"
                        >
                          <div className="grid grid-cols-12 gap-2 items-center">
                            <input
                              type="text"
                              required
                              placeholder="Integrante / Ítem"
                              value={v.label}
                              onChange={(e) => {
                                const copy = [...editVariants];
                                copy[idx].label = e.target.value;
                                setEditVariants(copy);
                              }}
                              className="col-span-6 sm:col-span-5 bg-white border border-[#dcdcdc] rounded-lg px-2.5 py-1.5"
                            />
                            <input
                              type="number"
                              step="0.01"
                              required
                              placeholder="Precio $"
                              value={v.price}
                              onChange={(e) => {
                                const copy = [...editVariants];
                                copy[idx].price = e.target.value;
                                setEditVariants(copy);
                              }}
                              className="col-span-3 sm:col-span-2 bg-white border border-[#dcdcdc] rounded-lg px-2 py-1.5"
                            />
                            <input
                              type="number"
                              min="0"
                              required
                              placeholder="Stock"
                              value={v.stock}
                              onChange={(e) => {
                                const copy = [...editVariants];
                                copy[idx].stock = e.target.value;
                                setEditVariants(copy);
                              }}
                              className="col-span-2 bg-white border border-[#dcdcdc] rounded-lg px-2 py-1.5"
                            />
                            <input
                              type="url"
                              placeholder="Foto URL"
                              value={v.image}
                              onChange={(e) => {
                                const copy = [...editVariants];
                                copy[idx].image = e.target.value;
                                setEditVariants(copy);
                              }}
                              className="col-span-11 sm:col-span-2 bg-white border border-[#dcdcdc] rounded-lg px-2 py-1.5"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                setEditVariants(editVariants.filter((_, i) => i !== idx))
                              }
                              className="col-span-1 text-red-500 flex justify-center items-center"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                            <PhotoUploader
                              label="Subir foto desde galería"
                              onUploaded={(url) => {
                                const copy = [...editVariants];
                                copy[idx].image = url;
                                setEditVariants(copy);
                              }}
                            />
                            {v.image && (
                              <div className="flex items-center gap-2">
                                <img
                                  src={v.image}
                                  alt={v.label || "Vista previa"}
                                  className="w-9 h-9 rounded-lg object-cover border border-[#eaeaea] bg-white"
                                />
                                <button
                                  type="button"
                                  onClick={() => {
                                    const copy = [...editVariants];
                                    copy[idx].image = "";
                                    setEditVariants(copy);
                                  }}
                                  className="text-[10px] text-red-600 underline"
                                >
                                  Usar foto general del GO
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>

                    <button
                      type="submit"
                      disabled={savingEdit}
                      className="w-full bg-[#141414] hover:bg-[#b84c78] text-white rounded-full font-extrabold uppercase tracking-wider py-2.5 flex items-center justify-center gap-1.5 transition"
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>
                        {savingEdit
                          ? "Guardando cambios..."
                          : "Guardar cambios del GO y stock ♡"}
                      </span>
                    </button>
                  </form>
                )}

                {detailTab === "updates" && (
                  <div className="space-y-4">
                    <form
                      onSubmit={handlePublishUpdate}
                      className="bg-[#fafafa] border border-[#eaeaea] rounded-2xl p-3.5 space-y-2.5"
                    >
                      <textarea
                        rows={2}
                        required
                        placeholder="Publicar actualización o proof del GO..."
                        value={proofText}
                        onChange={(e) => setProofText(e.target.value)}
                        className="w-full bg-white border border-[#dcdcdc] rounded-xl p-2 text-xs"
                      />
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <PhotoUploader
                          label="Subir foto de proof"
                          onUploaded={(url) => setProofImg(url)}
                        />
                        <button
                          type="submit"
                          disabled={postingProof}
                          className="bg-[#141414] text-white rounded-full px-4 py-1.5 text-[11px] font-bold"
                        >
                          {postingProof ? "Publicando..." : "Publicar"}
                        </button>
                      </div>
                    </form>

                    <div className="space-y-2">
                      {(currentGo.updates || []).map((u: any) => (
                        <div
                          key={u.id}
                          className="border border-[#eaeaea] rounded-2xl p-3 space-y-1.5"
                        >
                          <p className="text-[10px] text-[#888888]">
                            {new Date(u.createdAt).toLocaleString("es-EC")}
                          </p>
                          <p className="text-xs font-medium">{u.text}</p>
                          {u.image && (
                            <img
                              src={u.image}
                              alt="Proof"
                              className="w-24 h-24 object-cover rounded-xl border border-[#eaeaea]"
                            />
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
