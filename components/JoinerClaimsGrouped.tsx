"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import type { ClaimRecord, ClaimPaymentStages } from "@/lib/types";
import { firebaseAuth } from "@/lib/firebaseClient";
import { ShoppingBag, Repeat, ExternalLink, Package, CheckCircle2 } from "lucide-react";

interface Props {
  claims: ClaimRecord[];
  onOpenTransfer: (claimId: string) => void;
  onOpenPayment: (claimId?: string) => void;
}

function normalizeKey(str: string): string {
  return String(str || "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

function cleanDisplayText(value: unknown): string {
  let text = String(value ?? "");

  text = text
    .replace(/(?:â[\u0080-\u00bf]|Ã[\u0080-\u00bf]|ð[\u0080-\u00bf]{2,3})+/g, " ")
    .replace(/[\uFFFD]/g, " ")
    .replace(/[\u0000-\u001F\u007F]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  return text;
}

function isBadImageUrl(url: unknown): boolean {
  const s = String(url || "").trim();
  if (!s) return true;
  return /^https?:\/\/(postimg\.cc|example\.com)(\/|$)/i.test(s);
}

function isGoClaim(c: any): boolean {
  const src = String(c?.source || c?.tipo_servicio || "").trim().toLowerCase();
  if (src === "go" || src === "group_order" || src === "group order") return true;
  if (src === "shop" || src === "tienda") return false;
  return Boolean(c?.goId);
}

function getClaimTotals(c: any): {
  total: number;
  paid: number;
  pending: number;
  stages: ClaimPaymentStages | null;
} {
  const ps: ClaimPaymentStages | undefined =
    c?.paymentStages && typeof c.paymentStages === "object"
      ? c.paymentStages
      : undefined;

  if (!ps) {
    const total = Number(c.totalPrice || 0);
    const paid = Number(c.amountPaid || 0);
    return {
      total,
      paid,
      pending: Math.max(0, Number((total - paid).toFixed(2))),
      stages: null,
    };
  }

  const s1Amount = Number(ps.stage1?.amount ?? c.totalPrice ?? 0);
  const s1Paid = Number(ps.stage1?.paid ?? Math.min(s1Amount, Number(c.amountPaid || 0)));

  const s2Enabled = Boolean(ps.stage2?.enabled);
  const s2Amount = s2Enabled ? Number(ps.stage2?.amount || 0) : 0;
  const s2Paid = s2Enabled ? Number(ps.stage2?.paid || 0) : 0;

  const s3Enabled = Boolean(ps.stage3?.enabled);
  const s3Amount = s3Enabled ? Number(ps.stage3?.amount || 0) : 0;
  const s3Paid = s3Enabled ? Number(ps.stage3?.paid || 0) : 0;

  const total = Number((s1Amount + s2Amount + s3Amount).toFixed(2));
  const paid = Number((s1Paid + s2Paid + s3Paid).toFixed(2));
  const pending = Math.max(0, Number((total - paid).toFixed(2)));

  return {
    total,
    paid,
    pending,
    stages: {
      stage1: {
        enabled: true,
        label: cleanDisplayText(ps.stage1?.label) || "P1 - Inicial",
        amount: s1Amount,
        paid: s1Paid,
        status:
          s1Amount > 0 && s1Paid >= s1Amount - 0.001
            ? "Pagado completo"
            : s1Paid > 0
            ? "Pagado parcial"
            : "Pendiente de pago",
      },
      stage2: {
        enabled: s2Enabled,
        label: cleanDisplayText(ps.stage2?.label) || "P2 - Traída y Fees/Impuestos",
        amount: s2Amount,
        paid: s2Paid,
        status: !s2Enabled
          ? "No habilitado"
          : s2Amount > 0 && s2Paid >= s2Amount - 0.001
          ? "Pagado completo"
          : s2Paid > 0
          ? "Pagado parcial"
          : "Pendiente de pago",
      },
      stage3: {
        enabled: s3Enabled,
        label: cleanDisplayText(ps.stage3?.label) || "P3 - Ruta EE. UU. -> Ecuador",
        amount: s3Amount,
        paid: s3Paid,
        status: !s3Enabled
          ? "No habilitado"
          : s3Amount > 0 && s3Paid >= s3Amount - 0.001
          ? "Pagado completo"
          : s3Paid > 0
          ? "Pagado parcial"
          : "Pendiente de pago",
      },
    },
  };
}

function formatClaimPaymentStatus(c: any, total: number, paid: number): string {
  const raw = cleanDisplayText(c?.status || c?.estado_pago || "");
  if (total > 0 && paid >= total - 0.001) {
    return raw.toLowerCase().includes("pagado") ? raw : "Pagado completo";
  }
  if (paid > 0.001) {
    return raw.toLowerCase().includes("parcial") || raw.toLowerCase().includes("abonado")
      ? raw
      : "Pagado parcial";
  }
  return raw || "Pendiente de pago";
}

function extractGoAndItemParts(
  c: any,
  fallbackTitles: Record<string, string> = {}
): { goTitle: string; itemTitle: string; memberName: string; optionLabel: string } {
  const explicitGoTitle = cleanDisplayText(
    c.goTitle || c.groupOrderTitle || c.titulo_go || ""
  );

  const rawFull = cleanDisplayText(
    c.itemTitle || c.productTitle || c.producto_nombre || c.title || c.name || ""
  );

  let derivedGoTitle = explicitGoTitle;
  let derivedItemTitle = "";

  let memberName = cleanDisplayText(
    c.memberName || c.member || c.integrante || c.idol || c.slot || ""
  );

  const detallesClean = cleanDisplayText(c.detalles || "");
  const esDatosEnvio = /nombre:|ig:|@|en bodega|quito|provincia|selva|tel:|wa\.me/i.test(detallesClean);

  const bracketMatch = rawFull.match(/\[([^\]]+)\]/);

  const explicitOption = cleanDisplayText(
    c.variantLabel ||
      c.variant ||
      c.option ||
      c.opcion ||
      c.variante ||
      c.opcion_seleccionada ||
      c.claim_opcion ||
      (bracketMatch ? bracketMatch[1] : "") ||
      (!esDatosEnvio ? detallesClean : "")
  );

  const rawSinCorchetes = rawFull.replace(/\[[^\]]+\]/g, "").trim();

  if (rawSinCorchetes.includes("—")) {
    const [left, ...rest] = rawSinCorchetes.split("—");
    const leftClean = left.trim();
    const rightClean = rest.join("—").trim();
    if (!derivedGoTitle && leftClean) derivedGoTitle = leftClean;
    if (rightClean) derivedItemTitle = rightClean;
  } else if (rawSinCorchetes.includes(" - ")) {
    const [left, ...rest] = rawSinCorchetes.split(" - ");
    const leftClean = left.trim();
    const rightClean = rest.join(" - ").trim();
    if (!derivedGoTitle && leftClean) derivedGoTitle = leftClean;
    if (rightClean) derivedItemTitle = rightClean;
  }

  if (!derivedItemTitle) {
    if (
      explicitOption &&
      (!derivedGoTitle || explicitOption.toLowerCase() !== derivedGoTitle.toLowerCase()) &&
      !rawSinCorchetes
    ) {
      derivedItemTitle = explicitOption;
    } else if (rawSinCorchetes) {
      if (derivedGoTitle && rawSinCorchetes.toLowerCase().startsWith(derivedGoTitle.toLowerCase())) {
        const stripped = rawSinCorchetes
          .slice(derivedGoTitle.length)
          .replace(/^\s*[—–:|·-]\s*/, "")
          .trim();
        derivedItemTitle = stripped || rawSinCorchetes;
      } else {
        derivedItemTitle = rawSinCorchetes;
      }
    }
  }

  if (!memberName && derivedItemTitle) {
    const parenMatch = derivedItemTitle.match(/^([^(]+?)\s*\(([^)]+)\)\s*$/);
    if (parenMatch) {
      const possibleMember = parenMatch[1].trim();
      if (!/^(solo pob|set|photocard|album|álbum)$/i.test(possibleMember)) {
        memberName = possibleMember;
      }
    }
  }

  if (!derivedGoTitle && c.goId && fallbackTitles[`go_${c.goId}`]) {
    derivedGoTitle = cleanDisplayText(fallbackTitles[`go_${c.goId}`]);
  }

  const isBrokenTitle =
    !derivedItemTitle ||
    /^[\s—\-()0]+$/.test(derivedItemTitle) ||
    /^group order$/i.test(derivedItemTitle) ||
    /^ítem sin nombre$/i.test(derivedItemTitle) ||
    /^artículo$/i.test(derivedItemTitle) ||
    /^slot go$/i.test(derivedItemTitle);

  if (isBrokenTitle) {
    const catalogTitle = cleanDisplayText(
      (c.itemId && fallbackTitles[`item_${c.itemId}`]) ||
        (c.goId && fallbackTitles[`go_${c.goId}`]) ||
        ""
    );
    if (
      catalogTitle &&
      (!derivedGoTitle || catalogTitle.toLowerCase() !== derivedGoTitle.toLowerCase())
    ) {
      derivedItemTitle = catalogTitle;
    } else {
      derivedItemTitle =
        memberName ||
        (isGoClaim(c) ? "Artículo de Group Order" : "Producto de tienda");
    }
  }

  // Si memberName trae una lista de varios integrantes (ej. "Sunghoon, Jay, Heeseung..."),
  // no lo pegamos como si fuera un solo miembro elegido.
  const esListaVariosIdols = memberName.includes(",");
  if (
    memberName &&
    !esListaVariosIdols &&
    !derivedItemTitle.toLowerCase().includes(memberName.toLowerCase())
  ) {
    derivedItemTitle = `${derivedItemTitle} — ${memberName}`;
  }

  const optionLabel =
    explicitOption && explicitOption.toLowerCase() !== derivedItemTitle.toLowerCase()
      ? explicitOption
      : esListaVariosIdols && !isGoClaim(c)
      ? "Set / opción por confirmar con Admin"
      : "";

  return {
    goTitle: derivedGoTitle || "GROUP ORDERS",
    itemTitle: derivedItemTitle,
    memberName: esListaVariosIdols ? "" : memberName,
    optionLabel,
  };
}

export default function JoinerClaimsGrouped({
  claims,
  onOpenTransfer,
  onOpenPayment,
}: Props) {
  const [fallbackImages, setFallbackImages] = useState<Record<string, string>>({});
  const [fallbackTitles, setFallbackTitles] = useState<Record<string, string>>({});
  const [fallbackGoIds, setFallbackGoIds] = useState<Record<string, string>>({});

  useEffect(() => {
    let active = true;

    const loadCatalogData = async () => {
      try {
        const token = await firebaseAuth.currentUser?.getIdToken().catch(() => undefined);
        const headers: HeadersInit = token ? { Authorization: `Bearer ${token}` } : {};

        const res = await fetch("/api/datos-reales", {
          headers,
          cache: "no-store",
        });

        if (!res.ok) return;

        const data = await res.json();

        const gosList: any[] = Array.isArray(data.gos) ? data.gos : [];
        const shopList: any[] = Array.isArray(data.shopItems)
          ? data.shopItems
          : Array.isArray(data.tienda_productos)
          ? data.tienda_productos
          : [];

        const imgMap: Record<string, string> = {};
        const titleMap: Record<string, string> = {};
        const idMap: Record<string, string> = {};

        gosList.forEach((go: any) => {
          const id = String(go.id ?? go.goId ?? "").trim();
          const rawCover =
            go.coverImage ||
            go.imagen_portada ||
            go.imagen_general ||
            go.image ||
            go.imagen ||
            "";

          const cover = isBadImageUrl(rawCover) ? "" : String(rawCover).trim();
          const goTitle = cleanDisplayText(go.title || go.titulo || "");
          const normGo = normalizeKey(goTitle);

          if (id && goTitle) {
            titleMap[`go_${id}`] = goTitle;
            if (normGo) idMap[normGo] = id;
          }

          if (cover) {
            if (id) imgMap[id] = cover;
            if (id) imgMap[`go_${id}`] = cover;
            if (normGo) imgMap[normGo] = cover;
          }

          const subItems = Array.isArray(go.items)
            ? go.items
            : Array.isArray(go.productos)
            ? go.productos
            : [];

          subItems.forEach((v: any) => {
            const vId = String(v.id ?? "").trim();
            const rawVImg = v.image || v.imagen || v.imagen_producto || cover;
            const vImg = isBadImageUrl(rawVImg) ? cover : String(rawVImg).trim();

            const variantLabel = cleanDisplayText(
              v.label || v.name || v.nombre_producto || v.title || ""
            );

            const fullLabel = variantLabel || goTitle;
            const normFull = normalizeKey(fullLabel);

            if (vId) {
              if (fullLabel) titleMap[`item_${vId}`] = fullLabel;
              if (id) idMap[`item_${vId}`] = id;
            }

            if (vImg && vId) imgMap[vId] = vImg;
            if (vImg && normFull) imgMap[normFull] = vImg;
            if (id && normFull) idMap[normFull] = id;
          });
        });

        shopList.forEach((item: any) => {
          const id = String(item.id ?? "").trim();
          const rawImg =
            item.image || item.imagen_producto || item.coverImage || "";

          const img = isBadImageUrl(rawImg) ? "" : String(rawImg).trim();
          const sTitle = cleanDisplayText(
            item.title || item.nombre_producto || ""
          );
          const normShop = normalizeKey(sTitle);

          if (id && sTitle) {
            titleMap[`item_${id}`] = sTitle;
          }

          if (img) {
            if (id) imgMap[id] = img;
            if (normShop) imgMap[normShop] = img;
          }
        });

        if (active) {
          setFallbackImages(imgMap);
          setFallbackTitles(titleMap);
          setFallbackGoIds(idMap);
        }
      } catch {
        // Si falla el catálogo, se mantienen los datos disponibles.
      }
    };

    loadCatalogData();

    return () => {
      active = false;
    };
  }, []);

  if (claims.length === 0) {
    return (
      <div className="border border-[#eaeaea] bg-[#fafafa] rounded-3xl p-12 text-center space-y-3">
        <p className="text-sm font-bold text-[#555555]">
          Aún no tienes ítems reclamados en tu cuenta.
        </p>

        <div className="flex justify-center gap-3">
          <Link
            href="/gos"
            className="bg-[#141414] text-white rounded-full text-xs font-bold uppercase px-5 py-2.5"
          >
            Explorar Group Orders
          </Link>

          <Link
            href="/tienda"
            className="bg-[#f9d8e6] text-[#7a2648] rounded-full text-xs font-bold uppercase px-5 py-2.5"
          >
            Ir a Tienda
          </Link>
        </div>
      </div>
    );
  }

  const goClaims = claims.filter((c) => isGoClaim(c));
  const shopClaims = claims.filter((c) => !isGoClaim(c));

  const renderSection = (
    sectionClaims: ClaimRecord[],
    sectionLabel: string,
    isGoSection: boolean
  ) => {
    if (sectionClaims.length === 0) return null;

    const groupsMap = new Map<
      string,
      {
        title: string;
        goId?: string;
        coverImage: string;
        isGo: boolean;
        items: ClaimRecord[];
      }
    >();

    sectionClaims.forEach((c: any) => {
      const { goTitle } = extractGoAndItemParts(c, fallbackTitles);
      const normGoTitle = normalizeKey(goTitle);

      const resolvedGoId =
        (c.goId ? String(c.goId).trim() : "") ||
        (c.itemId && fallbackGoIds[`item_${c.itemId}`]) ||
        (normGoTitle && fallbackGoIds[normGoTitle]) ||
        undefined;

      const resolvedTitle = isGoSection
        ? resolvedGoId && fallbackTitles[`go_${resolvedGoId}`]
          ? `GO: ${fallbackTitles[`go_${resolvedGoId}`]}`
          : `GO: ${goTitle}`
        : "TIENDA (EN STOCK ECUADOR)";

      const candidateCovers = [
        resolvedGoId ? fallbackImages[`go_${resolvedGoId}`] : "",
        resolvedGoId ? fallbackImages[resolvedGoId] : "",
        normGoTitle ? fallbackImages[normGoTitle] : "",
        c.goCoverImage,
        c.goImage,
        c.coverImage,
        c.itemImage,
        c.image,
      ];

      const coverFromCatalog =
        candidateCovers.find((u) => !isBadImageUrl(u)) || "";

      const key = isGoSection ? resolvedGoId || resolvedTitle : "SHOP_ECUADOR";

      if (!groupsMap.has(key)) {
        groupsMap.set(key, {
          title: resolvedTitle,
          goId: resolvedGoId,
          coverImage: String(coverFromCatalog || "").trim(),
          isGo: isGoSection,
          items: [],
        });
      } else if (!groupsMap.get(key)!.coverImage && coverFromCatalog) {
        groupsMap.get(key)!.coverImage = String(coverFromCatalog).trim();
      }

      groupsMap.get(key)!.items.push(c);
    });

    const groupedSections = Array.from(groupsMap.values());
    const sectionTotal = sectionClaims.reduce(
      (acc, c) => acc + getClaimTotals(c).total,
      0
    );
    const sectionPaid = sectionClaims.reduce(
      (acc, c) => acc + getClaimTotals(c).paid,
      0
    );
    const sectionPending = sectionClaims.reduce(
      (acc, c) => acc + getClaimTotals(c).pending,
      0
    );

    return (
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 px-1">
          <div className="flex items-center gap-2">
            <span
              className={`text-[11px] font-black uppercase tracking-wider px-3 py-1 rounded-full ${
                isGoSection
                  ? "bg-[#f9d8e6] text-[#7a2648]"
                  : "bg-[#d7f3ea] text-[#1c5946]"
              }`}
            >
              {sectionLabel} ({sectionClaims.length})
            </span>
            <span className="text-xs font-bold text-[#666666]">
              Total: ${sectionTotal.toFixed(2)} · Abonado: ${sectionPaid.toFixed(2)}
            </span>
          </div>
          <span className="text-xs font-extrabold text-[#141414]">
            Pendiente {isGoSection ? "GOs" : "Shop"}: ${sectionPending.toFixed(2)} USD
          </span>
        </div>

        <div className="space-y-4">
          {groupedSections.map((group, idx) => {
            const groupPending = group.items.reduce(
              (acc, it) => acc + getClaimTotals(it).pending,
              0
            );

            return (
              <div
                key={idx}
                className="border border-[#eaeaea] bg-white rounded-3xl overflow-hidden"
              >
                <div className="bg-[#fafafa] border-b border-[#eaeaea] px-4 py-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    {group.coverImage ? (
                      <img
                        src={group.coverImage}
                        alt={group.title}
                        onError={(e) => {
                          e.currentTarget.style.display = "none";
                        }}
                        className="w-8 h-8 rounded-lg object-cover border border-[#eaeaea] bg-white flex-shrink-0"
                      />
                    ) : (
                      <Package className="w-4 h-4 text-[#e89bb9] flex-shrink-0" />
                    )}

                    <span className="text-xs font-extrabold uppercase tracking-wider text-[#141414] truncate">
                      {group.title} ({group.items.length}{" "}
                      {group.items.length === 1 ? "item" : "items"})
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <span
                      className={`text-[10px] font-extrabold uppercase px-2.5 py-0.5 rounded-full ${
                        groupPending <= 0.001
                          ? "bg-[#d7f3ea] text-[#1c5946]"
                          : "bg-[#f9d8e6] text-[#7a2648]"
                      }`}
                    >
                      {groupPending <= 0.001
                        ? "Pagado"
                        : `Pendiente $${groupPending.toFixed(2)}`}
                    </span>

                    {group.isGo && (
                      <Link
                        href={group.goId ? `/gos/${group.goId}` : "/gos"}
                        className="bg-[#d8ecfa] hover:bg-[#c3e0f6] text-[#1e4e79] text-[10px] font-extrabold px-3 py-1 rounded-full inline-flex items-center gap-1 transition"
                      >
                        <span>{group.goId ? "Sala del GO ♡" : "Ver GOs"}</span>
                        <ExternalLink className="w-3 h-3" />
                      </Link>
                    )}
                  </div>
                </div>

                <div className="divide-y divide-[#f2f2f2]">
                  {group.items.map((c: any) => {
                    const { total, paid, pending, stages } = getClaimTotals(c);
                    const statusText = formatClaimPaymentStatus(c, total, paid);
                    const itemIsGo = isGoClaim(c);
                    const hasMultipleStages =
                      itemIsGo &&
                      stages !== null &&
                      (stages.stage2.enabled || stages.stage3.enabled);

                    const percent =
                      total > 0
                        ? Math.min(100, Math.round((paid / total) * 100))
                        : 100;

                    const {
                      itemTitle: exactItemTitle,
                      memberName,
                      optionLabel,
                    } = extractGoAndItemParts(c, fallbackTitles);

                    const normItem = normalizeKey(exactItemTitle);

                    const candidateImages = [
                      c.itemImage,
                      c.image,
                      c.variantImage,
                      c.productImage,
                      c.itemId ? fallbackImages[String(c.itemId)] : "",
                      fallbackImages[normItem],
                      c.goImage,
                      c.coverImage,
                      group.coverImage,
                      c.goId ? fallbackImages[`go_${c.goId}`] : "",
                      group.goId ? fallbackImages[`go_${group.goId}`] : "",
                    ];

                    const imgSrc = String(
                      candidateImages.find((u) => !isBadImageUrl(u)) || ""
                    ).trim();

                    const qty = Number(c.quantity ?? c.qty ?? 1) || 1;

                    const visibleStages = stages
                      ? [
                          {
                            key: "stage1",
                            data: stages.stage1,
                            accentBg: "bg-[#f9d8e6]/30 border-[#f0c6d8]",
                            badgeClass: "bg-[#f9d8e6] text-[#7a2648]",
                          },
                          ...(stages.stage2.enabled
                            ? [
                                {
                                  key: "stage2",
                                  data: stages.stage2,
                                  accentBg: "bg-[#d8ecfa]/35 border-[#c6dff3]",
                                  badgeClass: "bg-[#d8ecfa] text-[#1e4e79]",
                                },
                              ]
                            : []),
                          ...(stages.stage3.enabled
                            ? [
                                {
                                  key: "stage3",
                                  data: stages.stage3,
                                  accentBg: "bg-[#d7f3ea]/35 border-[#bfe8da]",
                                  badgeClass: "bg-[#d7f3ea] text-[#1c5946]",
                                },
                              ]
                            : []),
                        ]
                      : [];

                    return (
                      <div key={c.id} className="p-4 space-y-3">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                          <div className="flex items-center gap-3.5 min-w-0 flex-1">
                            <div className="w-12 h-14 bg-[#fafafa] border border-[#eaeaea] rounded-xl flex items-center justify-center p-1 flex-shrink-0 overflow-hidden">
                              {imgSrc ? (
                                <img
                                  src={imgSrc}
                                  alt={exactItemTitle}
                                  onError={(e) => {
                                    const img = e.currentTarget;
                                    const goFallback =
                                      group.coverImage ||
                                      c.goImage ||
                                      (c.goId && fallbackImages[`go_${c.goId}`]) ||
                                      (group.goId &&
                                        fallbackImages[`go_${group.goId}`]) ||
                                      "";

                                    if (
                                      !img.dataset.fallbackTried &&
                                      goFallback &&
                                      !isBadImageUrl(goFallback) &&
                                      img.src !== goFallback
                                    ) {
                                      img.dataset.fallbackTried = "1";
                                      img.src = goFallback;
                                      return;
                                    }

                                    img.style.display = "none";

                                    const placeholder =
                                      img.parentElement?.querySelector(
                                        "[data-image-placeholder]"
                                      ) as HTMLElement | null;

                                    if (placeholder) {
                                      placeholder.style.display = "flex";
                                    }
                                  }}
                                  className="w-full h-full object-contain"
                                />
                              ) : null}

                              <span
                                data-image-placeholder
                                className="text-[9px] font-extrabold text-[#7a2648] items-center justify-center w-full h-full"
                                style={{
                                  display: imgSrc ? "none" : "flex",
                                }}
                              >
                                {itemIsGo ? "GO" : "SHOP"}
                              </span>
                            </div>

                            <div className="min-w-0 flex-1 space-y-1">
                              <p className="text-xs sm:text-sm font-extrabold text-[#141414] truncate">
                                {exactItemTitle}
                              </p>

                              {optionLabel && (
                                <p className="text-[11px] font-bold text-[#7a2648] truncate">
                                  Opción / variante: {optionLabel}
                                </p>
                              )}

                              <div className="flex flex-wrap items-center gap-1.5">
                                <span
                                  className={`${
                                    itemIsGo
                                      ? "bg-[#f9d8e6] text-[#7a2648]"
                                      : "bg-[#d7f3ea] text-[#1c5946]"
                                  } text-[9px] font-bold uppercase px-2 py-0.5 rounded-full`}
                                >
                                  {itemIsGo ? "GO" : "SHOP"}
                                </span>

                                {memberName && (
                                  <span className="bg-[#f3e8ff] text-[#6b21a8] text-[9px] font-extrabold px-2 py-0.5 rounded-full">
                                    {memberName}
                                  </span>
                                )}

                                <span className="bg-[#d8ecfa] text-[#1e4e79] text-[9px] font-bold uppercase px-2 py-0.5 rounded-full">
                                  {statusText}
                                </span>
                              </div>

                              {!hasMultipleStages && (
                                <div className="max-w-xs pt-1">
                                  <div className="w-full h-1.5 bg-[#f0f0f0] rounded-full overflow-hidden">
                                    <div
                                      className="h-full bg-[#68b89e] rounded-full"
                                      style={{ width: `${percent}%` }}
                                    />
                                  </div>

                                  <p className="text-[10px] text-[#777777] mt-0.5">
                                    Abonado ${paid.toFixed(2)} de $
                                    {total.toFixed(2)}
                                  </p>
                                </div>
                              )}
                            </div>
                          </div>

                          <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 flex-shrink-0">
                            <div className="text-right">
                              <p className="text-sm font-extrabold text-[#141414]">
                                ${total.toFixed(2)} USD
                              </p>

                              <p className="text-[10px] text-[#888888]">
                                x{qty} · Abonado ${paid.toFixed(2)}
                              </p>
                            </div>

                            <div className="flex items-center gap-2">
                              {pending > 0.001 && (
                                <button
                                  type="button"
                                  onClick={() => onOpenPayment(c.id)}
                                  className="bg-[#f9d8e6] hover:bg-[#f2c2d6] text-[#7a2648] rounded-full text-[10px] font-extrabold uppercase px-3 py-1"
                                >
                                  Pagar
                                </button>
                              )}

                              <button
                                type="button"
                                onClick={() => onOpenTransfer(c.id)}
                                className="border border-[#dcdcdc] hover:border-[#141414] rounded-full text-[10px] font-bold px-3 py-1 flex items-center gap-1"
                              >
                                <Repeat className="w-3 h-3" />
                                <span>Ceder</span>
                              </button>
                            </div>
                          </div>
                        </div>

                        {hasMultipleStages && (
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
                            {visibleStages.map((st) => {
                              const stPending = Math.max(
                                0,
                                Number((st.data.amount - st.data.paid).toFixed(2))
                              );
                              const isPaid = st.data.amount > 0 && stPending <= 0.001;

                              return (
                                <div
                                  key={st.key}
                                  className={`rounded-2xl border px-3 py-2.5 flex items-center justify-between gap-2 ${
                                    isPaid
                                      ? "bg-[#d7f3ea]/35 border-[#bfe8da]"
                                      : st.accentBg
                                  }`}
                                >
                                  <div className="min-w-0">
                                    <p className="text-[11px] font-extrabold text-[#141414] truncate">
                                      {st.data.label}
                                    </p>
                                    <p className="text-[10px] text-[#555555]">
                                      ${st.data.paid.toFixed(2)} / $
                                      {st.data.amount.toFixed(2)} USD
                                    </p>
                                  </div>

                                  {isPaid ? (
                                    <span className="bg-[#d7f3ea] text-[#1c5946] text-[10px] font-extrabold px-2.5 py-1 rounded-full inline-flex items-center gap-1 flex-shrink-0">
                                      <CheckCircle2 className="w-3 h-3" />
                                      <span>Pagado</span>
                                    </span>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => onOpenPayment(c.id)}
                                      className={`${st.badgeClass} text-[10px] font-extrabold px-2.5 py-1 rounded-full flex-shrink-0`}
                                    >
                                      Pagar ${stPending.toFixed(2)}
                                    </button>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  const totalAmount = claims.reduce(
    (acc, c) => acc + getClaimTotals(c).total,
    0
  );

  const totalPending = claims.reduce(
    (acc, c) => acc + getClaimTotals(c).pending,
    0
  );

  return (
    <div className="space-y-6">
      {renderSection(goClaims, "Group Orders (GOs)", true)}
      {renderSection(shopClaims, "Tienda (Shop)", false)}

      <div className="border border-[#eaeaea] bg-[#fafafa] rounded-2xl p-4 flex flex-wrap items-center justify-between gap-4 text-xs">
        <div className="flex items-center gap-2 font-extrabold text-[#141414]">
          <ShoppingBag className="w-4 h-4 text-[#e89bb9]" />
          <span>Total de items: {claims.length}</span>
        </div>

        <div className="font-extrabold text-[#141414]">
          Total general: ${totalAmount.toFixed(2)} USD
        </div>

        <div className="bg-[#f9d8e6] text-[#7a2648] font-extrabold px-3.5 py-1.5 rounded-full">
          Saldo pendiente total: ${totalPending.toFixed(2)} USD
        </div>
      </div>
    </div>
  );
}
