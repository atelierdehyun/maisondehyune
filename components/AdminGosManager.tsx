"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { doc, updateDoc, addDoc, collection } from "firebase/firestore";
import { firebaseAuth, firebaseDb } from "@/lib/firebaseClient";
import type {
  GroupOrder,
  ClaimRecord,
  GoPaymentStages,
  ClaimPaymentStages,
} from "@/lib/types";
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
  Gift,
  X,
  UserPlus,
} from "lucide-react";

interface Props {
  gos: GroupOrder[];
  claims: ClaimRecord[];
  users?: any[];
  onRefresh: () => Promise<void>;
  onOpenJoiner: (uid: string) => void;
}

interface VariantDraft {
  id: string;
  originalItemId?: string;
  originalLabel?: string;
  label: string;
  price: string;
  stock: string;
  image: string;
}

type GoDetailTab = "resumen" | "claims" | "editar" | "updates";

const VALID_GO_TABS: GoDetailTab[] = ["resumen", "claims", "editar", "updates"];
const STORAGE_GO_ID_KEY = "hyune_admin_selected_go_id";
const STORAGE_GO_TAB_KEY = "hyune_admin_go_detail_tab";

function readSavedGoId(fallbackId = ""): string {
  if (typeof window === "undefined") return fallbackId;
  try {
    const saved = window.sessionStorage.getItem(STORAGE_GO_ID_KEY);
    return saved && saved.trim() ? saved.trim() : fallbackId;
  } catch {
    return fallbackId;
  }
}

