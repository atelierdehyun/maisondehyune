"use client";

import React, { useEffect, useState } from "react";
import JoinerGoProposals from "@/components/JoinerGoProposals";
import Link from "next/link";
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

const FEATURED_GROUPS = [
  { code: "SKZ", name: "Stray Kids", accent: "hover:border-[#e89bb9]" },
  { code: "EN-", name: "ENHYPEN", accent: "hover:border-[#6ba5d6]" },
  { code: "TXT", name: "TXT", accent: "hover:border-[#68b89e]" },
  { code: "SVT", name: "SEVENTEEN", accent: "hover:border-[#e89bb9]" },
  { code: "ATEEZ", name: "ATEEZ", accent: "hover:border-[#6ba5d6]" },
  { code: "RIIZE", name: "RIIZE", accent: "hover:border-[#68b89e]" },
  { code: "aespa", name: "aespa", accent: "hover:border-[#e89bb9]" },
  { code: "NJZ", name: "NewJeans", accent: "hover:border-[#6ba5d6]" },
  { code: "IVE", name: "IVE", accent: "hover:border-[#68b89e]" },
  { code: "LSF", name: "LE SSERAFIM", accent: "hover:border-[#e89bb9]" },
  { code: "BND", name: "BOYNEXTDOOR", accent: "hover:border-[#6ba5d6]" },
  { code: "TWICE", name: "TWICE", accent: "hover:border-[#68b89e]" },
];

