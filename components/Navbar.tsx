"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  User,
  Search,
  Heart,
  ShoppingBag,
  ChevronDown,
  Menu,
  X,
  Sparkles,
} from "lucide-react";

const KPOP_GROUPS = [
  "Stray Kids",
  "ENHYPEN",
  "TXT",
  "SEVENTEEN",
  "ATEEZ",
  "RIIZE",
  "aespa",
  "NewJeans",
  "IVE",
  "LE SSERAFIM",
  "BOYNEXTDOOR",
  "ZEROBASEONE",
  "TWICE",
  "BTS",
];

export default function Navbar() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [groupsDropdownOpen, setGroupsDropdownOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  return (
    <header className="sticky top-0 z-50 w-full bg-white border-b border-[#eaeaea]">
      {/* Barra superior de anuncios en degradado suave celeste -> menta -> rosa */}
      <div className="w-full bg-gradient-to-r from-[#d8ecfa] via-[#d7f3ea] to-[#f9d8e6] text-[#141414] text-[11px] sm:text-xs py-2 px-4 text-center font-medium tracking-wide">
        <span>
          Envíos seguros a todo Ecuador (Quito $3.50 · Provincia $6.50 · Selva $7.50) ♡ Compras 100% originales en Corea
        </span>
      </div>

      {/* Fila principal del Header (Estilo Krazzy) */}
      <div className="max-w-7xl mx-auto px-4 sm:px-8 h-16 sm:h-20 flex items-center justify-between">
        {/* Izquierda: Lema en desktop / Botón menú en móvil */}
        <div className="flex items-center flex-1">
          <button
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="lg:hidden p-2 -ml-2 text-[#141414] hover:opacity-70"
            aria-label="Abrir menú"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
          <p className="hidden lg:block text-[11px] uppercase tracking-[0.18em] text-[#666666] font-medium">
            TU ESPACIO PARA COLECCIONAR K-POP ♡
          </p>
        </div>

        {/* Centro: Logo Editorial */}
        <div className="flex-shrink-0 text-center">
          <Link
            href="/"
            className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#141414] flex items-center justify-center gap-1.5"
          >
            <span>hyuneatelier</span>
            <span className="text-[#e89bb9] text-xl">♡</span>
          </Link>
        </div>

        {/* Derecha: Iconos de acción */}
        <div className="flex items-center justify-end gap-3 sm:gap-5 flex-1">
          <button
            onClick={() => setSearchOpen(!searchOpen)}
            className="p-1.5 text-[#141414] hover:text-[#6ba5d6] transition-colors"
            title="Buscar álbumes, photocards o grupos"
          >
            <Search className="w-5 h-5 stroke-[1.75]" />
          </button>

          <Link
            href="/cuenta"
            className="p-1.5 text-[#141414] hover:text-[#e89bb9] transition-colors flex items-center gap-1.5"
            title="Mi Espacio (Joiner Desk)"
          >
            <User className="w-5 h-5 stroke-[1.75]" />
            <span className="hidden xl:inline text-xs font-medium">Mi Cuenta</span>
          </Link>

          <Link
            href="/tienda?vista=wishlist"
            className="p-1.5 text-[#141414] hover:text-[#e89bb9] transition-colors relative"
            title="Mi Wishlist"
          >
            <Heart className="w-5 h-5 stroke-[1.75]" />
          </Link>

          <Link
            href="/cuenta?tab=claims"
            className="p-1.5 text-[#141414] hover:text-[#68b89e] transition-colors relative"
            title="Mis Claims y Pedidos"
          >
            <ShoppingBag className="w-5 h-5 stroke-[1.75]" />
          </Link>
        </div>
      </div>

      {/* Barra de búsqueda desplegable */}
      {searchOpen && (
        <div className="border-t border-[#eaeaea] bg-[#fafafa] px-4 py-3">
          <form
            action="/tienda"
            className="max-w-2xl mx-auto flex items-center gap-2"
          >
            <input
              type="text"
              name="q"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar por grupo, integrante, álbum o photocard..."
              className="w-full bg-white border border-[#dcdcdc] px-4 py-2 text-sm focus:outline-none focus:border-[#6ba5d6]"
              autoFocus
            />
            <button
              type="submit"
              className="bg-[#141414] text-white text-xs uppercase tracking-wider px-5 py-2.5 font-medium hover:bg-[#333333]"
            >
              Buscar
            </button>
          </form>
        </div>
      )}

      {/* Menú de navegación inferior en Desktop */}
      <nav className="hidden lg:block border-t border-[#f2f2f2] bg-white">
        <ul className="max-w-5xl mx-auto px-8 h-11 flex items-center justify-center gap-9 text-xs font-semibold tracking-[0.12em] uppercase text-[#141414]">
          <li>
            <Link href="/" className="hover:text-[#e89bb9] transition-colors">
              INICIO
            </Link>
          </li>

          <li>
            <Link
              href="/tienda"
              className="hover:text-[#68b89e] transition-colors flex items-center gap-1.5"
            >
              <span>TIENDA (EN STOCK)</span>
              <span className="badge-mint text-[9px] px-1.5 py-0.5 rounded-sm font-bold">
                ECUADOR
              </span>
            </Link>
          </li>

          {/* Menú desplegable de Grupos */}
          <li
            className="relative"
            onMouseEnter={() => setGroupsDropdownOpen(true)}
            onMouseLeave={() => setGroupsDropdownOpen(false)}
          >
            <Link
              href="/gos"
              className="hover:text-[#6ba5d6] transition-colors flex items-center gap-1 py-3"
            >
              <span>GROUP ORDERS (GOs)</span>
              <ChevronDown className="w-3.5 h-3.5" />
            </Link>

            {groupsDropdownOpen && (
              <div className="absolute left-1/2 -translate-x-1/2 top-full w-[440px] bg-white border border-[#eaeaea] shadow-lg p-5 grid grid-cols-2 gap-x-6 gap-y-2 z-50">
                <div className="col-span-2 pb-2 mb-1 border-b border-[#f0f0f0] flex items-center justify-between">
                  <span className="text-[10px] tracking-widest text-[#888888]">
                    FILTRAR GOs POR GRUPO
                  </span>
                  <Link
                    href="/gos"
                    className="text-[10px] text-[#6ba5d6] hover:underline font-bold"
                  >
                    VER TODOS LOS GOs →
                  </Link>
                </div>
                {KPOP_GROUPS.map((group) => (
                  <Link
                    key={group}
                    href={`/gos?grupo=${encodeURIComponent(group)}`}
                    className="text-xs font-normal normal-case tracking-normal text-[#333333] hover:text-[#141414] hover:bg-[#f9d8e6]/30 px-2 py-1 rounded transition-colors"
                  >
                    {group}
                  </Link>
                ))}
              </div>
            )}
          </li>

          <li>
            <Link href="/proxy" className="hover:text-[#6ba5d6] transition-colors">
              PROXY EN COREA
            </Link>
          </li>

          <li>
            <Link href="/info" className="hover:text-[#e89bb9] transition-colors">
              INFO, REGLAS Y CUENTAS
            </Link>
          </li>
        </ul>
      </nav>

      {/* Menú móvil desplegable */}
      {mobileMenuOpen && (
        <div className="lg:hidden bg-white border-t border-[#eaeaea] px-6 py-5 space-y-4">
          <div className="flex flex-col space-y-3 text-xs font-semibold uppercase tracking-widest">
            <Link href="/" onClick={() => setMobileMenuOpen(false)}>
              INICIO
            </Link>
            <Link href="/tienda" onClick={() => setMobileMenuOpen(false)}>
              TIENDA (STOCK EN ECUADOR)
            </Link>
            <Link href="/gos" onClick={() => setMobileMenuOpen(false)}>
              GROUP ORDERS (TODOS LOS GOs)
            </Link>
            <Link href="/proxy" onClick={() => setMobileMenuOpen(false)}>
              PROXY EN COREA
            </Link>
            <Link href="/info" onClick={() => setMobileMenuOpen(false)}>
              INFO, REGLAS Y CUENTAS BANCARIAS
            </Link>
            <Link
              href="/cuenta"
              onClick={() => setMobileMenuOpen(false)}
              className="text-[#e89bb9] pt-2 border-t border-[#f0f0f0] flex items-center gap-1.5"
            >
              <Sparkles className="w-4 h-4" />
              <span>MI ESPACIO (JOINER DESK)</span>
            </Link>
          </div>
        </div>
      )}
    </header>
  );
}
