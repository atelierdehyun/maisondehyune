'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

type Props = { children: React.ReactNode; pagosPendientes?: number; enviosPendientes?: number };
const NAV_ITEMS = [
  { href: '/admin', label: 'Inicio', icon: '⌂' },
  { href: '/admin/gos', label: 'GOs', icon: '◇' },
  { href: '/admin/centro', label: 'Pagos', icon: '▣', badgeKey: 'pagos' as const },
  { href: '/admin/envios', label: 'Envíos', icon: '♧', badgeKey: 'envios' as const },
  { href: '/admin/joiners', label: 'Joiners', icon: '♙' },
];

export default function AdminShell({ children, pagosPendientes = 0, enviosPendientes = 0 }: Props) {
  const pathname = usePathname() || '/admin';
  const badge = (key?: 'pagos' | 'envios') => (key === 'pagos' ? pagosPendientes : key === 'envios' ? enviosPendientes : 0);

  return (
    <div className="min-h-screen bg-[#fff9fc] pb-24 text-[#594653] lg:pb-10">
      <header className="sticky top-0 z-30 border-b border-[#f2dce8] bg-[#fffcfe]/95 backdrop-blur-md lg:hidden">
        <div className="flex items-center justify-between px-4 py-3">
          <Link href="/admin" className="font-serif text-lg font-black text-[#493744]">
            maison de hyune <span className="text-[#d982a7]">✦</span>
            <span className="ml-2 font-sans text-[9px] font-black uppercase tracking-[.18em] text-[#b9688d]">admin</span>
          </Link>
          <div className="flex items-center gap-1.5">
            <Link href="/admin/shop" className="rounded-full border border-[#eadce5] bg-white px-2.5 py-1.5 text-[10px] font-extrabold text-[#705d69]">
              Shop
            </Link>
            <Link href="/mi-escritorio?preview=1" className="rounded-full border border-[#ebc9d9] bg-[#fff5f8] px-3 py-1.5 text-[10px] font-extrabold text-[#a44e78]">
              Vista Joiner ↗
            </Link>
          </div>
        </div>
      </header>
      <div className="mx-auto flex max-w-[1440px]">
        <aside className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col border-r border-[#f2dce8] bg-[#fffcfe] p-5 lg:flex">
          <div className="mb-7">
            <p className="font-serif text-2xl font-black">maison de hyune ✦</p>
            <p className="text-[10px] font-black uppercase tracking-[.22em] text-[#b9688d]">admin workspace</p>
          </div>
          <nav className="flex-1 space-y-1.5">
            {[
              ...NAV_ITEMS,
              { href: '/admin/shop', label: 'Catálogo Shop', icon: '▱' },
              { href: '/admin/fotos', label: 'Fotos', icon: '▧' },
              { href: '/mi-escritorio?preview=1', label: 'Vista Joiner ↗', icon: '👁️' },
            ].map((item) => {
              const active = pathname === item.href;
              const count = badge((item as any).badgeKey);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex items-center justify-between rounded-2xl px-3.5 py-3 text-sm font-bold ${
                    active ? 'bg-[#fceaf2] text-[#a44e78]' : 'text-[#705d69] hover:bg-[#fff5fa]'
                  }`}
                >
                  <span className="flex items-center gap-3">
                    <span className="text-lg">{item.icon}</span>
                    {item.label}
                  </span>
                  {count > 0 && <span className="rounded-full bg-[#bd6b91] px-2 py-0.5 text-[10px] text-white">{count}</span>}
                </Link>
              );
            })}
          </nav>
          <Link href="/" className="border-t border-[#f2dce8] pt-4 text-xs font-bold text-[#967e8d]">
            ← Ver tienda pública
          </Link>
        </aside>
        <main className="min-w-0 flex-1 px-3 py-4 sm:px-6 sm:py-6 lg:px-8 lg:py-8">{children}</main>
      </div>
      <nav className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-[#efdce6] bg-white/95 px-1 pb-[max(env(safe-area-inset-bottom),8px)] pt-2 shadow-[0_-5px_22px_rgba(126,77,103,.08)] backdrop-blur lg:hidden">
        {NAV_ITEMS.map((item) => {
          const active = pathname === item.href;
          const count = badge(item.badgeKey);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`relative flex min-h-[54px] flex-col items-center justify-center gap-0.5 rounded-xl text-[10px] font-bold ${
                active ? 'bg-[#fceaf2] text-[#a44e78]' : 'text-[#927f8b]'
              }`}
            >
              <span className="text-xl leading-6">{item.icon}</span>
              <span>{item.label}</span>
              {count > 0 && (
                <span className="absolute right-2 top-0 rounded-full bg-[#bd6b91] px-1.5 text-[9px] text-white">{count}</span>
              )}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