export default function HomePage() {
  const [activeSlide, setActiveSlide] = useState(0);
  const [liveGoImage, setLiveGoImage] = useState("");
  const [liveShopImage, setLiveShopImage] = useState("");

  useEffect(() => {
    fetch("/api/gos", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        const firstGo = (d?.gos || []).find((g: any) => g.coverImage);
        if (firstGo?.coverImage) setLiveGoImage(firstGo.coverImage);
      })
      .catch(() => {});

    fetch("/api/shop", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        const firstShop = (d?.items || []).find((i: any) => i.image);
        if (firstShop?.image) setLiveShopImage(firstShop.image);
      })
      .catch(() => {});
  }, []);

  const EDITORIAL_CARDS = [
    {
      id: 1,
      tag: "GO ABIERTO · CIERRA PRONTO",
      tagStyle: "badge-pink",
      title: "Group Orders Oficiales & Preórdenes Corea ♡",
      subtitle: "Preorden directa desde Weverse, JYP Shop y Makestar · Cupos limitados",
      image: liveGoImage,
      fallbackBg: "from-[#f9d8e6] via-[#fcebf2] to-[#e89bb9]/60",
      href: "/gos",
    },
    {
      id: 2,
      tag: "EN STOCK ECUADOR · ENTREGA INMEDIATA",
      tagStyle: "badge-mint",
      title: "Photocards POBs y Lucky Draws listos para envío ♡",
      subtitle: "Disponibles hoy mismo en bodega Ecuador · Despacho rápido",
      image: liveShopImage,
      fallbackBg: "from-[#d7f3ea] via-[#ebf9f4] to-[#68b89e]/50",
      href: "/tienda",
    },
    {
      id: 3,
      tag: "PROXY EN COREA · PEDIDOS A MEDIDA",
      tagStyle: "badge-sky",
      title: "¿Buscas algo en Weverse, Bunjang o Musinsa? Lo traemos por ti",
      subtitle: "Cotización personalizada sin complicaciones · Consolidación en Corea",
      image: "",
      fallbackBg: "from-[#d8ecfa] via-[#eef6fc] to-[#6ba5d6]/55",
      href: "/proxy",
    },
  ];

  const nextSlide = () => {
    setActiveSlide((prev) => (prev + 1) % EDITORIAL_CARDS.length);
  };

  const prevSlide = () => {
    setActiveSlide((prev) => (prev - 1 + EDITORIAL_CARDS.length) % EDITORIAL_CARDS.length);
  };

  return (
    <div className="bg-white text-[#141414]">
      {/* 1. CARRUSEL EDITORIAL DE 3 COLUMNAS */}
      <section className="max-w-7xl mx-auto px-4 sm:px-8 pt-6 pb-12 relative">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {EDITORIAL_CARDS.map((card, idx) => (
            <Link
              key={card.id}
              href={card.href}
              className={`group relative overflow-hidden border border-[#eaeaea] bg-gradient-to-br ${card.fallbackBg} aspect-[4/5] flex flex-col justify-end ${
                idx !== activeSlide ? "hidden md:flex" : "flex"
              }`}
            >
              {card.image && (
                <img
                  src={card.image}
                  alt={card.title}
                  onError={(e) => {
                    (e.currentTarget as HTMLImageElement).style.display = "none";
                  }}
                  className="absolute inset-0 w-full h-full object-cover object-center group-hover:scale-105 transition-transform duration-500"
                />
              )}
              <div
                className={`absolute inset-0 ${
                  card.image
                    ? "bg-gradient-to-t from-black/75 via-black/25 to-transparent"
                    : "bg-gradient-to-t from-[#141414]/70 via-transparent to-transparent"
                }`}
              />

              <div className="absolute top-4 left-4 z-10">
                <span
                  className={`${card.tagStyle} text-[10px] font-bold uppercase tracking-widest px-2.5 py-1`}
                >
                  {card.tag}
                </span>
              </div>

              <div className="relative z-10 p-6 text-white">
                <h2 className="text-lg sm:text-xl font-bold leading-snug mb-1.5 group-hover:underline">
                  {card.title}
                </h2>
                <p className="text-xs text-white/90 line-clamp-2">{card.subtitle}</p>
              </div>
            </Link>
          ))}
        </div>

        <div className="flex md:hidden items-center justify-between mt-4">
          <button
            onClick={prevSlide}
            className="p-2 border border-[#eaeaea] rounded-full hover:bg-[#fafafa]"
            aria-label="Anterior"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="text-xs text-[#666666] font-medium">
            0{activeSlide + 1} / 0{EDITORIAL_CARDS.length}
          </span>
          <button
            onClick={nextSlide}
            className="p-2 border border-[#eaeaea] rounded-full hover:bg-[#fafafa]"
            aria-label="Siguiente"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </section>
      <section className="border-y border-[#eaeaea] bg-[#fafafa]/60 py-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between mb-10 gap-3">
            <div>
              <p className="text-[11px] uppercase tracking-[0.18em] text-[#6ba5d6] font-bold mb-1">
                COMPRAS SEGURAS DESDE COREA
              </p>
              <h2 className="text-2xl font-bold tracking-tight">
                Tu Proxy y tienda K-pop en Ecuador
              </h2>
            </div>

            <div className="inline-flex items-center gap-2 bg-white border border-[#eaeaea] px-3.5 py-1.5 text-xs font-medium">
              <span>🇰🇷 COREA</span>
              <span className="text-[#888888]">→</span>
              <span>📦 BODEGA</span>
              <span className="text-[#888888]">→</span>
              <span>🇪🇨 TÚ</span>
            </div>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-6 text-center">
            <div className="bg-white border border-[#eaeaea] p-6 flex flex-col items-center">
              <div className="w-11 h-11 rounded-full bg-[#f9d8e6]/60 flex items-center justify-center mb-3 text-[#7a2648]">
                <ShoppingBag className="w-5 h-5" />
              </div>
              <span className="text-[10px] font-bold tracking-widest text-[#888888] mb-1">
                PASO 01
              </span>
              <h3 className="text-sm font-bold mb-1">Elige tu ítem o GO</h3>
              <p className="text-xs text-[#666666]">
                Reclama al instante en GOs abiertos o compra stock disponible.
              </p>
            </div>

            <div className="bg-white border border-[#eaeaea] p-6 flex flex-col items-center">
              <div className="w-11 h-11 rounded-full bg-[#d8ecfa]/70 flex items-center justify-center mb-3 text-[#1e4e79]">
                <Plane className="w-5 h-5" />
              </div>
              <span className="text-[10px] font-bold tracking-widest text-[#888888] mb-1">
                PASO 02
              </span>
              <h3 className="text-sm font-bold mb-1">Compramos en Corea</h3>
              <p className="text-xs text-[#666666]">
                Subimos pruebas reales (proofs) de cada compra y llegada a dirección KR.
              </p>
            </div>

            <div className="bg-white border border-[#eaeaea] p-6 flex flex-col items-center">
              <div className="w-11 h-11 rounded-full bg-[#d7f3ea]/70 flex items-center justify-center mb-3 text-[#1c5946]">
                <Warehouse className="w-5 h-5" />
              </div>
              <span className="text-[10px] font-bold tracking-widest text-[#888888] mb-1">
                PASO 03
              </span>
              <h3 className="text-sm font-bold mb-1">Llega a Bodega Ecuador</h3>
              <p className="text-xs text-[#666666]">
                Puedes acumular tus pedidos hasta por 30 días sin costo extra.
              </p>
            </div>

            <div className="bg-white border border-[#eaeaea] p-6 flex flex-col items-center">
              <div className="w-11 h-11 rounded-full bg-[#f9d8e6]/60 flex items-center justify-center mb-3 text-[#7a2648]">
                <PackageCheck className="w-5 h-5" />
              </div>
              <span className="text-[10px] font-bold tracking-widest text-[#888888] mb-1">
                PASO 04
              </span>
              <h3 className="text-sm font-bold mb-1">Envío a tu puerta</h3>
              <p className="text-xs text-[#666666]">
                Solicita tu despacho individual o compartido desde tu Joiner Desk.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-8">
            <Link
              href="/info"
              className="bg-white border border-[#eaeaea] hover:border-[#141414] px-6 py-4 flex items-center justify-between text-xs font-bold uppercase tracking-wider transition-colors"
            >
              <span>Reglas, tiempos de bodega y cuentas bancarias</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              href="/cuenta"
              className="bg-white border border-[#eaeaea] hover:border-[#141414] px-6 py-4 flex items-center justify-between text-xs font-bold uppercase tracking-wider transition-colors"
            >
              <span>Ingresar a mi Joiner Desk (Ver mis pedidos y pagos)</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </section>

      <section className="max-w-7xl mx-auto px-4 sm:px-8 py-12">
        <div className="border border-[#eaeaea] bg-gradient-to-r from-[#fafafa] via-[#d8ecfa]/25 to-[#f9d8e6]/25 p-7 sm:p-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="space-y-2 max-w-xl">
            <span className="badge-sky text-[10px] font-bold uppercase tracking-widest px-2.5 py-1 inline-block">
              COTIZACIÓN RÁPIDA · PROXY COREA
            </span>
            <h2 className="text-xl sm:text-2xl font-bold">
              ¿No encuentras el álbum, lightstick o merch que buscas?
            </h2>
            <p className="text-xs sm:text-sm text-[#666666]">
              Pega el enlace de Weverse, Musinsa, Bunjang o sube una foto del producto. Te
              cotizamos el precio puesto en Ecuador sin compromisos.
            </p>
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
            Solicitar Cotización
          </Link>
        </div>
      </section>
      <section className="max-w-7xl mx-auto px-4 sm:px-8 py-6">
        <div className="flex items-end justify-between mb-6">
          <div>
            <p className="text-[10px] uppercase tracking-[0.18em] text-[#888888] font-bold">
              COLECCIONES POR ARTISTA
            </p>
            <h2 className="text-xl sm:text-2xl font-bold mt-0.5">Explora por Grupo ♡</h2>
          </div>
          <Link
            href="/tienda"
            className="border border-[#eaeaea] hover:border-[#141414] rounded-full px-4 py-1.5 text-[11px] font-bold uppercase tracking-wider flex items-center gap-1.5 transition-colors"
          >
            <span>Ver todo</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3">
          {FEATURED_GROUPS.map((group) => (
            <Link
              key={group.name}
              href={`/tienda?grupo=${encodeURIComponent(group.name)}`}
              className={`border border-[#eaeaea] ${group.accent} bg-white py-5 px-3 text-center transition-all hover:shadow-sm group`}
            >
              <p className="text-base font-extrabold tracking-tight text-[#141414] group-hover:scale-105 transition-transform">
                {group.code}
              </p>
              <p className="text-[10px] uppercase tracking-widest text-[#777777] mt-1">
                {group.name}
              </p>
            </Link>
          ))}
        </div>
      </section>

      <section className="max-w-7xl mx-auto px-4 sm:px-8 py-12 border-t border-[#eaeaea]">
        <JoinerGoProposals joinerName="Joiner" joinerCode="HYU" />
      </section>

      <section className="max-w-7xl mx-auto px-4 sm:px-8 py-14 space-y-14">
        <div>
          <div className="flex items-end justify-between mb-6 border-b border-[#eaeaea] pb-4">
            <div>
              <span className="badge-pink text-[10px] font-bold uppercase tracking-widest px-2 py-0.5">
                PREÓRDENES EN CURSO
              </span>
              <h2 className="text-xl sm:text-2xl font-bold mt-1.5">
                Group Orders Abiertos ♡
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

          <div className="bg-[#fafafa] border border-[#eaeaea] p-8 text-center space-y-3">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#7a2648] bg-[#f9d8e6] px-3 py-1 rounded-full">
              <Clock className="w-3.5 h-3.5" />
              <span>Reclama tu cupo en segundos sin esperar confirmación manual</span>
            </div>
            <p className="text-sm text-[#555555] max-w-lg mx-auto">
              Explora todos los GOs activos separados por grupo, revisa fechas límite y
              accede a la sala privada de cada pedido una vez que hagas tu claim.
            </p>
            <div className="pt-2">
              <Link
                href="/gos"
                className="inline-flex items-center gap-2 bg-[#141414] text-white text-xs font-bold uppercase tracking-widest px-6 py-3 hover:bg-[#333333] transition-colors"
              >
                <span>Ir a Group Orders</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </div>
        </div>

        <div>
          <div className="flex items-end justify-between mb-6 border-b border-[#eaeaea] pb-4">
            <div>
              <span className="badge-mint text-[10px] font-bold uppercase tracking-widest px-2 py-0.5">
                ENTREGA INMEDIATA ECUADOR
              </span>
              <h2 className="text-xl sm:text-2xl font-bold mt-1.5">
                Photocards y Merch en Stock ♡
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

          <div className="bg-[#fafafa] border border-[#eaeaea] p-8 text-center space-y-3">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1c5946] bg-[#d7f3ea] px-3 py-1 rounded-full">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Catálogo estilo Pocamarket con filtro por grupo e integrante</span>
            </div>
            <p className="text-sm text-[#555555] max-w-lg mx-auto">
              Todo lo disponible aquí ya se encuentra en Ecuador listo para enviarse o
              guardarse en tu bodega. Guarda tus favoritas en tu Wishlist.
            </p>
            <div className="pt-2 flex flex-wrap justify-center gap-3">
              <Link
                href="/tienda"
                className="inline-flex items-center gap-2 bg-[#141414] text-white text-xs font-bold uppercase tracking-widest px-6 py-3 hover:bg-[#333333] transition-colors"
              >
                <span>Explorar Catálogo</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                href="/tienda?vista=wishlist"
                className="inline-flex items-center gap-2 bg-white border border-[#eaeaea] hover:border-[#141414] text-xs font-bold uppercase tracking-widest px-6 py-3 transition-colors"
              >
                <Heart className="w-3.5 h-3.5 text-[#e89bb9]" />
                <span>Mi Wishlist</span>
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
