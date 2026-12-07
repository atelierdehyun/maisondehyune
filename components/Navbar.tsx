"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { onAuthStateChanged } from "firebase/auth";
import { firebaseAuth } from "@/lib/firebaseClient";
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
  "EVAN",
  "BOYNEXTDOOR",
  "ZEROBASEONE",
  "BTS",
];

export default function Navbar() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [groupsDropdownOpen, setGroupsDropdownOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [isAdmin, setIsAdmin] = useState(false);

  useEffect(() => {
    return onAuthStateChanged(firebaseAuth, (user) => {
      setIsAdmin(user?.email?.toLowerCase() === "liahwang1852@gmail.com");
    });
  }, []);
  return (
    <header className="sticky top-0 z-50 w-full bg-white border-b border-[#eaeaea]">
      <div className="w-full bg-gradient-to-r from-[#d8ecfa] via-[#d7f3ea] to-[#f9d8e6] text-[#141414] text-[11px] sm:text-xs py-2 px-4 text-center font-medium tracking-wide">
        <span>
          Envíos seguros a todo Ecuador (Quito $3.50 · Provincia $6.50 · Selva $7.50) ♡ Compras 100% originales en Corea
        </span>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-8 h-16 sm:h-20 flex items-center justify-between">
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

        <div className="flex-shrink-0 text-center">
          <Link
            href="/"
            className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#141414] flex items-center justify-center gap-1.5"
          >
            <span>hyuneatelier</span>
            <span className="text-[#e89bb9] text-xl">♡</span>
          </Link>
        </div>

        <div className="flex items-center justify-end gap-3 sm:gap-5 flex-1">
          <button
            onClick={() => setSearchOpen(!searchOpen)}
            className="p-1.5 text-[#141414] hover:text-[#6ba5d6] transition-colors"
            title="Buscar"
          >
            <Search className="w-5 h-5 stroke-[1.75]" />
          </button>

          {isAdmin && (
            <Link
              href="/admin"
              className="bg-[#141414] text-white text-[10px] font-extrabold uppercase tracking-wider px-3 py-1.5 hover:bg-[#333333]"
            >
              ADMIN
            </Link>
          )}

          <Link
            href="/cuenta"
            className="p-1.5 text-[#141414] hover:text-[#e89bb9] transition-colors flex items-center gap-1.5"
            title="Mi Espacio"
          >
            <User className="w-5 h-5 stroke-[1.75]" />
            <span className="hidden xl:inline text-xs font-medium">Mi Cuenta</span>
          </Link>

          <Link
            href="/tienda?vista=wishlist"
            className="p-1.5 text-[#141414] hover:text-[#e89bb9] transition-colors"
            title="Mi Wishlist"
          >
            <Heart className="w-5 h-5 stroke-[1.75]" />
          </Link>

          <Link
            href="/cuenta?tab=claims"
            className="p-1.5 text-[#141414] hover:text-[#68b89e] transition-colors"
            title="Mis Claims"
          >
            <ShoppingBag className="w-5 h-5 stroke-[1.75]" />
          </Link>
        </div>
      </div>
      {searchOpen && (
        <div className="border-t border-[#eaeaea] bg-[#fafafa] py-3 px-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (searchQuery.trim()) {
                window.location.href = `/tienda?q=${encodeURIComponent(searchQuery.trim())}`;
              }
            }}
            className="max-w-xl mx-auto flex items-center gap-2"
          >
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Busca por grupo, integrante, álbum o photocard..."
              className="w-full bg-white border border-[#dcdcdc] px-4 py-2 text-sm focus:outline-none focus:border-[#6ba5d6]"
              autoFocus
            />
            <button
              type="submit"
              className="bg-[#141414] text-white text-xs font-semibold uppercase tracking-wider px-5 py-2.5 hover:bg-[#333333] transition-colors"
            >
              Buscar
            </button>
          </form>
        </div>
      )}

      <nav className="hidden lg:block border-t border-[#f2f2f2] bg-white">
        <ul className="max-w-7xl mx-auto px-8 h-11 flex items-center justify-center gap-8 text-xs font-semibold uppercase tracking-[0.12em] text-[#141414]">
          <li>
            <Link href="/" className="hover:text-[#e89bb9] transition-colors">
              Inicio
            </Link>
          </li>

          <li>
            <Link href="/tienda" className="hover:text-[#68b89e] transition-colors flex items-center gap-1.5">
              <span>Tienda (En Stock)</span>
              <span className="badge-mint text-[9px] px-1.5 py-0.5 rounded-sm font-bold">
                ECUADOR
              </span>
            </Link>
          </li>

          <li
            className="relative"
            onMouseEnter={() => setGroupsDropdownOpen(true)}
            onMouseLeave={() => setGroupsDropdownOpen(false)}
          >
            <Link
              href="/gos"
              className="hover:text-[#e89bb9] transition-colors flex items-center gap-1 py-3"
            >
              <span>Group Orders (GOs)</span>
              <ChevronDown className="w-3.5 h-3.5" />
            </Link>

            {groupsDropdownOpen && (
              <div className="absolute left-1/2 -translate-x-1/2 top-full w-64 bg-white border border-[#eaeaea] shadow-lg py-3 px-4 z-50">
                <p className="text-[10px] text-[#888888] tracking-widest mb-2 border-b border-[#f2f2f2] pb-1.5">
                  FILTRAR POR GRUPO
                </p>
                <div className="grid grid-cols-2 gap-1.5 text-[11px] font-medium normal-case tracking-normal">
                  <Link
                    href="/gos"
                    className="col-span-2 font-bold text-[#141414] hover:text-[#e89bb9] py-1"
                  >
                    ✦ Ver todos los GOs
                  </Link>
                  {KPOP_GROUPS.map((group) => (
                    <Link
                      key={group}
                      href={`/gos?grupo=${encodeURIComponent(group)}`}
                      className="text-[#444444] hover:text-[#141414] hover:bg-[#fafafa] px-1.5 py-1 rounded"
                    >
                      {group}
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </li>

          <li>
            <Link href="/proxy" className="hover:text-[#6ba5d6] transition-colors flex items-center gap-1">
              <Sparkles className="w-3.5 h-3.5 text-[#6ba5d6]" />
              <span>Proxy en Corea</span>
            </Link>
          </li>

          <li>
            <Link href="/info" className="hover:text-[#e89bb9] transition-colors">
              Info, Reglas y Cuentas
            </Link>
          </li>

          <li>
            <Link
              href="/cuenta"
              className="bg-[#f9d8e6]/60 hover:bg-[#f9d8e6] text-[#7a2648] px-3.5 py-1.5 rounded-full transition-colors"
            >
              Joiner Desk
            </Link>
          </li>
        </ul>
      </nav>

      {mobileMenuOpen && (
        <div className="lg:hidden bg-white border-t border-[#eaeaea] px-5 py-6 space-y-5">
          <ul className="space-y-3.5 text-sm font-semibold uppercase tracking-wider">
            <li>
              <Link href="/" onClick={() => setMobileMenuOpen(false)}>
                Inicio
              </Link>
            </li>
            <li>
              <Link href="/tienda" onClick={() => setMobileMenuOpen(false)}>
                Tienda (En Stock Ecuador)
              </Link>
            </li>
            <li>
              <Link href="/gos" onClick={() => setMobileMenuOpen(false)}>
                Group Orders (GOs)
              </Link>
            </li>
            <li>
              <Link href="/proxy" onClick={() => setMobileMenuOpen(false)}>
                Cotizar Proxy en Corea
              </Link>
            </li>
            <li>
              <Link href="/info" onClick={() => setMobileMenuOpen(false)}>
                Info, Reglas y Cuentas
              </Link>
            </li>
            {isAdmin && (
              <li>
                <Link
                  href="/admin"
                  onClick={() => setMobileMenuOpen(false)}
                  className="inline-block bg-[#141414] text-white px-4 py-2 text-xs font-bold"
                >
                  PANEL DE ADMINISTRACIÓN
                </Link>
              </li>
            )}
            <li className="pt-2">
              <Link
                href="/cuenta"
                onClick={() => setMobileMenuOpen(false)}
                className="inline-block bg-[#f9d8e6] text-[#7a2648] px-4 py-2 rounded-full text-xs font-bold"
              >
                Ingresar a mi Joiner Desk ♡
              </Link>
            </li>
          </ul>
        </div>
      )}
    </header>
  );
}
