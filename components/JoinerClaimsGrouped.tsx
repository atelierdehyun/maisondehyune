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

function getSafeClaimTitle(c: any, fallbackTitles: Record<string, string> = {}): string {
  const raw = String(c.itemTitle || "").trim();
  const isBrokenTitle = !raw || /^[\s—\-()0]+$/.test(raw);

  if (!isBrokenTitle) return raw;

  const catalogFull =
    (c.itemId && fallbackTitles[`item_${c.itemId}`]) ||
    (c.goId && fallbackTitles[`go_${c.goId}`]) ||
    "";

  if (catalogFull) return catalogFull;

  const base =
    c.goTitle ||
    c.title ||
    c.productTitle ||
    c.name ||
    c.album ||
    (c.source === "go" ? "Group Order" : "Producto Shop");
  const detail = c.member || c.variant || c.label || c.version || c.option || "";

  return detail ? `${base} — ${detail}` : base;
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
        const [goRes, shopRes] = await Promise.all([
          fetch("/api/gos", { cache: "no-store" }).catch(() => null),
          fetch("/api/shop", { cache: "no-store" }).catch(() => null),
        ]);

        const imgMap: Record<string, string> = {};
        const titleMap: Record<string, string> = {};
        const idMap: Record<string, string> = {};

        if (goRes && goRes.ok) {
          const goData = await goRes.json();
          const gosList: any[] = Array.isArray(goData) ? goData : goData.gos || [];

          gosList.forEach((go: any) => {
            const id = go.id || go.goId;
            const cover = go.coverImage || go.image || "";
            const goTitle = String(go.title || "").trim();

            if (id && goTitle) {
              titleMap[`go_${id}`] = goTitle;
              idMap[goTitle.toUpperCase()] = id;
            }
            if (cover) {
              if (id) imgMap[id] = cover;
              if (goTitle) imgMap[goTitle.toUpperCase()] = cover;
            }

            if (Array.isArray(go.items)) {
              go.items.forEach((v: any) => {
                const vImg = v.image || cover;
                const fullLabel =
                  goTitle && v.label ? `${goTitle} — ${v.label}` : v.label || goTitle;

                if (v.id) {
                  if (fullLabel) titleMap[`item_${v.id}`] = fullLabel;
                  if (id) idMap[`item_${v.id}`] = id;
                }
                if (vImg && v.id) imgMap[v.id] = vImg;
                if (vImg && fullLabel) imgMap[fullLabel.trim().toUpperCase()] = vImg;
              });
            }
          });
        }

        if (shopRes && shopRes.ok) {
          const shopData = await shopRes.json();
          const shopList: any[] = Array.isArray(shopData)
            ? shopData
            : shopData.shopItems || shopData.items || [];

          shopList.forEach((item: any) => {
            const id = item.id;
            const img = item.image || item.coverImage || "";
            const sTitle = String(item.title || "").trim();

            if (id && sTitle) titleMap[`item_${id}`] = sTitle;
            if (img) {
              if (id) imgMap[id] = img;
              if (sTitle) imgMap[sTitle.toUpperCase()] = img;
            }
          });
        }

        if (active) {
          setFallbackImages(imgMap);
          setFallbackTitles(titleMap);
          setFallbackGoIds(idMap);
        }
      } catch {}
    };

    loadCatalogData();
    return () => {
      active = false;
    };
  }, []);

  const groupsMap = new Map<string, { title: string; goId?: string; items: ClaimRecord[] }>();

  claims.forEach((c: any) => {
    const safeTitle = getSafeClaimTitle(c, fallbackTitles);
    const resolvedGoId =
      c.goId ||
      (c.itemId && fallbackGoIds[`item_${c.itemId}`]) ||
      (c.goTitle && fallbackGoIds[String(c.goTitle).trim().toUpperCase()]) ||
      (safeTitle.includes("—") &&
        fallbackGoIds[safeTitle.split("—")[0].trim().toUpperCase()]) ||
      undefined;

    const rawGroupTitle =
      c.source === "go"
        ? resolvedGoId && fallbackTitles[`go_${resolvedGoId}`]
          ? `GO: ${fallbackTitles[`go_${resolvedGoId}`]}`
          : c.goTitle
          ? `GO: ${c.goTitle}`
          : safeTitle.includes("—")
          ? `GO: ${safeTitle.split("—")[0].trim()}`
          : "GO: GROUP ORDERS"
        : "TIENDA (EN STOCK ECUADOR)";

    const key = resolvedGoId || rawGroupTitle;
    if (!groupsMap.has(key)) {
      groupsMap.set(key, {
        title: rawGroupTitle,
        goId: resolvedGoId,
        items: [],
      });
    }
    groupsMap.get(key)!.items.push(c);
  });

  const groupedSections = Array.from(groupsMap.values());
  const totalAmount = claims.reduce((acc, c) => acc + Number(c.totalPrice || 0), 0);
  const totalPending = claims.reduce(
    (acc, c) => acc + Math.max(0, Number(c.totalPrice || 0) - Number(c.amountPaid || 0)),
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
          (acc, it) => acc + Math.max(0, Number(it.totalPrice || 0) - Number(it.amountPaid || 0)),
          0
        );


        return (
          <div key={idx} className="border border-[#eaeaea] bg-white rounded-3xl overflow-hidden">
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
                  {groupPending <= 0 ? "Pagado" : `Pendiente $${groupPending.toFixed(2)}`}
                </span>

                {group.goId && (
                  <Link
                    href={`/gos/${group.goId}`}
                    className="text-[11px] font-bold text-[#1e4e79] hover:underline flex items-center gap-1"
                  >
                    <span>Sala del GO</span>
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
                  total > 0 ? Math.min(100, Math.round((paid / total) * 100)) : 100;
                const safeTitle = getSafeClaimTitle(c, fallbackTitles);
                const titleKey = safeTitle.trim().toUpperCase();
                const parentKey = safeTitle.includes("—")
                  ? safeTitle.split("—")[0].trim().toUpperCase()
                  : titleKey;

                                const imgSrc =
                  c.itemImage ||
                  c.image ||
                  c.coverImage ||
                  fallbackImages[c.itemId] ||
                  fallbackImages[c.goId] ||
                  (group.goId ? fallbackImages[group.goId] : "") ||
                  fallbackImages[titleKey] ||
                  fallbackImages[parentKey] ||
                  "";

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
                              (e.currentTarget as HTMLImageElement).style.display = "none";
                            }}
                            className="w-full h-full object-contain"
                          />
                        ) : (
                          <span className="text-[9px] font-extrabold text-[#7a2648]">
                            {c.source === "go" ? "GO" : "SHOP"}
                          </span>
                        )}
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
                            Abonado ${paid.toFixed(2)} de ${total.toFixed(2)}
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 flex-shrink-0">
                      <div className="text-right">
                        <p className="text-sm font-extrabold text-[#141414]">
                          ${total.toFixed(2)} USD
                        </p>
                        <p className="text-[10px] text-[#888888]">x{qty}</p>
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
