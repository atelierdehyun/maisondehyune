"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { onAuthStateChanged, User } from "firebase/auth";
import { firebaseAuth } from "@/lib/firebaseClient";
import { DEFAULT_SITE_SETTINGS, fetchSiteSettings } from "@/lib/siteSettings";
import {
  Search,
  User as UserIcon,
  Heart,
  ShoppingBag,
  Menu,
  X,
  ChevronDown,
  Sparkles,
} from "lucide-react";

const ADMIN_EMAILS = ["liahwang1852@gmail.com"];

const POPULAR_GROUPS = [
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
  "TWICE",
];

export default function Navbar() {
  const pathname = usePathname();
  const [user, setUser] = useState<User | null>(null);
  const [topBarText, setTopBarText] = useState(DEFAULT_SITE_SETTINGS.topBarText);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [gosMenuOpen, setGosMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  useEffect(() => {
    const unsub = onAuthStateChanged(firebaseAuth, (currentUser) => {
      setUser(currentUser);
    });
    fetchSiteSettings().then((cfg) => {
      if (cfg.topBarText) setTopBarText(cfg.topBarText);
    });
    return () => unsub();
  }, []);

  const isAdmin = Boolean(
    user?.email && ADMIN_EMAILS.includes(user.email.toLowerCase())
  );

  const isActive = (href: string) => pathname === href;

  return (
    <header className="sticky top-0 z-50 bg-white/95 backdrop-blur-md border-b border-[#eaeaea]">
         <div className="bg-[#f9d8e6] text-[#141414] text-[11px] sm:text-xs font-medium tracking-wide py-1.5 overflow-hidden">
     <style>{`
       @keyframes hyuneMarquee {
         0% { transform: translateX(100%); }
         100% { transform: translateX(-100%); }
       }
       .animate-hyune-marquee {
         display: inline-block;
         white-space: nowrap;
         animation: hyuneMarquee 22s linear infinite;
       }
       .animate-hyune-marquee:hover {
         animation-play-state: paused;
       }
     `}</style>
     <div className="w-full overflow-hidden">
       <p className="animate-hyune-marquee px-4">
         {topBarText} &nbsp;&nbsp;&nbsp;✦&nbsp;&nbsp;&nbsp; {topBarText}
       </p>
     </div>
   </div>


      <div className="max-w-7xl mx-auto px-4 sm:px-8 h-16 sm:h-20 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="lg:hidden p-2 -ml-2 text-[#141414] hover:bg-[#fafafa] rounded-md"
            aria-label="Abrir menú"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>

          <span className="hidden lg:inline-block text-[11px] uppercase tracking-[0.2em] text-[#888888]">
            TU ESPACIO PARA COLECCIONAR K-POP ♡
          </span>
        </div>

        <Link
          href="/"
          className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#141414] flex items-center gap-1 select-none"
        >
          <span>hyuneatelier</span>
          <span className="text-[#e89bb9] text-lg">♡</span>
        </Link>

        <div className="flex items-center gap-2 sm:gap-4">
          <button
            type="button"
            onClick={() => setSearchOpen(!searchOpen)}
            className="p-2 text-[#141414] hover:text-[#e89bb9] transition-colors"
            aria-label="Buscar"
          >
            <Search className="w-5 h-5 stroke-[1.75]" />
          </button>

          {isAdmin && (
            <Link
              href="/admin"
              className="hidden sm:inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider bg-[#141414] text-white px-2.5 py-1 rounded-sm hover:bg-[#333333] transition-colors"
            >
              ADMIN
            </Link>
          )}

          <Link
            href="/cuenta"
            className="p-2 text-[#141414] hover:text-[#6ba5d6] transition-colors flex items-center gap-1.5"
            title="Mi Joiner Desk"
          >
            <UserIcon className="w-5 h-5 stroke-[1.75]" />
            <span className="hidden md:inline text-xs font-medium">
              {user ? "Mi Desk" : "Mi Cuenta"}
            </span>
          </Link>

          <Link
            href="/tienda?vista=wishlist"
            className="p-2 text-[#141414] hover:text-[#e89bb9] transition-colors"
            title="Mi Wishlist"
          >
            <Heart className="w-5 h-5 stroke-[1.75]" />
          </Link>

          <Link
            href="/cuenta?tab=bodega"
            className="p-2 text-[#141414] hover:text-[#68b89e] transition-colors relative"
            title="Mi Bodega y Envíos"
          >
            <ShoppingBag className="w-5 h-5 stroke-[1.75]" />
          </Link>
        </div>
      </div>

      {searchOpen && (
        <div className="border-t border-[#eaeaea] bg-[#fafafa] px-4 py-3">
          <form
            action="/tienda"
            className="max-w-2xl mx-auto flex items-center gap-2 bg-white border border-[#eaeaea] px-3 py-2"
          >
            <Search className="w-4 h-4 text-[#888888]" />
            <input
              type="text"
              name="q"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar por grupo, integrante, álbum o photocard (ej. Hyunjin, SKZOO)..."
              className="w-full text-xs sm:text-sm outline-none bg-transparent"
              autoFocus
            />
            <button
              type="submit"
              className="text-xs font-semibold uppercase tracking-wider px-3 py-1 bg-[#141414] text-white"
            >
              Buscar
            </button>
          </form>
        </div>
      )}
      <nav className="hidden lg:block border-t border-[#f2f2f2] bg-white">
        <div className="max-w-7xl mx-auto px-8 h-11 flex items-center justify-center gap-8 text-xs font-semibold tracking-[0.08em] uppercase">
          <Link
            href="/"
            className={`transition-colors hover:text-[#e89bb9] ${
              isActive("/") ? "text-[#141414] border-b-2 border-[#e89bb9] py-3" : "text-[#444444]"
            }`}
          >
            INICIO
          </Link>

          <Link
            href="/tienda"
            className={`transition-colors hover:text-[#68b89e] flex items-center gap-1.5 ${
              isActive("/tienda")
                ? "text-[#141414] border-b-2 border-[#68b89e] py-3"
                : "text-[#444444]"
            }`}
          >
            <span>TIENDA (EN STOCK)</span>
            <span className="badge-mint text-[9px] px-1.5 py-0.5 rounded-sm font-bold">
              ECUADOR
            </span>
          </Link>

          <div
            className="relative"
            onMouseEnter={() => setGosMenuOpen(true)}
            onMouseLeave={() => setGosMenuOpen(false)}
          >
            <Link
              href="/gos"
              className={`transition-colors hover:text-[#e89bb9] flex items-center gap-1 py-3 ${
                isActive("/gos") ? "text-[#141414] border-b-2 border-[#e89bb9]" : "text-[#444444]"
              }`}
            >
              <span>GROUP ORDERS (GOS)</span>
              <ChevronDown className="w-3.5 h-3.5" />
            </Link>

            {gosMenuOpen && (
              <div className="absolute left-1/2 -translate-x-1/2 top-full w-[520px] bg-white border border-[#eaeaea] shadow-lg p-6 grid grid-cols-3 gap-4 normal-case tracking-normal">
                <div className="col-span-2">
                  <p className="text-[10px] font-bold uppercase tracking-widest text-[#888888] mb-3">
                    FILTRAR GOS POR GRUPO
                  </p>
                  <div className="grid grid-cols-2 gap-y-2 gap-x-4 text-xs">
                    {POPULAR_GROUPS.map((group) => (
                      <Link
                        key={group}
                        href={`/gos?grupo=${encodeURIComponent(group)}`}
                        className="text-[#333333] hover:text-[#e89bb9] hover:translate-x-0.5 transition-all"
                      >
                        {group}
                      </Link>
                    ))}
                  </div>
                </div>
                <div className="bg-[#f9d8e6]/35 p-4 flex flex-col justify-between border border-[#f9d8e6]">
                  <div>
                    <span className="badge-pink text-[9px] font-bold uppercase px-2 py-0.5">
                      PREÓRDENES COREA
                    </span>
                    <p className="text-xs font-bold mt-2 text-[#141414]">
                      Reclama al instante
                    </p>
                    <p className="text-[11px] text-[#555555] mt-1 leading-relaxed">
                      Sin esperar confirmación manual. Cupos en tiempo real y sala privada
                      con pruebas.
                    </p>
                  </div>
                  <Link
                    href="/gos"
                    className="mt-4 text-[11px] font-bold uppercase tracking-wider text-[#7a2648] underline"
                  >
                    Ver todos los GOs →
                  </Link>
                </div>
              </div>
            )}
          </div>

          <Link
            href="/proxy"
            className={`transition-colors hover:text-[#6ba5d6] flex items-center gap-1.5 ${
              isActive("/proxy")
                ? "text-[#141414] border-b-2 border-[#6ba5d6] py-3"
                : "text-[#444444]"
            }`}
          >
            <Sparkles className="w-3.5 h-3.5 text-[#6ba5d6]" />
            <span>PROXY EN COREA</span>
          </Link>

          <Link
            href="/info"
            className={`transition-colors hover:text-[#141414] ${
              isActive("/info") ? "text-[#141414] border-b-2 border-[#141414] py-3" : "text-[#444444]"
            }`}
          >
            INFO, REGLAS Y CUENTAS
          </Link>

          <Link
            href="/cuenta"
            className="badge-pink px-3 py-1 rounded-full text-[11px] font-bold hover:opacity-90 transition-opacity"
          >
            JOINER DESK
          </Link>
        </div>
      </nav>

      {mobileMenuOpen && (
        <div className="lg:hidden border-t border-[#eaeaea] bg-white px-5 py-5 space-y-4">
          <div className="flex flex-col space-y-3 text-xs font-bold uppercase tracking-wider">
            <Link href="/" onClick={() => setMobileMenuOpen(false)}>
              INICIO
            </Link>
            <Link href="/tienda" onClick={() => setMobileMenuOpen(false)}>
              TIENDA (EN STOCK ECUADOR)
            </Link>
            <Link href="/gos" onClick={() => setMobileMenuOpen(false)}>
              GROUP ORDERS (GOS)
            </Link>
            <Link href="/proxy" onClick={() => setMobileMenuOpen(false)}>
              PROXY EN COREA (COTIZAR LINK)
            </Link>
            <Link href="/info" onClick={() => setMobileMenuOpen(false)}>
              INFO, REGLAS Y CUENTAS BANCARIAS
            </Link>
            <Link
              href="/cuenta"
              onClick={() => setMobileMenuOpen(false)}
              className="text-[#7a2648]"
            >
              MI JOINER DESK (PEDIDOS Y PAGOS)
            </Link>
            {isAdmin && (
              <Link
                href="/admin"
                onClick={() => setMobileMenuOpen(false)}
                className="text-[#1e4e79]"
              >
                PANEL ADMIN
              </Link>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
