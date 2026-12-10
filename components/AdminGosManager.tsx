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

function extractOptionFromClaim(c: any, goTitle: string): string {
  const explicit = String(
    c.member || c.integrante || c.variant || c.option || ""
  ).trim();
  if (explicit) return explicit;

  const rawTitle = String(c.itemTitle || "").trim();
  if (!rawTitle) return "";

  if (rawTitle.includes("—")) {
    const parts = rawTitle.split("—");
    return parts[parts.length - 1].trim();
  }
  if (rawTitle.includes(" - ")) {
    const parts = rawTitle.split(" - ");
    return parts[parts.length - 1].trim();
  }
  if (goTitle && rawTitle.toLowerCase().startsWith(goTitle.toLowerCase())) {
    const rest = rawTitle
      .slice(goTitle.length)
      .replace(/^\s*[—–:|·-]\s*/, "")
      .trim();
    if (rest) return rest;
  }
  return rawTitle;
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

  // Estados para EDITAR GO y sus opciones/integrantes
  const [editGroup, setEditGroup] = useState("");
  const [editTitle, setEditTitle] = useState("");
  const [editCover, setEditCover] = useState("");
  const [editDeadline, setEditDeadline] = useState("");
  const [editDesc, setEditDesc] = useState("");
  const [editVariants, setEditVariants] = useState<VariantDraft[]>([]);
  const [savingEdit, setSavingEdit] = useState(false);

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

  // Cargar datos del GO y construir automáticamente la lista de opciones/integrantes
  useEffect(() => {
    if (!currentGo) return;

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

    const optionsMap = new Map<string, VariantDraft>();

    // 1. Primero cargar las opciones ya guardadas en el GO
    rawItems.forEach((it: any, idx: number) => {
      const lbl = String(it.label || it.name || it.nombre_producto || "").trim();
      if (!lbl) return;
      optionsMap.set(lbl.toLowerCase(), {
        id: String(it.id || `opt_${idx}`),
        label: lbl,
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
      });
    });

    // 2. Completar con las opciones/integrantes detectados en los claims de este GO
    currentGoClaims.forEach((c: any, idx: number) => {
      const optLabel = extractOptionFromClaim(c, currentGo.title || "");
      if (!optLabel) return;
      const key = optLabel.toLowerCase();
      if (!optionsMap.has(key)) {
        optionsMap.set(key, {
          id: String(c.itemId || `claim_opt_${idx}`),
          label: optLabel,
          price: String(c.totalPrice || ""),
          stock: "1",
          image: String(c.itemImage || ""),
        });
      } else {
        const existing = optionsMap.get(key)!;
        if (!existing.image && c.itemImage) {
          existing.image = String(c.itemImage);
        }
        if (!existing.price && c.totalPrice) {
          existing.price = String(c.totalPrice);
        }
      }
    });

    const mergedOptions = Array.from(optionsMap.values());
    if (mergedOptions.length > 0) {
      setEditVariants(mergedOptions);
    } else {
      setEditVariants([
        { id: `opt_0_${Date.now()}`, label: "", price: "", stock: "1", image: "" },
      ]);
    }
  }, [currentGo?.id, claims.length]);

  const uniqueJoinersCount = new Set(currentGoClaims.map((c) => c.userId)).size;
  const goTotalUsd = currentGoClaims.reduce((s, c) => s + Number(c.totalPrice || 0), 0);
  const goPaidUsd = currentGoClaims.reduce((s, c) => s + Number(c.amountPaid || 0), 0);
  const goPendingUsd = Math.max(0, goTotalUsd - goPaidUsd);
  const goPaidPct =
    goTotalUsd > 0 ? Math.min(100, Math.round((goPaidUsd / goTotalUsd) * 100)) : 0;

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
      const cleanTitle = editTitle.trim();
      const formattedItems = editVariants
        .filter((v) => v.label.trim())
        .map((v, i) => ({
          id: v.id || `${Date.now()}_${i}`,
          label: v.label.trim(),
          price: Number(v.price || 0),
          stock: Math.max(0, Number(v.stock || 0)),
          image: v.image.trim() || cleanCover,
        }));

      const payload: Record<string, any> = {
        group: editGroup.trim() || "OTROS GRUPOS",
        title: cleanTitle,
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
          titulo: cleanTitle,
          title: cleanTitle,
          imagen_general: cleanCover,
          coverImage: cleanCover,
          descripcion: payload.description,
          items: formattedItems,
        });
      } catch {}

      // Sincronizar cada opción/integrante editado con todos los claims que coincidan
      await Promise.all(
        currentGoClaims.map(async (c: any) => {
          if (!c.id) return;
          const claimOpt = extractOptionFromClaim(c, currentGo.title || "").toLowerCase();
          const matchedOption = formattedItems.find(
            (it) =>
              it.label.toLowerCase() === claimOpt ||
              claimOpt.includes(it.label.toLowerCase()) ||
              it.label.toLowerCase().includes(claimOpt)
          );

          const resolvedImg = matchedOption?.image || cleanCover;
          const resolvedMember = matchedOption?.label || extractOptionFromClaim(c, cleanTitle);

          const claimUpdates: Record<string, any> = {
            goTitle: cleanTitle,
          };
          if (cleanCover) claimUpdates.goImage = cleanCover;
          if (resolvedImg) {
            claimUpdates.itemImage = resolvedImg;
            claimUpdates.image = resolvedImg;
          }
          if (resolvedMember) {
            claimUpdates.member = resolvedMember;
            claimUpdates.integrante = resolvedMember;
          }

          try {
            await updateDoc(doc(firebaseDb, "claims", c.id), claimUpdates);
          } catch {}

          try {
            await updateDoc(doc(firebaseDb, "seguimiento_claims", c.id), {
              integrante: resolvedMember,
              slot: resolvedMember,
              imagen_producto: resolvedImg,
            });
          } catch {}
        })
      );

      setFeedback("¡Opciones, fotos y stock del GO guardados y sincronizados con los claims ♡!");
      await onRefresh();
    } finally {
      setSavingEdit(false);
    }
  };

  const handlePublishUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if
