"use client";

import React, { useEffect, useState } from "react";
import { deleteDoc, doc, updateDoc } from "firebase/firestore";
import { firebaseAuth, firebaseDb } from "@/lib/firebaseClient";
import type {
  JoinerProfile,
  ClaimRecord,
  PaymentRecord,
  ShipmentRequest,
} from "@/lib/types";
import { buildWhatsAppUrl } from "@/lib/types";
import {
  Search,
  ChevronRight,
  ArrowLeft,
  MessageCircle,
  Trophy,
  LayoutGrid,
  Users,
  Wallet,
  ShoppingBag,
  Truck,
  Receipt,
  Plus,
  Mail,
  Calendar,
  Package,
  CheckCircle2,
  Clock,
  Edit3,
  ArrowRightLeft,
  RotateCcw,
  Trash2,
  Ban,
} from "lucide-react";

interface Props {
  users?: JoinerProfile[];
  claims?: ClaimRecord[];
  payments?: PaymentRecord[];
  shipments?: ShipmentRequest[];
  gos?: any[];
  selectedUserId: string | null;
  onSelectUser: (uid: string | null) => void;
  onAddLateFee: (uid: string, amount: number) => Promise<void>;
  onRefreshData?: () => Promise<void> | void;
}

function safeStr(val: unknown, fallback = ""): string {
  if (val === null || val === undefined) return fallback;
  return String(val);
}

function safeNum(val: unknown, fallback = 0): number {
  const n = Number(val);
  return Number.isFinite(n) ? n : fallback;
}

function round2(val: number): number {
  return Math.round(val * 100) / 100;
}

function isPlaceholderText(val: unknown): boolean {
  const s = safeStr(val).trim();
  if (!s) return true;
  if (s.toUpperCase() === "GROUP ORDER") return true;
  const stripped = s.replace(/[\s\-–—_()[\]·:|0]/g, "");
  return stripped.length === 0;
}