function readSavedGoTab(): GoDetailTab {
  if (typeof window === "undefined") return "resumen";
  try {
    const saved = window.sessionStorage.getItem(
      STORAGE_GO_TAB_KEY
    ) as GoDetailTab | null;
    if (saved && VALID_GO_TABS.includes(saved)) return saved;
  } catch {}
  return "resumen";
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

function stripUndefinedDeep<T>(value: T): T {
  if (Array.isArray(value)) {
    return value
      .filter((item) => item !== undefined)
      .map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  if (value && typeof value === "object") {
    const out: Record<string, any> = {};
    for (const [k, v] of Object.entries(value as Record<string, any>)) {
      if (v !== undefined) {
        out[k] = stripUndefinedDeep(v);
      }
    }
    return out as T;
  }
  return value;
}

function normalizeGoStatus(rawStatus: any): string {
  const st = String(rawStatus || "Abierto").trim();
  if (st === "Guardado" || st === "Guardados" || st === "Archivado") {
    return "Guardado";
  }
  if (st === "Cancelado" || st === "Cancelados") {
    return "Cancelado";
  }
  return st || "Abierto";
}

function isHiddenFromMainList(rawStatus: any): boolean {
  const norm = normalizeGoStatus(rawStatus);
  return norm === "Guardado" || norm === "Cancelado";
}

function toDatetimeLocalValue(iso?: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

function buildDefaultStages(raw?: any, fallbackDeadline = ""): GoPaymentStages {
  const src = raw && typeof raw === "object" ? raw : {};
  const s1 = src.stage1 && typeof src.stage1 === "object" ? src.stage1 : {};
  const s2 = src.stage2 && typeof src.stage2 === "object" ? src.stage2 : {};
  const s3 = src.stage3 && typeof src.stage3 === "object" ? src.stage3 : {};

  return {
    stage1: {
      enabled: true,
      label: String(s1.label || "P1 - Inicial").trim() || "P1 - Inicial",
      amountPerItem:
        s1.amountPerItem !== undefined && s1.amountPerItem !== null
          ? Number(s1.amountPerItem)
          : 0,
      deadline: String(s1.deadline || fallbackDeadline || ""),
      notes: String(s1.notes || ""),
    } as any,
    stage2: {
      enabled: Boolean(s2.enabled),
      label:
        String(s2.label || "P2 - Traída y Fees/Impuestos").trim() ||
        "P2 - Traída y Fees/Impuestos",
      amountPerItem:
        s2.amountPerItem !== undefined && s2.amountPerItem !== null
          ? Number(s2.amountPerItem)
          : 0,
      deadline: String(s2.deadline || ""),
      notes: String(s2.notes || ""),
    },
    stage3: {
      enabled: Boolean(s3.enabled),
      label:
        String(s3.label || "P3 - Ruta EE. UU. -> Ecuador").trim() ||
        "P3 - Ruta EE. UU. -> Ecuador",
      amountPerItem:
        s3.amountPerItem !== undefined && s3.amountPerItem !== null
          ? Number(s3.amountPerItem)
          : 0,
      deadline: String(s3.deadline || ""),
      notes: String(s3.notes || ""),
    },
  };
}

function getClaimStagesView(
  claim: any,
  goStages: GoPaymentStages
): ClaimPaymentStages {
  const existing =
    claim.paymentStages && typeof claim.paymentStages === "object"
      ? claim.paymentStages
      : {};
  const qty = Math.max(1, Number(claim.quantity || 1));
  const totalPrice = Number(claim.totalPrice || 0);
  const amountPaid = Number(claim.amountPaid || 0);

  const s1Amount =
    existing.stage1?.amount !== undefined
      ? Number(existing.stage1.amount)
      : totalPrice;
  const s1Paid =
    existing.stage1?.paid !== undefined
      ? Number(existing.stage1.paid)
      : Math.min(s1Amount, amountPaid);

  const s2Enabled = Boolean(
    goStages.stage2?.enabled || existing.stage2?.enabled
  );
  const s2Amount =
    existing.stage2?.amount !== undefined
      ? Number(existing.stage2.amount)
      : s2Enabled
      ? Number(goStages.stage2?.amountPerItem || 0) * qty
      : 0;
  const s2Paid = Number(existing.stage2?.paid || 0);

  const s3Enabled = Boolean(
    goStages.stage3?.enabled || existing.stage3?.enabled
  );
  const s3Amount =
    existing.stage3?.amount !== undefined
      ? Number(existing.stage3.amount)
      : s3Enabled
      ? Number(goStages.stage3?.amountPerItem || 0) * qty
      : 0;
  const s3Paid = Number(existing.stage3?.paid || 0);

  return {
    stage1: {
      enabled: true,
      label: String(existing.stage1?.label || goStages.stage1.label),
      amount: s1Amount,
      paid: s1Paid,
      status:
        s1Amount > 0 && s1Paid >= s1Amount
          ? "Pagado completo"
          : s1Paid > 0
          ? "Pagado parcial"
          : "Pendiente de pago",
    },
    stage2: {
      enabled: s2Enabled,
      label: String(existing.stage2?.label || goStages.stage2.label),
      amount: s2Amount,
      paid: s2Paid,
      status: !s2Enabled
        ? "No habilitado"
        : s2Amount > 0 && s2Paid >= s2Amount
        ? "Pagado completo"
        : s2Paid > 0
        ? "Pagado parcial"
        : "Pendiente de pago",
    },
    stage3: {
      enabled: s3Enabled,
      label: String(existing.stage3?.label || goStages.stage3.label),
      amount: s3Amount,
      paid: s3Paid,
      status: !s3Enabled
        ? "No habilitado"
        : s3Amount > 0 && s3Paid >= s3Amount
        ? "Pagado completo"
        : s3Paid > 0
        ? "Pagado parcial"
        : "Pendiente de pago",
    },
  };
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
  users = [],
  onRefresh,
  onOpenJoiner,
}: Props) {
  const [viewMode, setViewMode] = useState<"manage" | "create">("manage");
  const [statusFilter, setStatusFilter] = useState<string>("Todos");
  const [groupFilter, setGroupFilter] = useState<string>("TODOS");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedGoId, setSelectedGoId] = useState<string>(() =>
    readSavedGoId(gos[0]?.id || "")
  );
  const [detailTab, setDetailTab] = useState<GoDetailTab>(() =>
    readSavedGoTab()
  );
  const [feedback, setFeedback] = useState("");
  const [localStatusOverrides, setLocalStatusOverrides] = useState<
    Record<string, string>
  >({});

  const selectGoAndPersist = React.useCallback((id: string) => {
    setSelectedGoId(id);
    try {
      if (id) {
        window.sessionStorage.setItem(STORAGE_GO_ID_KEY, id);
      }
    } catch {}
  }, []);

  const selectDetailTabAndPersist = React.useCallback((tab: GoDetailTab) => {
    setDetailTab(tab);
    try {
      window.sessionStorage.setItem(STORAGE_GO_TAB_KEY, tab);
    } catch {}
  }, []);

  const [editingNote, setEditingNote] = useState(false);
  const [adminNote, setAdminNote] = useState("");
  const [proofText, setProofText] = useState("");
  const [proofImg, setProofImg] = useState("");
  const [postingProof, setPostingProof] = useState(false);

  const [showManualClaimForm, setShowManualClaimForm] = useState(false);
  const [manualJoinerSearch, setManualJoinerSearch] = useState("");
  const [manualUserId, setManualUserId] = useState("");
  const [manualOptionLabel, setManualOptionLabel] = useState("");
  const [manualQty, setManualQty] = useState("1");
  const [manualPrice, setManualPrice] = useState("");
  const [manualPaidAmount, setManualPaidAmount] = useState("");
  const [manualPaidMode, setManualPaidMode] = useState<
    "unpaid" | "full" | "custom"
  >("full");
  const [savingManualClaim, setSavingManualClaim] = useState(false);

  const [editingSingleClaim, setEditingSingleClaim] = useState<any | null>(null);
  const [singleClaimOption, setSingleClaimOption] = useState("");
  const [singleClaimQty, setSingleClaimQty] = useState("1");
  const [singleClaimTotal, setSingleClaimTotal] = useState("");
  const [singleClaimPaid, setSingleClaimPaid] = useState("");
  const [savingSingleClaim, setSavingSingleClaim] = useState(false);

  const [goGroup, setGoGroup] = useState("Stray Kids");
  const [goTitle, setGoTitle] = useState("");
  const [goCover, setGoCover] = useState("");
  const [goDeadline, setGoDeadline] = useState("");
  const [goStatus, setGoStatus] = useState<string>("Abierto");
  const [goDesc, setGoDesc] = useState("");
  const [goBonusText, setGoBonusText] = useState("");
  const [goBonusImages, setGoBonusImages] = useState<string[]>([]);
  const [goBonusUrlInput, setGoBonusUrlInput] = useState("");
  const [goVariants, setGoVariants] = useState<VariantDraft[]>([
    { id: "v1", label: "", price: "", stock: "1", image: "" },
  ]);
  const [saving, setSaving] = useState(false);

  const [editGroup, setEditGroup] = useState("");
  const [editTitle, setEditTitle] = useState("");
  const [editCover, setEditCover] = useState("");
  const [editDeadline, setEditDeadline] = useState("");
  const [editDesc, setEditDesc] = useState("");
  const [editBonusText, setEditBonusText] = useState("");
  const [editBonusImages, setEditBonusImages] = useState<string[]>([]);
  const [editBonusUrlInput, setEditBonusUrlInput] = useState("");
  const [editVariants, setEditVariants] = useState<VariantDraft[]>([]);
  const [editStages, setEditStages] = useState<GoPaymentStages>(() =>
    buildDefaultStages()
  );
  const [savingEdit, setSavingEdit] = useState(false);

  const getEffectiveStatus = (go: any): string => {
    if (localStatusOverrides[go.id]) {
      return normalizeGoStatus(localStatusOverrides[go.id]);
    }
    return normalizeGoStatus(go.status ?? go.estado);
  };

  const uniqueGroups = Array.from(
    new Set(
      gos
        .filter((g) => !isHiddenFromMainList(getEffectiveStatus(g)))
        .map((g) => (g.group || "OTROS GRUPOS").trim().toUpperCase())
    )
  ).sort((a, b) => a.localeCompare(b));

  const visibleBaseGos = gos.filter(
    (g) => !isHiddenFromMainList(getEffectiveStatus(g))
  );
  const activeCount = gos.filter(
    (g) => getEffectiveStatus(g) === "Abierto"
  ).length;
  const closingCount = gos.filter(
    (g) => getEffectiveStatus(g) === "Cerrado"
  ).length;
  const buyingCount = gos.filter(
    (g) => getEffectiveStatus(g) === "Comprado en Corea"
  ).length;
  const transitCount = gos.filter(
    (g) => getEffectiveStatus(g) === "En camino a Ecuador"
  ).length;
  const receivedCount = gos.filter(
    (g) => getEffectiveStatus(g) === "En bodega Ecuador"
  ).length;
  const savedCount = gos.filter(
    (g) => getEffectiveStatus(g) === "Guardado"
  ).length;
  const cancelledCount = gos.filter(
    (g) => getEffectiveStatus(g) === "Cancelado"
  ).length;

  const filteredGos = gos.filter((g) => {
    const st = getEffectiveStatus(g);
    if (statusFilter === "Todos" && isHiddenFromMainList(st)) return false;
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
    gos.find((g) => g.id === selectedGoId) ||
    filteredGos.find((g) => g.id === selectedGoId) ||
    filteredGos[0] ||
    null;
  const currentGoStatus = currentGo ? getEffectiveStatus(currentGo) : "";
  const currentGoStages: GoPaymentStages = buildDefaultStages(
    currentGo?.paymentStages,
    currentGo?.deadline || ""
  );

  const currentGoClaims = currentGo
    ? claims.filter(
        (c: any) =>
          c.goId === currentGo.id ||
          (c.source === "go" &&
            !c.goId &&
            currentGo.title &&
            (c.goTitle || c.itemTitle || "")
              .toUpperCase()
              .includes(String(currentGo.title).toUpperCase()))
      )
    : [];

  const getClaimsCountForVariant = (v: VariantDraft): number => {
    const origId = String(v.originalItemId || "").trim();
    const candidates = new Set(
      [v.originalLabel, v.label]
        .map((s) => String(s || "").trim().toLowerCase())
        .filter(Boolean)
    );
    const cleanVariantCore = String(v.label || "")
      .toLowerCase()
      .replace(/\b(olive\s*young|solo\s*pob|pob|set|random|batch\s*\d+)\b/gi, "")
      .replace(/[^a-z0-9\-]+/gi, " ")
      .trim();

    return currentGoClaims.filter((c: any) => {
      const cItemId = String(c.itemId || "").trim();
      if (origId && cItemId && cItemId === origId) return true;

      const lbl = extractOptionFromClaim(c, currentGo?.title || "")
        .trim()
        .toLowerCase();
      if (candidates.size > 0 && candidates.has(lbl)) return true;

      const cleanClaimCore = lbl
        .replace(/\b(olive\s*young|solo\s*pob|pob|set|random|batch\s*\d+)\b/gi, "")
        .replace(/[^a-z0-9\-]+/gi, " ")
        .trim();

      return (
        cleanVariantCore.length >= 2 &&
        cleanClaimCore.length >= 2 &&
        (cleanVariantCore.includes(cleanClaimCore) ||
          cleanClaimCore.includes(cleanVariantCore))
      );
    }).length;
  };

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
    setEditBonusText(String(currentGo.bonusEventText || ""));
    setEditBonusImages(
      Array.isArray(currentGo.bonusImages)
        ? currentGo.bonusImages.filter(Boolean)
        : []
    );
    setEditStages(
      buildDefaultStages(currentGo.paymentStages, currentGo.deadline || "")
    );

    const rawItems: any[] = Array.isArray(currentGo.items)
      ? currentGo.items
      : Array.isArray(currentGo.variants)
      ? currentGo.variants
      : Array.isArray(currentGo.productos)
      ? currentGo.productos
      : [];

    const loadedOptions: VariantDraft[] = rawItems
      .map((it: any, idx: number) => {
        const lbl = String(
          it.label || it.name || it.nombre_producto || ""
        ).trim();
        const rawId = String(it.id || `opt_${idx}`).trim();
        return {
          id: rawId,
          originalItemId: rawId,
          originalLabel: lbl,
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
        };
      })
      .filter((v) => v.label.length > 0);

    if (loadedOptions.length > 0) {
      setEditVariants(loadedOptions);
    } else {
      setEditVariants([
        {
          id: `opt_0_${Date.now()}`,
          label: "",
          price: "",
          stock: "1",
          image: "",
        },
      ]);
    }
  }, [currentGo?.id]);

  useEffect(() => {
    if (!currentGo) return;
    const goItems: any[] = Array.isArray(currentGo.items)
      ? currentGo.items
      : Array.isArray(currentGo.variants)
      ? currentGo.variants
      : [];
    const firstOpt = goItems[0];
    setManualOptionLabel(
      String(firstOpt?.label || firstOpt?.name || "").trim()
    );
    setManualPrice(
      firstOpt?.price !== undefined && firstOpt?.price !== null
        ? String(firstOpt.price)
        : "10"
    );
    setManualPaidAmount(
      firstOpt?.price !== undefined && firstOpt?.price !== null
        ? String(firstOpt.price)
        : "10"
    );
    setManualPaidMode("full");
    setManualQty("1");
  }, [currentGo?.id]);

  const handleSelectManualOption = (optLabel: string) => {
    setManualOptionLabel(optLabel);
    const goItems: any[] = Array.isArray(currentGo?.items)
      ? currentGo.items
      : Array.isArray(currentGo?.variants)
      ? currentGo.variants
      : [];
    const found = goItems.find(
      (it: any) =>
        String(it?.label || it?.name || "")
          .trim()
          .toLowerCase() === optLabel.trim().toLowerCase()
    );
    if (found && found.price !== undefined && found.price !== null) {
      const unitP = Number(found.price) || 0;
      const qtyNum = Math.max(1, Number(manualQty || 1));
      const totalCalc = Number((unitP * qtyNum).toFixed(2));
      setManualPrice(String(unitP));
      if (manualPaidMode === "full") {
        setManualPaidAmount(String(totalCalc));
      }
    }
  };

  const handleCreateManualClaim = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentGo || !manualUserId || !manualOptionLabel.trim()) {
      setFeedback("Selecciona una joiner y escribe o elige la opción/integrante.");
      return;
    }

    const targetUser = (users || []).find(
      (u: any) => String(u?.uid || "").trim() === manualUserId.trim()
    );
    if (!targetUser) {
      setFeedback("No se encontró la joiner seleccionada.");
      return;
    }

    setSavingManualClaim(true);
    setFeedback("");

    try {
      const goItems: any[] = Array.isArray(currentGo.items)
        ? currentGo.items
        : Array.isArray(currentGo.variants)
        ? currentGo.variants
        : [];
      const matchedItem = goItems.find(
        (it: any) =>
          String(it?.label || it?.name || "")
            .trim()
            .toLowerCase() === manualOptionLabel.trim().toLowerCase()
      );

      const qty = Math.max(1, Number(manualQty || 1));
      const unitPrice = Math.max(
        0,
        manualPrice !== ""
          ? Number(manualPrice)
          : Number(matchedItem?.price ?? 0)
      );
      const totalPrice = Number((unitPrice * qty).toFixed(2));

      const amountPaid =
        manualPaidMode === "full"
          ? totalPrice
          : manualPaidMode === "unpaid"
          ? 0
          : Math.max(0, Number(manualPaidAmount || 0));

      const paymentStatus =
        totalPrice > 0 && amountPaid >= totalPrice - 0.01
          ? "Pagado"
          : amountPaid > 0
          ? "Abonado"
          : "Pendiente";

      const cleanGoTitle = String(currentGo.title || "Group Order").trim();
      const cleanOption = manualOptionLabel.trim();
      const itemImg = String(
        matchedItem?.image ||
          matchedItem?.imagen ||
          currentGo.coverImage ||
          currentGo.image ||
          ""
      ).trim();

      const newClaimDoc = stripUndefinedDeep({
        goId: String(currentGo.id),
        goTitle: cleanGoTitle,
        itemId: matchedItem?.id ? String(matchedItem.id) : "",
        itemTitle: `${cleanGoTitle} — ${cleanOption}`,
        member: cleanOption,
        option: cleanOption,
        variant: cleanOption,
        itemImage: itemImg,
        goImage: String(currentGo.coverImage || currentGo.image || "").trim(),
        source: "go",
        userId: String(targetUser.uid),
        userEmail: String(targetUser.email || "").trim(),
        joinerName: String(
          targetUser.name || targetUser.email || "Joiner"
        ).trim(),
        joinerCode: String(targetUser.joinerCode || "").trim(),
        quantity: qty,
        unitPrice,
        totalPrice,
        amountPaid,
        status: paymentStatus,
        createdAt: new Date().toISOString(),
        manualClaim: true,
      });

      await addDoc(collection(firebaseDb, "claims"), newClaimDoc);
      await onRefresh();

      setShowManualClaimForm(false);
      setFeedback(
        `Claim manual agregado para ${
          targetUser.name || targetUser.email
        } en "${cleanGoTitle}" (${cleanOption}) ♡`
      );
    } catch (err: any) {
      setFeedback(
        `No se pudo crear el claim manual: ${err?.message || "error inesperado"}`
      );
    } finally {
      setSavingManualClaim(false);
    }
  };

  const openSingleClaimEditor = (claim: any) => {
    setEditingSingleClaim(claim);
    setSingleClaimOption(extractOptionFromClaim(claim, currentGo?.title || ""));
    setSingleClaimQty(String(Math.max(1, Number(claim.quantity || 1))));
    setSingleClaimTotal(Number(claim.totalPrice || 0).toFixed(2));
    setSingleClaimPaid(Number(claim.amountPaid || 0).toFixed(2));
  };

  const handleSaveSingleClaim = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingSingleClaim || !currentGo) return;
    setSavingSingleClaim(true);
    setFeedback("");

    try {
      const cleanGoTitle = String(currentGo.title || "Group Order").trim();
      const cleanOpt = singleClaimOption.trim() || "Ítem GO";
      const qty = Math.max(1, Number(singleClaimQty || 1));
      const totalVal = Math.max(0, Number(singleClaimTotal || 0));
      const paidVal = Math.max(0, Number(singleClaimPaid || 0));
      const unitVal = qty > 0 ? Number((totalVal / qty).toFixed(2)) : totalVal;

      const matchedItem = (Array.isArray(currentGo.items) ? currentGo.items : []).find(
        (it: any) =>
          String(it?.label || it?.name || "")
            .trim()
            .toLowerCase() === cleanOpt.toLowerCase()
      );

      const nextStatus =
        totalVal > 0 && paidVal >= totalVal - 0.01
          ? "Pagado"
          : paidVal > 0
          ? "Abonado"
          : "Pendiente";

      await updateDoc(doc(firebaseDb, "claims", String(editingSingleClaim.id)), {
        goId: String(currentGo.id),
        goTitle: cleanGoTitle,
        itemId: matchedItem?.id ? String(matchedItem.id) : String(editingSingleClaim.itemId || ""),
        itemTitle: `${cleanGoTitle} — ${cleanOpt}`,
        member: cleanOpt,
        option: cleanOpt,
        variant: cleanOpt,
        itemImage: String(
          matchedItem?.image ||
            matchedItem?.imagen ||
            editingSingleClaim.itemImage ||
            currentGo.coverImage ||
            ""
        ).trim(),
        quantity: qty,
        unitPrice: unitVal,
        totalPrice: totalVal,
        amountPaid: paidVal,
        status: nextStatus,
      });

      await onRefresh();
      setEditingSingleClaim(null);
      setFeedback(`Claim de ${editingSingleClaim.joinerName} actualizado a "${cleanOpt}" ♡`);
    } catch (err: any) {
      setFeedback(
        `No se pudo actualizar el claim: ${err?.message || "error inesperado"}`
      );
    } finally {
      setSavingSingleClaim(false);
    }
  };

  const uniqueJoinersCount = new Set(currentGoClaims.map((c) => c.userId)).size;
  const goTotalUsd = currentGoClaims.reduce(
    (s, c) => s + Number(c.totalPrice || 0),
    0
  );
  const goPaidUsd = currentGoClaims.reduce(
    (s, c) => s + Number(c.amountPaid || 0),
    0
  );
  const goPendingUsd = Math.max(0, goTotalUsd - goPaidUsd);
  const goPaidPct =
    goTotalUsd > 0
      ? Math.min(100, Math.round((goPaidUsd / goTotalUsd) * 100))
      : 0;

  const handleStatusChange = async (newStatus: string) => {
    if (!currentGo) return;
    const normalized = normalizeGoStatus(newStatus);

    setLocalStatusOverrides((prev) => ({
      ...prev,
      [currentGo.id]: normalized,
    }));

    try {
      await updateDoc(doc(firebaseDb, "group_orders", currentGo.id), {
        status: normalized,
        estado: normalized,
      });
    } catch {}

    try {
      await updateDoc(doc(firebaseDb, "gos", currentGo.id), {
        status: normalized,
        estado: normalized,
      });
    } catch {}

    try {
      const token = await firebaseAuth.currentUser
        ?.getIdToken()
        .catch(() => undefined);
      if (token) {
        await fetch(`/api/gos/${currentGo.id}`, {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ status: normalized, estado: normalized }),
        }).catch(() => {});
      }
    } catch {}

    setFeedback(
      normalized === "Guardado"
        ? "GO marcado como Guardado (oculto de la lista principal) ♡"
        : normalized === "Cancelado"
        ? "GO marcado como Cancelado (oculto de la lista principal) ♡"
        : `Estado actualizado a "${normalized}" ♡`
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
    setFeedback("");

    try {
      const user = firebaseAuth.currentUser;
      if (!user) {
        throw new Error("Tu sesión expiró. Vuelve a iniciar sesión.");
      }

      const token = await user.getIdToken();
      const cleanCover = editCover.trim();
      const cleanTitle = editTitle.trim();

      const validVariants = editVariants.filter((v) => v.label.trim());
      const formattedItems = validVariants.map((v, i) => ({
        id: v.id || `opt_${Date.now()}_${i}`,
        label: v.label.trim(),
        price: Math.max(0, Number(v.price || 0)),
        stock: Math.max(0, Number(v.stock || 0)),
        image: v.image.trim() || cleanCover || "",
      }));

      const normalizedStages: any = {
        stage1: {
          enabled: true,
          label: String(editStages.stage1.label || "P1 - Inicial").trim(),
          amountPerItem: 0,
          deadline: String(editStages.stage1.deadline || ""),
          notes: String(editStages.stage1.notes || "").trim(),
        },
        stage2: {
          enabled: Boolean(editStages.stage2.enabled),
          label: String(
            editStages.stage2.label || "P2 - Traída y Fees/Impuestos"
          ).trim(),
          amountPerItem: Math.max(
            0,
            Number(editStages.stage2.amountPerItem || 0)
          ),
          deadline: String(editStages.stage2.deadline || ""),
          notes: String(editStages.stage2.notes || "").trim(),
        },
        stage3: {
          enabled: Boolean(editStages.stage3.enabled),
          label: String(
            editStages.stage3.label || "P3 - Ruta EE. UU. -> Ecuador"
          ).trim(),
          amountPerItem: Math.max(
            0,
            Number(editStages.stage3.amountPerItem || 0)
          ),
          deadline: String(editStages.stage3.deadline || ""),
          notes: String(editStages.stage3.notes || "").trim(),
        },
      };

      const payload: Record<string, any> = stripUndefinedDeep({
        group: editGroup.trim() || "OTROS GRUPOS",
        title: cleanTitle,
        coverImage: cleanCover,
        description: editDesc.trim(),
        bonusEventText: editBonusText.trim(),
        bonusImages: editBonusImages.map((u) => u.trim()).filter(Boolean),
        items: formattedItems,
        paymentStages: normalizedStages,
        syncClaims: false,
      });

      if (editDeadline) {
        const parsedDate = new Date(editDeadline);
        if (!Number.isNaN(parsedDate.getTime())) {
          payload.deadline = parsedDate.toISOString();
        }
      }

      const res = await fetch(`/api/gos/${encodeURIComponent(currentGo.id)}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || `Error ${res.status} al guardar.`);
      }

      for (const v of validVariants) {
        const itemId = String(v.originalItemId || v.id || "").trim();
        const oldLbl = String(v.originalLabel || "").trim().toLowerCase();
        const newLbl = v.label.trim();
        const newLblLower = newLbl.toLowerCase();
        const newImg = v.image.trim() || cleanCover || "";

        if (!newLbl) continue;

        const cleanNewCore = newLblLower
          .replace(/\b(olive\s*young|solo\s*pob|pob|set|random|batch\s*\d+)\b/gi, "")
          .replace(/[^a-z0-9\-]+/gi, " ")
          .trim();

        const matchingClaims = currentGoClaims.filter((c: any) => {
          const cItemId = String(c.itemId || "").trim();
          if (itemId && cItemId && cItemId === itemId) return true;

          const currentOpt = extractOptionFromClaim(c, currentGo.title || "")
            .trim()
            .toLowerCase();
          if (!currentOpt) return false;

          if (oldLbl && currentOpt === oldLbl) return true;
          if (currentOpt === newLblLower) return true;

          const cleanClaimCore = currentOpt
            .replace(/\b(olive\s*young|solo\s*pob|pob|set|random|batch\s*\d+)\b/gi, "")
            .replace(/[^a-z0-9\-]+/gi, " ")
            .trim();

          if (
            cleanNewCore.length >= 2 &&
            cleanClaimCore.length >= 2 &&
            (cleanNewCore.includes(cleanClaimCore) ||
              cleanClaimCore.includes(cleanNewCore))
          ) {
            return true;
          }

          return false;
        });

        for (const c of matchingClaims) {
          const updatedItemTitle = `${cleanTitle} — ${newLbl}`;
          const claimUpdates: Record<string, any> = stripUndefinedDeep({
            goId: String(currentGo.id),
            goTitle: cleanTitle,
            itemId: itemId || String(c.itemId || ""),
            itemTitle: updatedItemTitle,
            member: newLbl,
            option: newLbl,
            variant: newLbl,
            itemImage: newImg,
          });
          await updateDoc(
            doc(firebaseDb, "claims", String((c as any).id)),
            claimUpdates
          ).catch(() => {});
        }
      }

      await onRefresh();
      setFeedback("¡Cambios del GO guardados y sincronizados correctamente ♡!");
    } catch (err: any) {
      setFeedback(
        `No se pudo guardar: ${err?.message || "error inesperado"}`
      );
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
        body: JSON.stringify({
          text: proofText.trim(),
          image: proofImg.trim(),
        }),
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

      const defaultStages: any = {
        stage1: {
          enabled: true,
          label: "P1 - Inicial",
          amountPerItem: 0,
          deadline: new Date(goDeadline).toISOString(),
          notes: "Pago inicial del ítem al abrir el GO.",
        },
        stage2: {
          enabled: false,
          label: "P2 - Traída y Fees/Impuestos",
          amountPerItem: 0,
          deadline: "",
          notes: "",
        },
        stage3: {
          enabled: false,
          label: "P3 - Ruta EE. UU. -> Ecuador",
          amountPerItem: 0,
          deadline: "",
          notes: "",
        },
      };

      const createdRef = await addDoc(
        collection(firebaseDb, "group_orders"),
        stripUndefinedDeep({
          group: goGroup.trim(),
          title: goTitle.trim(),
          coverImage: goCover.trim(),
          description: goDesc.trim(),
          bonusEventText: goBonusText.trim(),
          bonusImages: goBonusImages.map((u) => u.trim()).filter(Boolean),
          status: goStatus,
          deadline: new Date(goDeadline).toISOString(),
          items: formattedItems,
          paymentStages: defaultStages,
          updates: [],
          createdAt: new Date().toISOString(),
        })
      );

      selectGoAndPersist(createdRef.id);
      setGoTitle("");
      setGoCover("");
      setGoDesc("");
      setGoBonusText("");
      setGoBonusImages([]);
      setGoBonusUrlInput("");
      setGoVariants([
        { id: "v1", label: "", price: "", stock: "1", image: "" },
      ]);
      setFeedback("¡Group Order publicado exitosamente ♡!");
      setViewMode("manage");
      await onRefresh();
    } finally {
      setSaving(false);
    }
  };

  const currentGoOptionList: string[] = Array.from(
    new Set(
      (Array.isArray(currentGo?.items) ? currentGo.items : [])
        .map((it: any) => String(it?.label || it?.name || "").trim())
        .filter(Boolean)
    )
  );

  const filteredJoinersForManual = (users || [])
    .filter(Boolean)
    .filter((u: any) => {
      if (!manualJoinerSearch.trim()) return true;
      const q = manualJoinerSearch.toLowerCase();
      return (
        String(u.name || "")
          .toLowerCase()
          .includes(q) ||
        String(u.email || "")
          .toLowerCase()
          .includes(q) ||
        String(u.joinerCode || "")
          .toLowerCase()
          .includes(q)
      );
    });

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
          <button
            type="button"
            onClick={() => setFeedback("")}
            className="underline"
          >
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
              <label className="block font-bold mb-1">
                Nombre del Group Order
              </label>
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
                <label className="block font-bold mb-1">
                  Foto principal del GO
                </label>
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
                <label className="block font-bold mb-1 text-[#7a2648]">
                  Fecha límite
                </label>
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
              <label className="block font-bold mb-1">
                Descripción y reglas
              </label>
              <textarea
                rows={3}
                value={goDesc}
                onChange={(e) => setGoDesc(e.target.value)}
                className="w-full bg-[#fafafa] border border-[#dcdcdc] rounded-xl px-3 py-2"
              />
            </div>

            <div className="rounded-2xl border border-[#f3dce6] bg-[#fff9fb] p-4 space-y-3">
              <div className="flex items-center gap-1.5 font-extrabold text-[#b84c78]">
                <Gift className="w-4 h-4" />
                <span>Bonus Event / Regalitos por compra general ♡ (Opcional)</span>
              </div>
              <textarea
                rows={2}
                value={goBonusText}
                onChange={(e) => setGoBonusText(e.target.value)}
                placeholder="Ej: Por cada ₩30,000 KRW de compra recibirás 1 photocard exclusiva..."
                className="w-full bg-white border border-[#f0c6d8] rounded-xl px-3 py-2 text-xs"
              />
              <div className="flex flex-wrap items-center gap-2">
                <PhotoUploader
                  label="+ Subir foto de regalito"
                  onUploaded={(url) =>
                    setGoBonusImages((prev) => [...prev, url])
                  }
                />
                <div className="flex-1 min-w-[200px] flex gap-1.5">
                  <input
                    type="url"
                    value={goBonusUrlInput}
                    onChange={(e) => setGoBonusUrlInput(e.target.value)}
                    placeholder="O pega URL de foto..."
                    className="flex-1 bg-white border border-[#dcdcdc] rounded-xl px-2.5 py-1 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!goBonusUrlInput.trim()) return;
                      setGoBonusImages((prev) => [
                        ...prev,
                        goBonusUrlInput.trim(),
                      ]);
                      setGoBonusUrlInput("");
                    }}
                    className="bg-white border border-[#141414] rounded-xl px-3 py-1 text-[11px] font-bold"
                  >
                    Añadir
                  </button>
                </div>
              </div>
              {goBonusImages.length > 0 && (
                <div className="grid grid-cols-4 sm:grid-cols-8 gap-2 pt-1">
                  {goBonusImages.map((src, i) => (
                    <div
                      key={`${src}_${i}`}
                      className="relative aspect-[3/4] rounded-xl border border-[#eaeaea] bg-white overflow-hidden"
                    >
                      <img
                        src={src}
                        alt={`Regalito ${i + 1}`}
                        className="w-full h-full object-cover"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setGoBonusImages((prev) =>
                            prev.filter((_, idx) => idx !== i)
                          )
                        }
                        className="absolute top-1 right-1 bg-black/75 text-white rounded-full p-0.5"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="space-y-2.5 border-t border-[#eaeaea] pt-3">
              <div className="flex justify-between items-center">
                <p className="font-extrabold uppercase">Opciones / Integrantes</p>
                <button
                  type="button"
                  onClick={() =>
                    setGoVariants([
                      ...goVariants,
                      {
                        id: Date.now().toString(),
                        label: "",
                        price: "",
                        stock: "1",
                        image: "",
                      },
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
                  className="flex flex-col sm:flex-row sm:items-center gap-2.5 bg-[#fafafa] p-3 rounded-2xl border border-[#eaeaea]"
                >
                  <div className="w-12 h-12 rounded-xl border border-[#eaeaea] bg-white flex items-center justify-center overflow-hidden flex-shrink-0">
                    {v.image ? (
                      <img
                        src={v.image}
                        alt={v.label || "Opción"}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <ImageIcon className="w-4 h-4 text-[#aaaaaa]" />
                    )}
                  </div>

                  <div className="flex-1 grid grid-cols-12 gap-2">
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
                      className="col-span-6 bg-white border border-[#dcdcdc] rounded-lg px-2.5 py-1.5"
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
                      className="col-span-3 bg-white border border-[#dcdcdc] rounded-lg px-2 py-1.5"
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
                      className="col-span-3 bg-white border border-[#dcdcdc] rounded-lg px-2 py-1.5"
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-2 flex-shrink-0">
                    <PhotoUploader
                      label="Foto"
                      onUploaded={(url) => {
                        const copy = [...goVariants];
                        copy[idx].image = url;
                        setGoVariants(copy);
                      }}
                    />
                    {goCover && (
                      <button
                        type="button"
                        onClick={() => {
                          const copy = [...goVariants];
                          copy[idx].image = goCover;
                          setGoVariants(copy);
                        }}
                        className="border border-[#dcdcdc] bg-white hover:border-[#141414] rounded-full px-2.5 py-1 text-[10px] font-bold"
                      >
                        Usar foto del GO
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        setGoVariants(goVariants.filter((_, i) => i !== idx))
                      }
                      className="text-red-500 p-1.5"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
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
                { key: "Cancelado", label: `Cancelado (${cancelledCount})` },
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
                                !c.goId &&
                                go.title &&
                                (c.goTitle || c.itemTitle || "")
                                  .toUpperCase()
                                  .includes(String(go.title).toUpperCase()))
                          ).length;
                          const st = getEffectiveStatus(go);

                          return (
                            <button
                              key={go.id}
                              type="button"
                              onClick={() => {
                                selectGoAndPersist(go.id);
                                setAdminNote((go as any).adminNotes || "");
                                setShowManualClaimForm(false);
                                setEditingSingleClaim(null);
                              }}
                              className={`w-full p-3 flex items-center justify-between gap-3 text-left transition-colors ${
                                isSelected
                                  ? "bg-[#f9d8e6]/25"
                                  : "hover:bg-[#fafafa]"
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
                      <div className="flex flex-wrap items-center gap-1.5 mt-1">
                        <span className="text-[#666666]">{currentGo.group}</span>
                        <span className="bg-[#d7f3ea] text-[#1c5946] text-[10px] font-bold px-2.5 py-0.5 rounded-full">
                          {currentGoStatus}
                        </span>
                        <span className="bg-[#f9d8e6] text-[#7a2648] text-[10px] font-extrabold px-2 py-0.5 rounded-full">
                          P1
                        </span>
                        {currentGoStages.stage2.enabled && (
                          <span className="bg-[#d8ecfa] text-[#1e4e79] text-[10px] font-extrabold px-2 py-0.5 rounded-full">
                            P2
                          </span>
                        )}
                        {currentGoStages.stage3.enabled && (
                          <span className="bg-[#d7f3ea] text-[#1c5946] text-[10px] font-extrabold px-2 py-0.5 rounded-full">
                            P3 · US→EC
                          </span>
                        )}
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
                    { id: "resumen" as GoDetailTab, label: "Resumen", icon: LayoutGrid },
                    { id: "editar" as GoDetailTab, label: "Editar GO / Opciones", icon: Edit3 },
                    {
                      id: "claims" as GoDetailTab,
                      label: `Claims (${currentGoClaims.length})`,
                      icon: Users,
                    },
                    {
                      id: "updates" as GoDetailTab,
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
                        onClick={() => selectDetailTabAndPersist(t.id)}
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
                      <p className="font-extrabold">
                        Estado general del GO (toca para cambiar)
                      </p>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                        {GO_STAGES.map((st) => {
                          const active = currentGoStatus === st.key;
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
                            <p className="text-base font-black">
                              {uniqueJoinersCount}
                            </p>
                            <p className="text-[10px] text-[#777777]">Joiners</p>
                          </div>
                          <div>
                            <p className="text-base font-black">
                              {currentGoClaims.length}
                            </p>
                            <p className="text-[10px] text-[#777777]">Claims</p>
                          </div>
                          <div>
                            <p className="text-base font-black">
                              ${goTotalUsd.toFixed(2)}
                            </p>
                            <p className="text-[10px] text-[#777777]">Total GO</p>
                          </div>
                        </div>
                      </div>

                      <div className="border border-[#eaeaea] rounded-2xl p-4 space-y-1.5">
                        <p className="font-extrabold">Fechas y etapas</p>
                        <p className="text-[11px] flex justify-between">
                          <span className="text-[#777777]">Cierre límite</span>
                          <span className="font-bold">
                            {new Date(currentGo.deadline).toLocaleDateString(
                              "es-EC",
                              {
                                day: "2-digit",
                                month: "short",
                                year: "numeric",
                              }
                            )}
                          </span>
                        </p>
                        <p className="text-[11px] flex justify-between">
                          <span className="text-[#777777]">Etapas activas</span>
                          <span className="font-bold text-[#7a2648]">
                            P1
                            {currentGoStages.stage2.enabled ? " · P2" : ""}
                            {currentGoStages.stage3.enabled
                              ? " · P3 (US→EC)"
                              : ""}
                          </span>
                        </p>
                      </div>
                    </div>

                    <div className="border border-[#eaeaea] rounded-2xl p-4 space-y-2">
                      <div className="flex items-center justify-between">
                        <p className="font-extrabold">Progreso de pagos</p>
                        <button
                          type="button"
                          onClick={() => selectDetailTabAndPersist("claims")}
                          className="text-[11px] font-bold text-[#7a2648] hover:underline"
                        >
                          Ver detalle →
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

                    <div className="bg-[#fafafa] border border-[#eaeaea] rounded-2xl p-3.5 space-y-2">
                      <label className="block font-bold">
                        Foto principal del GO
                      </label>
                      <div className="flex items-center gap-3">
                        <div className="w-16 h-16 rounded-xl border border-[#eaeaea] bg-white flex items-center justify-center overflow-hidden flex-shrink-0">
                          {editCover ? (
                            <img
                              src={editCover}
                              alt="Portada GO"
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <ImageIcon className="w-5 h-5 text-[#aaaaaa]" />
                          )}
                        </div>
                        <div className="flex-1 space-y-2">
                          <input
                            type="url"
                            value={editCover}
                            onChange={(e) => setEditCover(e.target.value)}
                            placeholder="https://..."
                            className="w-full bg-white border border-[#dcdcdc] rounded-xl px-3 py-1.5 text-xs"
                          />
                          <PhotoUploader
                            label="Subir foto principal desde galería"
                            onUploaded={(url) => setEditCover(url)}
                          />
                        </div>
                      </div>
                    </div>

                    <div>
                      <label className="block font-bold mb-1">
                        Descripción y reglas
                      </label>
                      <textarea
                        rows={2}
                        value={editDesc}
                        onChange={(e) => setEditDesc(e.target.value)}
                        className="w-full bg-[#fafafa] border border-[#dcdcdc] rounded-xl px-3 py-2"
                      />
                    </div>

                    <div className="rounded-2xl border border-[#f3dce6] bg-[#fff9fb] p-3.5 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-1.5 font-extrabold text-[#b84c78]">
                          <Gift className="w-4 h-4" />
                          <span>Bonus Event / Regalitos por compra general ♡</span>
                        </span>
                        <span className="text-[10px] font-bold text-[#777777]">
                          {editBonusImages.length} foto(s)
                        </span>
                      </div>

                      <textarea
                        rows={2}
                        value={editBonusText}
                        onChange={(e) => setEditBonusText(e.target.value)}
                        placeholder="Ej: Por la compra de merch en el POP-UP recibirás 1 photocard exclusiva por cada ₩30,000 KRW (acumulable)."
                        className="w-full bg-white border border-[#f0c6d8] rounded-xl px-3 py-2 text-xs"
                      />

                      <div className="flex flex-wrap items-center gap-2">
                        <PhotoUploader
                          label="+ Subir foto de regalito"
                          onUploaded={(url) =>
                            setEditBonusImages((prev) => [...prev, url])
                          }
                        />
                        <div className="flex-1 min-w-[180px] flex gap-1.5">
                          <input
                            type="url"
                            value={editBonusUrlInput}
                            onChange={(e) => setEditBonusUrlInput(e.target.value)}
                            placeholder="O pega URL de imagen..."
                            className="flex-1 bg-white border border-[#dcdcdc] rounded-xl px-2.5 py-1 text-xs"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              if (!editBonusUrlInput.trim()) return;
                              setEditBonusImages((prev) => [
                                ...prev,
                                editBonusUrlInput.trim(),
                              ]);
                              setEditBonusUrlInput("");
                            }}
                            className="bg-white border border-[#141414] rounded-xl px-3 py-1 text-[11px] font-bold"
                          >
                            Añadir
                          </button>
                        </div>
                      </div>

                      {editBonusImages.length > 0 && (
                        <div className="grid grid-cols-4 sm:grid-cols-8 gap-2 pt-1">
                          {editBonusImages.map((src, i) => (
                            <div
                              key={`${src}_${i}`}
                              className="relative aspect-[3/4] rounded-xl border border-[#eaeaea] bg-white overflow-hidden"
                            >
                              <img
                                src={src}
                                alt={`Regalito ${i + 1}`}
                                className="w-full h-full object-cover"
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  setEditBonusImages((prev) =>
                                    prev.filter((_, idx) => idx !== i)
                                  )
                                }
                                className="absolute top-1 right-1 bg-black/75 text-white rounded-full p-0.5"
                                title="Quitar foto"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="space-y-3 border-t border-[#eaeaea] pt-4">
                      <div>
                        <p className="font-extrabold uppercase">
                          Etapas de cobro del GO ♡
                        </p>
                        <p className="text-[10px] text-[#777777]">
                          Cada etapa se cobra y abona por separado para que los
                          pagos parciales no se mezclen.
                        </p>
                      </div>

                      <div className="grid grid-cols-1 gap-3">
                        <div className="rounded-2xl border border-[#f0c6d8] bg-[#f9d8e6]/30 p-3.5 space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-extrabold text-[#7a2648]">
                              1er Pago · Inicial (Obligatorio)
                            </span>
                            <span className="bg-white text-[#7a2648] text-[10px] font-extrabold px-2.5 py-0.5 rounded-full border border-[#f0c6d8]">
                              Activo desde el inicio
                            </span>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <div>
                              <label className="block text-[10px] font-bold text-[#7a2648] mb-0.5">
                                Etiqueta visible
                              </label>
                              <input
                                type="text"
                                value={editStages.stage1.label}
                                onChange={(e) =>
                                  setEditStages((prev) => ({
                                    ...prev,
                                    stage1: {
                                      ...prev.stage1,
                                      label: e.target.value,
                                    },
                                  }))
                                }
                                className="w-full bg-white border border-[#e89bb9] rounded-xl px-2.5 py-1.5 text-xs"
                              />
                            </div>
                            <div>
                              <label className="block text-[10px] font-bold text-[#7a2648] mb-0.5">
                                Nota corta (opcional)
                              </label>
                              <input
                                type="text"
                                value={editStages.stage1.notes || ""}
                                onChange={(e) =>
                                  setEditStages((prev) => ({
                                    ...prev,
                                    stage1: {
                                      ...prev.stage1,
                                      notes: e.target.value,
                                    },
                                  }))
                                }
                                placeholder="Ej: Precio del ítem + fee inicial"
                                className="w-full bg-white border border-[#e89bb9] rounded-xl px-2.5 py-1.5 text-xs"
                              />
                            </div>
                          </div>
                        </div>

                        <div className="rounded-2xl border border-[#c6dff3] bg-[#d8ecfa]/30 p-3.5 space-y-2.5">
                          <div className="flex items-center justify-between gap-2">
                            <div>
                              <p className="font-extrabold text-[#1e4e79]">
                                2do Pago · Traída y Fees / Impuestos
                              </p>
                              <p className="text-[10px] text-[#555555]">
                                Envío internacional, fees y posibles impuestos
                                de aduana.
                              </p>
                            </div>
                            <label className="inline-flex items-center gap-1.5 cursor-pointer font-bold text-[#1e4e79] bg-white border border-[#c6dff3] px-3 py-1 rounded-full">
                              <input
                                type="checkbox"
                                checked={Boolean(editStages.stage2.enabled)}
                                onChange={(e) =>
                                  setEditStages((prev) => ({
                                    ...prev,
                                    stage2: {
                                      ...prev.stage2,
                                      enabled: e.target.checked,
                                    },
                                  }))
                                }
                                className="accent-[#1e4e79]"
                              />
                              <span>Habilitar</span>
                            </label>
                          </div>

                          {editStages.stage2.enabled && (
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
                              <div>
                                <label className="block text-[10px] font-bold text-[#1e4e79] mb-0.5">
                                  Monto por ítem ($)
                                </label>
                                <input
                                  type="number"
                                  step="0.01"
                                  min="0"
                                  value={editStages.stage2.amountPerItem ?? 0}
                                  onChange={(e) =>
                                    setEditStages((prev) => ({
                                      ...prev,
                                      stage2: {
                                        ...prev.stage2,
                                        amountPerItem: Number(e.target.value),
                                      },
                                    }))
                                  }
                                  className="w-full bg-white border border-[#c6dff3] rounded-xl px-2.5 py-1.5 text-xs font-bold"
                                />
                              </div>
                              <div>
                                <label className="block text-[10px] font-bold text-[#1e4e79] mb-0.5">
                                  Etiqueta
                                </label>
                                <input
                                  type="text"
                                  value={editStages.stage2.label}
                                  onChange={(e) =>
                                    setEditStages((prev) => ({
                                      ...prev,
                                      stage2: {
                                        ...prev.stage2,
                                        label: e.target.value,
                                      },
                                    }))
                                  }
                                  className="w-full bg-white border border-[#c6dff3] rounded-xl px-2.5 py-1.5 text-xs"
                                />
                              </div>
                              <div>
                                <label className="block text-[10px] font-bold text-[#1e4e79] mb-0.5">
                                  Nota (opcional)
                                </label>
                                <input
                                  type="text"
                                  value={editStages.stage2.notes || ""}
                                  onChange={(e) =>
                                    setEditStages((prev) => ({
                                      ...prev,
                                      stage2: {
                                        ...prev.stage2,
                                        notes: e.target.value,
                                      },
                                    }))
                                  }
                                  placeholder="Ej: Incluye aduana"
                                  className="w-full bg-white border border-[#c6dff3] rounded-xl px-2.5 py-1.5 text-xs"
                                />
                              </div>
                            </div>
                          )}
                        </div>

                        <div className="rounded-2xl border border-[#bfe8da] bg-[#d7f3ea]/35 p-3.5 space-y-2.5">
                          <div className="flex items-center justify-between gap-2">
                            <div>
                              <p className="font-extrabold text-[#1c5946]">
                                3er Pago Opcional · Ruta EE. UU. → Ecuador
                              </p>
                              <p className="text-[10px] text-[#555555]">
                                Actívalo solo si el pedido pasa primero por EE.
                                UU. y no va directo desde Corea.
                              </p>
                            </div>
                            <label className="inline-flex items-center gap-1.5 cursor-pointer font-bold text-[#1c5946] bg-white border border-[#bfe8da] px-3 py-1 rounded-full">
                              <input
                                type="checkbox"
                                checked={Boolean(editStages.stage3.enabled)}
                                onChange={(e) =>
                                  setEditStages((prev) => ({
                                    ...prev,
                                    stage3: {
                                      ...prev.stage3,
                                      enabled: e.target.checked,
                                    },
                                  }))
                                }
                                className="accent-[#1c5946]"
                              />
                              <span>Ruta US→EC</span>
                            </label>
                          </div>

                          {editStages.stage3.enabled && (
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
                              <div>
                                <label className="block text-[10px] font-bold text-[#1c5946] mb-0.5">
                                  Monto por ítem ($)
                                </label>
                                <input
                                  type="number"
                                  step="0.01"
                                  min="0"
                                  value={editStages.stage3.amountPerItem ?? 0}
                                  onChange={(e) =>
                                    setEditStages((prev) => ({
                                      ...prev,
                                      stage3: {
                                        ...prev.stage3,
                                        amountPerItem: Number(e.target.value),
                                      },
                                    }))
                                  }
                                  className="w-full bg-white border border-[#bfe8da] rounded-xl px-2.5 py-1.5 text-xs font-bold"
                                />
                              </div>
                              <div>
                                <label className="block text-[10px] font-bold text-[#1c5946] mb-0.5">
                                  Etiqueta
                                </label>
                                <input
                                  type="text"
                                  value={editStages.stage3.label}
                                  onChange={(e) =>
                                    setEditStages((prev) => ({
                                      ...prev,
                                      stage3: {
                                        ...prev.stage3,
                                        label: e.target.value,
                                      },
                                    }))
                                  }
                                  className="w-full bg-white border border-[#bfe8da] rounded-xl px-2.5 py-1.5 text-xs"
                                />
                              </div>
                              <div>
                                <label className="block text-[10px] font-bold text-[#1c5946] mb-0.5">
                                  Nota (opcional)
                                </label>
                                <input
                                  type="text"
                                  value={editStages.stage3.notes || ""}
                                  onChange={(e) =>
                                    setEditStages((prev) => ({
                                      ...prev,
                                      stage3: {
                                        ...prev.stage3,
                                        notes: e.target.value,
                                      },
                                    }))
                                  }
                                  placeholder="Ej: Casillero Miami → EC"
                                  className="w-full bg-white border border-[#bfe8da] rounded-xl px-2.5 py-1.5 text-xs"
                                />
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="space-y-2.5 border-t border-[#eaeaea] pt-3">
                      <div className="flex items-center justify-between">
                        <div>
                          <p className="font-extrabold uppercase">
                            Opciones / Integrantes del GO ({editVariants.length})
                          </p>
                          <p className="text-[10px] text-[#777777]">
                            Al cambiar el nombre de una opción y guardar, sus
                            claims vinculados se actualizan automáticamente.
                          </p>
                        </div>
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
                                image: editCover || "",
                              },
                            ])
                          }
                          className="bg-white border border-[#141414] rounded-full px-3 py-1 text-[11px] font-bold flex-shrink-0"
                        >
                          + Añadir integrante
                        </button>
                      </div>

                      <div className="space-y-2">
                        {editVariants.map((v, idx) => {
                          const previewImg = v.image || editCover;
                          const claimsCount = getClaimsCountForVariant(v);
                          return (
                            <div
                              key={v.id}
                              className="bg-[#fafafa] p-3 rounded-2xl border border-[#eaeaea] flex flex-col sm:flex-row sm:items-center gap-3"
                            >
                              <div className="w-14 h-14 rounded-xl border border-[#eaeaea] bg-white flex items-center justify-center overflow-hidden flex-shrink-0">
                                {previewImg ? (
                                  <img
                                    src={previewImg}
                                    alt={v.label || "Integrante"}
                                    className="w-full h-full object-cover"
                                  />
                                ) : (
                                  <ImageIcon className="w-4 h-4 text-[#aaaaaa]" />
                                )}
                              </div>

                              <div className="flex-1 grid grid-cols-12 gap-2">
                                <div className="col-span-6">
                                  <div className="flex items-center justify-between gap-1 mb-0.5">
                                    <label className="text-[9px] font-bold text-[#777777]">
                                      Integrante / Opción
                                    </label>
                                    <span
                                      className={`text-[9px] font-extrabold px-1.5 py-0.2 rounded-full ${
                                        claimsCount > 0
                                          ? "bg-[#d7f3ea] text-[#1c5946]"
                                          : "bg-[#eaeaea] text-[#666666]"
                                      }`}
                                    >
                                      {claimsCount}{" "}
                                      {claimsCount === 1 ? "claim" : "claims"}
                                    </span>
                                  </div>
                                  <input
                                    type="text"
                                    required
                                    placeholder="Ej: Riki, Sunoo..."
                                    value={v.label}
                                    onChange={(e) => {
                                      const copy = [...editVariants];
                                      copy[idx].label = e.target.value;
                                      setEditVariants(copy);
                                    }}
                                    className="w-full bg-white border border-[#dcdcdc] rounded-lg px-2.5 py-1.5 font-bold"
                                  />
                                </div>
                                <div className="col-span-3">
                                  <label className="block text-[9px] font-bold text-[#777777] mb-0.5">
                                    Precio ($)
                                  </label>
                                  <input
                                    type="number"
                                    step="0.01"
                                    required
                                    placeholder="0.00"
                                    value={v.price}
                                    onChange={(e) => {
                                      const copy = [...editVariants];
                                      copy[idx].price = e.target.value;
                                      setEditVariants(copy);
                                    }}
                                    className="w-full bg-white border border-[#dcdcdc] rounded-lg px-2 py-1.5"
                                  />
                                </div>
                                <div className="col-span-3">
                                  <label className="block text-[9px] font-bold text-[#777777] mb-0.5">
                                    Stock
                                  </label>
                                  <input
                                    type="number"
                                    min="0"
                                    required
                                    placeholder="1"
                                    value={v.stock}
                                    onChange={(e) => {
                                      const copy = [...editVariants];
                                      copy[idx].stock = e.target.value;
                                      setEditVariants(copy);
                                    }}
                                    className="w-full bg-white border border-[#dcdcdc] rounded-lg px-2 py-1.5"
                                  />
                                </div>
                              </div>

                              <div className="flex flex-wrap items-center gap-2 flex-shrink-0">
                                <PhotoUploader
                                  label="Subir foto"
                                  onUploaded={(url) => {
                                    const copy = [...editVariants];
                                    copy[idx].image = url;
                                    setEditVariants(copy);
                                  }}
                                />
                                {editCover && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const copy = [...editVariants];
                                      copy[idx].image = editCover;
                                      setEditVariants(copy);
                                    }}
                                    className="border border-[#dcdcdc] bg-white hover:border-[#141414] rounded-full px-2.5 py-1 text-[10px] font-bold"
                                  >
                                    Usar foto del GO
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() =>
                                    setEditVariants(
                                      editVariants.filter((_, i) => i !== idx)
                                    )
                                  }
                                  className="text-red-500 p-1.5"
                                  title="Eliminar opción"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={savingEdit}
                      className="w-full bg-[#141414] hover:bg-[#b84c78] text-white rounded-full font-extrabold uppercase tracking-wider py-3 flex items-center justify-center gap-1.5 transition"
                    >
                      <Save className="w-4 h-4" />
                      <span>
                        {savingEdit
                          ? "Guardando cambios..."
                          : "Guardar cambios del GO ♡"}
                      </span>
                    </button>
                  </form>
                )}

                {detailTab === "claims" && (
                  <div className="space-y-3 max-h-[60vh] overflow-y-auto pr-0.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold text-[#666666]">
                        Claims asignados a {currentGo.title}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setShowManualClaimForm((prev) => !prev);
                          setEditingSingleClaim(null);
                        }}
                        className="bg-[#141414] hover:bg-[#b84c78] text-white rounded-full px-3.5 py-1.5 text-[11px] font-extrabold inline-flex items-center gap-1.5 transition"
                      >
                        <UserPlus className="w-3.5 h-3.5" />
                        <span>
                          {showManualClaimForm
                            ? "Cerrar claim manual"
                            : "+ Claim manual"}
                        </span>
                      </button>
                    </div>

                    {editingSingleClaim && (
                      <form
                        onSubmit={handleSaveSingleClaim}
                        className="border border-[#1e4e79] bg-[#f5faff] rounded-2xl p-4 space-y-3"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <p className="font-extrabold text-[#1e4e79]">
                            Editar claim individual de {editingSingleClaim.joinerName}
                          </p>
                          <button
                            type="button"
                            onClick={() => setEditingSingleClaim(null)}
                            className="text-[11px] font-bold text-[#666666] underline"
                          >
                            Cancelar
                          </button>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <div>
                            <label className="block text-[10px] font-bold mb-1">
                              Nombre del producto / opción
                            </label>
                            {currentGoOptionList.length > 0 && (
                              <select
                                value={
                                  currentGoOptionList.includes(singleClaimOption)
                                    ? singleClaimOption
                                    : ""
                                }
                                onChange={(e) => {
                                  if (e.target.value) {
                                    setSingleClaimOption(e.target.value);
                                  }
                                }}
                                className="w-full bg-white border border-[#dcdcdc] rounded-xl px-2.5 py-1.5 text-xs mb-1.5"
                              >
                                <option value="">Elegir opción del GO...</option>
                                {currentGoOptionList.map((opt) => (
                                  <option key={opt} value={opt}>
                                    {opt}
                                  </option>
                                ))}
                              </select>
                            )}
                            <input
                              type="text"
                              required
                              value={singleClaimOption}
                              onChange={(e) =>
                                setSingleClaimOption(e.target.value)
                              }
                              className="w-full bg-white border border-[#dcdcdc] rounded-xl px-2.5 py-1.5 text-xs font-bold"
                            />
                          </div>

                          <div className="grid grid-cols-3 gap-2">
                            <div>
                              <label className="block text-[10px] font-bold mb-1">
                                Cant.
                              </label>
                              <input
                                type="number"
                                min="1"
                                required
                                value={singleClaimQty}
                                onChange={(e) =>
                                  setSingleClaimQty(e.target.value)
                                }
                                className="w-full bg-white border border-[#dcdcdc] rounded-xl px-2 py-1.5 text-xs"
                              />
                            </div>
                            <div>
                              <label className="block text-[10px] font-bold mb-1">
                                Total ($)
                              </label>
                              <input
                                type="number"
                                step="0.01"
                                min="0"
                                required
                                value={singleClaimTotal}
                                onChange={(e) =>
                                  setSingleClaimTotal(e.target.value)
                                }
                                className="w-full bg-white border border-[#dcdcdc] rounded-xl px-2 py-1.5 text-xs"
                              />
                            </div>
                            <div>
                              <label className="block text-[10px] font-bold mb-1">
                                Pagado ($)
                              </label>
                              <input
                                type="number"
                                step="0.01"
                                min="0"
                                required
                                value={singleClaimPaid}
                                onChange={(e) =>
                                  setSingleClaimPaid(e.target.value)
                                }
                                className="w-full bg-white border border-[#dcdcdc] rounded-xl px-2 py-1.5 text-xs"
                              />
                            </div>
                          </div>
                        </div>

                        <button
                          type="submit"
                          disabled={savingSingleClaim}
                          className="bg-[#1e4e79] hover:bg-[#163a5a] text-white rounded-full px-4 py-2 text-xs font-extrabold disabled:opacity-50"
                        >
                          {savingSingleClaim
                            ? "Guardando..."
                            : "Guardar solo este claim ♡"}
                        </button>
                      </form>
                    )}

                    {showManualClaimForm && (
                      <form
                        onSubmit={handleCreateManualClaim}
                        className="border border-[#e89bb9] bg-[#fff9fb] rounded-2xl p-4 space-y-3"
                      >
                        <p className="font-extrabold text-[#7a2648]">
                          Agregar claim manual en {currentGo.title}
                        </p>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <div>
                            <label className="block text-[10px] font-bold mb-1">
                              Buscar joiner
                            </label>
                            <input
                              type="text"
                              value={manualJoinerSearch}
                              onChange={(e) =>
                                setManualJoinerSearch(e.target.value)
                              }
                              placeholder="Ej: Raquel, HYU-005..."
                              className="w-full bg-white border border-[#dcdcdc] rounded-xl px-2.5 py-1.5 text-xs mb-1.5"
                            />
                            <select
                              required
                              value={manualUserId}
                              onChange={(e) => setManualUserId(e.target.value)}
                              className="w-full bg-white border border-[#dcdcdc] rounded-xl px-2.5 py-1.5 text-xs font-bold"
                            >
                              <option value="">-- Selecciona joiner --</option>
                              {filteredJoinersForManual.map((u: any) => (
                                <option
                                  key={String(u.uid)}
                                  value={String(u.uid)}
                                >
                                  {u.name || u.email} (
                                  {u.joinerCode || "Sin código"})
                                </option>
                              ))}
                            </select>
                          </div>

                          <div>
                            <label className="block text-[10px] font-bold mb-1">
                              Integrante / Opción del GO
                            </label>
                            {currentGoOptionList.length > 0 && (
                              <select
                                value={
                                  currentGoOptionList.includes(manualOptionLabel)
                                    ? manualOptionLabel
                                    : ""
                                }
                                onChange={(e) => {
                                  if (e.target.value) {
                                    handleSelectManualOption(e.target.value);
                                  }
                                }}
                                className="w-full bg-white border border-[#dcdcdc] rounded-xl px-2.5 py-1.5 text-xs mb-1.5"
                              >
                                <option value="">
                                  Elegir opción existente...
                                </option>
                                {currentGoOptionList.map((opt) => (
                                  <option key={opt} value={opt}>
                                    {opt}
                                  </option>
                                ))}
                              </select>
                            )}
                            <input
                              type="text"
                              required
                              value={manualOptionLabel}
                              onChange={(e) =>
                                setManualOptionLabel(e.target.value)
                              }
                              placeholder="Ej: Sunoo, Jake, Set..."
                              className="w-full bg-white border border-[#dcdcdc] rounded-xl px-2.5 py-1.5 text-xs font-bold"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-3 gap-2">
                          <div>
                            <label className="block text-[10px] font-bold mb-1">
                              Cantidad
                            </label>
                            <input
                              type="number"
                              min="1"
                              required
                              value={manualQty}
                              onChange={(e) => setManualQty(e.target.value)}
                              className="w-full bg-white border border-[#dcdcdc] rounded-xl px-2.5 py-1.5 text-xs"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] font-bold mb-1">
                              Precio unitario ($)
                            </label>
                            <input
                              type="number"
                              step="0.01"
                              min="0"
                              required
                              value={manualPrice}
                              onChange={(e) => setManualPrice(e.target.value)}
                              className="w-full bg-white border border-[#dcdcdc] rounded-xl px-2.5 py-1.5 text-xs"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] font-bold mb-1">
                              Estado de pago
                            </label>
                            <select
                              value={manualPaidMode}
                              onChange={(e) =>
                                setManualPaidMode(
                                  e.target.value as "unpaid" | "full" | "custom"
                                )
                              }
                              className="w-full bg-white border border-[#dcdcdc] rounded-xl px-2.5 py-1.5 text-xs font-bold"
                            >
                              <option value="full">Pagado completo</option>
                              <option value="unpaid">Sin pagar</option>
                              <option value="custom">Abono manual ($)</option>
                            </select>
                          </div>
                        </div>

                        {manualPaidMode === "custom" && (
                          <div>
                            <label className="block text-[10px] font-bold mb-1">
                              Monto abonado ($)
                            </label>
                            <input
                              type="number"
                              step="0.01"
                              min="0"
                              value={manualPaidAmount}
                              onChange={(e) =>
                                setManualPaidAmount(e.target.value)
                              }
                              className="w-full bg-white border border-[#dcdcdc] rounded-xl px-2.5 py-1.5 text-xs"
                            />
                          </div>
                        )}

                        <button
                          type="submit"
                          disabled={savingManualClaim}
                          className="w-full bg-[#7a2648] hover:bg-[#5f1b37] text-white rounded-full py-2 text-xs font-extrabold transition disabled:opacity-50"
                        >
                          {savingManualClaim
                            ? "Guardando claim..."
                            : "Guardar claim en este GO ♡"}
                        </button>
                      </form>
                    )}

                    {currentGoClaims.length === 0 ? (
                      <p className="text-[#888888] py-4 text-center">
                        Aún no hay claims registrados en este GO.
                      </p>
                    ) : (
                      currentGoClaims.map((c: any) => {
                        const memberLabel = extractOptionFromClaim(
                          c,
                          currentGo.title || ""
                        );
                        const thumb = c.itemImage || currentGo.coverImage;
                        const stView = getClaimStagesView(c, currentGoStages);
                        const s1Rem = Math.max(
                          0,
                          stView.stage1.amount - stView.stage1.paid
                        );
                        const s2Rem = Math.max(
                          0,
                          stView.stage2.amount - stView.stage2.paid
                        );
                        const s3Rem = Math.max(
                          0,
                          stView.stage3.amount - stView.stage3.paid
                        );

                        return (
                          <div
                            key={c.id}
                            className="border border-[#eaeaea] rounded-2xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              {thumb ? (
                                <img
                                  src={thumb}
                                  alt={memberLabel || c.itemTitle}
                                  className="w-11 h-11 rounded-xl object-cover border border-[#eaeaea] bg-[#fafafa] flex-shrink-0"
                                />
                              ) : (
                                <div className="w-11 h-11 rounded-xl border border-[#eaeaea] bg-[#fafafa] flex items-center justify-center flex-shrink-0">
                                  <ImageIcon className="w-4 h-4 text-[#aaaaaa]" />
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
                                <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                                  {memberLabel && (
                                    <span className="bg-[#f3e8ff] text-[#6b21a8] text-[10px] font-extrabold px-2.5 py-0.5 rounded-full">
                                      {memberLabel}
                                    </span>
                                  )}
                                  <span className="text-[11px] text-[#666666] truncate">
                                    Base P1: ${stView.stage1.amount.toFixed(2)}{" "}
                                    USD
                                  </span>
                                </div>
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-1.5 flex-shrink-0">
                              <span
                                className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full ${
                                  s1Rem <= 0
                                    ? "bg-[#d7f3ea] text-[#1c5946]"
                                    : "bg-[#f9d8e6] text-[#7a2648]"
                                }`}
                              >
                                {s1Rem <= 0
                                  ? "P1 Pagado"
                                  : `P1 Debe $${s1Rem.toFixed(2)}`}
                              </span>

                              {stView.stage2.enabled && (
                                <span
                                  className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full ${
                                    s2Rem <= 0
                                      ? "bg-[#d7f3ea] text-[#1c5946]"
                                      : "bg-[#d8ecfa] text-[#1e4e79]"
                                  }`}
                                >
                                  {s2Rem <= 0
                                    ? "P2 Pagado"
                                    : `P2 Debe $${s2Rem.toFixed(2)}`}
                                </span>
                              )}

                              {stView.stage3.enabled && (
                                <span
                                  className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full ${
                                    s3Rem <= 0
                                      ? "bg-[#d7f3ea] text-[#1c5946]"
                                      : "bg-[#fff3d6] text-[#8a5a00]"
                                  }`}
                                >
                                  {s3Rem <= 0
                                    ? "P3 Pagado"
                                    : `P3 Debe $${s3Rem.toFixed(2)}`}
                                </span>
                              )}

                              <button
                                type="button"
                                onClick={() => {
                                  openSingleClaimEditor(c);
                                  setShowManualClaimForm(false);
                                }}
                                className="border border-[#dcdcdc] bg-[#fafafa] hover:bg-[#f0f7ff] px-2.5 py-1 rounded-full text-[10px] font-extrabold text-[#1e4e79] inline-flex items-center gap-1"
                              >
                                <Edit3 className="w-3 h-3" />
                                <span>Editar</span>
                              </button>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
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
