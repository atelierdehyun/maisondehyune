"use client";

import React, { useEffect, useMemo, useState } from "react";
import { firebaseAuth } from "@/lib/firebaseClient";
import type { ShopItem, ClaimRecord, JoinerProfile } from "@/lib/types";
import PhotoUploader from "@/components/PhotoUploader";
import {
  Plus,
  Trash2,
  Camera,
  CheckCircle2,
  Sparkles,
  Users,
  X,
  Phone,
  Pencil,
  AlertTriangle,
  ShoppingBag,
  Package,
  Search,
  ChevronLeft,
  ChevronRight,
  Copy,
  Eye,
  Image as ImageIcon,
} from "lucide-react";

interface Props {
  shopItems: ShopItem[];
  claims: ClaimRecord[];
  users?: JoinerProfile[];
  onRefresh: () => Promise<void>;
  onOpenJoiner: (uid: string) => void;
}

type ExpandedOrderRow = {
  rowKey: string;
  claim: ClaimRecord;
  subLabel: string;
  price: number;
  image: string;
  phone: string;
  instagram: string;
  displayName: string;
  resolvedUserId: string;
  groupName: string;
  isDuplicateCandidate: boolean;
};

type ShopViewTab = "productos" | "pedidos";

interface EditableVariantRow {
  id?: string;
  label: string;
  price: string;
  stock: string;
  image: string;
  isNew?: boolean;
}

function inferGroupFromText(text: string): string {
  const upper = String(text || "").toUpperCase();
  const knownGroups = [
    "STRAY KIDS",
    "ENHYPEN",
    "EVAN",
    "BOYNEXTDOOR",
    "TXT",
    "ATEEZ",
    "SEVENTEEN",
    "RIIZE",
    "ZEROBASEONE",
    "NCT",
    "AESPA",
    "NEWJEANS",
    "LESSERAFIM",
    "IVE",
    "TWICE",
    "BTS",
  ];
  return knownGroups.find((g) => upper.includes(g)) || "SIN GRUPO";
}

function normalizeItemTitle(rawTitle: string): string {
  return String(rawTitle || "")
    .toLowerCase()
    .replace(/^\d+\s*x\s+/i, "")
    .replace(/\s*\(\$[\d.]+\)\s*$/i, "")
    .replace(/\s+/g, " ")
    .trim();
}

function extractSetBaseTitle(rawTitle: string): string {
  const clean = String(rawTitle || "").trim();
  if (!clean) return "";
  const dashIdx = clean.indexOf(" — ");
  if (dashIdx > 0) return clean.slice(0, dashIdx).trim();
  const doubleDashIdx = clean.indexOf(" - ");
  if (doubleDashIdx > 0) return clean.slice(0, doubleDashIdx).trim();
  return clean;
}

function extractOptionLabelFromTitle(rawTitle: string, fallbackMember?: string): string {
  const clean = String(rawTitle || "").trim();
  if (clean.includes(" — ")) {
    return clean.split(" — ").slice(1).join(" — ").trim();
  }
  if (clean.includes(" - ")) {
    return clean.split(" - ").slice(1).join(" - ").trim();
  }
  return String(fallbackMember || clean || "Opción").trim();
}

function getPaymentBadge(total: number, paid: number): {
  label: "Pagado" | "Parcial" | "Sin pagar";
  className: string;
} {
  if (total > 0 && paid >= total - 0.001) {
    return {
      label: "Pagado",
      className: "bg-[#d7f3ea] text-[#1c5946] border-[#9fd9c5]",
    };
  }
  if (paid > 0.001) {
    return {
      label: "Parcial",
      className: "bg-[#fff3d6] text-[#8a5a00] border-[#f0d594]",
    };
  }
  return {
    label: "Sin pagar",
    className: "bg-[#f9d8e6] text-[#7a2648] border-[#e89bb9]",
  };
}

function classifyProductCategory(item: ShopItem): string {
  const raw = String((item as any).category || item.title || "").toLowerCase();
  if (raw.includes("fanmade") || (item as any).isFanmade) return "Fanmade";
  if (raw.includes("álbum") || raw.includes("album")) return "Álbumes";
  if (raw.includes("photocard") || raw.includes("pc") || raw.includes("pob"))
    return "Photocards";
  return "Merch";
}