function safeFormatDate(val: unknown, fallback = "Reciente"): string {
  if (!val) return fallback;
  const d = new Date(String(val));
  if (Number.isNaN(d.getTime())) return fallback;
  return d.toLocaleDateString("es-EC", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function isApprovedPayment(p: any): boolean {
  const st = safeStr(p?.status || p?.estado || "")
    .trim()
    .toLowerCase();
  return (
    st === "aprobado" ||
    st === "approved" ||
    st === "confirmado" ||
    st === "verificado"
  );
}

function getClaimSource(c: any): "go" | "shop" {
  const raw = safeStr(c?.source || c?.tipo_servicio || c?.type || "")
    .trim()
    .toLowerCase();
  if (raw === "shop" || raw === "tienda") return "shop";
  if (raw === "go" || raw === "group_order" || raw === "group order") return "go";
  return c?.goId || c?.go_id ? "go" : "shop";
}

function isGoStatusCancelled(g: any): boolean {
  if (!g) return false;
  const st = safeStr(g?.status || g?.estado || g?.estado_go || "")
    .trim()
    .toLowerCase();
  return st === "cancelado" || st === "cancelled" || st === "anulado";
}

function findBestGoByPrices(prices: number[], allGos: any[]): any | null {
  const validPrices = prices.filter((p) => p > 0);
  if (validPrices.length === 0 || allGos.length === 0) return null;

  let bestGo: any = null;
  let bestScore = 0;

  for (const g of allGos) {
    const items = Array.isArray(g?.items) ? g.items : [];
    if (items.length === 0) continue;
    const itemPrices = items
      .map((it: any) => safeNum(it?.price ?? it?.precio))
      .filter((p: number) => p > 0);
    if (itemPrices.length === 0) continue;

    let matchedCount = 0;
    for (const p of validPrices) {
      if (itemPrices.some((ip: number) => Math.abs(ip - p) < 0.01)) {
        matchedCount++;
      }
    }

    if (matchedCount > bestScore) {
      bestScore = matchedCount;
      bestGo = g;
    }
  }

  return bestScore > 0 ? bestGo : null;
}

function parseClaimDetails(
  c: ClaimRecord,
  allGos: any[] = [],
  siblingPrices: number[] = []
): {
  goDisplayTitle: string;
  memberName: string;
  claimOption: string;
  resolvedGo: any | null;
} {
  const anyClaim = (c || {}) as any;
  const rawTitle = safeStr(anyClaim.itemTitle || anyClaim.title).trim();
  const explicitGoTitle = safeStr(
    anyClaim.goTitle || anyClaim.go_title || anyClaim.nombre_go || ""
  ).trim();

  const claimGoId = safeStr(anyClaim.goId || anyClaim.go_id || "").trim();
  const claimItemId = safeStr(anyClaim.itemId || anyClaim.item_id || "").trim();
  const qty = Math.max(1, safeNum(anyClaim.quantity, 1));
  const rawTotal = safeNum(
    anyClaim.totalPrice ?? anyClaim.total_pagar ?? anyClaim.precio_total
  );
  const unitPrice =
    safeNum(anyClaim.unitPrice ?? anyClaim.precio_unitario) ||
    (rawTotal > 0 ? round2(rawTotal / qty) : 0);

  let matchedGo: any = null;
  if (claimGoId) {
    matchedGo = allGos.find(
      (g: any) => safeStr(g?.id || g?.goId || "").trim() === claimGoId
    );
  }
  if (!matchedGo && !isPlaceholderText(explicitGoTitle)) {
    const cleanExp = explicitGoTitle.toLowerCase();
    matchedGo = allGos.find((g: any) => {
      const gt = safeStr(g?.title || g?.titulo || g?.name || "")
        .trim()
        .toLowerCase();
      return (
        gt &&
        (gt === cleanExp || gt.includes(cleanExp) || cleanExp.includes(gt))
      );
    });
  }
  if (!matchedGo && claimItemId) {
    matchedGo = allGos.find((g: any) =>
      Array.isArray(g?.items)
        ? g.items.some((it: any) => safeStr(it?.id).trim() === claimItemId)
        : false
    );
  }
  if (!matchedGo) {
    matchedGo = findBestGoByPrices(
      siblingPrices.length > 0 ? siblingPrices : [unitPrice],
      allGos
    );
  }

  const catalogGoTitle = safeStr(
    matchedGo?.title || matchedGo?.titulo || matchedGo?.name || ""
  ).trim();

  let matchedItem: any = null;
  if (matchedGo && Array.isArray(matchedGo.items)) {
    matchedItem =
      (claimItemId &&
        matchedGo.items.find(
          (it: any) => safeStr(it?.id).trim() === claimItemId
        )) ||
      null;

    if (!matchedItem && unitPrice > 0) {
      const samePriceItems = matchedGo.items.filter(
        (it: any) =>
          Math.abs(safeNum(it?.price ?? it?.precio) - unitPrice) < 0.01
      );
      if (samePriceItems.length === 1) {
        matchedItem = samePriceItems[0];
      } else if (samePriceItems.length > 1) {
        const genericMatch = samePriceItems.find((it: any) => {
          const lbl = safeStr(it?.label || it?.name || "").toLowerCase();
          return (
            lbl.includes("album") ||
            lbl.includes("álbum") ||
            lbl.includes("set") ||
            lbl.includes("pack") ||
            lbl.includes("pc") ||
            lbl.includes("photocard")
          );
        });
        matchedItem = genericMatch || samePriceItems[0];
      }
    }
  }

  let memberName = safeStr(
    anyClaim.member ||
      anyClaim.idol ||
      anyClaim.integrante ||
      anyClaim.selectedMember ||
      anyClaim.memberName ||
      ""
  ).trim();
  if (isPlaceholderText(memberName)) memberName = "";

  let claimOption = safeStr(
    anyClaim.option ||
      anyClaim.optionLabel ||
      anyClaim.variant ||
      anyClaim.tipo ||
      ""
  ).trim();
  if (isPlaceholderText(claimOption)) claimOption = "";

  const dashParts = rawTitle
    .split(/\s+[—–-]\s+/)
    .map((p) => p.trim())
    .filter((p) => !isPlaceholderText(p));
  const goPart = dashParts[0] || (!isPlaceholderText(rawTitle) ? rawTitle : "");
  const rightSide = dashParts.slice(1).join(" — ");

  if (rightSide) {
    const parenMatch = rightSide.match(/^([^(]+?)\s*\(([^)]+)\)\s*$/);
    if (parenMatch) {
      if (!memberName && !isPlaceholderText(parenMatch[1])) {
        memberName = parenMatch[1].trim();
      }
      if (!claimOption && !isPlaceholderText(parenMatch[2])) {
        claimOption = parenMatch[2].trim();
      }
    } else if (!memberName && !isPlaceholderText(rightSide)) {
      memberName = rightSide;
    }
  }

  if (!memberName && !isPlaceholderText(rawTitle)) {
    const fallbackParen = rawTitle.match(/\(([^)]+)\)/);
    if (
      fallbackParen &&
      !isPlaceholderText(fallbackParen[1]) &&
      fallbackParen[1].toUpperCase() !== claimOption.toUpperCase()
    ) {
      memberName = fallbackParen[1].trim();
    }
  }

  if (!claimOption && rightSide && !isPlaceholderText(rightSide)) {
    claimOption = rightSide;
  }

  const catalogItemLabel = safeStr(
    matchedItem?.label || matchedItem?.name || ""
  ).trim();
  if (!memberName && !isPlaceholderText(catalogItemLabel)) {
    memberName = catalogItemLabel;
  }
  if (!claimOption && !isPlaceholderText(catalogItemLabel)) {
    claimOption = catalogItemLabel;
  }

  const resolvedGoTitle =
    (!isPlaceholderText(explicitGoTitle) && explicitGoTitle) ||
    (!isPlaceholderText(catalogGoTitle) && catalogGoTitle) ||
    (!isPlaceholderText(goPart) && goPart) ||
    (claimGoId ? `GO #${claimGoId.slice(0, 8)}` : "GO Migrado");

  const resolvedOption =
    claimOption ||
    memberName ||
    (!isPlaceholderText(rawTitle)
      ? rawTitle
      : unitPrice > 0
      ? `Ítem GO ($${unitPrice.toFixed(2)})`
      : "Ítem GO");

  return {
    goDisplayTitle: resolvedGoTitle,
    memberName,
    claimOption: resolvedOption,
    resolvedGo: matchedGo,
  };
}

export default function AdminJoinerCRM({
  users = [],
  claims = [],
  payments = [],
  shipments = [],
  gos: gosProp,
  selectedUserId,
  onSelectUser,
  onAddLateFee,
  onRefreshData,
}: Props) {
  const safeUsers = Array.isArray(users) ? users : [];
  const safeClaims = Array.isArray(claims) ? claims : [];
  const safePayments = Array.isArray(payments) ? payments : [];
  const safeShipments = Array.isArray(shipments) ? shipments : [];

  const [searchQuery, setSearchQuery] = useState("");
  const [filterDebt, setFilterDebt] = useState<"all" | "debt" | "clear">("all");

  const [profileTab, setProfileTab] = useState<
    "resumen" | "gos" | "cancelados" | "tienda" | "finanzas" | "pagos" | "envios"
  >("gos");
  const [statusPill, setStatusPill] = useState<
    "all" | "pending" | "partial" | "paid"
  >("all");
  const [goSearch, setGoSearch] = useState("");
  const [editingNote, setEditingNote] = useState(false);
  const [noteText, setNoteText] = useState("");
  const [feeInput, setFeeInput] = useState("");
  const [fetchedGos, setFetchedGos] = useState<any[]>([]);
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});

  const [paidOverrides, setPaidOverrides] = useState<Record<string, number>>({});
  const [walletOverrides, setWalletOverrides] = useState<Record<string, number>>({});
  const [deletedClaimIds, setDeletedClaimIds] = useState<Record<string, boolean>>({});
  const [savingPaymentAction, setSavingPaymentAction] = useState<string | null>(null);
  const [transferSourceClaim, setTransferSourceClaim] = useState<any | null>(null);
  const [transferTargetId, setTransferTargetId] = useState<string>("");
  const [applyingWallet, setApplyingWallet] = useState<boolean>(false);
  const [walletTargetId, setWalletTargetId] = useState<string>("");
  const [actionMessage, setActionMessage] = useState<string>("");

  const [editingClaimObj, setEditingClaimObj] = useState<any | null>(null);
  const [editClaimGoId, setEditClaimGoId] = useState<string>("");
  const [editClaimOption, setEditClaimOption] = useState<string>("");
  const [editClaimTotal, setEditClaimTotal] = useState<string>("");
  const [editClaimPaid, setEditClaimPaid] = useState<string>("");

  useEffect(() => {
    if (gosProp && gosProp.length > 0) return;
    let active = true;
    fetch("/api/gos", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data) return;
        const list = Array.isArray(data)
          ? data
          : data.gos || data.items || [];
        if (Array.isArray(list)) setFetchedGos(list);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [gosProp]);

  const allGos =
    gosProp && gosProp.length > 0
      ? gosProp
      : Array.isArray(fetchedGos)
      ? fetchedGos
      : [];

  const getAdminAuthHeaders = async (): Promise<Record<string, string>> => {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    };
    try {
      const idToken = await firebaseAuth?.currentUser?.getIdToken?.();
      if (idToken) headers.Authorization = `Bearer ${idToken}`;
    } catch {}
    return headers;
  };

  const isClaimCancelled = (c: any): boolean => {
    if (!c) return false;
    const claimSt = safeStr(
      c.status || c.estado_confirmacion || c.estado_go || ""
    )
      .trim()
      .toLowerCase();
    if (
      claimSt === "cancelado" ||
      claimSt === "cancelled" ||
      claimSt === "anulado"
    ) {
      return true;
    }

    if (getClaimSource(c) !== "go") return false;

    const claimGoId = safeStr(c.goId || c.go_id || "").trim();
    if (claimGoId) {
      const matchedById = allGos.find(
        (g: any) => safeStr(g?.id || g?.goId || "").trim() === claimGoId
      );
      if (matchedById) return isGoStatusCancelled(matchedById);
    }

    const parsed = parseClaimDetails(c, allGos);
    if (parsed.resolvedGo) {
      return isGoStatusCancelled(parsed.resolvedGo);
    }

    return false;
  };

  const getTargetCollections = (claim: any): string[] => {
    const src = getClaimSource(claim);
    if (src === "shop") return ["pedidos", "claims", "seguimiento_claims"];
    return ["claims", "seguimiento_claims", "pedidos"];
  };

  const updateInFirstMatchingCollection = async (
    claim: any,
    payload: Record<string, any>
  ) => {
    const cleanId = safeStr(claim?.id).trim();
    if (!cleanId) throw new Error("ID inválido");
    const collections = getTargetCollections(claim);
    let lastErr: unknown = null;

    for (const colName of collections) {
      try {
        await updateDoc(doc(firebaseDb, colName, cleanId), payload);
        return;
      } catch (err) {
        lastErr = err;
      }
    }
    throw (
      lastErr || new Error("No se encontró el documento en ninguna colección.")
    );
  };

  const resolveGoCoverImage = (
    c: ClaimRecord,
    goDisplayTitle: string,
    resolvedGo?: any
  ): string => {
    const anyClaim = (c || {}) as any;
    const directGoImg = safeStr(
      anyClaim.goImage || anyClaim.goCover || anyClaim.coverImage || ""
    ).trim();
    if (directGoImg) return directGoImg;

    if (resolvedGo) {
      const fromResolved = safeStr(
        resolvedGo.coverImage ||
          resolvedGo.image ||
          resolvedGo.imageUrl ||
          resolvedGo.portada ||
          resolvedGo.banner ||
          ""
      ).trim();
      if (fromResolved) return fromResolved;
    }

    const cleanTitle = goDisplayTitle
      .replace(/^GO:\s*/i, "")
      .trim()
      .toLowerCase();

    const matchedGo = allGos.find((g: any) => {
      if (!g) return false;
      const gId = safeStr(g.id || g.goId || "").trim();
      const gTitle = safeStr(g.title || g.name || g.nombre || "")
        .trim()
        .toLowerCase();
      return (
        (anyClaim.goId && gId && gId === safeStr(anyClaim.goId).trim()) ||
        (gTitle &&
          cleanTitle &&
          !isPlaceholderText(cleanTitle) &&
          (gTitle === cleanTitle ||
            gTitle.includes(cleanTitle) ||
            cleanTitle.includes(gTitle)))
      );
    });

    if (matchedGo) {
      return safeStr(
        matchedGo.coverImage ||
          matchedGo.image ||
          matchedGo.imageUrl ||
          matchedGo.portada ||
          matchedGo.banner ||
          ""
      ).trim();
    }

    return "";
  };

  const resolveClaimDisplayImage = (
    c: ClaimRecord,
    goDisplayTitle: string,
    resolvedGo?: any
  ): string => {
    const anyClaim = (c || {}) as any;
    const personalImg = safeStr(
      anyClaim.itemImage || anyClaim.image || anyClaim.photo || ""
    ).trim();
    const goCover = resolveGoCoverImage(c, goDisplayTitle, resolvedGo);

    const personalKey = `personal-${safeStr(anyClaim.id)}`;
    if (personalImg && !brokenImages[personalKey]) {
      return personalImg;
    }
    return goCover;
  };

  const claimBelongsToUser = (c: ClaimRecord, u: JoinerProfile): boolean => {
    const anyClaim = (c || {}) as any;
    const uid = safeStr(u?.uid).trim();
    const email = safeStr(u?.email).trim().toLowerCase();

    const cUid = safeStr(anyClaim.userId || anyClaim.uid).trim();
    const cEmail = safeStr(
      anyClaim.userEmail ||
        anyClaim.email ||
        anyClaim.user_email ||
        anyClaim.correo_joiner
    )
      .trim()
      .toLowerCase();

    if (uid && cUid && cUid === uid) return true;
    if (email && cEmail && cEmail === email) return true;
    return false;
  };

  const paymentBelongsToUser = (p: any, u: JoinerProfile): boolean => {
    if (!p) return false;
    const uid = safeStr(u?.uid).trim();
    const email = safeStr(u?.email).trim().toLowerCase();

    const pUid = safeStr(p.userId || p.uid).trim();
    const pEmail = safeStr(
      p.userEmail ||
        p.email ||
        p.user_email ||
        p.owner_email ||
        p.correo_joiner
    )
      .trim()
      .toLowerCase();

    if (uid && pUid && pUid === uid) return true;
    if (email && pEmail && pEmail === email) return true;
    return false;
  };

  const enrichedUsers = safeUsers.filter(Boolean).map((u) => {
    const uidStr = safeStr(u.uid).trim();
    const matchedPayments = safePayments.filter((p) =>
      paymentBelongsToUser(p, u)
    );
    const approvedPaymentsSum = matchedPayments
      .filter((p) => isApprovedPayment(p))
      .reduce(
        (sum, p) =>
          sum +
          safeNum(
            (p as any).principal_amount ??
              (p as any).amount ??
              (p as any).monto ??
              (p as any).total
          ),
        0
      );

    const normalizeClaimItem = (c: any) => {
      const cid = safeStr(c.id);
      const total = safeNum(c.totalPrice ?? c.total_pagar ?? c.precio_total);
      const rawPaid =
        cid && paidOverrides[cid] !== undefined
          ? paidOverrides[cid]
          : safeNum(c.amountPaid ?? c.monto_abonado ?? c.abonado);
      const stPago = safeStr(c.status || c.estado_pago)
        .trim()
        .toLowerCase();
      const paid =
        cid && paidOverrides[cid] !== undefined
          ? Math.max(0, round2(rawPaid))
          : stPago === "pagado"
          ? Math.max(total, rawPaid)
          : Math.min(total, rawPaid);
      return {
        ...c,
        source: getClaimSource(c),
        totalPrice: total,
        amountPaid: paid,
      };
    };

    const userVisibleClaims = safeClaims.filter((c) => {
      if (!c || !claimBelongsToUser(c, u)) return false;
      const cid = safeStr((c as any).id).trim();
      if (cid && deletedClaimIds[cid]) return false;
      return true;
    });

    const cancelledGoClaims = userVisibleClaims
      .filter((c) => isClaimCancelled(c))
      .map(normalizeClaimItem);

    const activeUserClaims = userVisibleClaims
      .filter((c) => !isClaimCancelled(c))
      .map(normalizeClaimItem);

    const goClaims = activeUserClaims.filter((c) => c.source === "go");
    const shopClaims = activeUserClaims.filter((c) => c.source === "shop");

    const pendingGo = goClaims.reduce(
      (acc, c) =>
        acc + Math.max(0, safeNum(c.totalPrice) - safeNum(c.amountPaid)),
      0
    );
    const pendingShop = shopClaims.reduce(
      (acc, c) =>
        acc + Math.max(0, safeNum(c.totalPrice) - safeNum(c.amountPaid)),
      0
    );

    const walletBalance =
      uidStr && walletOverrides[uidStr] !== undefined
        ? Math.max(0, round2(walletOverrides[uidStr]))
        : Math.max(
            0,
            round2(
              safeNum(
                (u as any).walletBalance ??
                  (u as any).saldo_billetera ??
                  (u as any).wallet ??
                  (u as any).saldoFavor
              )
            )
          );

    const claimsPaidSum = activeUserClaims.reduce(
      (acc, c) => acc + safeNum(c.amountPaid),
      0
    );
    const hasManualOverride = userVisibleClaims.some(
      (c: any) => paidOverrides[safeStr(c.id)] !== undefined
    );
    const totalPaid =
      claimsPaidSum > 0 || hasManualOverride
        ? claimsPaidSum
        : approvedPaymentsSum;
    const lateFees = safeNum((u as any).lateFees);
    const totalCharges =
      activeUserClaims.reduce((acc, c) => acc + safeNum(c.totalPrice), 0) +
      lateFees;
    const totalDebt = round2(pendingGo + pendingShop + lateFees);

    return {
      ...u,
      lateFees,
      walletBalance,
      userClaims: activeUserClaims,
      goClaims,
      cancelledGoClaims,
      shopClaims,
      pendingGo,
      pendingShop,
      totalPaid,
      totalCharges,
      totalDebt,
    };
  });

  const withDebtCount = enrichedUsers.filter((u) => u.totalDebt > 0).length;
  const clearCount = enrichedUsers.filter((u) => u.totalDebt <= 0).length;

  const filteredDirectory = enrichedUsers
    .filter((u) => {
      if (filterDebt === "debt" && u.totalDebt <= 0) return false;
      if (filterDebt === "clear" && u.totalDebt > 0) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          safeStr(u.name).toLowerCase().includes(q) ||
          safeStr(u.email).toLowerCase().includes(q) ||
          safeStr(u.joinerCode).toLowerCase().includes(q)
        );
      }
      return true;
    })
    .sort((a, b) => b.totalPaid - a.totalPaid);

  const activeUser: any = selectedUserId
    ? enrichedUsers.find((u) => safeStr(u.uid) === safeStr(selectedUserId)) ||
      null
    : null;

  const unlinkedGoPrices: number[] = activeUser
    ? (activeUser.goClaims || [])
        .filter((c: any) => !safeStr(c?.goId || c?.go_id).trim())
        .map((c: any) => {
          const q = Math.max(1, safeNum(c?.quantity, 1));
          const t = safeNum(c?.totalPrice ?? c?.total_pagar ?? c?.precio_total);
          return (
            safeNum(c?.unitPrice ?? c?.precio_unitario) ||
            (t > 0 ? round2(t / q) : 0)
          );
        })
        .filter((p: number) => p > 0)
    : [];

  const updateUserWallet = async (uid: string, nextBalance: number) => {
    const cleanUid = safeStr(uid).trim();
    if (!cleanUid) throw new Error("Usuario sin UID");
    const safeBal = Math.max(0, round2(nextBalance));
    setWalletOverrides((prev) => ({ ...prev, [cleanUid]: safeBal }));
    await updateDoc(doc(firebaseDb, "users", cleanUid), {
      walletBalance: safeBal,
      saldo_billetera: safeBal,
    });
  };

  const persistClaimPaid = async (
    claimOrId: any,
    newPaid: number,
    totalPrice: number,
    keepCancelledStatus = false
  ) => {
    const claimObj =
      typeof claimOrId === "string"
        ? [
            ...(activeUser?.userClaims || []),
            ...(activeUser?.cancelledGoClaims || []),
          ].find((c: any) => safeStr(c.id).trim() === claimOrId.trim()) || {
            id: claimOrId,
          }
        : claimOrId;

    const cleanId = safeStr(claimObj?.id).trim();
    if (!cleanId) return;

    const paidRounded = Math.max(0, round2(newPaid));
    const nextStatus = keepCancelledStatus
      ? "Cancelado"
      : paidRounded >= totalPrice - 0.01 && totalPrice > 0
      ? "Pagado"
      : paidRounded > 0
      ? "Abonado"
      : "Pendiente";
    const nextEstadoPago =
      paidRounded >= totalPrice - 0.01 && totalPrice > 0
        ? "Pagado"
        : paidRounded > 0
        ? "Abonado"
        : "Sin pagar";

    setPaidOverrides((prev) => ({ ...prev, [cleanId]: paidRounded }));
    await updateInFirstMatchingCollection(claimObj, {
      amountPaid: paidRounded,
      monto_abonado: paidRounded,
      status: nextStatus,
      estado_pago: nextEstadoPago,
    });
  };

  const handleMoverABilletera = async (claim: any, isCancelled = false) => {
    if (!activeUser) return;
    const cid = safeStr(claim?.id).trim();
    const uid = safeStr(activeUser.uid).trim();
    const userEmail = safeStr(activeUser.email).trim().toLowerCase();
    const paidAmount = round2(safeNum(claim?.amountPaid));
    if (!cid || (!uid && !userEmail) || paidAmount <= 0) return;

    const parsed = parseClaimDetails(claim, allGos, unlinkedGoPrices);
    if (
      !window.confirm(
        `¿Enviar los $${paidAmount.toFixed(2)} USD pagados en "${
          parsed.claimOption
        }" a la Billetera Virtual de ${safeStr(
          activeUser.name || "la joiner"
        )}?`
      )
    ) {
      return;
    }

    setSavingPaymentAction(cid);
    setActionMessage("");
    try {
      const currentWallet = safeNum(activeUser.walletBalance);
      const nextWallet = round2(currentWallet + paidAmount);
      const headers = await getAdminAuthHeaders();

      const res = await fetch("/api/admin/wallet", {
        method: "POST",
        headers,
        body: JSON.stringify({
          uid,
          userEmail,
          claimId: cid,
          source: safeStr(claim?.source || getClaimSource(claim)),
          amount: paidAmount,
          keepCancelled: isCancelled,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || "Error al guardar en Firestore.");
      }

      const confirmedWallet = round2(
        safeNum(data?.walletBalance ?? nextWallet)
      );

      setPaidOverrides((prev) => ({ ...prev, [cid]: 0 }));
      if (uid) {
        setWalletOverrides((prev) => ({ ...prev, [uid]: confirmedWallet }));
      }

      if (onRefreshData) await onRefreshData();
      setActionMessage(
        `Guardado en base: $${paidAmount.toFixed(
          2
        )} USD enviados a la billetera virtual (Saldo disponible: $${confirmedWallet.toFixed(
          2
        )}).`
      );
    } catch (err: any) {
      setActionMessage(
        `Error al guardar en la base: ${err?.message || "intenta de nuevo."}`
      );
    } finally {
      setSavingPaymentAction(null);
    }
  };

  const handleUsarBilleteraEnItem = async () => {
    if (!activeUser || !walletTargetId) return;
    const uid = safeStr(activeUser.uid).trim();
    const userEmail = safeStr(activeUser.email).trim().toLowerCase();
    const availableWallet = round2(safeNum(activeUser.walletBalance));
    if ((!uid && !userEmail) || availableWallet <= 0) return;

    const targetClaim = (activeUser.userClaims || []).find(
      (c: any) => safeStr(c.id).trim() === walletTargetId
    );
    if (!targetClaim) return;

    const targetTotal = safeNum(targetClaim.totalPrice);
    const targetPaid = safeNum(targetClaim.amountPaid);
    const targetPending = Math.max(0, round2(targetTotal - targetPaid));
    if (targetPending <= 0) {
      setActionMessage("Este ítem ya está pagado por completo.");
      return;
    }

    const amountToApply = Math.min(availableWallet, targetPending);
    const nextClaimPaid = round2(targetPaid + amountToApply);
    const nextWallet = round2(availableWallet - amountToApply);

    setSavingPaymentAction(safeStr(targetClaim.id));
    setActionMessage("");
    try {
      const headers = await getAdminAuthHeaders();
      const res = await fetch("/api/admin/wallet", {
        method: "POST",
        headers,
        body: JSON.stringify({
          action: "apply_to_claim",
          uid,
          userEmail,
          claimId: safeStr(targetClaim.id).trim(),
          source: safeStr(targetClaim?.source || getClaimSource(targetClaim)),
          amount: amountToApply,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || "No se pudo aplicar el saldo.");
      }

      const confirmedWallet = round2(
        Math.max(0, safeNum(data?.walletBalance ?? nextWallet))
      );

      setPaidOverrides((prev) => ({
        ...prev,
        [safeStr(targetClaim.id).trim()]: nextClaimPaid,
      }));
      if (uid) {
        setWalletOverrides((prev) => ({ ...prev, [uid]: confirmedWallet }));
      }

      if (onRefreshData) await onRefreshData();
      const targetParsed = parseClaimDetails(
        targetClaim,
        allGos,
        unlinkedGoPrices
      );
      setActionMessage(
        `Listo: se aplicaron $${amountToApply.toFixed(2)} USD de billetera a ${
          targetParsed.claimOption
        }.`
      );
      setApplyingWallet(false);
      setWalletTargetId("");
    } catch (err: any) {
      setActionMessage(
        `No se pudo aplicar el saldo de billetera: ${
          err?.message || "intenta de nuevo."
        }`
      );
    } finally {
      setSavingPaymentAction(null);
    }
  };

  const handleQuitarPagado = async (claim: any, isCancelled = false) => {
    const cid = safeStr(claim?.id).trim();
    if (!cid) return;
    setSavingPaymentAction(cid);
    setActionMessage("");
    try {
      await persistClaimPaid(claim, 0, safeNum(claim.totalPrice), isCancelled);
      if (onRefreshData) await onRefreshData();
      setActionMessage("Listo: se quitó el pagado de este ítem.");
    } catch (err: any) {
      setActionMessage(
        `Error al actualizar en la base: ${err?.message || "intenta de nuevo."}`
      );
    } finally {
      setSavingPaymentAction(null);
    }
  };

  const handleDeleteClaim = async (claim: any) => {
    const cid = safeStr(claim?.id).trim();
    if (!cid) return;
    const parsed = parseClaimDetails(claim, allGos);
    if (
      !window.confirm(
        `¿Seguro que deseas eliminar este ítem (${parsed.claimOption} - $${safeNum(
          claim.totalPrice
        ).toFixed(2)}) de la ficha de ${safeStr(
          activeUser?.name || "la joiner"
        )}?`
      )
    ) {
      return;
    }

    setSavingPaymentAction(cid);
    setActionMessage("");
    try {
      setDeletedClaimIds((prev) => ({ ...prev, [cid]: true }));
      for (const colName of getTargetCollections(claim)) {
        try {
          await deleteDoc(doc(firebaseDb, colName, cid));
        } catch {}
      }
      if (onRefreshData) await onRefreshData();
      setActionMessage("Ítem eliminado de la ficha.");
    } catch {
      setActionMessage("No se pudo eliminar en la base.");
    } finally {
      setSavingPaymentAction(null);
    }
  };

  const openEditClaimModal = (claim: any) => {
    const parsed = parseClaimDetails(claim, allGos);
    const currentGoObj =
      parsed.resolvedGo ||
      allGos.find(
        (g: any) =>
          safeStr(g?.id).trim() ===
          safeStr((claim as any)?.goId || (claim as any)?.go_id).trim()
      ) ||
      null;

    setEditingClaimObj(claim);
    setEditClaimGoId(currentGoObj ? safeStr(currentGoObj.id) : "");
    setEditClaimOption(
      isPlaceholderText(parsed.claimOption) ? "" : parsed.claimOption
    );
    setEditClaimTotal(safeNum((claim as any).totalPrice).toFixed(2));
    setEditClaimPaid(safeNum((claim as any).amountPaid).toFixed(2));
  };

  const handleSaveClaimEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingClaimObj) return;
    const cid = safeStr(editingClaimObj.id).trim();
    if (!cid) return;

    setSavingPaymentAction(cid);
    setActionMessage("");

    try {
      const selectedGo = allGos.find(
        (g: any) => safeStr(g?.id).trim() === editClaimGoId.trim()
      );
      const goTitle = selectedGo
        ? safeStr(selectedGo.title || selectedGo.name).trim()
        : safeStr(editingClaimObj.goTitle).trim();
      const optText = editClaimOption.trim() || "Ítem GO";
      const totalVal = Math.max(0, round2(safeNum(editClaimTotal)));
      const paidVal = Math.max(0, round2(safeNum(editClaimPaid)));

      const goItems: any[] = Array.isArray(selectedGo?.items)
        ? selectedGo.items
        : [];
      const matchedItem = goItems.find(
        (it: any) =>
          safeStr(it?.label || it?.name)
            .trim()
            .toLowerCase() === optText.toLowerCase()
      );

      const itemImg = safeStr(
        matchedItem?.image ||
          matchedItem?.imagen ||
          selectedGo?.coverImage ||
          selectedGo?.image ||
          editingClaimObj.itemImage ||
          ""
      ).trim();

      const nextStatus =
        totalVal > 0 && paidVal >= totalVal - 0.01
          ? "Pagado"
          : paidVal > 0
          ? "Abonado"
          : "Pendiente";
      const nextEstadoPago =
        totalVal > 0 && paidVal >= totalVal - 0.01
          ? "Pagado"
          : paidVal > 0
          ? "Abonado"
          : "Sin pagar";

      const isGoItem =
        Boolean(selectedGo) || getClaimSource(editingClaimObj) === "go";

      await updateInFirstMatchingCollection(editingClaimObj, {
        goId: selectedGo
          ? safeStr(selectedGo.id)
          : safeStr(editingClaimObj.goId || ""),
        goTitle: goTitle || (isGoItem ? "Group Order" : ""),
        itemTitle: goTitle ? `${goTitle} — ${optText}` : optText,
        producto_nombre: goTitle ? `${goTitle} — ${optText}` : optText,
        member: optText,
        option: optText,
        variant: optText,
        itemImage: itemImg,
        goImage: safeStr(
          selectedGo?.coverImage || selectedGo?.image || ""
        ).trim(),
        source: isGoItem ? "go" : "shop",
        totalPrice: totalVal,
        total_pagar: totalVal,
        amountPaid: paidVal,
        monto_abonado: paidVal,
        status: nextStatus,
        estado_pago: nextEstadoPago,
      });

      setPaidOverrides((prev) => ({ ...prev, [cid]: paidVal }));
      if (onRefreshData) await onRefreshData();
      setEditingClaimObj(null);
      setActionMessage("Ítem actualizado correctamente.");
    } catch {
      setActionMessage("No se pudo guardar el cambio del ítem.");
    } finally {
      setSavingPaymentAction(null);
    }
  };

  const abrirModalPasarPagado = (claim: any) => {
    const candidates = (activeUser?.userClaims || []).filter(
      (c: any) => safeStr(c.id) !== safeStr(claim.id)
    );
    setTransferSourceClaim(claim);
    setTransferTargetId(candidates[0] ? safeStr(candidates[0].id) : "");
  };

  const handleConfirmarPasarPagado = async () => {
    if (!transferSourceClaim || !transferTargetId || !activeUser) return;
    const sourceId = safeStr(transferSourceClaim.id).trim();
    const targetClaim = (activeUser.userClaims || []).find(
      (c: any) => safeStr(c.id).trim() === transferTargetId
    );
    if (!sourceId || !targetClaim) return;

    const sourcePaid = safeNum(transferSourceClaim.amountPaid);
    if (sourcePaid <= 0) {
      setActionMessage("Este ítem no tiene monto pagado para pasar.");
      return;
    }

    setSavingPaymentAction(sourceId);
    setActionMessage("");
    try {
      const targetCurrentPaid = safeNum(targetClaim.amountPaid);
      const targetTotal = safeNum(targetClaim.totalPrice);
      const targetNextPaid = round2(targetCurrentPaid + sourcePaid);

      await persistClaimPaid(
        transferSourceClaim,
        0,
        safeNum(transferSourceClaim.totalPrice),
        isClaimCancelled(transferSourceClaim)
      );
      await persistClaimPaid(targetClaim, targetNextPaid, targetTotal);

      if (onRefreshData) await onRefreshData();
      const targetParsed = parseClaimDetails(
        targetClaim,
        allGos,
        unlinkedGoPrices
      );
      setActionMessage(
        `Listo: se pasaron $${sourcePaid.toFixed(2)} a ${
          targetParsed.claimOption
        }.`
      );
      setTransferSourceClaim(null);
      setTransferTargetId("");
    } catch {
      setActionMessage("No se pudo guardar el cambio de pago.");
    } finally {
      setSavingPaymentAction(null);
    }
  };

  if (!activeUser) {
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-xl font-extrabold">Joiners &amp; clientes</h2>
            <p className="text-xs text-[#666666]">
              Selecciona una joiner para abrir su expediente completo en 2
              columnas.
            </p>
          </div>
          <span className="badge-mint text-[11px] font-bold px-3 py-1 rounded-full flex items-center gap-1">
            <Trophy className="w-3.5 h-3.5" />
            <span>Ordenado por Ranking VIP</span>
          </span>
        </div>

        <div className="relative">
          <Search className="w-4 h-4 text-[#888888] absolute left-4 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Buscar por nombre, código HYU o correo..."
            className="w-full bg-[#fafafa] border border-[#dcdcdc] rounded-full pl-11 pr-4 py-2.5 text-xs focus:outline-none focus:border-[#e89bb9]"
          />
        </div>

        <div className="grid grid-cols-3 gap-3.5">
          <button
            type="button"
            onClick={() => setFilterDebt("all")}
            className={`p-4 text-left border transition-all ${
              filterDebt === "all"
                ? "bg-[#f9d8e6]/45 border-[#e89bb9]"
                : "bg-[#f9d8e6]/20 border-[#eaeaea]"
            }`}
          >
            <p className="text-2xl font-black text-[#7a2648]">
              {enrichedUsers.length}
            </p>
            <p className="text-xs font-bold text-[#555555] mt-0.5">
              Registrados
            </p>
          </button>

          <button
            type="button"
            onClick={() => setFilterDebt("debt")}
            className={`p-4 text-left border transition-all ${
              filterDebt === "debt"
                ? "bg-[#fff3d6] border-[#e6b84c]"
                : "bg-[#fff8e6]/60 border-[#eaeaea]"
            }`}
          >
            <p className="text-2xl font-black text-[#8a5a00]">
              {withDebtCount}
            </p>
            <p className="text-xs font-bold text-[#555555] mt-0.5">
              Con deuda
            </p>
          </button>

          <button
            type="button"
            onClick={() => setFilterDebt("clear")}
            className={`p-4 text-left border transition-all ${
              filterDebt === "clear"
                ? "bg-[#d7f3ea]/70 border-[#68b89e]"
                : "bg-[#d7f3ea]/30 border-[#eaeaea]"
            }`}
          >
            <p className="text-2xl font-black text-[#1c5946]">{clearCount}</p>
            <p className="text-xs font-bold text-[#555555] mt-0.5">Al día</p>
          </button>
        </div>

        <div className="border border-[#eaeaea] divide-y divide-[#f0f0f0] bg-white">
          {filteredDirectory.map((u, idx) => {
            const displayLabel = safeStr(u.name || u.email || "Joiner");
            const initial = displayLabel.charAt(0).toUpperCase() || "J";
            const cancelledPaidCount = (u.cancelledGoClaims || []).filter(
              (c: any) => safeNum(c.amountPaid) > 0
            ).length;

            return (
              <button
                key={safeStr(u.uid) || `${displayLabel}-${idx}`}
                type="button"
                onClick={() => {
                  setProfileTab("gos");
                  setNoteText(safeStr((u as any).adminNotes));
                  setActionMessage("");
                  onSelectUser(safeStr(u.uid));
                }}
                className="w-full p-4 flex items-center justify-between gap-4 hover:bg-[#fafafa] transition-colors text-left"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="w-11 h-11 rounded-full bg-[#f9d8e6] text-[#7a2648] font-extrabold text-sm flex items-center justify-center flex-shrink-0">
                    {initial}
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-extrabold text-[#141414] truncate">
                        {displayLabel}
                      </p>
                      {idx < 3 && u.totalPaid > 0 && (
                        <span className="badge-pink text-[9px] font-extrabold px-2 py-0.5 rounded-full">
                          TOP #{idx + 1} VIP
                        </span>
                      )}
                      {safeNum(u.walletBalance) > 0 && (
                        <span className="bg-[#f3e8ff] text-[#6b21a8] text-[9px] font-extrabold px-2 py-0.5 rounded-full">
                          Billetera: ${safeNum(u.walletBalance).toFixed(2)}
                        </span>
                      )}
                      {cancelledPaidCount > 0 && (
                        <span className="bg-amber-100 text-amber-900 text-[9px] font-extrabold px-2 py-0.5 rounded-full">
                          {cancelledPaidCount} GO cancelado con saldo
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-[#777777]">
                      {safeStr(u.joinerCode)} · {safeStr(u.email)}
                    </p>
                    <p
                      className={`text-[11px] font-bold mt-0.5 ${
                        u.totalDebt > 0 ? "text-[#b06d00]" : "text-[#1c5946]"
                      }`}
                    >
                      {u.totalDebt > 0
                        ? `Tiene pagos pendientes ($${u.totalDebt.toFixed(2)})`
                        : "Sin pagos pendientes"}
                    </p>
                  </div>
                </div>

                <ChevronRight className="w-4 h-4 text-[#999999] flex-shrink-0" />
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  const userPayments = safePayments.filter((p: any) =>
    paymentBelongsToUser(p, activeUser)
  );

  const userShipments = safeShipments.filter((s: any) => {
    if (!s) return false;
    const sUid = safeStr(s.userId || s.uid).trim();
    const sEmail = safeStr(s.userEmail || s.email).trim().toLowerCase();
    return (
      (activeUser.uid && sUid && sUid === safeStr(activeUser.uid).trim()) ||
      (activeUser.email &&
        sEmail &&
        sEmail === safeStr(activeUser.email).trim().toLowerCase())
    );
  });

  const buildGroupedGosList = (claimsList: ClaimRecord[]) => {
    const map = new Map<
      string,
      { title: string; coverImage: string; items: ClaimRecord[] }
    >();
    claimsList.forEach((c: ClaimRecord) => {
      const parsed = parseClaimDetails(c, allGos, unlinkedGoPrices);
      const title = `GO: ${parsed.goDisplayTitle}`;
      const key =
        safeStr((c as any).goId || parsed.resolvedGo?.id).trim() || title;
      const coverImage = resolveGoCoverImage(
        c,
        parsed.goDisplayTitle,
        parsed.resolvedGo
      );
      if (!map.has(key)) {
        map.set(key, { title, coverImage, items: [] });
      }
      const existing = map.get(key)!;
      if (!existing.coverImage && coverImage) {
        existing.coverImage = coverImage;
      }
      existing.items.push(c);
    });
    return Array.from(map.values());
  };

  const filteredGoClaims = (activeUser.goClaims || []).filter(
    (c: ClaimRecord) => {
      if (!c) return false;
      const total = safeNum((c as any).totalPrice);
      const paid = safeNum((c as any).amountPaid);
      const pending = Math.max(0, total - paid);
      if (statusPill === "pending" && paid > 0) return false;
      if (statusPill === "partial" && (paid <= 0 || pending <= 0)) return false;
      if (statusPill === "paid" && pending > 0) return false;
      if (goSearch.trim()) {
        const q = goSearch.toLowerCase();
        const parsed = parseClaimDetails(c, allGos, unlinkedGoPrices);
        const matchesTitle = parsed.goDisplayTitle.toLowerCase().includes(q);
        const matchesOption = parsed.claimOption.toLowerCase().includes(q);
        const matchesMember = parsed.memberName.toLowerCase().includes(q);
        if (!matchesTitle && !matchesOption && !matchesMember) return false;
      }
      return true;
    }
  );

  const groupedGos = buildGroupedGosList(filteredGoClaims);
  const groupedCancelledGos = buildGroupedGosList(
    activeUser.cancelledGoClaims || []
  );

  const handleSaveNote = async () => {
    try {
      await updateDoc(doc(firebaseDb, "users", safeStr(activeUser.uid)), {
        adminNotes: noteText.trim(),
      });
    } catch {}
    setEditingNote(false);
  };

  const activeName = safeStr(activeUser.name || activeUser.email || "Joiner");
  const transferCandidates = (activeUser.userClaims || []).filter(
    (c: any) => safeStr(c.id) !== safeStr(transferSourceClaim?.id)
  );
  const transferSourceParsed = transferSourceClaim
    ? parseClaimDetails(transferSourceClaim, allGos, unlinkedGoPrices)
    : null;

  const pendingClaimsForWallet = (activeUser.userClaims || []).filter(
    (c: any) => safeNum(c.totalPrice) - safeNum(c.amountPaid) > 0.009
  );

  const selectedEditGoObj = allGos.find(
    (g: any) => safeStr(g?.id).trim() === editClaimGoId.trim()
  );
  const selectedEditGoOptions: string[] = Array.from(
    new Set(
      (Array.isArray(selectedEditGoObj?.items) ? selectedEditGoObj.items : [])
        .map((it: any) => safeStr(it?.label || it?.name).trim())
        .filter(Boolean)
    )
  );

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-2 text-xs text-[#777777]">
        <button
          type="button"
          onClick={() => onSelectUser(null)}
          className="hover:text-[#141414] font-bold flex items-center gap-1"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Joiners</span>
        </button>
        <span>/</span>
        <span className="font-extrabold text-[#141414]">{activeName}</span>
      </div>

      {actionMessage && (
        <div className="border border-[#68b89e] bg-[#d7f3ea] text-[#1c5946] px-4 py-2.5 text-xs font-bold flex items-center justify-between">
          <span>{actionMessage}</span>
          <button
            type="button"
            onClick={() => setActionMessage("")}
            className="underline ml-3"
          >
            Cerrar
          </button>
        </div>
      )}

      {editingClaimObj && (
        <form
          onSubmit={handleSaveClaimEdit}
          className="border border-[#1e4e79] bg-[#f5faff] p-4 space-y-3 text-xs"
        >
          <div className="flex items-center justify-between gap-2">
            <p className="font-extrabold text-[#1e4e79]">
              Editar / reasignar ítem de {activeName}
            </p>
            <button
              type="button"
              onClick={() => setEditingClaimObj(null)}
              className="text-[11px] font-bold text-[#666666] underline"
            >
              Cancelar
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[10px] font-bold mb-1">
                Group Order (GO)
              </label>
              <select
                value={editClaimGoId}
                onChange={(e) => setEditClaimGoId(e.target.value)}
                className="w-full border border-[#dcdcdc] bg-white px-2.5 py-2 text-xs font-bold"
              >
                <option value="">-- Sin GO asignado --</option>
                {allGos.map((g: any) => (
                  <option key={safeStr(g.id)} value={safeStr(g.id)}>
                    {safeStr(g.title || g.name)} ({safeStr(g.group)})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[10px] font-bold mb-1">
                Integrante / Opción
              </label>
              {selectedEditGoOptions.length > 0 && (
                <select
                  value={
                    selectedEditGoOptions.includes(editClaimOption)
                      ? editClaimOption
                      : ""
                  }
                  onChange={(e) => {
                    if (e.target.value) setEditClaimOption(e.target.value);
                  }}
                  className="w-full border border-[#dcdcdc] bg-white px-2.5 py-1.5 text-xs mb-1"
                >
                  <option value="">Elegir opción del GO...</option>
                  {selectedEditGoOptions.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              )}
              <input
                type="text"
                required
                value={editClaimOption}
                onChange={(e) => setEditClaimOption(e.target.value)}
                placeholder="Ej: Sunoo, Jake..."
                className="w-full border border-[#dcdcdc] bg-white px-2.5 py-1.5 text-xs font-bold"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[10px] font-bold mb-1">
                Total del ítem ($)
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                required
                value={editClaimTotal}
                onChange={(e) => setEditClaimTotal(e.target.value)}
                className="w-full border border-[#dcdcdc] bg-white px-2.5 py-1.5 text-xs"
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold mb-1">
                Monto abonado ($)
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                required
                value={editClaimPaid}
                onChange={(e) => setEditClaimPaid(e.target.value)}
                className="w-full border border-[#dcdcdc] bg-white px-2.5 py-1.5 text-xs"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={Boolean(savingPaymentAction)}
            className="bg-[#141414] text-white font-extrabold px-4 py-2 text-xs disabled:opacity-50"
          >
            Guardar cambios del ítem
          </button>
        </form>
      )}

      {transferSourceClaim && (
        <div className="border border-[#e89bb9] bg-[#fff7fb] p-4 space-y-3 text-xs">
          <div className="flex items-center justify-between gap-2">
            <p className="font-extrabold text-[#7a2648]">
              Pasar pagado de: {transferSourceParsed?.claimOption} ($
              {safeNum(transferSourceClaim.amountPaid).toFixed(2)} USD)
            </p>
            <button
              type="button"
              onClick={() => setTransferSourceClaim(null)}
              className="text-[11px] font-bold text-[#666666] underline"
            >
              Cancelar
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={transferTargetId}
              onChange={(e) => setTransferTargetId(e.target.value)}
              className="flex-1 min-w-[220px] border border-[#dcdcdc] bg-white px-3 py-2 text-xs font-bold"
            >
              {transferCandidates.length === 0 ? (
                <option value="">No hay otra PC o ítem activo disponible</option>
              ) : (
                transferCandidates.map((cand: any) => {
                  const candParsed = parseClaimDetails(
                    cand,
                    allGos,
                    unlinkedGoPrices
                  );
                  return (
                    <option key={safeStr(cand.id)} value={safeStr(cand.id)}>
                      {candParsed.goDisplayTitle} — {candParsed.claimOption} —
                      Pagado: ${safeNum(cand.amountPaid).toFixed(2)} / Total: $
                      {safeNum(cand.totalPrice).toFixed(2)}
                    </option>
                  );
                })
              )}
            </select>
            <button
              type="button"
              disabled={!transferTargetId || Boolean(savingPaymentAction)}
              onClick={handleConfirmarPasarPagado}
              className="bg-[#141414] text-white font-extrabold px-4 py-2 text-xs disabled:opacity-50"
            >
              Confirmar pase
            </button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 space-y-5">
          <div className="border border-[#eaeaea] bg-white p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="w-16 h-16 rounded-full bg-[#f9d8e6] border-2 border-[#e89bb9] text-[#7a2648] font-black text-2xl flex items-center justify-center flex-shrink-0">
                {activeName.charAt(0).toUpperCase() || "J"}
              </div>
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-xl font-extrabold">{activeName} ♡</h2>
                  <span className="badge-mint text-[10px] font-bold px-2.5 py-0.5 rounded-full">
                    Cuenta activa
                  </span>
                </div>
                <p className="text-xs text-[#666666] font-bold">
                  ID: {safeStr(activeUser.joinerCode)}
                </p>
                <p className="text-xs text-[#666666] flex items-center gap-1.5">
                  <Mail className="w-3.5 h-3.5 text-[#888888]" />
                  <span>{safeStr(activeUser.email) || "Sin correo"}</span>
                </p>
                <p className="text-xs text-[#666666] flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-[#888888]" />
                  <span>
                    Registrada: {safeFormatDate(activeUser.createdAt)}
                  </span>
                </p>
              </div>
            </div>

            <div className="border border-[#f9d8e6] bg-[#f9d8e6]/25 px-5 py-4 min-w-[200px]">
              <p className="text-[11px] font-bold text-[#7a2648]">
                Deuda total (GOs + Shop)
              </p>
              <p className="text-2xl font-black text-[#141414] mt-1">
                ${safeNum(activeUser.totalDebt).toFixed(2)} USD
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 overflow-x-auto border-b border-[#eaeaea] pb-2 text-xs">
            {[
              { id: "resumen", label: "Resumen", icon: LayoutGrid },
              {
                id: "gos",
                label: `GOs (${(activeUser.goClaims || []).length})`,
                icon: Users,
              },
              {
                id: "cancelados",
                label: `Cancelados (${(activeUser.cancelledGoClaims || []).length})`,
                icon: Ban,
              },
              {
                id: "tienda",
                label: `Tienda (${(activeUser.shopClaims || []).length})`,
                icon: ShoppingBag,
              },
              { id: "finanzas", label: "Finanzas", icon: Wallet },
              {
                id: "pagos",
                label: `Pagos (${userPayments.length})`,
                icon: Receipt,
              },
              {
                id: "envios",
                label: `Envíos (${userShipments.length})`,
                icon: Truck,
              },
            ].map((t) => {
              const Icon = t.icon;
              const active = profileTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setProfileTab(t.id as any)}
                  className={`px-3.5 py-2 font-bold whitespace-nowrap flex items-center gap-1.5 border-b-2 transition-colors ${
                    active
                      ? t.id === "cancelados"
                        ? "border-amber-500 bg-amber-50 text-amber-900"
                        : "border-[#e89bb9] bg-[#f9d8e6]/30 text-[#7a2648]"
                      : "border-transparent text-[#666666] hover:text-[#141414]"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{t.label}</span>
                </button>
              );
            })}
          </div>

          {profileTab === "gos" && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 overflow-x-auto">
                  {[
                    {
                      id: "all",
                      label: `Todos (${(activeUser.goClaims || []).length})`,
                    },
                    { id: "pending", label: "Pendientes" },
                    { id: "partial", label: "Parciales" },
                    { id: "paid", label: "Pagados" },
                  ].map((pill) => (
                    <button
                      key={pill.id}
                      type="button"
                      onClick={() => setStatusPill(pill.id as any)}
                      className={`px-3 py-1 rounded-full text-[11px] font-bold border ${
                        statusPill === pill.id
                          ? "bg-[#f9d8e6] border-[#e89bb9] text-[#7a2648]"
                          : "bg-white border-[#eaeaea] text-[#555555]"
                      }`}
                    >
                      {pill.label}
                    </button>
                  ))}
                </div>

                <div className="relative w-full sm:w-52">
                  <Search className="w-3.5 h-3.5 text-[#888888] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={goSearch}
                    onChange={(e) => setGoSearch(e.target.value)}
                    placeholder="Buscar GO o integrante..."
                    className="w-full bg-[#fafafa] border border-[#dcdcdc] rounded-full pl-8 pr-3 py-1.5 text-xs"
                  />
                </div>
              </div>

              {groupedGos.length === 0 ? (
                <div className="border border-[#eaeaea] bg-white p-10 text-center text-xs text-[#888888]">
                  No hay ítems de GO activos en este filtro.
                </div>
              ) : (
                groupedGos.map((g, i) => {
                  const gPending = g.items.reduce(
                    (a, b) =>
                      a +
                      Math.max(
                        0,
                        safeNum((b as any).totalPrice) -
                          safeNum((b as any).amountPaid)
                      ),
                    0
                  );
                  const headerCoverBroken = Boolean(
                    brokenImages[`go-header-${i}`]
                  );

                  return (
                    <div key={i} className="border border-[#eaeaea] bg-white">
                      <div className="bg-[#fafafa] border-b border-[#eaeaea] px-4 py-2.5 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          {g.coverImage && !headerCoverBroken ? (
                            <img
                              src={g.coverImage}
                              alt={g.title}
                              onError={() =>
                                setBrokenImages((prev) => ({
                                  ...prev,
                                  [`go-header-${i}`]: true,
                                }))
                              }
                              className="w-7 h-7 rounded object-cover border border-[#eaeaea] bg-white flex-shrink-0"
                            />
                          ) : (
                            <Package className="w-4 h-4 text-[#e89bb9] flex-shrink-0" />
                          )}
                          <span className="text-xs font-extrabold uppercase truncate">
                            {g.title} ({g.items.length}{" "}
                            {g.items.length === 1 ? "item" : "items"})
                          </span>
                        </div>
                        <span
                          className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full flex-shrink-0 ${
                            gPending <= 0 ? "badge-mint" : "badge-pink"
                          }`}
                        >
                          {gPending <= 0 ? "Pagado" : "Pendiente"}
                        </span>
                      </div>

                      <div className="divide-y divide-[#f2f2f2]">
                        {g.items.map((it) => {
                          const total = safeNum((it as any).totalPrice);
                          const paid = safeNum((it as any).amountPaid);
                          const pending = Math.max(0, total - paid);
                          const parsed = parseClaimDetails(
                            it,
                            allGos,
                            unlinkedGoPrices
                          );
                          const displayImg = resolveClaimDisplayImage(
                            it,
                            parsed.goDisplayTitle,
                            parsed.resolvedGo
                          );
                          const rowImgKey = `row-img-${safeStr((it as any).id)}`;
                          const isRowImgBroken = Boolean(brokenImages[rowImgKey]);
                          const cid = safeStr((it as any).id);
                          const busy = savingPaymentAction === cid;

                          return (
                            <div
                              key={cid}
                              className="p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs"
                            >
                              <div className="flex items-center gap-3 min-w-0">
                                {displayImg && !isRowImgBroken ? (
                                  <img
                                    src={displayImg}
                                    alt={parsed.memberName || parsed.claimOption}
                                    onError={() =>
                                      setBrokenImages((prev) => ({
                                        ...prev,
                                        [`personal-${cid}`]: true,
                                        [rowImgKey]: true,
                                      }))
                                    }
                                    className="w-12 h-12 rounded-lg object-cover border border-[#eaeaea] bg-[#fafafa] flex-shrink-0"
                                  />
                                ) : (
                                  <div className="w-12 h-12 rounded-lg border border-[#eaeaea] bg-[#fafafa] flex items-center justify-center text-[10px] font-extrabold text-[#777777] flex-shrink-0">
                                    GO
                                  </div>
                                )}

                                <div className="min-w-0">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <p className="font-extrabold text-[#141414] truncate">
                                      {parsed.claimOption}
                                    </p>
                                    {parsed.memberName &&
                                      parsed.memberName !== parsed.claimOption && (
                                        <span className="bg-[#f9d8e6] text-[#7a2648] text-[10px] font-black px-2.5 py-0.5 rounded-full">
                                          {parsed.memberName}
                                        </span>
                                      )}
                                  </div>

                                  <div className="flex flex-wrap items-center gap-1.5 mt-1">
                                    <span className="badge-pink text-[9px] font-bold px-2 py-0.5 rounded-full">
                                      GO
                                    </span>
                                    <span className="text-[10px] text-[#777777]">
                                      Abonado: ${paid.toFixed(2)} de $
                                      {total.toFixed(2)}
                                    </span>
                                  </div>
                                </div>
                              </div>

                              <div className="flex flex-wrap items-center gap-2 flex-shrink-0">
                                <div className="text-right mr-1">
                                  <p className="font-extrabold">
                                    ${total.toFixed(2)} USD
                                  </p>
                                  <p className="text-[10px] text-[#888888]">
                                    x1
                                  </p>
                                </div>
                                <span
                                  className={`text-[10px] font-bold px-2.5 py-1 rounded-full ${
                                    pending <= 0
                                      ? "badge-mint"
                                      : paid > 0
                                      ? "badge-sky"
                                      : "bg-[#f9d8e6] text-[#7a2648]"
                                  }`}
                                >
                                  {pending <= 0
                                    ? "Pagado"
                                    : paid > 0
                                    ? "Parcial"
                                    : "Sin pagar"}
                                </span>

                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => openEditClaimModal(it)}
                                  className="border border-[#dcdcdc] bg-[#fafafa] hover:bg-[#f0f7ff] px-2.5 py-1 rounded-lg text-[10px] font-extrabold text-[#1e4e79] inline-flex items-center gap-1 disabled:opacity-50"
                                >
                                  <Edit3 className="w-3 h-3" />
                                  <span>Editar</span>
                                </button>

                                {paid > 0 && (
                                  <>
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() => handleMoverABilletera(it, false)}
                                      className="border border-[#d8b4fe] bg-[#faf5ff] hover:bg-[#f3e8ff] px-2.5 py-1 rounded-lg text-[10px] font-extrabold text-[#6b21a8] inline-flex items-center gap-1 disabled:opacity-50"
                                      title="Enviar monto pagado a la billetera virtual de la joiner"
                                    >
                                      <Wallet className="w-3 h-3" />
                                      <span>A billetera</span>
                                    </button>
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() => abrirModalPasarPagado(it)}
                                      className="border border-[#dcdcdc] bg-[#fafafa] hover:bg-[#f9d8e6]/40 px-2.5 py-1 rounded-lg text-[10px] font-extrabold text-[#7a2648] inline-flex items-center gap-1 disabled:opacity-50"
                                    >
                                      <ArrowRightLeft className="w-3 h-3" />
                                      <span>Pasar pagado</span>
                                    </button>
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() => handleQuitarPagado(it, false)}
                                      className="border border-[#dcdcdc] bg-white hover:bg-rose-50 px-2.5 py-1 rounded-lg text-[10px] font-extrabold text-rose-700 inline-flex items-center gap-1 disabled:opacity-50"
                                    >
                                      <RotateCcw className="w-3 h-3" />
                                      <span>Quitar pagado</span>
                                    </button>
                                  </>
                                )}

                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => handleDeleteClaim(it)}
                                  className="border border-[#dcdcdc] bg-white hover:bg-rose-50 p-1.5 rounded-lg text-rose-600 inline-flex items-center disabled:opacity-50"
                                  title="Eliminar ítem"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })
              )}

              <div className="border border-[#eaeaea] bg-[#fafafa] p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
                <span className="font-extrabold">
                  Total de items activos: {filteredGoClaims.length}
                </span>
                <span className="font-extrabold">
                  Total: $
                  {filteredGoClaims
                    .reduce(
                      (a: number, b: ClaimRecord) =>
                        a + safeNum((b as any).totalPrice),
                      0
                    )
                    .toFixed(2)}{" "}
                  USD
                </span>
                <span className="bg-[#f9d8e6] text-[#7a2648] font-extrabold px-3 py-1 rounded-full">
                  Saldo pendiente: $
                  {filteredGoClaims
                    .reduce(
                      (a: number, b: ClaimRecord) =>
                        a +
                        Math.max(
                          0,
                          safeNum((b as any).totalPrice) -
                            safeNum((b as any).amountPaid)
                        ),
                      0
                    )
                    .toFixed(2)}{" "}
                  USD
                </span>
              </div>
            </div>
          )}

          {profileTab === "cancelados" && (
            <div className="space-y-4">
              <div className="border border-amber-200 bg-amber-50/70 px-4 py-3 text-xs text-amber-950 rounded-xl">
                Estos GOs están <strong>cancelados</strong>: no suman deuda. Si
                la joiner ya había abonado algo, usa{" "}
                <strong>A billetera</strong> para pasarle ese dinero a su saldo
                a favor y aplicarlo cuando ella elija.
              </div>

              {groupedCancelledGos.length === 0 ? (
                <div className="border border-[#eaeaea] bg-white p-10 text-center text-xs text-[#888888]">
                  Esta joiner no tiene ítems en GOs cancelados.
                </div>
              ) : (
                groupedCancelledGos.map((g, i) => {
                  const headerCoverBroken = Boolean(
                    brokenImages[`cancelled-go-header-${i}`]
                  );

                  return (
                    <div
                      key={i}
                      className="border border-amber-200 bg-white overflow-hidden"
                    >
                      <div className="bg-amber-50/60 border-b border-amber-200 px-4 py-2.5 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          {g.coverImage && !headerCoverBroken ? (
                            <img
                              src={g.coverImage}
                              alt={g.title}
                              onError={() =>
                                setBrokenImages((prev) => ({
                                  ...prev,
                                  [`cancelled-go-header-${i}`]: true,
                                }))
                              }
                              className="w-7 h-7 rounded object-cover border border-[#eaeaea] bg-white flex-shrink-0"
                            />
                          ) : (
                            <Ban className="w-4 h-4 text-amber-700 flex-shrink-0" />
                          )}
                          <span className="text-xs font-extrabold uppercase truncate text-amber-950">
                            {g.title} ({g.items.length}{" "}
                            {g.items.length === 1 ? "item" : "items"})
                          </span>
                        </div>
                        <span className="bg-amber-200 text-amber-950 text-[10px] font-extrabold px-2.5 py-0.5 rounded-full flex-shrink-0">
                          Cancelado
                        </span>
                      </div>

                      <div className="divide-y divide-[#f2f2f2]">
                        {g.items.map((it) => {
                          const total = safeNum((it as any).totalPrice);
                          const paid = safeNum((it as any).amountPaid);
                          const parsed = parseClaimDetails(
                            it,
                            allGos,
                            unlinkedGoPrices
                          );
                          const displayImg = resolveClaimDisplayImage(
                            it,
                            parsed.goDisplayTitle,
                            parsed.resolvedGo
                          );
                          const rowImgKey = `cancelled-row-img-${safeStr(
                            (it as any).id
                          )}`;
                          const isRowImgBroken = Boolean(brokenImages[rowImgKey]);
                          const cid = safeStr((it as any).id);
                          const busy = savingPaymentAction === cid;

                          return (
                            <div
                              key={cid}
                              className="p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs"
                            >
                              <div className="flex items-center gap-3 min-w-0">
                                {displayImg && !isRowImgBroken ? (
                                  <img
                                    src={displayImg}
                                    alt={parsed.memberName || parsed.claimOption}
                                    onError={() =>
                                      setBrokenImages((prev) => ({
                                        ...prev,
                                        [`personal-${cid}`]: true,
                                        [rowImgKey]: true,
                                      }))
                                    }
                                    className="w-12 h-12 rounded-lg object-cover border border-[#eaeaea] bg-[#fafafa] flex-shrink-0 opacity-80"
                                  />
                                ) : (
                                  <div className="w-12 h-12 rounded-lg border border-[#eaeaea] bg-[#fafafa] flex items-center justify-center text-[10px] font-extrabold text-[#777777] flex-shrink-0">
                                    GO
                                  </div>
                                )}

                                <div className="min-w-0">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <p className="font-extrabold text-[#141414] truncate">
                                      {parsed.claimOption}
                                    </p>
                                    {parsed.memberName &&
                                      parsed.memberName !== parsed.claimOption && (
                                        <span className="bg-amber-100 text-amber-950 text-[10px] font-black px-2.5 py-0.5 rounded-full">
                                          {parsed.memberName}
                                        </span>
                                      )}
                                  </div>

                                  <div className="flex flex-wrap items-center gap-1.5 mt-1">
                                    <span className="bg-amber-100 text-amber-900 text-[9px] font-bold px-2 py-0.5 rounded-full">
                                      GO CANCELADO
                                    </span>
                                    <span className="text-[10px] text-[#777777]">
                                      Abonado previo: ${paid.toFixed(2)} de $
                                      {total.toFixed(2)}
                                    </span>
                                  </div>
                                </div>
                              </div>

                              <div className="flex flex-wrap items-center gap-2 flex-shrink-0">
                                <span
                                  className={`text-[10px] font-bold px-2.5 py-1 rounded-full ${
                                    paid > 0
                                      ? "bg-[#f3e8ff] text-[#6b21a8]"
                                      : "bg-[#f5f5f5] text-[#666666]"
                                  }`}
                                >
                                  {paid > 0
                                    ? `$${paid.toFixed(2)} por mover`
                                    : "Sin saldo retenido"}
                                </span>

                                {paid > 0 && (
                                  <>
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() => handleMoverABilletera(it, true)}
                                      className="border border-[#d8b4fe] bg-[#6b21a8] hover:bg-[#581c87] text-white px-3 py-1.5 rounded-lg text-[10px] font-extrabold inline-flex items-center gap-1 disabled:opacity-50"
                                    >
                                      <Wallet className="w-3 h-3" />
                                      <span>A billetera</span>
                                    </button>
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() => abrirModalPasarPagado(it)}
                                      className="border border-[#dcdcdc] bg-[#fafafa] hover:bg-[#f9d8e6]/40 px-2.5 py-1 rounded-lg text-[10px] font-extrabold text-[#7a2648] inline-flex items-center gap-1 disabled:opacity-50"
                                    >
                                      <ArrowRightLeft className="w-3 h-3" />
                                      <span>Pasar pagado</span>
                                    </button>
                                  </>
                                )}

                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => handleDeleteClaim(it)}
                                  className="border border-[#dcdcdc] bg-white hover:bg-rose-50 p-1.5 rounded-lg text-rose-600 inline-flex items-center disabled:opacity-50"
                                  title="Eliminar registro cancelado"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}

          {profileTab === "resumen" && (
            <div className="border border-[#eaeaea] bg-white p-6 space-y-4 text-xs">
              <h3 className="text-sm font-extrabold">
                Ficha de contacto y recargos
              </h3>
              <ul className="space-y-2 text-[#333333]">
                <li>
                  <strong>WhatsApp:</strong>{" "}
                  {safeStr(activeUser.whatsapp) || "No registrado"}
                </li>
                <li>
                  <strong>Correo:</strong>{" "}
                  {safeStr(activeUser.email) || "No registrado"}
                </li>
                <li>
                  <strong>Billetera virtual (saldo a favor):</strong> $
                  {safeNum(activeUser.walletBalance).toFixed(2)} USD
                </li>
                <li>
                  <strong>Recargos por atraso:</strong> $
                  {safeNum(activeUser.lateFees).toFixed(2)}
                </li>
              </ul>
              <div className="border-t border-[#eaeaea] pt-4 flex items-center gap-2">
                <input
                  type="number"
                  step="0.5"
                  placeholder="Recargo $"
                  value={feeInput}
                  onChange={(e) => setFeeInput(e.target.value)}
                  className="border border-[#dcdcdc] px-2.5 py-1.5 w-28"
                />
                <button
                  type="button"
                  onClick={async () => {
                    if (!feeInput) return;
                    await onAddLateFee(safeStr(activeUser.uid), Number(feeInput));
                    setFeeInput("");
                  }}
                  className="bg-[#141414] text-white px-3.5 py-1.5 font-bold flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Sumar recargo por atraso</span>
                </button>
              </div>
            </div>
          )}

          {profileTab === "tienda" && (
            <div className="border border-[#eaeaea] bg-white divide-y divide-[#f0f0f0] text-xs">
              {(activeUser.shopClaims || []).length === 0 ? (
                <p className="p-10 text-center text-[#888888]">
                  Sin compras en Tienda.
                </p>
              ) : (
                (activeUser.shopClaims || []).map((it: ClaimRecord) => {
                  const total = safeNum((it as any).totalPrice);
                  const paid = safeNum((it as any).amountPaid);
                  const pending = Math.max(0, total - paid);
                  const cid = safeStr((it as any).id);
                  const busy = savingPaymentAction === cid;
                  return (
                    <div
                      key={cid}
                      className="p-4 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        {(it as any).itemImage ? (
                          <img
                            src={(it as any).itemImage}
                            alt={safeStr((it as any).itemTitle)}
                            className="w-10 h-12 object-contain border border-[#eaeaea] bg-[#fafafa]"
                          />
                        ) : (
                          <div className="w-10 h-12 border border-[#eaeaea] bg-[#fafafa] flex items-center justify-center">
                            🛍️
                          </div>
                        )}
                        <div className="min-w-0">
                          <p className="font-bold truncate">
                            {safeStr((it as any).itemTitle)}
                          </p>
                          <p className="text-[11px] text-[#777777]">
                            Abonado: ${paid.toFixed(2)} de ${total.toFixed(2)}
                          </p>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 flex-shrink-0">
                        <span className="font-extrabold">
                          ${total.toFixed(2)} USD
                        </span>
                        <span
                          className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full ${
                            pending <= 0
                              ? "badge-mint"
                              : paid > 0
                              ? "badge-sky"
                              : "bg-[#f9d8e6] text-[#7a2648]"
                          }`}
                        >
                          {pending <= 0
                            ? "Pagado"
                            : paid > 0
                            ? "Parcial"
                            : "Sin pagar"}
                        </span>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => openEditClaimModal(it)}
                          className="border border-[#dcdcdc] bg-[#fafafa] hover:bg-[#f0f7ff] px-2.5 py-1 rounded-lg text-[10px] font-extrabold text-[#1e4e79] inline-flex items-center gap-1 disabled:opacity-50"
                        >
                          <Edit3 className="w-3 h-3" />
                          <span>Editar</span>
                        </button>
                        {paid > 0 && (
                          <>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleMoverABilletera(it, false)}
                              className="border border-[#d8b4fe] bg-[#faf5ff] hover:bg-[#f3e8ff] px-2.5 py-1 rounded-lg text-[10px] font-extrabold text-[#6b21a8] inline-flex items-center gap-1 disabled:opacity-50"
                            >
                              <Wallet className="w-3 h-3" />
                              <span>A billetera</span>
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => abrirModalPasarPagado(it)}
                              className="border border-[#dcdcdc] bg-[#fafafa] hover:bg-[#f9d8e6]/40 px-2.5 py-1 rounded-lg text-[10px] font-extrabold text-[#7a2648] inline-flex items-center gap-1 disabled:opacity-50"
                            >
                              <ArrowRightLeft className="w-3 h-3" />
                              <span>Pasar pagado</span>
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleQuitarPagado(it, false)}
                              className="border border-[#dcdcdc] bg-white hover:bg-rose-50 px-2.5 py-1 rounded-lg text-[10px] font-extrabold text-rose-700 inline-flex items-center gap-1 disabled:opacity-50"
                            >
                              <RotateCcw className="w-3 h-3" />
                              <span>Quitar pagado</span>
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleDeleteClaim(it)}
                          className="border border-[#dcdcdc] bg-white hover:bg-rose-50 p-1.5 rounded-lg text-rose-600 inline-flex items-center disabled:opacity-50"
                          title="Eliminar ítem"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}

          {profileTab === "finanzas" && (
            <div className="border border-[#eaeaea] bg-white p-6 space-y-3 text-xs">
              <h3 className="text-sm font-extrabold">
                Desglose financiero consolidado
              </h3>
              <div className="divide-y divide-[#f0f0f0] border border-[#eaeaea] px-4">
                <div className="py-3 flex justify-between">
                  <span>Pendiente en Group Orders activos</span>
                  <span className="font-bold">
                    ${safeNum(activeUser.pendingGo).toFixed(2)}
                  </span>
                </div>
                <div className="py-3 flex justify-between">
                  <span>Pendiente en Tienda (Shop)</span>
                  <span className="font-bold">
                    ${safeNum(activeUser.pendingShop).toFixed(2)}
                  </span>
                </div>
                <div className="py-3 flex justify-between">
                  <span>Recargos acumulados</span>
                  <span className="font-bold">
                    ${safeNum(activeUser.lateFees).toFixed(2)}
                  </span>
                </div>
                <div className="py-3 flex justify-between font-black text-sm text-[#7a2648]">
                  <span>Deuda Total</span>
                  <span>${safeNum(activeUser.totalDebt).toFixed(2)} USD</span>
                </div>
                <div className="py-3 flex justify-between text-[#6b21a8]">
                  <span>Saldo disponible en Billetera Virtual (a elección)</span>
                  <span className="font-bold">
                    ${safeNum(activeUser.walletBalance).toFixed(2)} USD
                  </span>
                </div>
              </div>
            </div>
          )}

          {profileTab === "pagos" && (
            <div className="border border-[#eaeaea] bg-white divide-y divide-[#f0f0f0] text-xs">
              {userPayments.length === 0 ? (
                <p className="p-10 text-center text-[#888888]">
                  Sin comprobantes enviados.
                </p>
              ) : (
                userPayments.map((p: any) => (
                  <div
                    key={safeStr(p.id)}
                    className="p-4 flex items-center justify-between"
                  >
                    <div>
                      <p className="font-bold">
                        Comprobante #{safeStr(p.receiptNumber)}
                      </p>
                      <p className="text-[11px] text-[#777777]">
                        {safeFormatDate(p.createdAt, "")} · {safeStr(p.status)}
                      </p>
                    </div>
                    <span className="font-extrabold text-[#1c5946]">
                      ${safeNum(p.amount).toFixed(2)} USD
                    </span>
                  </div>
                ))
              )}
            </div>
          )}

          {profileTab === "envios" && (
            <div className="border border-[#eaeaea] bg-white divide-y divide-[#f0f0f0] text-xs">
              {userShipments.length === 0 ? (
                <p className="p-10 text-center text-[#888888]">
                  Sin solicitudes de envío.
                </p>
              ) : (
                userShipments.map((s: any) => (
                  <div
                    key={safeStr(s.id)}
                    className="p-4 flex items-center justify-between"
                  >
                    <div>
                      <p className="font-bold">
                        #ENV-{safeStr(s.id).slice(-3).padStart(3, "0")} ·{" "}
                        {safeStr(s.zone) || "Ecuador"}
                      </p>
                      <p className="text-[11px] text-[#777777]">
                        {safeStr(s.address)}
                      </p>
                    </div>
                    <span className="badge-sky text-[10px] font-bold px-2.5 py-0.5 rounded-full">
                      {safeStr(s.status)}
                    </span>
                  </div>
                ))
              )}
            </div>
          )}
        </div>

        <div className="lg:col-span-4 space-y-4 text-xs">
          <div className="border border-[#d8b4fe] bg-[#faf5ff] p-5 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="font-extrabold text-[#6b21a8] flex items-center gap-1.5">
                <Wallet className="w-4 h-4" />
                <span>Billetera virtual</span>
              </span>
              <span className="text-base font-black text-[#6b21a8]">
                ${safeNum(activeUser.walletBalance).toFixed(2)} USD
              </span>
            </div>
            <p className="text-[11px] text-[#581c87] leading-relaxed">
              Saldo a favor disponible para aplicar al ítem o envío que ella elija.
            </p>
            {safeNum(activeUser.walletBalance) > 0 &&
              pendingClaimsForWallet.length > 0 && (
                <>
                  {!applyingWallet ? (
                    <button
                      type="button"
                      onClick={() => {
                        setApplyingWallet(true);
                        setWalletTargetId(
                          safeStr(pendingClaimsForWallet[0]?.id)
                        );
                      }}
                      className="w-full bg-[#6b21a8] hover:bg-[#581c87] text-white font-extrabold py-2 px-3 rounded-lg text-[11px]"
                    >
                      Aplicar saldo a un ítem pendiente
                    </button>
                  ) : (
                    <div className="space-y-2 pt-1">
                      <select
                        value={walletTargetId}
                        onChange={(e) => setWalletTargetId(e.target.value)}
                        className="w-full border border-[#d8b4fe] bg-white px-2.5 py-1.5 text-[11px] font-bold"
                      >
                        {pendingClaimsForWallet.map((cand: any) => {
                          const candParsed = parseClaimDetails(
                            cand,
                            allGos,
                            unlinkedGoPrices
                          );
                          const pend = Math.max(
                            0,
                            safeNum(cand.totalPrice) - safeNum(cand.amountPaid)
                          );
                          return (
                            <option
                              key={safeStr(cand.id)}
                              value={safeStr(cand.id)}
                            >
                              {candParsed.claimOption} (Debe: ${pend.toFixed(2)})
                            </option>
                          );
                        })}
                      </select>
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          disabled={Boolean(savingPaymentAction)}
                          onClick={handleUsarBilleteraEnItem}
                          className="flex-1 bg-[#141414] text-white font-bold py-1.5 text-[11px]"
                        >
                          Aplicar ahora
                        </button>
                        <button
                          type="button"
                          onClick={() => setApplyingWallet(false)}
                          className="border border-[#dcdcdc] bg-white px-2.5 py-1.5 text-[11px]"
                        >
                          Cancelar
                        </button>
                      </div>
                    </div>
                  )}
                </>
              )}
          </div>

          <div className="border border-[#eaeaea] bg-white p-5 space-y-2.5">
            <div className="flex justify-between">
              <span className="text-[#666666]">GOs (pendiente)</span>
              <span className="font-extrabold">
                ${safeNum(activeUser.pendingGo).toFixed(2)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#666666]">Shop (pendiente)</span>
              <span className="font-extrabold">
                ${safeNum(activeUser.pendingShop).toFixed(2)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#666666]">Total pagado</span>
              <span className="font-extrabold text-[#1c5946]">
                ${safeNum(activeUser.totalPaid).toFixed(2)}
              </span>
            </div>
            <div className="flex justify-between border-t border-[#f0f0f0] pt-2">
              <span className="font-bold">Total de cargos</span>
              <span className="font-black">
                ${safeNum(activeUser.totalCharges).toFixed(2)}
              </span>
            </div>
          </div>

          <div className="border border-[#eaeaea] bg-white p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold">Últimos pagos</h3>
              <button
                type="button"
                onClick={() => setProfileTab("pagos")}
                className="text-[11px] font-bold text-[#7a2648] hover:underline"
              >
                Ver historial →
              </button>
            </div>

            {userPayments.length === 0 ? (
              <p className="text-[11px] text-[#888888]">
                Aún no registra comprobantes.
              </p>
            ) : (
              <div className="space-y-2.5">
                {userPayments.slice(0, 3).map((p: any) => {
                  const approved = isApprovedPayment(p);
                  return (
                    <div
                      key={safeStr(p.id)}
                      className="flex items-center justify-between"
                    >
                      <div className="flex items-center gap-2">
                        {approved ? (
                          <CheckCircle2 className="w-4 h-4 text-[#68b89e]" />
                        ) : (
                          <Clock className="w-4 h-4 text-[#e89bb9]" />
                        )}
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                            approved ? "badge-mint" : "badge-pink"
                          }`}
                        >
                          {approved ? "Confirmado" : "Por verificar"}
                        </span>
                      </div>
                      <div className="text-right">
                        <p className="font-extrabold">
                          ${safeNum(p.amount ?? p.monto ?? p.total).toFixed(2)}{" "}
                          USD
                        </p>
                        <p className="text-[10px] text-[#888888]">
                          {safeFormatDate(p.createdAt || p.created_at, "")}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="border border-[#eaeaea] bg-white p-5 space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold">Notas de la joiner</h3>
              <button
                type="button"
                onClick={() => setEditingNote(!editingNote)}
                className="text-[#777777] hover:text-[#141414]"
              >
                <Edit3 className="w-3.5 h-3.5" />
              </button>
            </div>

            {editingNote ? (
              <div className="space-y-2">
                <textarea
                  rows={3}
                  value={noteText}
                  onChange={(e) => setNoteText(e.target.value)}
                  placeholder="Ej: Prefiere envíos consolidados. @instagram..."
                  className="w-full border border-[#dcdcdc] p-2 text-xs"
                />
                <button
                  type="button"
                  onClick={handleSaveNote}
                  className="bg-[#141414] text-white font-bold px-3 py-1.5 text-[11px]"
                >
                  Guardar nota
                </button>
              </div>
            ) : (
              <p className="text-[#555555] leading-relaxed">
                {noteText ||
                  safeStr(activeUser.adminNotes) ||
                  "Sin notas internas todavía. Toca el lápiz para agregar preferencias de envío o @IG."}
              </p>
            )}
          </div>

          <div className="border border-[#eaeaea] bg-white p-5 space-y-3">
            <h3 className="text-sm font-extrabold">Acciones rápidas</h3>
            <div className="grid grid-cols-2 gap-2">
              {activeUser.whatsapp && (
                <a
                  href={buildWhatsAppUrl(
                    safeStr(activeUser.whatsapp),
                    `Hola ${activeName} (${safeStr(
                      activeUser.joinerCode
                    )}) ♡ Te escribo de hyuneatelier:`
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="border border-[#eaeaea] hover:border-[#68b89e] bg-[#d7f3ea]/30 p-2.5 font-bold flex items-center gap-1.5 text-[#1c5946]"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>Enviar mensaje</span>
                </a>
              )}

              <button
                type="button"
                onClick={() => setProfileTab("tienda")}
                className="border border-[#eaeaea] hover:border-[#141414] p-2.5 font-bold flex items-center gap-1.5"
              >
                <ShoppingBag className="w-3.5 h-3.5 text-[#6ba5d6]" />
                <span>Ver pedidos</span>
              </button>

              <button
                type="button"
                onClick={() => setProfileTab("pagos")}
                className="border border-[#eaeaea] hover:border-[#141414] p-2.5 font-bold flex items-center gap-1.5"
              >
                <Receipt className="w-3.5 h-3.5 text-[#e89bb9]" />
                <span>Comprobantes</span>
              </button>

              <button
                type="button"
                onClick={() => setEditingNote(true)}
                className="border border-[#eaeaea] hover:border-[#141414] p-2.5 font-bold flex items-center gap-1.5"
              >
                <Edit3 className="w-3.5 h-3.5 text-[#888888]" />
                <span>Registrar nota</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
