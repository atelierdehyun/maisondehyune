"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  DEFAULT_SITE_SETTINGS,
  fetchSiteSettings,
  SiteSettings,
} from "@/lib/siteSettings";
import {
  ChevronLeft,
  ChevronRight,
  ArrowRight,
  ShoppingBag,
  Plane,
  Warehouse,
  PackageCheck,
  Sparkles,
  Clock,
  Heart,
} from "lucide-react";
import JoinerGoProposals from "@/components/JoinerGoProposals";

const TAG_STYLES = ["badge-pink", "badge-mint", "badge-sky"];

function resolveImage(obj: any): string {
  if (!obj) return "";
  return (
    obj.coverImage ||
    obj.imagen ||
    obj.image ||
    obj.imageUrl ||
    obj.image_url ||
    obj.foto ||
    (Array.isArray(obj.images) ? obj.images[0] : "") ||
    ""
  );
}

export default function HomePage() {
  const [settings, setSettings] = useState<SiteSettings>(DEFAULT_SITE_SETTINGS);
  const [activeSlide, setActiveSlide] = useState(0);
  const [previewGos, setPreviewGos] = useState<any[]>([]);
  const [previewShop, setPreviewShop] = useState<any[]>([]);
  const [loadingCatalog, setLoadingCatalog] = useState(true);

  useEffect(() => {
    let mounted = true;
    const loadAll = async () => {
      try {
        const [siteCfg, resGos, resShop] = await Promise.all([
          fetchSiteSettings(),
          fetch("/api/public/gos", { cache: "no-store" }),
          fetch("/api/datos-reales", { cache: "no-store" }),

        ]);

        if (!mounted) return;
        setSettings(siteCfg);

        if (resGos.ok) {
          const gData = await resGos.json();
          const rawGos = Array.isArray(gData) ? gData : gData.gos || [];
          const rawProds = Array.isArray(gData?.productos) ? gData.productos : [];

          const enrichedGos = rawGos.map((g: any) => {
            const directImg = resolveImage(g);
            const childProds = rawProds.filter(
              (p: any) => String(p.go_id) === String(g.id)
            );
            const childImg =
              childProds.map((p: any) => resolveImage(p)).find(Boolean) || "";
            const prices = childProds
              .map((p: any) => Number(p.precio || p.price || 0))
              .filter((n: number) => n > 0);
            const minPrice =
              prices.length > 0
                ? Math.min(...prices)
                : Array.isArray(g.items) && g.items.length > 0
                ? Math.min(...g.items.map((i: any) => Number(i.price) || 0))
                : 0;

            return {
              ...g,
              _img: directImg || childImg,
              _title: g.title || g.nombre || "Group Order",
              _group: g.group || g.grupo || "",
              _status: g.status || "Abierto",
              _minPrice: minPrice,
            };
          });

          const chosenIds = siteCfg.featuredGoIds || [];
          let selectedGos = [];
          if (chosenIds.length > 0) {
            selectedGos = chosenIds
              .map((id) => enrichedGos.find((g: any) => String(g.id) === String(id)))
              .filter(Boolean);
          } else {
            selectedGos = enrichedGos
              .filter((g: any) => String(g._status).toUpperCase() !== "HIDDEN")
              .slice(0, 5);
          }
          setPreviewGos(selectedGos.slice(0, 5));
        }

        if (resShop.ok) {
          const sData = await resShop.json();
          const rawShop = Array.isArray(sData)
            ? sData
            : sData.items || sData.shopItems || sData.productos || [];

          const enrichedShop = rawShop.map((it: any) => ({
            ...it,
            _img: resolveImage(it),
            _title: it.title || it.nombre || "Producto",
            _group: it.group || it.grupo || "",
            _member: Array.isArray(it.member)
              ? it.member.join(", ")
              : it.member || it.integrante || "",
            _category: it.category || it.categoria || "Stock",
            _price: Number(it.price || it.precio || 0),
          }));

          const chosenShopIds = siteCfg.featuredShopIds || [];
          let selectedShop = [];
          if (chosenShopIds.length > 0) {
            selectedShop = chosenShopIds
              .map((id) => enrichedShop.find((it: any) => String(it.id) === String(id)))
              .filter(Boolean);
          } else {
            selectedShop = enrichedShop
              .filter((it: any) => Number(it.stock ?? 1) > 0)
              .slice(0, 5);
          }
          setPreviewShop(selectedShop.slice(0, 5));
        }
      } catch {
      } finally {
        if (mounted) setLoadingCatalog(false);
      }
    };

    loadAll();
    return () => {
      mounted = false;
    };
  }, []);

  const slides = settings.heroSlides;

  useEffect(() => {
    if (!slides || slides.length <= 1) return;
    const timer = setInterval(() => {
      setActiveSlide((prev) => (prev + 1) % slides.length);
    }, 4000);
    return () => clearInterval(timer);
  }, [slides]);
  return (
    <div className="bg-white text-[#141414]">
      <section className="max-w-7xl mx-auto px-3 sm:px-8 pt-3 sm:pt-6 pb-8 sm:pb-12 relative">
        <div className="md:hidden relative overflow-hidden">
          <div
            className="flex transition-transform duration-700 ease-out"
            style={{ transform: `translateX(-${activeSlide * 100}%)` }}
          >
            {slides.map((card, idx) => {
              const badgeClass = TAG_STYLES[idx % TAG_STYLES.length];
              const fallbackImg =
                previewGos[idx]?._img ||
                previewGos[0]?._img ||
                previewShop[0]?._img ||
                "";
              const imgSrc =
                card.image && card.image.trim() !== "" && !card.image.includes("postimg.cc")
                  ? card.image
                  : fallbackImg;

              return (
                <Link
                  key={idx}
                  href={card.href || "/gos"}
                  className="w-full flex-shrink-0 relative overflow-hidden bg-gradient-to-br from-[#f9d8e6]/45 via-[#f6f6f6] to-[#d8ecfa]/45 border border-[#eaeaea] aspect-[4/5] block"
                >
                  {imgSrc && (
                    <img
                      src={imgSrc}
                      alt={card.title}
                      className="w-full h-full object-cover object-center"
                    />
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-transparent" />

                  <div className="absolute top-3 left-3">
                    <span
                      className={`${badgeClass} text-[9px] font-bold uppercase tracking-widest px-2.5 py-1 shadow-sm`}
                    >
                      {card.tag}
                    </span>
                  </div>

                  <div className="absolute top-3 right-3 bg-white/95 text-[#141414] text-[10px] font-extrabold px-2.5 py-1 rounded-full shadow-sm">
                    0{idx + 1} / 0{slides.length}
                  </div>

                  <div className="absolute bottom-0 left-0 right-0 p-5 text-white">
                    <h2 className="text-lg font-extrabold uppercase leading-tight mb-1">
                      {card.title}
                    </h2>
                    <p className="text-[11px] text-white/90 uppercase tracking-wide line-clamp-2">
                      {card.subtitle}
                    </p>
                  </div>
                </Link>
              );
            })}
          </div>

          <div className="flex items-center justify-center gap-1.5 mt-3">
            {slides.map((_, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => setActiveSlide(idx)}
                aria-label={`Slide ${idx + 1}`}
                className={`h-[3px] rounded-full transition-all duration-300 ${
                  idx === activeSlide ? "w-8 bg-[#6ba5d6]" : "w-5 bg-[#e2e2e2]"
                }`}
              />
            ))}
          </div>
        </div>
        <div className="hidden md:grid md:grid-cols-3 gap-5">
          {slides.map((card, idx) => {
            const badgeClass = TAG_STYLES[idx % TAG_STYLES.length];
            const fallbackImg =
              previewGos[idx]?._img ||
              previewGos[0]?._img ||
              previewShop[0]?._img ||
              "";
            const imgSrc =
              card.image && card.image.trim() !== "" && !card.image.includes("postimg.cc")
                ? card.image
                : fallbackImg;

            return (
              <Link
                key={idx}
                href={card.href || "/gos"}
                className="group relative overflow-hidden bg-gradient-to-br from-[#f9d8e6]/45 via-[#f6f6f6] to-[#d8ecfa]/45 border border-[#eaeaea] aspect-[4/5] block"
              >
                {imgSrc && (
                  <img
                    src={imgSrc}
                    alt={card.title}
                    className="w-full h-full object-cover object-center group-hover:scale-105 transition-transform duration-700"
                  />
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent" />

                <div className="absolute top-3.5 left-3.5">
                  <span
                    className={`${badgeClass} text-[10px] font-bold uppercase tracking-widest px-2.5 py-1 shadow-sm`}
                  >
                    {card.tag}
                  </span>
                </div>

                <div className="absolute bottom-0 left-0 right-0 p-6 text-white">
                  <h2 className="text-xl font-bold leading-snug mb-1.5 group-hover:underline">
                    {card.title}
                  </h2>
                  <p className="text-xs text-white/85 line-clamp-2">{card.subtitle}</p>
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      <section className="border-y border-[#eaeaea] bg-white py-8 sm:py-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-8">
          <div className="flex items-start sm:items-end justify-between mb-8 gap-3">
            <div>
              <p className="text-[10px] sm:text-[11px] uppercase tracking-[0.16em] text-[#888888] font-bold mb-1">
                COMPRAS SEGURAS DESDE COREA
              </p>
              <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight leading-tight">
                Tu Proxy y tienda K-pop en Ecuador
              </h2>
            </div>

            <div className="inline-flex items-center gap-1.5 bg-[#fafafa] border border-[#eaeaea] rounded-full px-3 py-1.5 text-[10px] sm:text-xs font-bold flex-shrink-0">
              <span>🇰🇷 COREA</span>
              <span className="text-[#888888]">→</span>
              <span>📦 BODEGA</span>
              <span className="text-[#888888]">→</span>
              <span>🇪🇨 TÚ</span>
            </div>
          </div>

          <div className="relative grid grid-cols-4 gap-2 sm:gap-6 text-center">
            <div className="absolute top-6 left-[12%] right-[12%] h-[1px] bg-[#eaeaea] z-0" />

            <div className="relative z-10 flex flex-col items-center">
              <div className="w-12 h-12 rounded-full bg-[#f9d8e6]/60 border border-white flex items-center justify-center mb-2.5 text-[#7a2648]">
                <ShoppingBag className="w-4 h-4 sm:w-5 sm:h-5" />
              </div>
              <span className="text-[9px] sm:text-[10px] font-bold tracking-widest text-[#888888] mb-0.5">
                STEP 01
              </span>
              <h3 className="text-[11px] sm:text-sm font-bold leading-snug">
                Elige tu ítem o GO
              </h3>
              <p className="hidden sm:block text-xs text-[#666666] mt-1">
                Reclama al instante en GOs abiertos o compra stock disponible.
              </p>
            </div>

            <div className="relative z-10 flex flex-col items-center">
              <div className="w-12 h-12 rounded-full bg-[#d8ecfa]/70 border border-white flex items-center justify-center mb-2.5 text-[#1e4e79]">
                <Plane className="w-4 h-4 sm:w-5 sm:h-5" />
              </div>
              <span className="text-[9px] sm:text-[10px] font-bold tracking-widest text-[#888888] mb-0.5">
                STEP 02
              </span>
              <h3 className="text-[11px] sm:text-sm font-bold leading-snug">
                Compramos en Corea
              </h3>
              <p className="hidden sm:block text-xs text-[#666666] mt-1">
                Subimos pruebas reales (proofs) de cada compra y llegada KR.
              </p>
            </div>

            <div className="relative z-10 flex flex-col items-center">
              <div className="w-12 h-12 rounded-full bg-[#d7f3ea]/70 border border-white flex items-center justify-center mb-2.5 text-[#1c5946]">
                <Warehouse className="w-4 h-4 sm:w-5 sm:h-5" />
              </div>
              <span className="text-[9px] sm:text-[10px] font-bold tracking-widest text-[#888888] mb-0.5">
                STEP 03
              </span>
              <h3 className="text-[11px] sm:text-sm font-bold leading-snug">
                Llega a Bodega EC
              </h3>
              <p className="hidden sm:block text-xs text-[#666666] mt-1">
                Acumula tus pedidos hasta por 30 días sin costo extra.
              </p>
            </div>

            <div className="relative z-10 flex flex-col items-center">
              <div className="w-12 h-12 rounded-full bg-[#f9d8e6]/60 border border-white flex items-center justify-center mb-2.5 text-[#7a2648]">
                <PackageCheck className="w-4 h-4 sm:w-5 sm:h-5" />
              </div>
              <span className="text-[9px] sm:text-[10px] font-bold tracking-widest text-[#888888] mb-0.5">
                STEP 04
              </span>
              <h3 className="text-[11px] sm:text-sm font-bold leading-snug">
                Envío a tu puerta
              </h3>
              <p className="hidden sm:block text-xs text-[#666666] mt-1">
                Solicita despacho individual o compartido desde tu Joiner Desk.
              </p>
            </div>
          </div>

          <div className="mt-6 bg-[#f7f8fa] rounded-xl py-3 px-4 text-center text-xs text-[#555555]">
            Acumula tus compras en bodega Ecuador hasta por{" "}
            <strong className="text-[#141414]">30 días sin costo extra</strong>
          </div>

          <div className="grid grid-cols-2 gap-3 mt-4">
            <Link
              href="/info"
              className="bg-white border border-[#eaeaea] hover:border-[#141414] rounded-xl px-4 py-3.5 flex items-center justify-between text-xs font-bold transition-colors"
            >
              <span>Reglas y Cuentas</span>
              <ArrowRight className="w-4 h-4 flex-shrink-0" />
            </Link>
            <Link
              href="/cuenta"
              className="bg-white border border-[#eaeaea] hover:border-[#141414] rounded-xl px-4 py-3.5 flex items-center justify-between text-xs font-bold transition-colors"
            >
              <span>Joiner Desk</span>
              <ArrowRight className="w-4 h-4 flex-shrink-0" />
            </Link>
          </div>
        </div>
      </section>
      <section className="max-w-7xl mx-auto px-4 sm:px-8 py-12">
        <div className="border border-[#eaeaea] bg-gradient-to-r from-[#fafafa] via-[#d8ecfa]/25 to-[#f9d8e6]/25 p-7 sm:p-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="space-y-2 max-w-xl">
            <span className="badge-sky text-[10px] font-bold uppercase tracking-widest px-2.5 py-1 inline-block">
              {settings.proxyBannerBadge}
            </span>
            <h2 className="text-xl sm:text-2xl font-bold">{settings.proxyBannerTitle}</h2>
            <p className="text-xs sm:text-sm text-[#666666]">{settings.proxyBannerSubtitle}</p>
            <div className="pt-1 flex items-center gap-2 text-[11px] font-bold tracking-wider text-[#1e4e79]">
              <span className="bg-[#d8ecfa] px-2 py-0.5">COREA</span>
              <span>→</span>
              <span className="bg-[#d7f3ea] text-[#1c5946] px-2 py-0.5">HYUNEATELIER</span>
              <span>→</span>
              <span className="bg-[#f9d8e6] text-[#7a2648] px-2 py-0.5">TÚ</span>
            </div>
          </div>

          <Link
            href="/proxy"
            className="bg-[#141414] text-white hover:bg-[#333333] text-xs font-bold uppercase tracking-widest px-7 py-4 rounded-full transition-colors flex-shrink-0"
          >
            {settings.proxyBannerCta}
          </Link>
        </div>
      </section>

      <section className="max-w-7xl mx-auto px-4 sm:px-8 py-8 space-y-16">
        <div>
          <div className="flex items-end justify-between mb-6 border-b border-[#eaeaea] pb-4">
            <div>
              <span className="badge-pink text-[10px] font-bold uppercase tracking-widest px-2 py-0.5">
                PREÓRDENES EN CURSO
              </span>
              <h2 className="text-xl sm:text-2xl font-bold mt-1.5">
                {settings.gosSectionTitle}
              </h2>
            </div>
            <Link
              href="/gos"
              className="text-xs font-bold uppercase tracking-wider text-[#141414] hover:text-[#e89bb9] flex items-center gap-1"
            >
              <span>Ver todos los GOs</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          {loadingCatalog ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
              {[1, 2, 3, 4, 5].map((n) => (
                <div
                  key={n}
                  className="aspect-[3/4] bg-[#fafafa] border border-[#eaeaea] animate-pulse"
                />
              ))}
            </div>
          ) : previewGos.length === 0 ? (
            <div className="bg-[#fafafa] border border-[#eaeaea] p-8 text-center space-y-3">
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#7a2648] bg-[#f9d8e6] px-3 py-1 rounded-full">
                <Clock className="w-3.5 h-3.5" />
                <span>Explora nuestros Group Orders disponibles</span>
              </div>
              <div>
                <Link
                  href="/gos"
                  className="inline-flex items-center gap-2 bg-[#141414] text-white text-xs font-bold uppercase tracking-widest px-6 py-3"
                >
                  <span>Ir a Group Orders</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
              {previewGos.map((go) => (
                <Link
                  key={go.id}
                  href="/gos"
                  className="group border border-[#eaeaea] hover:border-[#141414] bg-white flex flex-col transition-all"
                >
                  <div className="relative aspect-[4/5] bg-gradient-to-br from-[#f9d8e6]/30 to-[#fafafa] overflow-hidden">
                    {go._img && (
                      <img
                        src={go._img}
                        alt={go._title}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                      />
                    )}
                    <span className="badge-pink absolute top-2.5 left-2.5 text-[9px] font-bold uppercase tracking-wider px-2 py-0.5">
                      {go._status}
                    </span>
                  </div>
                  <div className="p-3.5 flex-1 flex flex-col justify-between gap-2">
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-wider text-[#888888]">
                        {go._group}
                      </p>
                      <h3 className="text-xs font-bold text-[#141414] line-clamp-2 mt-0.5 group-hover:underline">
                        {go._title}
                      </h3>
                    </div>
                    <p className="text-xs font-extrabold text-[#7a2648]">
                      {go._minPrice > 0
                        ? `Desde $${Number(go._minPrice).toFixed(2)}`
                        : "Ver cupos →"}
                    </p>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>

        <div>
          <div className="flex items-end justify-between mb-6 border-b border-[#eaeaea] pb-4">
            <div>
              <span className="badge-mint text-[10px] font-bold uppercase tracking-widest px-2 py-0.5">
                ENTREGA INMEDIATA ECUADOR
              </span>
              <h2 className="text-xl sm:text-2xl font-bold mt-1.5">
                {settings.shopSectionTitle}
              </h2>
            </div>
            <Link
              href="/tienda"
              className="text-xs font-bold uppercase tracking-wider text-[#141414] hover:text-[#68b89e] flex items-center gap-1"
            >
              <span>Ir a la tienda</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          {loadingCatalog ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
              {[1, 2, 3, 4, 5].map((n) => (
                <div
                  key={n}
                  className="aspect-[3/4] bg-[#fafafa] border border-[#eaeaea] animate-pulse"
                />
              ))}
            </div>
          ) : previewShop.length === 0 ? (
            <div className="bg-[#fafafa] border border-[#eaeaea] p-8 text-center space-y-3">
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1c5946] bg-[#d7f3ea] px-3 py-1 rounded-full">
                <Sparkles className="w-3.5 h-3.5" />
                <span>Explora nuestro catálogo disponible en Ecuador</span>
              </div>
              <div className="pt-2 flex flex-wrap justify-center gap-3">
                <Link
                  href="/tienda"
                  className="inline-flex items-center gap-2 bg-[#141414] text-white text-xs font-bold uppercase tracking-widest px-6 py-3"
                >
                  <span>Explorar Catálogo</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
                <Link
                  href="/tienda?vista=wishlist"
                  className="inline-flex items-center gap-2 bg-white border border-[#eaeaea] text-xs font-bold uppercase tracking-widest px-6 py-3"
                >
                  <Heart className="w-3.5 h-3.5 text-[#e89bb9]" />
                  <span>Mi Wishlist</span>
                </Link>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
              {previewShop.map((item) => (
                <Link
                  key={item.id}
                  href="/tienda"
                  className="group border border-[#eaeaea] hover:border-[#141414] bg-white flex flex-col transition-all"
                >
                  <div className="relative aspect-[4/5] bg-gradient-to-br from-[#d7f3ea]/30 to-[#fafafa] overflow-hidden">
                    {item._img && (
                      <img
                        src={item._img}
                        alt={item._title}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                      />
                    )}
                    <span className="badge-mint absolute top-2.5 left-2.5 text-[9px] font-bold uppercase tracking-wider px-2 py-0.5">
                      {item._category}
                    </span>
                  </div>
                  <div className="p-3.5 flex-1 flex flex-col justify-between gap-2">
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-wider text-[#888888]">
                        {item._group} {item._member ? `· ${item._member}` : ""}
                      </p>
                      <h3 className="text-xs font-bold text-[#141414] line-clamp-2 mt-0.5 group-hover:underline">
                        {item._title}
                      </h3>
                    </div>
                    <p className="text-xs font-extrabold text-[#1c5946]">
                      ${item._price.toFixed(2)}
                    </p>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>

        <JoinerGoProposals />
      </section>
    </div>
  );
}
