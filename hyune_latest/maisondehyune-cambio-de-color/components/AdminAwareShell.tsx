'use client';

import type { ReactNode } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

const publicLinks = [
  { href: '/', label: 'Inicio' },
  { href: '/shop', label: 'Shop' },
  { href: '/gos', label: 'Group orders' },
  { href: '/info-rules', label: 'Info & rules' },
  { href: '/proxy-service', label: 'Proxy Korea' },
];
const adminLinks = [
  { href: '/admin', label: 'Overview', icon: '⌂' },
  { href: '/admin/gos', label: 'GOs', icon: '◇' },
  { href: '/admin/shop', label: 'Shop', icon: '▱' },
  { href: '/admin/centro', label: 'Pagos', icon: '▣' },
  { href: '/admin/envios', label: 'Envíos', icon: '↗' },
  { href: '/admin/almacen', label: 'Almacén', icon: '▦' },
  { href: '/admin/joiners', label: 'Joiners', icon: '♙' },
  { href: '/admin/fotos', label: 'Fotos', icon: '▧' },
];

export default function AdminAwareShell({ children }: { children: ReactNode }) {
  const pathname = (usePathname() || '/').split('?')[0].replace(/\/$/, '').toLowerCase() || '/';
  const isAdmin = pathname === '/admin' || pathname.startsWith('/admin/');
  const isLogin = pathname === '/joiner-login';

  if (isAdmin) {
    return (
      <div className="ha-admin-frame">
        <aside className="ha-admin-sidebar">
          <Link href="/admin" className="ha-brand-lockup"><span className="ha-brand-script">hyuneatelier</span><span className="ha-brand-sub">ADMIN STUDIO</span></Link>
          <p className="ha-nav-caption">WORKSPACE</p>
          <nav className="ha-admin-nav">
            {adminLinks.map((item) => <Link key={item.href} href={item.href} aria-current={pathname === item.href ? 'page' : undefined} className={pathname === item.href ? 'active' : ''}><span>{item.icon}</span>{item.label}</Link>)}
          </nav>
          <div className="ha-sidebar-bottom"><Link href="/mi-escritorio?preview=1">◉ Ver como joiner</Link><Link href="/">↗ Abrir tienda</Link></div>
        </aside>
        <div className="ha-admin-main">
          <header className="ha-admin-topbar"><div><span className="ha-eyebrow">HYUNEATELIER / MANAGEMENT</span><strong>{adminLinks.find(x => x.href === pathname)?.label || 'Workspace'}</strong></div><Link href="/mi-escritorio?preview=1" className="ha-preview-link">Vista joiner ↗</Link></header>
          <main className="ha-admin-content">{children}</main>
        </div>
        <nav className="ha-admin-mobile-nav" aria-label="Administración móvil">{adminLinks.slice(0, 5).map((item) => <Link key={item.href} href={item.href} className={pathname === item.href ? 'active' : ''}><span>{item.icon}</span><small>{item.label}</small></Link>)}</nav>
      </div>
    );
  }

  return (
    <div className="ha-public-frame">
      {!isLogin && <header className="ha-public-header">
        <Link href="/" className="ha-brand-lockup"><span className="ha-brand-script">hyuneatelier</span><span className="ha-brand-sub">K-POP GOODS · GROUP ORDERS · COLLECTIBLES</span></Link>
        <nav className="ha-public-nav">{publicLinks.map((item) => <Link key={item.href} href={item.href} className={pathname === item.href ? 'active' : ''}>{item.label}</Link>)}</nav>
        <div className="ha-header-actions"><Link href="/joiner-login" aria-label="Iniciar sesión" title="Mi cuenta">♙</Link><Link href="/mi-escritorio" className="ha-account-button">Mi cuenta ↗</Link></div>
      </header>}
      <main className={isLogin ? 'ha-public-main ha-login-main' : 'ha-public-main'}>{children}</main>
      {!isLogin && <footer className="ha-public-footer"><span className="ha-brand-script">hyuneatelier</span><span>Curated with love, collected with joy.</span><Link href="/info-rules">Información & reglas</Link></footer>}
      {!isLogin && <nav className="ha-mobile-nav" aria-label="Navegación principal">{[{href:'/',icon:'⌂',label:'Inicio'},{href:'/shop',icon:'▱',label:'Shop'},{href:'/gos',icon:'◇',label:'GOs'},{href:'/info-rules',icon:'♡',label:'Info'},{href:'/mi-escritorio',icon:'♙',label:'Cuenta'}].map(item=><Link key={item.href} href={item.href} className={pathname === item.href ? 'active' : ''}><span>{item.icon}</span><small>{item.label}</small></Link>)}</nav>}
    </div>
  );
}
