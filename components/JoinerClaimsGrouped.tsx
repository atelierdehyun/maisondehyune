"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import type { ClaimRecord } from "@/lib/types";
import { ShoppingBag, Repeat, ExternalLink, Package } from "lucide-react";

interface Props {
  claims: ClaimRecord[];
  onOpenTransfer: (claimId: string) => void;
  onOpenPayment: () => void;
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

function getSafeClaimTitle(
  c: any,
  fallbackTitles: Record<string, string> = {}
): string {
  const goTitle = cleanDisplayText(
    c.goTitle || c.groupOrderTitle || ""
  );

  const candidates = [
    c.variantLabel,
    c.memberName,
    c.member,
    c.itemTitle,
    c.productTitle,
    c.title,
    c.name,
  ];

  let raw = "";

  for (const candidate of candidates) {
    const value = cleanDisplayText(candidate);
    if (!value) continue;

    if (goTitle && value.toLowerCase() === goTitle.toLowerCase()) {
      continue;
    }

    raw = value;
    break;
  }

  if (goTitle && raw.toLowerCase().startsWith(goTitle.toLowerCase())) {
    raw = raw
      .slice(goTitle.length)
      .replace(/^\s*[—–:|·-]\s*/, "")
      .trim();
  }

  const isBrokenTitle =
    !raw ||
    /^[\s—\-()0]+$/.test(raw) ||
    /^group order$/i.test(raw) ||
    /^ítem sin nombre$/i.test(raw) ||
    /^artículo$/i.test(raw) ||
    /^slot go$/i.test(raw);

  if (!isBrokenTitle) return raw;

  const catalogTitle =
    (c.itemId && fallbackTitles[`item_${c.itemId}`]) ||
    (c.goId && fallbackTitles[`go_${c.goId}`]) ||
    "";

  const cleanedCatalog = cleanDisplayText(catalogTitle);

  if (
    cleanedCatalog &&
    (!goTitle || cleanedCatalog.toLowerCase() !== goTitle.toLowerCase())
  ) {
    return cleanedCatalog;
  }

  const detail = cleanDisplayText(
    c.member ||
      c.memberName ||
      c.variant ||
      c.label ||
      c.version ||
      c.option ||
      c.notes ||
      ""
  );

  if (detail) return detail;

  return c.source === "go"
    ? "Artículo de Group Order"
    : "Producto de tienda";
}

export default function JoinerClaimsGrouped({
  claims,
  onOpenTransfer,
  onOpenPayment,
}: Props) {
  const [fallbackImages, setFallbackImages] = useState<
    Record<string, string>
  >({});
  const [fallbackTitles, setFallbackTitles] = useState<
    Record<string, string>
  >({});
  const [fallbackGoIds, setFallbackGoIds] = useState<
    Record<string, string>
  >({});

  useEffect(() => {
    let active = true;

    const loadCatalogData = async () => {
      try {
        const res = await fetch("/api/datos-reales", {
          cache: "no-store",
        });

        if (!res.ok) return;

        const data = await res.json();

        const gosList: any[] = Array.isArray(data.gos)
          ? data.gos
          : [];
        const shopList: any[] = Array.isArray(data.shopItems)
          ? data.shopItems
          : [];

        const imgMap: Record<string, string> = {};
        const titleMap: Record<string, string> = {};
        const idMap: Record<string, string> = {};

        gosList.forEach((go: any) => {
          const id = go.id || go.goId;
          const rawCover = go.coverImage || go.image || "";

          const cover =
            /^https?:\/\/(postimg\.cc|example\.com)(\/|$)/i.test(
              String(rawCover)
            )
              ? ""
              : String(rawCover);

          const goTitle = String(go.title || "").trim();
          const normGo = normalizeKey(goTitle);

          if (id && goTitle) {
            titleMap[`go_${id}`] = goTitle;

            if (normGo) {
              idMap[normGo] = id;
            }
          }

          if (cover) {
            if (id) imgMap[id] = cover;
            if (normGo) imgMap[normGo] = cover;
          }

          if (Array.isArray(go.items)) {
            go.items.forEach((v: any) => {
              const vImg = v.image || cover;

              const variantLabel = cleanDisplayText(
                v.label || v.name || v.title || ""
              );

              const fullLabel = variantLabel || goTitle;
              const normFull = normalizeKey(fullLabel);

              if (v.id) {
                if (fullLabel) {
                  titleMap[`item_${v.id}`] = fullLabel;
                }

                if (id) {
                  idMap[`item_${v.id}`] = id;
                }
              }

              if (vImg && v.id) {
                imgMap[v.id] = vImg;
              }

              if (vImg && normFull) {
                imgMap[normFull] = vImg;
              }

              if (id && normFull) {
                idMap[normFull] = id;
              }
            });
          }
        });

        shopList.forEach((item: any) => {
          const id = item.id;
          const rawImg = item.image || item.coverImage || "";

          const img =
            /^https?:\/\/(postimg\.cc|example\.com)(\/|$)/i.test(
              String(rawImg)
            )
              ? ""
              : String(rawImg);

          const sTitle = String(item.title || "").trim();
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

  const groupsMap = new Map<
    string,
    {
      title: string;
      goId?: string;
      isGo: boolean;
      items: ClaimRecord[];
    }
  >();

  claims.forEach((c: any) => {
    const safeTitle = getSafeClaimTitle(c, fallbackTitles);

    const parentPart = safeTitle.includes("—")
      ? safeTitle.split("—")[0].trim()
      : safeTitle;

    const normParent = normalizeKey(parentPart);
    const normGoTitle = normalizeKey(c.goTitle || "");

    const resolvedGoId =
      c.goId ||
      (c.itemId && fallbackGoIds[`item_${c.itemId}`]) ||
      (normGoTitle && fallbackGoIds[normGoTitle]) ||
      (normParent && fallbackGoIds[normParent]) ||
      undefined;

    const rawGroupTitle =
      c.source === "go"
        ? resolvedGoId && fallbackTitles[`go_${resolvedGoId}`]
          ? `GO: ${fallbackTitles[`go_${resolvedGoId}`]}`
          : c.goTitle
            ? `GO: ${c.goTitle}`
            : safeTitle.includes("—")
              ? `GO: ${parentPart}`
              : "GO: GROUP ORDERS"
        : "TIENDA (EN STOCK ECUADOR)";

    const key = resolvedGoId || rawGroupTitle;

    if (!groupsMap.has(key)) {
      groupsMap.set(key, {
        title: rawGroupTitle,
        goId: resolvedGoId,
        isGo: c.source === "go",
        items: [],
      });
    }

    groupsMap.get(key)!.items.push(c);
  });

  const groupedSections = Array.from(groupsMap.values());

  const totalAmount = claims.reduce(
    (acc, c) => acc + Number(c.totalPrice || 0),
    0
  );

  const totalPending = claims.reduce(
    (acc, c) =>
      acc +
      Math.max(
        0,
        Number(c.totalPrice || 0) - Number(c.amountPaid || 0)
      ),
    0
  );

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

  return (
    <div className="space-y-5">
      {groupedSections.map((group, idx) => {
        const groupPending = group.items.reduce(
          (acc, it) =>
            acc +
            Math.max(
              0,
              Number(it.totalPrice || 0) -
                Number(it.amountPaid || 0)
            ),
          0
        );

        return (
          <div
            key={idx}
            className="border border-[#eaeaea] bg-white rounded-3xl overflow-hidden"
          >
            <div className="bg-[#fafafa] border-b border-[#eaeaea] px-4 py-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Package className="w-4 h-4 text-[#e89bb9]" />

                <span className="text-xs font-extrabold uppercase tracking-wider text-[#141414]">
                  {group.title} ({group.items.length}{" "}
                  {group.items.length === 1 ? "item" : "items"})
                </span>
              </div>

              <div className="flex items-center gap-2">
                <span
                  className={`text-[10px] font-extrabold uppercase px-2.5 py-0.5 rounded-full ${
                    groupPending <= 0
                      ? "bg-[#d7f3ea] text-[#1c5946]"
                      : "bg-[#f9d8e6] text-[#7a2648]"
                  }`}
                >
                  {groupPending <= 0
                    ? "Pagado"
                    : `Pendiente $${groupPending.toFixed(2)}`}
                </span>

                {group.isGo && (
                  <Link
                    href={group.goId ? `/gos/${group.goId}` : "/gos"}
                    className="bg-[#d8ecfa] hover:bg-[#c3e0f6] text-[#1e4e79] text-[10px] font-extrabold px-3 py-1 rounded-full inline-flex items-center gap-1 transition"
                  >
                    <span>
                      {group.goId ? "Sala del GO ♡" : "Ver GOs"}
                    </span>
                    <ExternalLink className="w-3 h-3" />
                  </Link>
                )}
              </div>
            </div>

            <div className="divide-y divide-[#f2f2f2]">
              {group.items.map((c: any) => {
                const total = Number(c.totalPrice || 0);
                const paid = Number(c.amountPaid || 0);
                const pending = Math.max(0, total - paid);

                const percent =
                  total > 0
                    ? Math.min(100, Math.round((paid / total) * 100))
                    : 100;

                const safeTitle = getSafeClaimTitle(
                  c,
                  fallbackTitles
                );

                const normFull = normalizeKey(safeTitle);

                const normParent = normalizeKey(
                  safeTitle.includes("—")
                    ? safeTitle.split("—")[0].trim()
                    : safeTitle
                );

                const rawImgSrc =
                  c.itemImage ||
                  c.image ||
                  c.coverImage ||
                  c.variantImage ||
                  c.productImage ||
                  fallbackImages[c.itemId] ||
                  fallbackImages[c.goId] ||
                  (group.goId ? fallbackImages[group.goId] : "") ||
                  fallbackImages[normFull] ||
                  fallbackImages[normParent] ||
                  "";

                const imgSrc =
                  /^https?:\/\/(postimg\.cc|example\.com)(\/|$)/i.test(
                    String(rawImgSrc)
                  )
                    ? ""
                    : String(rawImgSrc || "");

                const qty = Number(c.quantity ?? c.qty ?? 1) || 1;

                return (
                  <div
                    key={c.id}
                    className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="flex items-center gap-3.5 min-w-0 flex-1">
                      <div className="w-12 h-14 bg-[#fafafa] border border-[#eaeaea] rounded-xl flex items-center justify-center p-1 flex-shrink-0 overflow-hidden">
                        {imgSrc ? (
                          <img
                            src={imgSrc}
                            alt={safeTitle}
                            onError={(e) => {
                              const img = e.currentTarget;
                              const goFallback =
                                (c.goId && fallbackImages[c.goId]) ||
                                (group.goId &&
                                  fallbackImages[group.goId]) ||
                                "";

                              if (
                                !img.dataset.fallbackTried &&
                                goFallback &&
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
                          {c.source === "go" ? "GO" : "SHOP"}
                        </span>
                      </div>

                      <div className="min-w-0 flex-1 space-y-1">
                        <p className="text-xs sm:text-sm font-extrabold text-[#141414] truncate">
                          {safeTitle}
                        </p>

                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`${
                              c.source === "go"
                                ? "bg-[#f9d8e6] text-[#7a2648]"
                                : "bg-[#d7f3ea] text-[#1c5946]"
                            } text-[9px] font-bold uppercase px-2 py-0.5 rounded-full`}
                          >
                            {c.source === "go" ? "GO" : "SHOP"}
                          </span>

                          <span className="bg-[#d8ecfa] text-[#1e4e79] text-[9px] font-bold uppercase px-2 py-0.5 rounded-full">
                            {c.status}
                          </span>
                        </div>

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
                      </div>
                    </div>

                    <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 flex-shrink-0">
                      <div className="text-right">
                        <p className="text-sm font-extrabold text-[#141414]">
                          ${total.toFixed(2)} USD
                        </p>

                        <p className="text-[10px] text-[#888888]">
                          x{qty}
                        </p>
                      </div>

                      <div className="flex items-center gap-2">
                        {pending > 0 && (
                          <button
                            type="button"
                            onClick={onOpenPayment}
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
                );
              })}
            </div>
          </div>
        );
      })}

      <div className="border border-[#eaeaea] bg-[#fafafa] rounded-2xl p-4 flex flex-wrap items-center justify-between gap-4 text-xs">
        <div className="flex items-center gap-2 font-extrabold text-[#141414]">
          <ShoppingBag className="w-4 h-4 text-[#e89bb9]" />
          <span>Total de items: {claims.length}</span>
        </div>

        <div className="font-extrabold text-[#141414]">
          Total: ${totalAmount.toFixed(2)} USD
        </div>

        <div className="bg-[#f9d8e6] text-[#7a2648] font-extrabold px-3.5 py-1.5 rounded-full">
          Saldo pendiente: ${totalPending.toFixed(2)} USD
        </div>
      </div>
    </div>
  );
}
