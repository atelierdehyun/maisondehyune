'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

type Props = {
  children: React.ReactNode;
  pagosPendientes?: number;
  enviosPendientes?: number;
};

const NAV_ITEMS = [
  { href: '/admin', label: 'Inicio', icon: '🏠' },
  { href: '/admin/centro', label: 'Pagos', icon: '💳', badgeKey: 'pagos' as const },
  { href: '/admin/envios', label: 'Envíos', icon: '🚚', badgeKey: 'envios' as const },
  { href: '/admin/joiners', label: 'Joiners', icon: '👥' },
  { href: '/admin/gos', label: 'GOs', icon: '🧸' },
  { href: '/admin/shop', label: 'Shop', icon: '🛍️' },
  { href: '/admin/fotos', label: 'Fotos', icon: '🖼️' },
  { href: '/mi-escritorio', label: 'Vista Joiner', icon: '👁️' },
];

export default function AdminShell({ children, pagosPendientes = 0, enviosPendientes = 0 }: Props) {
  const pathname = usePathname() || '/admin';

  const getBadge = (key?: 'pagos' | 'envios') => {
    if (key === 'pagos' && pagosPendientes > 0) return pagosPendientes;
    if (key === 'envios' && enviosPendientes > 0) return enviosPendientes;
    return 0;
  };

  return (
    <div className="min-h-screen bg-[#FFF9FC] text-[#493744] pb-24 lg:pb-10">
      <header className="sticky top-0 z-30 border-b border-[#F2DCE8] bg-[#FFFCFE]/95 backdrop-blur-md lg:hidden">
        <div className="flex items-center justify-between px-4 py-3">
          <Link href="/admin" className="font-serif text-lg font-black text-[#493744]">
            Hyuneatelier <span className="text-[#D982A7]">♡</span>
            <span className="ml-1.5 rounded-full bg-[#FCEAF2] px-2 py-0.5 font-sans text-[9px] font-black uppercase text-[#B9688D]">
              Admin
            </span>
          </Link>
          <Link href="/mi-escritorio" className="rounded-full border border-[#EBC9D9] bg-[#FFF5F8] px-3 py-1 text-[11px] font-extrabold text-[#B9688D]">
            👁️ Vista Joiner
          </Link>
        </div>
        <nav className="flex gap-1.5 overflow-x-auto px-4 pb-2.5">
          {NAV_ITEMS.filter((i) => i.href !== '/mi-escritorio').map((item) => {
            const activo = pathname === item.href;
            const badge = getBadge(item.badgeKey);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-extrabold transition ${
                  activo ? 'bg-[#B85D8A] text-white shadow-sm' : 'bg-white border border-[#F0DFE8] text-[#7B6673]'
                }`}
              >
                <span>{item.icon}</span>
                <span>{item.label}</span>
                {badge > 0 && (
                  <span className={`rounded-full px-1.5 py-0.2 text-[10px] font-black ${activo ? 'bg-white text-[#B85D8A]' : 'bg-[#D982A7] text-white'}`}>
                    {badge}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>
      </header>

      <div className="mx-auto flex max-w-7xl">
        <aside className="hidden lg:flex lg:w-60 lg:shrink-0 lg:flex-col lg:border-r lg:border-[#F2DCE8] lg:bg-[#FFFCFE] lg:min-h-screen lg:sticky lg:top-0 lg:p-5">
          <div className="mb-6">
            <p className="font-serif text-2xl font-black text-[#493744]">
              Hyuneatelier <span className="text-[#D982A7]">♡</span>
            </p>
            <p className="text-[10px] font-black uppercase tracking-[0.22em] text-[#B9688D]">Admin</p>
          </div>
          <nav className="space-y-1.5 flex-1">
            {NAV_ITEMS.map((item) => {
              const activo = pathname === item.href;
              const badge = getBadge(item.badgeKey);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex items-center justify-between rounded-2xl px-3.5 py-2.5 text-xs font-extrabold transition ${
                    activo ? 'bg-[#FCEAF2] text-[#A44E78] shadow-sm' : 'text-[#6F5B68] hover:bg-[#FFF5FA]'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <span className="text-base">{item.icon}</span>
                    <span>{item.label}</span>
                  </span>
                  {badge > 0 && (
                    <span className="rounded-full bg-[#B85D8A] px-2 py-0.5 text-[10px] font-black text-white">
                      {badge}
                    </span>
                  )}
                </Link>
              );
            })}
          </nav>
          <div className="pt-4 border-t border-[#F2DCE8] text-[11px] text-[#967E8D]">
            <Link href="/" className="hover:text-[#B85D8A] font-bold">← Ver tienda pública</Link>
          </div>
        </aside>

        <main className="min-w-0 flex-1 px-4 py-5 sm:px-6 lg:px-8 lg:py-7">
          {children}
        </main>
      </div>
    </div>
  );
}