export default function AdminShopManager({
  shopItems,
  claims,
  users = [],
  onRefresh,
  onOpenJoiner,
}: Props) {
  const [activeTab, setActiveTab] = useState<ShopViewTab>("productos");
  const [categoryFilter, setCategoryFilter] = useState<string>("Todos");
  const [productSearch, setProductSearch] = useState<string>("");
  const [selectedProductId, setSelectedProductId] = useState<string>("");
  const [selectedProductIds, setSelectedProductIds] = useState<string[]>([]);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const pageSize = 8;

  const [avatars, setAvatars] = useState<{
    groups: Record<string, string>;
    members: Record<string, string>;
  }>({ groups: {}, members: {} });

  const [editingAvatar, setEditingAvatar] = useState<{
    type: "group" | "member";
    name: string;
    url: string;
  } | null>(null);

  const [lineType, setLineType] = useState<"original" | "fanmade">("original");
  const [group, setGroup] = useState("Stray Kids");
  const [member, setMember] = useState("");
  const [category, setCategory] = useState<
    "Photocard" | "Set" | "Merch" | "Álbum"
  >("Set");
  const [title, setTitle] = useState("");
  const [price, setPrice] = useState("");
  const [stock, setStock] = useState("1");
  const [imgUrl, setImgUrl] = useState("");

  const [isMultiSet, setIsMultiSet] = useState(false);
  const [setOptions, setSetOptions] = useState([
    { label: "", price: "", stock: "1", image: "" },
  ]);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState("");
  const [orderGroupFilter, setOrderGroupFilter] = useState<string>("TODOS");
  const [onlyDuplicates, setOnlyDuplicates] = useState(false);
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});

  const [editingProduct, setEditingProduct] = useState<{
    id: string;
    group: string;
    category: string;
    member: string;
    title: string;
    image: string;
    gallery: string[];
    activePreviewImage: string;
    variants: EditableVariantRow[];
  } | null>(null);

  const [editingOrder, setEditingOrder] = useState<{
    claim: ClaimRecord;
    groupName: string;
    joinerName: string;
    joinerCode: string;
    itemTitle: string;
  } | null>(null);

  const [duplicateConfirm, setDuplicateConfirm] = useState<{
    claim: ClaimRecord;
    label: string;
    matchedShopItem?: ShopItem;
  } | null>(null);

  const [joinerProfilePreview, setJoinerProfilePreview] = useState<{
    userId: string;
    name: string;
    code: string;
    phone: string;
    instagram: string;
    filterTab: "ALL" | "SHOP" | "GO";
    goClaims: ClaimRecord[];
    shopClaims: ClaimRecord[];
    allClaims: ClaimRecord[];
    totalAmount: number;
    totalPaid: number;
    totalDebt: number;
  } | null>(null);

  useEffect(() => {
    loadAvatars();
  }, []);

  const loadAvatars = async () => {
    try {
      const res = await fetch("/api/avatars", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setAvatars({ groups: data.groups || {}, members: data.members || {} });
      }
    } catch {}
  };

  const getToken = async () => {
    const user = firebaseAuth.currentUser;
    if (!user) throw new Error("Inicia sesión como administradora.");
    return user.getIdToken();
  };

  const detectedGroups = Array.from(
    new Set(
      shopItems
        .map((i) => (i.group || "").trim().toUpperCase())
        .filter(Boolean)
    )
  );

  const detectedMembers = Array.from(
    new Set(
      shopItems
        .flatMap((i) =>
          Array.isArray(i.member)
            ? i.member.map(String)
            : String(i.member || "").split(",")
        )
        .map((m) => m.trim().toUpperCase())
        .filter(Boolean)
    )
  );

  const openProductEditor = (item: ShopItem) => {
    const baseTitle = extractSetBaseTitle(item.title || "");
    const normBase = normalizeItemTitle(baseTitle);
    const sameSetItems = shopItems.filter((it) => {
      if (String(it.id) === String(item.id)) return true;
      const itBase = extractSetBaseTitle(it.title || "");
      return (
        normBase &&
        normalizeItemTitle(itBase) === normBase &&
        String(it.group || "").trim().toLowerCase() ===
          String(item.group || "").trim().toLowerCase()
      );
    });

    const sourceList = sameSetItems.length > 0 ? sameSetItems : [item];
    const gallery = Array.from(
      new Set(
        [
          String(item.image || "").trim(),
          ...sourceList.map((s) => String(s.image || "").trim()),
        ].filter(Boolean)
      )
    );

    const variants: EditableVariantRow[] = sourceList.map((s) => ({
      id: String(s.id),
      label: extractOptionLabelFromTitle(s.title || "", String(s.member || "")),
      price: String(s.price ?? 0),
      stock: String(s.stock ?? 0),
      image: String(s.image || ""),
      isNew: false,
    }));

    setEditingProduct({
      id: String(item.id),
      group: String(item.group || ""),
      category: String((item as any).category || classifyProductCategory(item)),
      member: String(item.member || ""),
      title: baseTitle || String(item.title || ""),
      image: String(item.image || gallery[0] || ""),
      gallery,
      activePreviewImage: String(item.image || gallery[0] || ""),
      variants,
    });
  };

  const handleSaveAvatar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingAvatar || !editingAvatar.url.trim()) return;
    const token = await getToken();
    const res = await fetch("/api/avatars", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        type: editingAvatar.type,
        name: editingAvatar.name,
        imageUrl: editingAvatar.url.trim(),
      }),
    });
    if (res.ok) {
      setMsg(`Avatar de ${editingAvatar.name} actualizado.`);
      setEditingAvatar(null);
      await loadAvatars();
    }
  };

  const handleCreateProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMsg("");
    try {
      const token = await getToken();
      const itemsToCreate = isMultiSet
        ? setOptions
            .filter((o) => o.label.trim())
            .map((o) => ({
              group: group.trim(),
              member: member.trim() || o.label.trim(),
              category: lineType === "fanmade" ? "Fanmade" : category,
              isFanmade: lineType === "fanmade",
              title: `${title.trim()} — ${o.label.trim()}`,
              price: Number(o.price || price),
              stock: Number(o.stock || 1),
              image: o.image.trim() || imgUrl.trim(),
            }))
        : [
            {
              group: group.trim(),
              member: member.trim(),
              category: lineType === "fanmade" ? "Fanmade" : category,
              isFanmade: lineType === "fanmade",
              title: title.trim(),
              price: Number(price),
              stock: Number(stock),
              image: imgUrl.trim(),
            },
          ];

      await fetch("/api/shop/create", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ items: itemsToCreate }),
      });

      setTitle("");
      setPrice("");
      setImgUrl("");
      setSetOptions([{ label: "", price: "", stock: "1", image: "" }]);
      setMsg("Publicado en Tienda correctamente ♡");
      await onRefresh();
    } finally {
      setSaving(false);
    }
  };

  const shopClaims = claims.filter((c) => c.source === "shop");
  const totalSold = shopClaims.reduce(
    (acc, c) => acc + Number(c.totalPrice || 0),
    0
  );
  const collectedShop = shopClaims.reduce(
    (acc, c) => acc + Number(c.amountPaid || 0),
    0
  );
  const pendingCollect = shopClaims.reduce(
    (acc, c) =>
      acc + Math.max(0, Number(c.totalPrice || 0) - Number(c.amountPaid || 0)),
    0
  );

  const getReservedCountForItem = (item: ShopItem): number => {
    const normTitle = normalizeItemTitle(item.title || "");
    return shopClaims.filter((c: any) => {
      if (c.itemId && String(c.itemId) === String(item.id)) return true;
      const cNorm = normalizeItemTitle(c.itemTitle || "");
      return Boolean(
        normTitle && cNorm && (cNorm === normTitle || cNorm.includes(normTitle))
      );
    }).length;
  };

  const getClaimsForProduct = (item: ShopItem): ClaimRecord[] => {
    const normTitle = normalizeItemTitle(item.title || "");
    return shopClaims.filter((c: any) => {
      if (c.itemId && String(c.itemId) === String(item.id)) return true;
      const cNorm = normalizeItemTitle(c.itemTitle || "");
      return Boolean(
        normTitle && cNorm && (cNorm === normTitle || cNorm.includes(normTitle))
      );
    });
  };

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = {
      Todos: shopItems.length,
      Álbumes: 0,
      Photocards: 0,
      Merch: 0,
      Fanmade: 0,
    };
    shopItems.forEach((it) => {
      const cat = classifyProductCategory(it);
      counts[cat] = (counts[cat] || 0) + 1;
    });
    return counts;
  }, [shopItems]);

  const filteredProducts = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    return shopItems.filter((it) => {
      const cat = classifyProductCategory(it);
      if (categoryFilter !== "Todos" && cat !== categoryFilter) return false;
      if (!q) return true;
      const titleMatch = String(it.title || "").toLowerCase().includes(q);
      const groupMatch = String(it.group || "").toLowerCase().includes(q);
      const memberMatch = String(it.member || "").toLowerCase().includes(q);
      return titleMatch || groupMatch || memberMatch;
    });
  }, [shopItems, categoryFilter, productSearch]);

  const totalPages = Math.max(1, Math.ceil(filteredProducts.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedProducts = filteredProducts.slice(
    (safePage - 1) * pageSize,
    safePage * pageSize
  );

  const activeDetailProduct = useMemo(() => {
    if (filteredProducts.length === 0) return null;
    return (
      filteredProducts.find(
        (p) => String(p.id) === String(selectedProductId)
      ) || filteredProducts[0]
    );
  }, [filteredProducts, selectedProductId]);

  const activeProductClaims = useMemo(() => {
    if (!activeDetailProduct) return [];
    return getClaimsForProduct(activeDetailProduct);
  }, [activeDetailProduct, shopClaims]);

  const handleSaveProductEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProduct) return;
    setSaving(true);
    setMsg("");
    try {
      const token = await getToken();
      const cleanBaseTitle = editingProduct.title.trim();
      const cleanGroup = editingProduct.group.trim();
      const defaultCover =
        editingProduct.image.trim() || editingProduct.gallery[0] || "";

      const validVariants = editingProduct.variants.filter((v) =>
        v.label.trim()
      );

      if (validVariants.length === 0) {
        throw new Error("Agrega al menos una opción o variante con nombre.");
      }

      const existingToPatch = validVariants.filter((v) => !v.isNew && v.id);
      const newToCreate = validVariants.filter((v) => v.isNew || !v.id);

      for (const v of existingToPatch) {
        const fullTitle =
          validVariants.length > 1
            ? `${cleanBaseTitle} — ${v.label.trim()}`
            : cleanBaseTitle;
        const res = await fetch("/api/data/productos_tienda", {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            filters: [["id", String(v.id)]],
            values: {
              group: cleanGroup,
              category: editingProduct.category,
              member: editingProduct.member.trim() || v.label.trim(),
              title: fullTitle,
              price: Number(v.price || 0),
              stock: Math.max(0, Number(v.stock || 0)),
              image: v.image.trim() || defaultCover,
            },
          }),
        });
        if (!res.ok) {
          throw new Error(`No se pudo actualizar "${v.label}".`);
        }
      }

      if (newToCreate.length > 0) {
        const createRes = await fetch("/api/shop/create", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            items: newToCreate.map((v) => ({
              group: cleanGroup,
              member: editingProduct.member.trim() || v.label.trim(),
              category: editingProduct.category,
              isFanmade: editingProduct.category === "Fanmade",
              title: `${cleanBaseTitle} — ${v.label.trim()}`,
              price: Number(v.price || 0),
              stock: Math.max(0, Number(v.stock || 1)),
              image: v.image.trim() || defaultCover,
            })),
          }),
        });
        if (!createRes.ok) {
          throw new Error("No se pudieron agregar las variantes nuevas.");
        }
      }

      setMsg(
        `Cambios guardados en "${cleanBaseTitle}" (${validVariants.length} opción(es)).`
      );
      setEditingProduct(null);
      await onRefresh();
    } catch (err: any) {
      setMsg(err?.message || "Error al editar el artículo.");
    } finally {
      setSaving(false);
    }
  };

  const handleDuplicateProduct = async (item: ShopItem) => {
    setSaving(true);
    setMsg("");
    try {
      const token = await getToken();
      await fetch("/api/shop/create", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          items: [
            {
              group: item.group || "Stray Kids",
              member: item.member || "",
              category:
                (item as any).category || classifyProductCategory(item),
              isFanmade: Boolean((item as any).isFanmade),
              title: `${item.title} (Copia)`,
              price: Number(item.price || 0),
              stock: Math.max(1, Number(item.stock ?? 1)),
              image: item.image || "",
            },
          ],
        }),
      });
      setMsg(`Copia creada para "${item.title}".`);
      await onRefresh();
    } catch (err: any) {
      setMsg(err?.message || "No se pudo duplicar el artículo.");
    } finally {
      setSaving(false);
    }
  };

  const toggleProductCheckbox = (id: string) => {
    setSelectedProductIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const toggleSelectAllPage = () => {
    const pageIds = paginatedProducts.map((p) => String(p.id));
    const allSelected =
      pageIds.length > 0 &&
      pageIds.every((id) => selectedProductIds.includes(id));
    if (allSelected) {
      setSelectedProductIds((prev) =>
        prev.filter((id) => !pageIds.includes(id))
      );
    } else {
      setSelectedProductIds((prev) =>
        Array.from(new Set([...prev, ...pageIds]))
      );
    }
  };

  const handleBulkZeroStock = async () => {
    if (selectedProductIds.length === 0) return;
    setSaving(true);
    setMsg("");
    try {
      const token = await getToken();
      for (const id of selectedProductIds) {
        await fetch("/api/data/productos_tienda", {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            filters: [["id", id]],
            values: { stock: 0 },
          }),
        });
      }
      setMsg(
        `${selectedProductIds.length} artículo(s) marcados como Sin stock.`
      );
      setSelectedProductIds([]);
      await onRefresh();
    } catch (err: any) {
      setMsg(err?.message || "Error al actualizar stock masivo.");
    } finally {
      setSaving(false);
    }
  };

  const duplicateKeysSet = useMemo(() => {
    const dupIds = new Set<string>();
    const sortedClaims = [...shopClaims].sort((a, b) =>
      String(a.createdAt || "").localeCompare(String(b.createdAt || ""))
    );

    const byNormalizedItem: Record<string, ClaimRecord[]> = {};
    const byUserAndItem: Record<string, ClaimRecord[]> = {};

    sortedClaims.forEach((c) => {
      const normTitle = normalizeItemTitle(c.itemTitle || "");
      const userKey = `${String(c.userId || c.joinerCode || c.joinerName || "")
        .trim()
        .toLowerCase()}__${normTitle}`;

      if (normTitle) {
        if (!byNormalizedItem[normTitle]) byNormalizedItem[normTitle] = [];
        byNormalizedItem[normTitle].push(c);
      }
      if (normTitle && userKey && !userKey.startsWith("__")) {
        if (!byUserAndItem[userKey]) byUserAndItem[userKey] = [];
        byUserAndItem[userKey].push(c);
      }
    });

    Object.entries(byNormalizedItem).forEach(([normTitle, list]) => {
      const matchedItem = shopItems.find(
        (it) => normalizeItemTitle(it.title || "") === normTitle
      );
      const allowedStock = Math.max(1, Number(matchedItem?.stock ?? 1));
      if (list.length > allowedStock) {
        list.slice(allowedStock).forEach((extraClaim) => {
          dupIds.add(String(extraClaim.id));
        });
      }
    });

    Object.values(byUserAndItem).forEach((list) => {
      if (list.length > 1) {
        list.slice(1).forEach((extraClaim) => {
          dupIds.add(String(extraClaim.id));
        });
      }
    });

    return dupIds;
  }, [shopClaims, shopItems]);

  const getClaimPhone = (c: any, matchedUser?: JoinerProfile): string =>
    String(
      matchedUser?.phone ||
        (matchedUser as any)?.telefono ||
        c?.joinerPhone ||
        c?.phone ||
        c?.whatsapp ||
        c?.telefono ||
        c?.userPhone ||
        ""
    ).trim();

  const getClaimInstagram = (c: any, matchedUser?: JoinerProfile): string =>
    String(
      (matchedUser as any)?.instagram ||
        (matchedUser as any)?.usuario_red ||
        c?.instagram ||
        ""
    ).trim();

  const resolveJoinerInfo = (c: ClaimRecord) => {
    const anyClaim = c as any;
    const claimUid = String(c.userId || anyClaim.uid || "").trim();
    const claimEmail = String(anyClaim.userEmail || anyClaim.email || "")
      .trim()
      .toLowerCase();
    const claimCode = String(c.joinerCode || "").trim().toLowerCase();

    const matchedUser = users.find(
      (u) =>
        (claimUid && String(u.uid || "").trim() === claimUid) ||
        (claimEmail &&
          String(u.email || "").trim().toLowerCase() === claimEmail) ||
        (claimCode &&
          String(u.joinerCode || "").trim().toLowerCase() === claimCode)
    );

    const rawName = String(
      matchedUser?.name ||
        (matchedUser as any)?.nombre_completo ||
        c.joinerName ||
        anyClaim.userName ||
        ""
    ).trim();

    const isGenericName =
      !rawName ||
      rawName.toLowerCase() === "joiner" ||
      (claimCode && rawName.toLowerCase() === claimCode);
    const fallbackEmailName = claimEmail ? claimEmail.split("@")[0] : "";
    const displayName = !isGenericName
      ? rawName
      : fallbackEmailName || c.joinerCode || "Joiner";

    return {
      displayName,
      resolvedUserId: matchedUser?.uid || claimUid,
      phone: getClaimPhone(anyClaim, matchedUser),
      instagram: getClaimInstagram(anyClaim, matchedUser),
    };
  };

  const resolveClaimGroup = (c: ClaimRecord): string => {
    const anyClaim = c as any;
    const directGroup = String(
      anyClaim.group || anyClaim.artist || anyClaim.grupo || ""
    ).trim();
    if (directGroup) return directGroup.toUpperCase();

    const titleLower = String(c.itemTitle || "").toLowerCase();
    const baseTitle = titleLower.split("—")[0].split("[")[0].trim();

    const matchedShopItem = shopItems.find((it) => {
      const itTitle = String(it.title || "").trim().toLowerCase();
      return (
        (anyClaim.itemId && String(it.id) === String(anyClaim.itemId)) ||
        (itTitle &&
          (itTitle === titleLower ||
            itTitle === baseTitle ||
            titleLower.includes(itTitle)))
      );
    });

    const shopGroup = String(
      matchedShopItem?.group || (matchedShopItem as any)?.artist || ""
    ).trim();
    if (shopGroup) return shopGroup.toUpperCase();

    return inferGroupFromText(`${c.itemTitle || ""} ${anyClaim.details || ""}`);
  };

  const findMatchingShopItem = (c: ClaimRecord): ShopItem | undefined => {
    const anyClaim = c as any;
    const normTitle = normalizeItemTitle(c.itemTitle || "");
    return shopItems.find(
      (it) =>
        (anyClaim.itemId && String(it.id) === String(anyClaim.itemId)) ||
        (normTitle && normalizeItemTitle(it.title || "") === normTitle)
    );
  };

  const expandClaimIntoRows = (c: ClaimRecord): ExpandedOrderRow[] => {
    const anyClaim = c as any;
    const { displayName, resolvedUserId, phone, instagram } =
      resolveJoinerInfo(c);
    const groupName = resolveClaimGroup(c);
    const isDuplicateCandidate = duplicateKeysSet.has(String(c.id));

    const rawParts = Array.isArray(anyClaim.items)
      ? anyClaim.items
      : Array.isArray(anyClaim.options)
      ? anyClaim.options
      : Array.isArray(anyClaim.selectedOptions)
      ? anyClaim.selectedOptions
      : [];

    if (rawParts.length > 1) {
      return rawParts.map((part: any, idx: number) => {
        const label =
          typeof part === "string"
            ? part
            : part?.label || part?.name || part?.nombre || `Ítem ${idx + 1}`;
        const partPrice =
          typeof part === "object" && part !== null && part.price !== undefined
            ? Number(part.price)
            : Number(c.totalPrice || 0) / rawParts.length;
        const partImg =
          (typeof part === "object" &&
            part !== null &&
            (part.image || part.imagen)) ||
          c.itemImage;

        return {
          rowKey: `${c.id}-part-${idx}`,
          claim: c,
          subLabel: `${c.itemTitle} — ${label}`,
          price: Number.isFinite(partPrice) ? partPrice : 0,
          image: partImg,
          phone,
          instagram,
          displayName,
          resolvedUserId,
          groupName,
          isDuplicateCandidate,
        };
      });
    }

    const titleStr = String(c.itemTitle || "");
    const splitPieces = titleStr.includes(" + ")
      ? titleStr
          .split(" + ")
          .map((s) => s.trim())
          .filter(Boolean)
      : [];

    if (splitPieces.length > 1) {
      const unitPrice = Number(c.totalPrice || 0) / splitPieces.length;
      return splitPieces.map((piece, idx) => ({
        rowKey: `${c.id}-split-${idx}`,
        claim: c,
        subLabel: piece,
        price: Number.isFinite(unitPrice) ? unitPrice : 0,
        image: c.itemImage,
        phone,
        instagram,
        displayName,
        resolvedUserId,
        groupName,
        isDuplicateCandidate,
      }));
    }

    return [
      {
        rowKey: `${c.id}-single`,
        claim: c,
        subLabel: c.itemTitle,
        price: Number(c.totalPrice || 0),
        image: c.itemImage,
        phone,
        instagram,
        displayName,
        resolvedUserId,
        groupName,
        isDuplicateCandidate,
      },
    ];
  };

  const expandedOrderRows: ExpandedOrderRow[] =
    shopClaims.flatMap(expandClaimIntoRows);

  const availableOrderGroups = Array.from(
    new Set(expandedOrderRows.map((r) => r.groupName).filter(Boolean))
  ).sort();

  const filteredOrderRows = expandedOrderRows.filter((r) => {
    const matchesGroup =
      orderGroupFilter === "TODOS" || r.groupName === orderGroupFilter;
    const matchesDup = !onlyDuplicates || r.isDuplicateCandidate;
    return matchesGroup && matchesDup;
  });

  const groupedOrderRows = filteredOrderRows.reduce<
    Record<string, ExpandedOrderRow[]>
  >((acc, row) => {
    const key = row.groupName || "SIN GRUPO";
    if (!acc[key]) acc[key] = [];
    acc[key].push(row);
    return acc;
  }, {});

  const handleSaveOrderEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingOrder) return;
    setSaving(true);
    setMsg("");
    try {
      const token = await getToken();
      const targetCol =
        (editingOrder.claim as any).source === "shop"
          ? "pedidos"
          : "seguimiento_claims";
      const values: Record<string, any> = {
        group: editingOrder.groupName.trim().toUpperCase(),
        joinerName: editingOrder.joinerName.trim(),
        joinerCode: editingOrder.joinerCode.trim(),
        itemTitle: editingOrder.itemTitle.trim(),
      };

      const res = await fetch(`/api/data/${targetCol}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          filters: [["id", editingOrder.claim.id]],
          values,
        }),
      });
      if (!res.ok)
        throw new Error("No se pudo guardar el cambio del pedido.");
      setMsg(`Pedido actualizado (${values.group} · ${values.joinerName}).`);
      setEditingOrder(null);
      await onRefresh();
    } catch (err: any) {
      setMsg(err?.message || "Error al editar pedido.");
    } finally {
      setSaving(false);
    }
  };

  const executeRemoveDuplicate = async (restoreStock: boolean) => {
    if (!duplicateConfirm) return;
    const { claim, label, matchedShopItem } = duplicateConfirm;
    setSaving(true);
    setMsg("");
    try {
      const token = await getToken();
      const targetCol =
        (claim as any).source === "shop" ? "pedidos" : "seguimiento_claims";
      const delRes = await fetch(`/api/data/${targetCol}`, {
        method: "DELETE",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ filters: [["id", claim.id]] }),
      });
      if (!delRes.ok)
        throw new Error("No se pudo eliminar el pedido.");

      if (restoreStock && matchedShopItem) {
        const currentStock = Number(matchedShopItem.stock ?? 0);
        await fetch("/api/data/productos_tienda", {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            filters: [["id", matchedShopItem.id]],
            values: { stock: currentStock + 1 },
          }),
        });
      }

      setMsg(
        restoreStock && matchedShopItem
          ? `Pedido quitado (${label}) y +1 devuelto al stock.`
          : `Pedido quitado (${label}) sin modificar el stock.`
      );
      setDuplicateConfirm(null);
      await onRefresh();
    } catch (err: any) {
      setMsg(err?.message || "Error al quitar pedido.");
    } finally {
      setSaving(false);
    }
  };

  const handleOpenJoinerAdminView = (row: ExpandedOrderRow) => {
    const c = row.claim;
    const targetUid = row.resolvedUserId || c.userId;
    const allUserClaims = claims.filter((item) => {
      const itemInfo = resolveJoinerInfo(item);
      return (
        (targetUid &&
          (item.userId === targetUid || itemInfo.resolvedUserId === targetUid)) ||
        (c.userId && item.userId === c.userId) ||
        (c.joinerCode &&
          item.joinerCode &&
          item.joinerCode.toLowerCase() === c.joinerCode.toLowerCase()) ||
        itemInfo.displayName.toLowerCase() === row.displayName.toLowerCase()
      );
    });
    const userGoClaims = allUserClaims.filter((item) => item.source !== "shop");
    const userShopClaims = allUserClaims.filter(
      (item) => item.source === "shop"
    );
    const totalAmount = allUserClaims.reduce(
      (s, x) => s + Number(x.totalPrice || 0),
      0
    );
    const totalPaid = allUserClaims.reduce(
      (s, x) => s + Number(x.amountPaid || 0),
      0
    );
    const totalDebt = Math.max(0, totalAmount - totalPaid);

    setJoinerProfilePreview({
      userId: targetUid,
      name: row.displayName,
      code: c.joinerCode || "",
      phone: row.phone,
      instagram: row.instagram,
      filterTab: "ALL",
      goClaims: userGoClaims,
      shopClaims: userShopClaims,
      allClaims: allUserClaims,
      totalAmount,
      totalPaid,
      totalDebt,
    });
  };

  return (
    <div className="space-y-6 text-[#141414]">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="border border-[#eaeaea] bg-[#f9d8e6]/25 rounded-2xl p-4">
          <p className="text-[10px] font-extrabold uppercase text-[#7a2648]">
            Ingresos Totales (Shop)
          </p>
          <p className="text-2xl font-black mt-1">${totalSold.toFixed(2)}</p>
          <p className="text-[11px] text-[#666666] mt-0.5">
            {shopClaims.length} ventas
          </p>
        </div>

        <div className="border border-[#eaeaea] bg-[#d7f3ea]/30 rounded-2xl p-4">
          <p className="text-[10px] font-extrabold uppercase text-[#1c5946]">
            Recaudado Confirmado
          </p>
          <p className="text-2xl font-black text-[#1c5946] mt-1">
            ${collectedShop.toFixed(2)}
          </p>
          <p className="text-[11px] text-[#666666] mt-0.5">
            Pagos verificados
          </p>
        </div>

        <div className="border border-[#eaeaea] bg-[#fff8e6] rounded-2xl p-4">
          <p className="text-[10px] font-extrabold uppercase text-[#8a5a00]">
            Falta por Cobrar
          </p>
          <p className="text-2xl font-black text-[#8a5a00] mt-1">
            ${pendingCollect.toFixed(2)}
          </p>
          <p className="text-[11px] text-[#666666] mt-0.5">Saldo pendiente</p>
        </div>

        <div className="border border-[#eaeaea] bg-[#d8ecfa]/30 rounded-2xl p-4">
          <p className="text-[10px] font-extrabold uppercase text-[#1e4e79]">
            Artículos en Catálogo
          </p>
          <p className="text-2xl font-black text-[#1e4e79] mt-1">
            {shopItems.length}
          </p>
          <p className="text-[11px] text-[#666666] mt-0.5">
            En stock y publicados
          </p>
        </div>
      </div>

      {msg && (
        <div className="bg-[#d7f3ea] border border-[#68b89e] text-[#1c5946] rounded-2xl p-3 text-xs font-bold flex items-center justify-between gap-2">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4" />
            <span>{msg}</span>
          </span>
          <button
            type="button"
            onClick={() => setMsg("")}
            className="underline"
          >
            Cerrar
          </button>
        </div>
      )}

      <div className="bg-white border border-[#eaeaea] rounded-3xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-[#f0f0f0] pb-3.5">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveTab("productos")}
              className={`px-4 py-2 rounded-full text-xs font-extrabold transition ${
                activeTab === "productos"
                  ? "bg-[#f9d8e6] text-[#7a2648] border border-[#e89bb9]"
                  : "bg-[#fafafa] text-[#555555] border border-[#eaeaea] hover:border-[#141414]"
              }`}
            >
              Productos ({shopItems.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("pedidos")}
              className={`px-4 py-2 rounded-full text-xs font-extrabold transition ${
                activeTab === "pedidos"
                  ? "bg-[#f9d8e6] text-[#7a2648] border border-[#e89bb9]"
                  : "bg-[#fafafa] text-[#555555] border border-[#eaeaea] hover:border-[#141414]"
              }`}
            >
              Pedidos ({expandedOrderRows.length})
            </button>
          </div>

          <div className="relative w-full md:w-80">
            <Search className="w-4 h-4 text-[#888888] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={productSearch}
              onChange={(e) => {
                setProductSearch(e.target.value);
                setCurrentPage(1);
              }}
              placeholder="Buscar producto, grupo o idol..."
              className="w-full bg-[#fafafa] border border-[#eaeaea] rounded-full pl-9 pr-4 py-2 text-xs focus:outline-none focus:border-[#e89bb9]"
            />
          </div>
        </div>

        {activeTab === "productos" ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              {["Todos", "Álbumes", "Photocards", "Merch", "Fanmade"].map(
                (cat) => {
                  const active = categoryFilter === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => {
                        setCategoryFilter(cat);
                        setCurrentPage(1);
                      }}
                      className={`px-3.5 py-1.5 rounded-full text-xs font-extrabold border transition ${
                        active
                          ? "bg-[#f9d8e6] border-[#e89bb9] text-[#7a2648]"
                          : "bg-[#fafafa] border-[#eaeaea] text-[#555555] hover:border-[#141414]"
                      }`}
                    >
                      {cat} ({categoryCounts[cat] ?? 0})
                    </button>
                  );
                }
              )}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
              <div className="lg:col-span-8 bg-white border border-[#eaeaea] rounded-2xl overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-[#eaeaea] bg-[#fafafa] text-[11px] font-extrabold text-[#666666]">
                        <th className="p-3 w-10">
                          <input
                            type="checkbox"
                            checked={
                              paginatedProducts.length > 0 &&
                              paginatedProducts.every((p) =>
                                selectedProductIds.includes(String(p.id))
                              )
                            }
                            onChange={toggleSelectAllPage}
                            className="w-4 h-4 rounded accent-[#b84c78]"
                          />
                        </th>
                        <th className="p-3">Producto</th>
                        <th className="p-3">Grupo</th>
                        <th className="p-3">Precio</th>
                        <th className="p-3 text-center">Stock</th>
                        <th className="p-3 text-center">Reservados</th>
                        <th className="p-3">Estado</th>
                        <th className="p-3 text-right">Acciones</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#f2f2f2]">
                      {paginatedProducts.length === 0 ? (
                        <tr>
                          <td
                            colSpan={8}
                            className="p-8 text-center text-[#888888]"
                          >
                            No hay artículos que coincidan con el filtro.
                          </td>
                        </tr>
                      ) : (
                        paginatedProducts.map((item) => {
                          const itemId = String(item.id);
                          const reserved = getReservedCountForItem(item);
                          const stockNum = Number(item.stock ?? 0);
                          const inStock = stockNum > 0;
                          const isSelectedRow =
                            activeDetailProduct &&
                            String(activeDetailProduct.id) === itemId;
                          const isBroken = Boolean(
                            brokenImages[`prod-${itemId}`]
                          );

                          return (
                            <tr
                              key={itemId}
                              onClick={() => setSelectedProductId(itemId)}
                              className={`cursor-pointer transition ${
                                isSelectedRow
                                  ? "bg-[#f9d8e6]/25"
                                  : "hover:bg-[#fafafa]"
                              }`}
                            >
                              <td
                                className="p-3"
                                onClick={(e) => e.stopPropagation()}
                              >
                                <input
                                  type="checkbox"
                                  checked={selectedProductIds.includes(itemId)}
                                  onChange={() => toggleProductCheckbox(itemId)}
                                  className="w-4 h-4 rounded accent-[#b84c78]"
                                />
                              </td>
                              <td className="p-3">
                                <div className="flex items-center gap-3 min-w-0">
                                  {item.image && !isBroken ? (
                                    <img
                                      src={item.image}
                                      alt={item.title}
                                      onError={() =>
                                        setBrokenImages((prev) => ({
                                          ...prev,
                                          [`prod-${itemId}`]: true,
                                        }))
                                      }
                                      className="w-11 h-11 rounded-xl object-cover border border-[#eaeaea] bg-[#fafafa] flex-shrink-0"
                                    />
                                  ) : (
                                    <div className="w-11 h-11 rounded-xl border border-[#eaeaea] bg-[#fafafa] flex items-center justify-center text-[10px] font-bold text-[#777777] flex-shrink-0">
                                      IMG
                                    </div>
                                  )}
                                  <div className="min-w-0">
                                    <p className="font-extrabold text-[#141414] truncate max-w-[210px]">
                                      {item.title}
                                    </p>
                                    <p className="text-[11px] text-[#777777] truncate max-w-[210px]">
                                      {item.member ||
                                        classifyProductCategory(item)}
                                    </p>
                                  </div>
                                </div>
                              </td>
                              <td className="p-3 whitespace-nowrap">
                                {item.group ? (
                                  <span className="bg-[#f9d8e6]/60 text-[#7a2648] text-[10px] font-extrabold px-2.5 py-1 rounded-full">
                                    {item.group}
                                  </span>
                                ) : (
                                  <span className="text-[#888888]">—</span>
                                )}
                              </td>
                              <td className="p-3 font-extrabold whitespace-nowrap">
                                ${Number(item.price || 0).toFixed(2)} USD
                              </td>
                              <td className="p-3 text-center font-bold">
                                {stockNum}
                              </td>
                              <td className="p-3 text-center font-bold text-[#7a2648]">
                                {reserved}
                              </td>
                              <td className="p-3 whitespace-nowrap">
                                <span
                                  className={`text-[10px] font-extrabold px-2.5 py-1 rounded-full ${
                                    inStock
                                      ? "bg-[#d7f3ea] text-[#1c5946]"
                                      : "bg-[#f9d8e6] text-[#7a2648]"
                                  }`}
                                >
                                  {inStock ? "En stock" : "Sin stock"}
                                </span>
                              </td>
                              <td
                                className="p-3 text-right whitespace-nowrap"
                                onClick={(e) => e.stopPropagation()}
                              >
                                <div className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => openProductEditor(item)}
                                    className="p-1.5 rounded-lg border border-[#eaeaea] hover:border-[#141414] bg-white"
                                    title="Editar artículo y variantes"
                                  >
                                    <Pencil className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDuplicateProduct(item)}
                                    className="p-1.5 rounded-lg border border-[#eaeaea] hover:border-[#141414] bg-white"
                                    title="Duplicar artículo"
                                  >
                                    <Copy className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setSelectedProductId(itemId)}
                                    className="p-1.5 rounded-lg border border-[#eaeaea] hover:border-[#141414] bg-white"
                                    title="Ver detalle y compradores"
                                  >
                                    <Eye className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 border-t border-[#eaeaea] bg-[#fafafa] text-xs">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-[#666666]">
                      Seleccionados: {selectedProductIds.length}
                    </span>
                    {selectedProductIds.length > 0 && (
                      <button
                        type="button"
                        disabled={saving}
                        onClick={handleBulkZeroStock}
                        className="bg-[#141414] text-white rounded-full px-3 py-1 text-[11px] font-extrabold"
                      >
                        Marcar sin stock
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={safePage <= 1}
                      onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                      className="p-1.5 rounded-lg border border-[#eaeaea] bg-white disabled:opacity-40"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                    </button>
                    <span className="px-2.5 py-1 rounded-lg bg-[#f9d8e6] text-[#7a2648] font-extrabold text-[11px]">
                      {safePage} / {totalPages}
                    </span>
                    <button
                      type="button"
                      disabled={safePage >= totalPages}
                      onClick={() =>
                        setCurrentPage((p) => Math.min(totalPages, p + 1))
                      }
                      className="p-1.5 rounded-lg border border-[#eaeaea] bg-white disabled:opacity-40"
                    >
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>

              <div className="lg:col-span-4 bg-[#fafafa] border border-[#eaeaea] rounded-2xl p-4 space-y-4">
                {!activeDetailProduct ? (
                  <p className="text-xs text-[#888888] text-center py-10">
                    Selecciona un artículo de la tabla para ver su detalle y
                    compradores.
                  </p>
                ) : (
                  <>
                    <div className="bg-white border border-[#eaeaea] rounded-2xl overflow-hidden flex items-center justify-center h-48">
                      {activeDetailProduct.image &&
                      !brokenImages[`detail-${activeDetailProduct.id}`] ? (
                        <img
                          src={activeDetailProduct.image}
                          alt={activeDetailProduct.title}
                          onError={() =>
                            setBrokenImages((prev) => ({
                              ...prev,
                              [`detail-${activeDetailProduct.id}`]: true,
                            }))
                          }
                          className="h-full w-full object-contain p-2"
                        />
                      ) : (
                        <span className="text-xs font-bold text-[#888888]">
                          Sin imagen
                        </span>
                      )}
                    </div>

                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {activeDetailProduct.group && (
                          <span className="bg-[#f9d8e6] text-[#7a2648] text-[10px] font-extrabold px-2.5 py-0.5 rounded-full">
                            {activeDetailProduct.group}
                          </span>
                        )}
                        {activeDetailProduct.member && (
                          <span className="bg-[#d8ecfa] text-[#1e4e79] text-[10px] font-extrabold px-2.5 py-0.5 rounded-full">
                            {activeDetailProduct.member}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-1">
                        <h4 className="text-base font-black text-[#141414] leading-snug">
                          {activeDetailProduct.title}
                        </h4>
                        <span
                          className={`text-[10px] font-extrabold px-2.5 py-0.5 rounded-full flex-shrink-0 ${
                            Number(activeDetailProduct.stock ?? 0) > 0
                              ? "bg-[#d7f3ea] text-[#1c5946]"
                              : "bg-[#f9d8e6] text-[#7a2648]"
                          }`}
                        >
                          {Number(activeDetailProduct.stock ?? 0) > 0
                            ? "En stock"
                            : "Sin stock"}
                        </span>
                      </div>

                      <p className="text-sm font-black text-[#7a2648]">
                        ${Number(activeDetailProduct.price || 0).toFixed(2)} USD
                      </p>
                    </div>

                    <div className="grid grid-cols-3 gap-2 bg-white border border-[#eaeaea] rounded-2xl p-2.5 text-center">
                      <div>
                        <p className="text-[10px] text-[#777777]">Stock</p>
                        <p className="text-sm font-black">
                          {Number(activeDetailProduct.stock ?? 0)}
                        </p>
                      </div>
                      <div className="border-x border-[#f0f0f0]">
                        <p className="text-[10px] text-[#777777]">Reservados</p>
                        <p className="text-sm font-black text-[#7a2648]">
                          {activeProductClaims.length}
                        </p>
                      </div>
                      <div>
                        <p className="text-[10px] text-[#777777]">Pagados</p>
                        <p className="text-sm font-black text-[#1c5946]">
                          {
                            activeProductClaims.filter(
                              (c) =>
                                Number(c.amountPaid || 0) >=
                                Number(c.totalPrice || 0)
                            ).length
                          }
                          /{activeProductClaims.length}
                        </p>
                      </div>
                    </div>

                    <div className="bg-white border border-[#eaeaea] rounded-2xl p-3 space-y-2">
                      <p className="text-xs font-extrabold text-[#141414]">
                        Compradores ({activeProductClaims.length})
                      </p>
                      {activeProductClaims.length === 0 ? (
                        <p className="text-[11px] text-[#888888]">
                          Aún no hay pedidos registrados para este artículo.
                        </p>
                      ) : (
                        <div className="space-y-1.5 max-h-40 overflow-y-auto">
                          {activeProductClaims.map((c) => {
                            const badge = getPaymentBadge(
                              Number(c.totalPrice || 0),
                              Number(c.amountPaid || 0)
                            );
                            return (
                              <div
                                key={c.id}
                                className="flex items-center justify-between gap-2 text-xs py-1.5 border-b last:border-b-0 border-[#f5f5f5]"
                              >
                                <div className="min-w-0">
                                  <p className="font-bold text-[#141414] truncate">
                                    {c.joinerCode ? `${c.joinerCode} · ` : ""}
                                    {c.joinerName || "Joiner"}
                                  </p>
                                  <p className="text-[10px] text-[#777777]">
                                    ${Number(c.totalPrice || 0).toFixed(2)} USD
                                  </p>
                                </div>
                                <span
                                  className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full border flex-shrink-0 ${badge.className}`}
                                >
                                  {badge.label}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => openProductEditor(activeDetailProduct)}
                      className="w-full bg-[#b84c78] hover:bg-[#9e3c64] text-white rounded-full py-2.5 text-xs font-extrabold transition"
                    >
                      Editar artículo y opciones
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-extrabold uppercase flex items-center gap-1.5">
                <Users className="w-4 h-4 text-[#68b89e]" />
                <span>Pedidos por Grupo ({filteredOrderRows.length})</span>
              </h3>
              <button
                type="button"
                onClick={() => setOnlyDuplicates(!onlyDuplicates)}
                className={`px-2.5 py-1 rounded-full text-[10px] font-extrabold border inline-flex items-center gap-1 transition ${
                  onlyDuplicates
                    ? "bg-amber-200 text-amber-950 border-amber-400"
                    : "bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100"
                }`}
              >
                <AlertTriangle className="w-3 h-3" />
                <span>
                  Excedentes / Duplicados ({duplicateKeysSet.size})
                </span>
              </button>
            </div>

            {availableOrderGroups.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setOrderGroupFilter("TODOS")}
                  className={`px-2.5 py-1 text-[10px] font-extrabold uppercase border transition ${
                    orderGroupFilter === "TODOS"
                      ? "bg-[#141414] text-white border-[#141414]"
                      : "bg-white text-[#555555] border-[#eaeaea]"
                  }`}
                >
                  Todos ({expandedOrderRows.length})
                </button>
                {availableOrderGroups.map((grp) => {
                  const count = expandedOrderRows.filter(
                    (r) => r.groupName === grp
                  ).length;
                  return (
                    <button
                      key={grp}
                      type="button"
                      onClick={() => setOrderGroupFilter(grp)}
                      className={`px-2.5 py-1 text-[10px] font-extrabold uppercase border transition ${
                        orderGroupFilter === grp
                          ? "bg-[#f9d8e6] text-[#7a2648] border-[#f3d1df]"
                          : "bg-white text-[#555555] border-[#eaeaea]"
                      }`}
                    >
                      {grp} ({count})
                    </button>
                  );
                })}
              </div>
            )}

            <div className="space-y-4 max-h-[72vh] overflow-y-auto pr-0.5">
              {Object.entries(groupedOrderRows).map(([grpName, rows]) => (
                <div
                  key={grpName}
                  className="border border-[#eaeaea] bg-white rounded-2xl overflow-hidden"
                >
                  <div className="flex items-center justify-between bg-[#fafafa] border-b border-[#eaeaea] px-3.5 py-2">
                    <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#7a2648]">
                      🎤 {grpName}
                    </span>
                    <span className="bg-[#f9d8e6] text-[#7a2648] text-[10px] font-extrabold px-2 py-0.5 rounded-full">
                      {rows.length} pedido{rows.length === 1 ? "" : "s"}
                    </span>
                  </div>

                  <div className="divide-y divide-[#eaeaea]">
                    {rows.map((row) => {
                      const c = row.claim;
                      const parsedDate = new Date(c.createdAt);
                      const dateLabel = isNaN(parsedDate.getTime())
                        ? "Pedido registrado"
                        : parsedDate.toLocaleDateString("es-EC", {
                            day: "2-digit",
                            month: "short",
                            year: "numeric",
                          });
                      const isBroken = Boolean(brokenImages[row.rowKey]);

                      return (
                        <div
                          key={row.rowKey}
                          onClick={() => handleOpenJoinerAdminView(row)}
                          className="p-3.5 text-xs flex items-center justify-between gap-3 cursor-pointer hover:bg-[#fff7fb] transition"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            {row.image && !isBroken ? (
                              <img
                                src={row.image}
                                alt={row.subLabel}
                                onError={() =>
                                  setBrokenImages((prev) => ({
                                    ...prev,
                                    [row.rowKey]: true,
                                  }))
                                }
                                className="w-10 h-12 object-contain border border-[#eaeaea] bg-[#fafafa] flex-shrink-0"
                              />
                            ) : (
                              <div className="w-10 h-12 border border-[#eaeaea] bg-[#fafafa] flex items-center justify-center text-sm flex-shrink-0">
                                🛍️
                              </div>
                            )}
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-extrabold text-[#1e4e79] underline decoration-pink-300 text-left">
                                  {c.joinerCode ? `${c.joinerCode} · ` : ""}
                                  {row.displayName} ↗
                                </span>
                                {row.isDuplicateCandidate && (
                                  <span className="bg-amber-100 text-amber-900 text-[9px] font-black uppercase px-1.5 py-0.5 rounded-full">
                                    Duplicado / Sobrante
                                  </span>
                                )}
                                {row.phone && (
                                  <span className="text-[11px] font-bold text-[#1c5946] inline-flex items-center gap-1">
                                    <Phone className="w-3 h-3" />
                                    <span>{row.phone}</span>
                                  </span>
                                )}
                              </div>
                              <p className="truncate text-[#333333]">
                                {row.subLabel}
                              </p>
                              <p className="text-[10px] text-[#888888]">
                                {dateLabel}
                              </p>
                            </div>
                          </div>

                          <div
                            className="flex flex-col items-end gap-1.5 flex-shrink-0"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <span className="font-extrabold text-xs">
                              ${Number(row.price || 0).toFixed(2)}
                            </span>
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                disabled={saving}
                                onClick={() =>
                                  setEditingOrder({
                                    claim: c,
                                    groupName:
                                      row.groupName === "SIN GRUPO"
                                        ? "STRAY KIDS"
                                        : row.groupName,
                                    joinerName: row.displayName,
                                    joinerCode: c.joinerCode || "",
                                    itemTitle: c.itemTitle || row.subLabel,
                                  })
                                }
                                className="border border-[#eaeaea] bg-[#fafafa] hover:bg-[#f9d8e6]/60 px-2 py-1 text-[10px] font-bold inline-flex items-center gap-0.5"
                                title="Editar grupo o nombre"
                              >
                                <Pencil className="w-3 h-3" />
                                <span>Editar</span>
                              </button>
                              <button
                                type="button"
                                disabled={saving}
                                onClick={() =>
                                  setDuplicateConfirm({
                                    claim: c,
                                    label: `${row.displayName} — ${row.subLabel}`,
                                    matchedShopItem: findMatchingShopItem(c),
                                  })
                                }
                                className="border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 px-2 py-1 text-[10px] font-bold inline-flex items-center gap-0.5"
                                title="Quitar pedido"
                              >
                                <Trash2 className="w-3 h-3" />
                                <span>Quitar</span>
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      <form
        onSubmit={handleCreateProduct}
        className="border border-[#eaeaea] bg-[#fafafa] rounded-3xl p-6 space-y-4 text-xs"
      >
        <div className="flex items-center justify-between border-b border-[#eaeaea] pb-3">
          <div>
            <h3 className="text-sm font-extrabold uppercase">
              Publicar en Tienda (Shop)
            </h3>
            <p className="text-[11px] text-[#666666]">
              Sube una unidad suelta o un Set con múltiples opciones (PC,
              llavero, combo...).
            </p>
          </div>
          <div className="flex gap-1">
            <button
              type="button"
              onClick={() => setLineType("original")}
              className={`px-2.5 py-1 text-[10px] font-bold uppercase border ${
                lineType === "original"
                  ? "bg-[#141414] text-white"
                  : "bg-white"
              }`}
            >
              Original
            </button>
            <button
              type="button"
              onClick={() => setLineType("fanmade")}
              className={`px-2.5 py-1 text-[10px] font-bold uppercase border flex items-center gap-1 ${
                lineType === "fanmade"
                  ? "bg-[#f9d8e6] text-[#7a2648]"
                  : "bg-white"
              }`}
            >
              <Sparkles className="w-3 h-3" />
              <span>Fanmade</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block font-bold mb-1">Grupo</label>
            <input
              type="text"
              required
              placeholder="Ej: ENHYPEN"
              value={group}
              onChange={(e) => setGroup(e.target.value)}
              className="w-full bg-white border border-[#dcdcdc] px-3 py-2"
            />
          </div>
          <div>
            <label className="block font-bold mb-1">
              Idol(s) (separados por coma)
            </label>
            <input
              type="text"
              placeholder="Ej: Sunghoon o Jake, Jungwon"
              value={member}
              onChange={(e) => setMember(e.target.value)}
              className="w-full bg-white border border-[#dcdcdc] px-3 py-2"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block font-bold mb-1">Tipo</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as any)}
              className="w-full bg-white border border-[#dcdcdc] px-2 py-2"
            >
              <option value="Set">Set (PCs / Items)</option>
              <option value="Photocard">Photocard</option>
              <option value="Merch">Merch / Llavero</option>
              <option value="Álbum">Álbum</option>
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="block font-bold mb-1">
              Nombre general del Set o Ítem
            </label>
            <input
              type="text"
              required
              placeholder="Ej: Set Sunghoon Romance: Untold"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full bg-white border border-[#dcdcdc] px-3 py-2"
            />
          </div>
        </div>

        <div className="space-y-2 border-t border-[#eaeaea] pt-3">
          <label className="block font-bold">Foto principal de portada</label>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="url"
              required
              placeholder="URL o sube de galería..."
              value={imgUrl}
              onChange={(e) => setImgUrl(e.target.value)}
              className="flex-1 min-w-[180px] bg-white border border-[#dcdcdc] px-3 py-2"
            />
            <PhotoUploader
              label="Subir foto portada"
              onUploaded={(url) => setImgUrl(url)}
            />
          </div>
        </div>

        <label className="flex items-center gap-2 pt-1 font-extrabold text-[#7a2648] cursor-pointer">
          <input
            type="checkbox"
            checked={isMultiSet}
            onChange={(e) => setIsMultiSet(e.target.checked)}
            className="w-4 h-4 accent-[#e89bb9]"
          />
          <span>
            Publicar varias opciones dentro de este Set (ej: 1 PC, 1 Llavero, PC
            + Llavero)
          </span>
        </label>

        {!isMultiSet ? (
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-bold mb-1">Precio ($ USD)</label>
              <input
                type="number"
                step="0.01"
                required
                placeholder="Ej: 8.00"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                className="w-full bg-white border border-[#dcdcdc] px-3 py-2"
              />
            </div>
            <div>
              <label className="block font-bold mb-1">Stock disponible</label>
              <input
                type="number"
                required
                placeholder="1"
                value={stock}
                onChange={(e) => setStock(e.target.value)}
                className="w-full bg-white border border-[#dcdcdc] px-3 py-2"
              />
            </div>
          </div>
        ) : (
          <div className="space-y-3 border-t border-[#eaeaea] pt-3">
            {setOptions.map((opt, idx) => (
              <div
                key={idx}
                className="bg-white p-3 border border-[#eaeaea] space-y-2"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-extrabold text-[#7a2648]">
                    Opción #{idx + 1} del Set
                  </span>
                  {setOptions.length > 1 && (
                    <button
                      type="button"
                      onClick={() =>
                        setSetOptions(setOptions.filter((_, i) => i !== idx))
                      }
                      className="text-red-500 text-[11px] font-bold flex items-center gap-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Quitar</span>
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-12 gap-2">
                  <input
                    type="text"
                    required
                    placeholder="Nombre (ej: 1 PC / 1 Llavero / PC + Llavero)"
                    value={opt.label}
                    onChange={(e) => {
                      const copy = [...setOptions];
                      copy[idx].label = e.target.value;
                      setSetOptions(copy);
                    }}
                    className="col-span-6 border border-[#dcdcdc] px-2.5 py-1.5"
                  />
                  <input
                    type="number"
                    step="0.01"
                    required
                    placeholder="Precio $"
                    value={opt.price}
                    onChange={(e) => {
                      const copy = [...setOptions];
                      copy[idx].price = e.target.value;
                      setSetOptions(copy);
                    }}
                    className="col-span-3 border border-[#dcdcdc] px-2.5 py-1.5"
                  />
                  <input
                    type="number"
                    required
                    placeholder="Stock"
                    value={opt.stock}
                    onChange={(e) => {
                      const copy = [...setOptions];
                      copy[idx].stock = e.target.value;
                      setSetOptions(copy);
                    }}
                    className="col-span-3 border border-[#dcdcdc] px-2.5 py-1.5"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="url"
                    placeholder="Foto individual opcional (si no, usa la portada)"
                    value={opt.image}
                    onChange={(e) => {
                      const copy = [...setOptions];
                      copy[idx].image = e.target.value;
                      setSetOptions(copy);
                    }}
                    className="flex-1 min-w-[150px] border border-[#dcdcdc] px-2.5 py-1.5"
                  />
                  <PhotoUploader
                    label="Foto opción"
                    onUploaded={(url) => {
                      const copy = [...setOptions];
                      copy[idx].image = url;
                      setSetOptions(copy);
                    }}
                  />
                </div>
              </div>
            ))}

            <button
              type="button"
              onClick={() =>
                setSetOptions([
                  ...setOptions,
                  { label: "", price: "", stock: "1", image: "" },
                ])
              }
              className="bg-white border border-[#141414] px-3 py-1.5 text-[11px] font-bold flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Añadir otra opción al Set</span>
            </button>
          </div>
        )}

        <button
          type="submit"
          disabled={saving}
          className="w-full bg-[#141414] text-white font-bold uppercase py-3"
        >
          {saving ? "Guardando..." : "Publicar en Tienda ♡"}
        </button>
      </form>

      <div className="border border-[#eaeaea] bg-[#fafafa] rounded-3xl p-5 space-y-4">
        <div>
          <h3 className="text-sm font-extrabold uppercase tracking-wider flex items-center gap-1.5">
            <Camera className="w-4 h-4 text-[#e89bb9]" />
            <span>
              Avatares Circulares de Grupos e Idols (Buscador Pocamarket)
            </span>
          </h3>
          <p className="text-[11px] text-[#666666] mt-0.5">
            Toca cualquier círculo para asignar o subir su foto de perfil en la
            tienda.
          </p>
        </div>

        <div className="space-y-1.5">
          <p className="text-[10px] font-extrabold uppercase text-[#888888]">
            Grupos
          </p>
          <div className="flex items-center gap-3 overflow-x-auto pb-1">
            {detectedGroups.map((g) => (
              <button
                key={g}
                type="button"
                onClick={() =>
                  setEditingAvatar({
                    type: "group",
                    name: g,
                    url: avatars.groups[g] || "",
                  })
                }
                className="flex flex-col items-center gap-1 flex-shrink-0"
              >
                <div className="w-12 h-12 rounded-full border-2 border-[#6ba5d6] overflow-hidden bg-white flex items-center justify-center">
                  {avatars.groups[g] ? (
                    <img
                      src={avatars.groups[g]}
                      alt={g}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span className="text-[9px] font-bold text-[#6ba5d6]">
                      + FOTO
                    </span>
                  )}
                </div>
                <span className="text-[10px] font-bold">{g}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-1.5 border-t border-[#eaeaea] pt-3">
          <p className="text-[10px] font-extrabold uppercase text-[#888888]">
            Integrantes / Idols detectados
          </p>
          <div className="flex items-center gap-3 overflow-x-auto pb-1">
            {detectedMembers.map((m) => (
              <button
                key={m}
                type="button"
                onClick={() =>
                  setEditingAvatar({
                    type: "member",
                    name: m,
                    url: avatars.members[m] || "",
                  })
                }
                className="flex flex-col items-center gap-1 flex-shrink-0"
              >
                <div
                  className={`w-12 h-12 rounded-full border-2 overflow-hidden bg-white flex items-center justify-center ${
                    avatars.members[m]
                      ? "border-[#e89bb9]"
                      : "border-dashed border-[#bbbbbb]"
                  }`}
                >
                  {avatars.members[m] ? (
                    <img
                      src={avatars.members[m]}
                      alt={m}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span className="text-[9px] font-bold text-[#7a2648]">
                      + FOTO
                    </span>
                  )}
                </div>
                <span className="text-[10px] font-bold">{m}</span>
              </button>
            ))}
          </div>
        </div>

        {editingAvatar && (
          <form
            onSubmit={handleSaveAvatar}
            className="bg-white border border-[#e89bb9] p-3.5 flex flex-wrap items-center gap-3 text-xs"
          >
            <span className="font-extrabold text-[#7a2648]">
              Avatar para {editingAvatar.name}:
            </span>
            <input
              type="url"
              required
              value={editingAvatar.url}
              onChange={(e) =>
                setEditingAvatar({ ...editingAvatar, url: e.target.value })
              }
              placeholder="URL o sube de galería..."
              className="flex-1 min-w-[180px] border border-[#dcdcdc] px-3 py-1.5"
            />
            <PhotoUploader
              label="Subir foto"
              onUploaded={(url) =>
                setEditingAvatar({ ...editingAvatar, url })
              }
            />
            <button
              type="submit"
              className="bg-[#141414] text-white font-bold uppercase px-4 py-1.5"
            >
              Guardar
            </button>
            <button
              type="button"
              onClick={() => setEditingAvatar(null)}
              className="border border-[#dcdcdc] px-3 py-1.5"
            >
              Cancelar
            </button>
          </form>
        )}
      </div>

      {/* Modal de Edición de Producto con Layout Visual + Variantes Múltiples */}
      {editingProduct && (
        <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-3 sm:p-5">
          <form
            onSubmit={handleSaveProductEdit}
            className="bg-white border border-[#f0dce6] rounded-3xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-5 sm:p-6 space-y-5 text-xs shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[#f0e3eb] pb-3">
              <div>
                <h4 className="text-base font-black text-[#141414]">
                  Editar producto y opciones ♡
                </h4>
                <p className="text-[11px] text-[#666666]">
                  Sube fotos desde tu galería y ajusta precio, stock o foto de cada opción.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingProduct(null)}
                className="p-1.5 rounded-full border border-[#eaeaea] hover:bg-[#fafafa]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Bloque de foto principal + galería lateral */}
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3.5 items-start bg-[#fff9fb] border border-[#f3dce6] rounded-2xl p-3.5">
              <div className="sm:col-span-7 relative rounded-2xl border border-[#f0c6d8] bg-white overflow-hidden aspect-[4/3] flex items-center justify-center">
                <span className="absolute top-2.5 left-2.5 z-10 bg-[#e89bb9] text-white text-[10px] font-extrabold px-2.5 py-0.5 rounded-full">
                  Principal
                </span>
                {editingProduct.activePreviewImage || editingProduct.image ? (
                  <img
                    src={editingProduct.activePreviewImage || editingProduct.image}
                    alt={editingProduct.title}
                    className="w-full h-full object-contain p-2"
                  />
                ) : (
                  <div className="text-center text-[#888888] space-y-1">
                    <ImageIcon className="w-6 h-6 mx-auto" />
                    <p className="text-[11px]">Sin foto principal</p>
                  </div>
                )}
              </div>

              <div className="sm:col-span-5 space-y-2.5">
                <div className="grid grid-cols-3 gap-2">
                  {editingProduct.gallery.slice(0, 5).map((gUrl, idx) => {
                    const isMain = gUrl === editingProduct.image;
                    return (
                      <button
                        key={`${gUrl}_${idx}`}
                        type="button"
                        onClick={() =>
                          setEditingProduct({
                            ...editingProduct,
                            activePreviewImage: gUrl,
                            image: gUrl,
                          })
                        }
                        className={`aspect-square rounded-xl border overflow-hidden bg-white flex items-center justify-center ${
                          isMain
                            ? "border-[#b84c78] ring-2 ring-[#f9d8e6]"
                            : "border-[#eaeaea]"
                        }`}
                        title="Usar como foto principal"
                      >
                        <img
                          src={gUrl}
                          alt={`Miniatura ${idx + 1}`}
                          className="w-full h-full object-cover"
                        />
                      </button>
                    );
                  })}
                </div>

                <div className="bg-white border border-dashed border-[#e89bb9] rounded-2xl p-2.5 space-y-2">
                  <PhotoUploader
                    label="+ Añadir foto desde galería"
                    onUploaded={(url) => {
                      const nextGallery = Array.from(
                        new Set([url, ...editingProduct.gallery])
                      );
                      setEditingProduct({
                        ...editingProduct,
                        image: editingProduct.image || url,
                        activePreviewImage: url,
                        gallery: nextGallery,
                      });
                    }}
                  />
                  <input
                    type="url"
                    value={editingProduct.image}
                    onChange={(e) => {
                      const nextUrl = e.target.value;
                      const nextGallery = nextUrl
                        ? Array.from(
                            new Set([nextUrl, ...editingProduct.gallery])
                          )
                        : editingProduct.gallery;
                      setEditingProduct({
                        ...editingProduct,
                        image: nextUrl,
                        activePreviewImage: nextUrl,
                        gallery: nextGallery,
                      });
                    }}
                    placeholder="O pega URL de imagen..."
                    className="w-full bg-[#fafafa] border border-[#dcdcdc] rounded-xl px-2.5 py-1.5 text-[11px]"
                  />
                </div>
              </div>
            </div>

            {/* Datos generales */}
            <div className="space-y-3">
              <div>
                <label className="block font-bold mb-1">
                  Nombre del set o producto *
                </label>
                <input
                  type="text"
                  required
                  value={editingProduct.title}
                  onChange={(e) =>
                    setEditingProduct({
                      ...editingProduct,
                      title: e.target.value,
                    })
                  }
                  className="w-full bg-[#fafafa] border border-[#dcdcdc] rounded-xl px-3 py-2 font-bold"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <label className="block font-bold mb-1">Grupo *</label>
                  <input
                    type="text"
                    value={editingProduct.group}
                    onChange={(e) =>
                      setEditingProduct({
                        ...editingProduct,
                        group: e.target.value,
                      })
                    }
                    className="w-full bg-[#fafafa] border border-[#dcdcdc] rounded-xl px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">Categoría *</label>
                  <select
                    value={editingProduct.category}
                    onChange={(e) =>
                      setEditingProduct({
                        ...editingProduct,
                        category: e.target.value,
                      })
                    }
                    className="w-full bg-[#fafafa] border border-[#dcdcdc] rounded-xl px-3 py-2"
                  >
                    <option value="Photocards">Photocards</option>
                    <option value="Set">Set</option>
                    <option value="Álbumes">Álbumes</option>
                    <option value="Merch">Merch</option>
                    <option value="Fanmade">Fanmade</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold mb-1">Idol / Base</label>
                  <input
                    type="text"
                    value={editingProduct.member}
                    onChange={(e) =>
                      setEditingProduct({
                        ...editingProduct,
                        member: e.target.value,
                      })
                    }
                    className="w-full bg-[#fafafa] border border-[#dcdcdc] rounded-xl px-3 py-2"
                  />
                </div>
              </div>
            </div>

            {/* Variantes / Opciones con precio y stock independientes */}
            <div className="space-y-2.5 border-t border-[#f0e3eb] pt-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-black text-[#141414]">
                    Variantes / Opciones ({editingProduct.variants.length})
                  </p>
                  <p className="text-[11px] text-[#666666]">
                    Cada opción conserva su propio precio y stock; sube foto individual solo si lo deseas.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setEditingProduct({
                      ...editingProduct,
                      variants: [
                        ...editingProduct.variants,
                        {
                          label: "",
                          price: "",
                          stock: "1",
                          image: editingProduct.image || "",
                          isNew: true,
                        },
                      ],
                    })
                  }
                  className="bg-[#f9d8e6] hover:bg-[#f4c4d9] text-[#7a2648] rounded-full px-3.5 py-1.5 text-[11px] font-extrabold inline-flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Añadir variante</span>
                </button>
              </div>

              <div className="space-y-2.5">
                {editingProduct.variants.map((v, idx) => {
                  const rowThumb = v.image || editingProduct.image;
                  return (
                    <div
                      key={v.id || `new_${idx}`}
                      className="border border-[#eaeaea] bg-[#fafafa] rounded-2xl p-3 space-y-2.5"
                    >
                      <div className="flex items-center gap-3">
                        <div className="w-11 h-11 rounded-xl border border-[#eaeaea] bg-white overflow-hidden flex items-center justify-center flex-shrink-0">
                          {rowThumb ? (
                            <img
                              src={rowThumb}
                              alt={v.label || "Opción"}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <ImageIcon className="w-4 h-4 text-[#999999]" />
                          )}
                        </div>

                        <div className="flex-1 grid grid-cols-12 gap-2">
                          <input
                            type="text"
                            required
                            placeholder="Nombre de opción (ej: PC #1, Combo)"
                            value={v.label}
                            onChange={(e) => {
                              const next = [...editingProduct.variants];
                              next[idx] = { ...next[idx], label: e.target.value };
                              setEditingProduct({
                                ...editingProduct,
                                variants: next,
                              });
                            }}
                            className="col-span-6 bg-white border border-[#dcdcdc] rounded-xl px-2.5 py-1.5 font-bold"
                          />
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            required
                            placeholder="Precio $"
                            value={v.price}
                            onChange={(e) => {
                              const next = [...editingProduct.variants];
                              next[idx] = { ...next[idx], price: e.target.value };
                              setEditingProduct({
                                ...editingProduct,
                                variants: next,
                              });
                            }}
                            className="col-span-3 bg-white border border-[#dcdcdc] rounded-xl px-2.5 py-1.5 font-extrabold"
                          />
                          <input
                            type="number"
                            min="0"
                            required
                            placeholder="Stock"
                            value={v.stock}
                            onChange={(e) => {
                              const next = [...editingProduct.variants];
                              next[idx] = { ...next[idx], stock: e.target.value };
                              setEditingProduct({
                                ...editingProduct,
                                variants: next,
                              });
                            }}
                            className="col-span-3 bg-white border border-[#dcdcdc] rounded-xl px-2.5 py-1.5 font-bold"
                          />
                        </div>

                        {editingProduct.variants.length > 1 && v.isNew && (
                          <button
                            type="button"
                            onClick={() =>
                              setEditingProduct({
                                ...editingProduct,
                                variants: editingProduct.variants.filter(
                                  (_, i) => i !== idx
                                ),
                              })
                            }
                            className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg"
                            title="Quitar variante nueva"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 pl-14">
                        <input
                          type="url"
                          value={v.image}
                          onChange={(e) => {
                            const next = [...editingProduct.variants];
                            next[idx] = { ...next[idx], image: e.target.value };
                            setEditingProduct({
                              ...editingProduct,
                              variants: next,
                            });
                          }}
                          placeholder="Foto propia de esta opción (opcional)"
                          className="flex-1 min-w-[160px] bg-white border border-[#e5e5e5] rounded-xl px-2.5 py-1 text-[11px]"
                        />
                        <PhotoUploader
                          label="Subir foto opción"
                          onUploaded={(url) => {
                            const next = [...editingProduct.variants];
                            next[idx] = { ...next[idx], image: url };
                            const nextGallery = Array.from(
                              new Set([url, ...editingProduct.gallery])
                            );
                            setEditingProduct({
                              ...editingProduct,
                              variants: next,
                              gallery: nextGallery,
                            });
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="flex justify-end gap-2.5 border-t border-[#f0e3eb] pt-4">
              <button
                type="button"
                onClick={() => setEditingProduct(null)}
                className="border border-[#dcdcdc] rounded-full px-5 py-2.5 font-bold"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={saving}
                className="bg-[#141414] hover:bg-[#b84c78] text-white rounded-full px-6 py-2.5 font-extrabold uppercase tracking-wider transition"
              >
                {saving ? "Guardando..." : "Guardar cambios"}
              </button>
            </div>
          </form>
        </div>
      )}

      {duplicateConfirm && (
        <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4">
          <div className="bg-white border border-[#eaeaea] max-w-md w-full p-5 space-y-4 text-xs shadow-xl">
            <div className="flex items-center justify-between border-b border-[#eaeaea] pb-2.5">
              <h4 className="text-sm font-black uppercase text-rose-800">
                Quitar pedido
              </h4>
              <button
                type="button"
                onClick={() => setDuplicateConfirm(null)}
                className="p-1 border border-[#eaeaea]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-[#333333] leading-relaxed">
              Vas a quitar el pedido de{" "}
              <strong>{duplicateConfirm.label}</strong>.
            </p>
            <p className="text-[#666666] leading-relaxed">
              ¿Quieres sumar <strong>+1 al stock</strong> disponible o quitarlo{" "}
              <strong>sin tocar el stock</strong>?
            </p>

            <div className="flex flex-col sm:flex-row justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={saving}
                onClick={() => executeRemoveDuplicate(false)}
                className="border border-[#dcdcdc] bg-[#fafafa] hover:bg-[#f0f0f0] px-3.5 py-2 font-bold"
              >
                Quitar sin sumar stock
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => executeRemoveDuplicate(true)}
                className="bg-[#141414] text-white px-3.5 py-2 font-extrabold"
              >
                Quitar y sumar +1 al stock
              </button>
            </div>
          </div>
        </div>
      )}

      {editingOrder && (
        <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveOrderEdit}
            className="bg-white border border-[#eaeaea] max-w-md w-full p-5 space-y-4 text-xs shadow-xl"
          >
            <div className="flex items-center justify-between border-b border-[#eaeaea] pb-2.5">
              <h4 className="text-sm font-black uppercase">Editar Pedido</h4>
              <button
                type="button"
                onClick={() => setEditingOrder(null)}
                className="p-1 border border-[#eaeaea]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block font-bold mb-1">Grupo</label>
                <input
                  type="text"
                  required
                  value={editingOrder.groupName}
                  onChange={(e) =>
                    setEditingOrder({
                      ...editingOrder,
                      groupName: e.target.value,
                    })
                  }
                  placeholder="Ej: STRAY KIDS, ENHYPEN, EVAN"
                  className="w-full border border-[#dcdcdc] px-3 py-2"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-bold mb-1">Código Joiner</label>
                  <input
                    type="text"
                    value={editingOrder.joinerCode}
                    onChange={(e) =>
                      setEditingOrder({
                        ...editingOrder,
                        joinerCode: e.target.value,
                      })
                    }
                    placeholder="Ej: HYU-003"
                    className="w-full border border-[#dcdcdc] px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">
                    Nombre de quien pidió
                  </label>
                  <input
                    type="text"
                    required
                    value={editingOrder.joinerName}
                    onChange={(e) =>
                      setEditingOrder({
                        ...editingOrder,
                        joinerName: e.target.value,
                      })
                    }
                    className="w-full border border-[#dcdcdc] px-3 py-2"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold mb-1">
                  Artículo / Detalle
                </label>
                <input
                  type="text"
                  required
                  value={editingOrder.itemTitle}
                  onChange={(e) =>
                    setEditingOrder({
                      ...editingOrder,
                      itemTitle: e.target.value,
                    })
                  }
                  className="w-full border border-[#dcdcdc] px-3 py-2"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingOrder(null)}
                className="border border-[#dcdcdc] px-4 py-2 font-bold"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={saving}
                className="bg-[#141414] text-white px-4 py-2 font-extrabold uppercase"
              >
                {saving ? "Guardando..." : "Guardar cambios"}
              </button>
            </div>
          </form>
        </div>
      )}

      {joinerProfilePreview && (
        <div className="fixed inset-0 z-50 bg-[#1e141b]/45 backdrop-blur-[1px] flex items-center justify-center p-3 sm:p-5">
          <div className="bg-[#fffafc] border border-[#f0dce6] rounded-3xl max-w-4xl w-full max-h-[90vh] overflow-y-auto p-4 sm:p-6 space-y-5 text-xs shadow-2xl">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#f0e3eb] pb-3">
              <div className="flex items-center gap-2 text-xs font-extrabold text-[#6b4c5e]">
                <span>← Clientes / Perfil</span>
                <span className="bg-[#f9d8e6] text-[#7a2648] text-[10px] px-2 py-0.5 rounded-full">
                  Vista Admin
                </span>
              </div>
              <div className="flex items-center gap-2">
                {joinerProfilePreview.userId && (
                  <button
                    type="button"
                    onClick={() => {
                      const uid = joinerProfilePreview.userId;
                      setJoinerProfilePreview(null);
                      onOpenJoiner(uid);
                    }}
                    className="bg-white border border-[#e5d5de] hover:border-[#7a2648] text-[#7a2648] rounded-full px-3.5 py-1.5 font-extrabold"
                  >
                    Editar cliente / Expediente ↗
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setJoinerProfilePreview(null)}
                  className="bg-white border border-[#e5d5de] rounded-full p-1.5 text-[#555555] hover:bg-[#fafafa]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
              <div className="md:col-span-4 space-y-3">
                <div className="bg-white border border-[#f0e3eb] rounded-3xl p-4 space-y-3">
                  <div className="flex items-center gap-3">
                    <div className="w-12 h-12 rounded-2xl bg-[#f9d8e6]/70 border border-[#f2c6da] flex items-center justify-center text-lg font-black text-[#7a2648] flex-shrink-0">
                      {joinerProfilePreview.name.charAt(0).toUpperCase() || "J"}
                    </div>
                    <div className="min-w-0">
                      <h4 className="text-base font-black text-[#141414] truncate">
                        {joinerProfilePreview.name}
                      </h4>
                      {joinerProfilePreview.code && (
                        <p className="text-[11px] font-bold text-[#7a2648]">
                          {joinerProfilePreview.code}
                        </p>
                      )}
                      {joinerProfilePreview.phone && (
                        <p className="text-[11px] font-bold text-[#1c5946]">
                          📞 {joinerProfilePreview.phone}
                        </p>
                      )}
                      {joinerProfilePreview.instagram && (
                        <p className="text-[11px] font-bold text-[#7a2648]">
                          @{joinerProfilePreview.instagram.replace(/^@/, "")}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <div className="rounded-2xl bg-[#fff7fa] border border-[#f7e1eb] p-2.5 text-center">
                      <p className="text-sm font-black text-[#141414]">
                        {joinerProfilePreview.allClaims.length}
                      </p>
                      <p className="text-[10px] text-[#777777]">Items</p>
                    </div>
                    <div className="rounded-2xl bg-[#f4f9ff] border border-[#dcebfa] p-2.5 text-center">
                      <p className="text-sm font-black text-[#141414]">
                        ${joinerProfilePreview.totalAmount.toFixed(2)}
                      </p>
                      <p className="text-[10px] text-[#777777]">Total</p>
                    </div>
                    <div className="rounded-2xl bg-[#f3fbf7] border border-[#d6efe3] p-2.5 text-center">
                      <p className="text-sm font-black text-[#1c5946]">
                        ${joinerProfilePreview.totalPaid.toFixed(2)}
                      </p>
                      <p className="text-[10px] text-[#1c5946]">Pagado</p>
                    </div>
                    <div className="rounded-2xl bg-[#fffaf0] border border-[#f5e4bd] p-2.5 text-center">
                      <p className="text-sm font-black text-[#8a5a00]">
                        ${joinerProfilePreview.totalDebt.toFixed(2)}
                      </p>
                      <p className="text-[10px] text-[#8a5a00]">Pendiente</p>
                    </div>
                  </div>
                </div>

                <div className="bg-white border border-[#f0e3eb] rounded-3xl p-4 space-y-2">
                  <h5 className="text-xs font-black text-[#141414]">
                    Resumen de cuenta
                  </h5>
                  <div className="flex justify-between text-[11px] text-[#666666]">
                    <span>Total de compras</span>
                    <span className="font-bold text-[#141414]">
                      ${joinerProfilePreview.totalAmount.toFixed(2)}
                    </span>
                  </div>
                  <div className="flex justify-between text-[11px] text-[#666666]">
                    <span>Total pagado</span>
                    <span className="font-bold text-[#1c5946]">
                      ${joinerProfilePreview.totalPaid.toFixed(2)}
                    </span>
                  </div>
                  <div className="flex justify-between border-t border-[#f5eef2] pt-2 text-xs font-black">
                    <span className="text-[#7a2648]">Saldo pendiente</span>
                    <span className="text-[#7a2648]">
                      ${joinerProfilePreview.totalDebt.toFixed(2)}
                    </span>
                  </div>
                </div>
              </div>

              <div className="md:col-span-8 space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setJoinerProfilePreview({
                        ...joinerProfilePreview,
                        filterTab: "ALL",
                      })
                    }
                    className={`rounded-full px-4 py-1.5 text-xs font-extrabold transition ${
                      joinerProfilePreview.filterTab === "ALL"
                        ? "bg-[#b84c78] text-white"
                        : "bg-white border border-[#ebd9e3] text-[#6b4c5e]"
                    }`}
                  >
                    Todos ({joinerProfilePreview.allClaims.length})
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setJoinerProfilePreview({
                        ...joinerProfilePreview,
                        filterTab: "SHOP",
                      })
                    }
                    className={`rounded-full px-4 py-1.5 text-xs font-extrabold inline-flex items-center gap-1 transition ${
                      joinerProfilePreview.filterTab === "SHOP"
                        ? "bg-[#b84c78] text-white"
                        : "bg-white border border-[#ebd9e3] text-[#6b4c5e]"
                    }`}
                  >
                    <ShoppingBag className="w-3.5 h-3.5" />
                    <span>Tienda ({joinerProfilePreview.shopClaims.length})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setJoinerProfilePreview({
                        ...joinerProfilePreview,
                        filterTab: "GO",
                      })
                    }
                    className={`rounded-full px-4 py-1.5 text-xs font-extrabold inline-flex items-center gap-1 transition ${
                      joinerProfilePreview.filterTab === "GO"
                        ? "bg-[#b84c78] text-white"
                        : "bg-white border border-[#ebd9e3] text-[#6b4c5e]"
                    }`}
                  >
                    <Package className="w-3.5 h-3.5" />
                    <span>GOs ({joinerProfilePreview.goClaims.length})</span>
                  </button>
                </div>

                {(() => {
                  const baseList =
                    joinerProfilePreview.filterTab === "SHOP"
                      ? joinerProfilePreview.shopClaims
                      : joinerProfilePreview.filterTab === "GO"
                      ? joinerProfilePreview.goClaims
                      : joinerProfilePreview.allClaims;

                  if (baseList.length === 0) {
                    return (
                      <div className="bg-white border border-[#f0e3eb] rounded-3xl p-6 text-center text-[#888888]">
                        No hay registros en esta categoría.
                      </div>
                    );
                  }

                  const groupedSections = baseList.reduce<
                    Record<string, ClaimRecord[]>
                  >((acc, item) => {
                    const isShop = item.source === "shop";
                    const sectionTitle = isShop
                      ? `TIENDA · ${resolveClaimGroup(item)}`
                      : `GO: ${
                          (item as any).goTitle ||
                          (item as any).goName ||
                          resolveClaimGroup(item)
                        }`;
                    if (!acc[sectionTitle]) acc[sectionTitle] = [];
                    acc[sectionTitle].push(item);
                    return acc;
                  }, {});

                  return (
                    <div className="space-y-3">
                      {Object.entries(groupedSections).map(
                        ([secTitle, secItems]) => {
                          const secTotal = secItems.reduce(
                            (s, x) => s + Number(x.totalPrice || 0),
                            0
                          );
                          const secPaid = secItems.reduce(
                            (s, x) => s + Number(x.amountPaid || 0),
                            0
                          );
                          const secBadge = getPaymentBadge(secTotal, secPaid);

                          return (
                            <div
                              key={secTitle}
                              className="bg-white border border-[#f0e3eb] rounded-3xl p-4 space-y-2.5"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-2 min-w-0">
                                  <span className="text-xs font-black text-[#141414] truncate">
                                    {secTitle}
                                  </span>
                                  <span className="text-[11px] text-[#888888]">
                                    ({secItems.length}{" "}
                                    {secItems.length === 1 ? "item" : "items"})
                                  </span>
                                </div>
                                <span
                                  className={`text-[10px] font-extrabold px-2.5 py-0.5 rounded-full border ${secBadge.className}`}
                                >
                                  {secBadge.label}
                                </span>
                              </div>

                              <div className="divide-y divide-[#f6edf2]">
                                {secItems.map((it, idx) => {
                                  const itemTotal = Number(it.totalPrice || 0);
                                  const itemPaid = Number(it.amountPaid || 0);
                                  const badge = getPaymentBadge(
                                    itemTotal,
                                    itemPaid
                                  );
                                  const imgKey = `preview-${it.id}-${idx}`;
                                  const isBroken = Boolean(
                                    brokenImages[imgKey]
                                  );

                                  return (
                                    <div
                                      key={it.id || idx}
                                      className="py-2.5 flex items-center justify-between gap-3"
                                    >
                                      <div className="flex items-center gap-3 min-w-0">
                                        {it.itemImage && !isBroken ? (
                                          <img
                                            src={it.itemImage}
                                            alt={it.itemTitle || ""}
                                            onError={() =>
                                              setBrokenImages((prev) => ({
                                                ...prev,
                                                [imgKey]: true,
                                              }))
                                            }
                                            className="w-11 h-11 rounded-xl object-cover border border-[#f0e3eb] bg-[#fafafa] flex-shrink-0"
                                          />
                                        ) : (
                                          <div className="w-11 h-11 rounded-xl bg-[#fdf2f7] border border-[#f0e3eb] flex items-center justify-center text-sm flex-shrink-0">
                                            🎀
                                          </div>
                                        )}
                                        <div className="min-w-0">
                                          <p className="text-xs font-extrabold text-[#141414] truncate">
                                            {it.itemTitle}
                                          </p>
                                          <div className="flex flex-wrap gap-1 mt-0.5">
                                            {(it as any).member && (
                                              <span className="bg-[#fdf2f7] text-[#8a3b62] text-[10px] font-bold px-2 py-0.5 rounded-full">
                                                {(it as any).member}
                                              </span>
                                            )}
                                            {resolveClaimGroup(it) !==
                                              "SIN GRUPO" && (
                                              <span className="bg-[#f3f0ff] text-[#5c3ea8] text-[10px] font-bold px-2 py-0.5 rounded-full">
                                                {resolveClaimGroup(it)}
                                              </span>
                                            )}
                                          </div>
                                        </div>
                                      </div>

                                      <div className="flex items-center gap-2.5 flex-shrink-0">
                                        <div className="text-right">
                                          <p className="text-xs font-black text-[#141414]">
                                            ${itemTotal.toFixed(2)} USD
                                          </p>
                                          <p className="text-[10px] text-[#888888]">
                                            x1
                                          </p>
                                        </div>
                                        <span
                                          className={`text-[10px] font-extrabold px-2.5 py-1 rounded-full border ${badge.className}`}
                                        >
                                          {badge.label}
                                        </span>
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          );
                        }
                      )}
                    </div>
                  );
                })()}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#f0e3eb] pt-3 bg-white rounded-2xl px-4 py-2.5">
              <span className="font-bold text-[#555555]">
                Total de items:{" "}
                <strong>{joinerProfilePreview.allClaims.length}</strong>
              </span>
              <span className="font-extrabold text-[#141414]">
                Total: ${joinerProfilePreview.totalAmount.toFixed(2)} USD
              </span>
              <span className="font-black text-[#7a2648]">
                Saldo pendiente: ${joinerProfilePreview.totalDebt.toFixed(2)}{" "}
                USD
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
