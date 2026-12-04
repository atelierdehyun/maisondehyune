'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { firebaseAuth } from '@/lib/firebaseClient';
import AdminShell from '@/components/AdminShell';

type Summary = { units: number; total: number; collected: number; pending: number };
const zero: Summary = { units: 0, total: 0, collected: 0, pending: 0 };
const money = (n: number) => `$${Number(n || 0).toFixed(2)}`;

function QuickLink({ href, icon, title, detail, tone = 'pink' }: { href: string; icon: string; title: string; detail: string; tone?: 'pink'|'green'|'lavender'|'yellow' }) {
  const tones = {
    pink: 'bg-[#fff0f6] text-[#a44e78]', green: 'bg-[#edf7f0] text-[#568468]',
    lavender: 'bg-[#f2effb] text-[#7867a3]', yellow: 'bg-[#fff7e8] text-[#9b7435]',
  };
  return <Link href={href} className="flex min-h-[76px] items-center gap-3 rounded-2xl border border-[#f0e1e9] bg-white p-3 shadow-[0_3px_12px_rgba(126,77,103,.04)] transition hover:border-[#dfa9c1] active:scale-[.99]">
    <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-2xl text-xl ${tones[tone]}`}>{icon}</span>
    <span className="min-w-0 flex-1"><span className="block text-sm font-black text-[#594653]">{title}</span><span className="mt-0.5 block text-xs text-[#987f8e]">{detail}</span></span>
    <span className="text-lg text-[#c18aa5]">›</span>
  </Link>;
}

export default function AdminDashboard() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [shop, setShop] = useState<Summary>(zero);
  const [gosUnits, setGosUnits] = useState(0);
  const [payments, setPayments] = useState<any[]>([]);
  const [shipments, setShipments] = useState<any[]>([]);
  const [warehouse, setWarehouse] = useState(0);
  const [orders, setOrders] = useState(0);

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      await firebaseAuth.authStateReady();
      const token = await firebaseAuth.currentUser?.getIdToken();
      if (!token) throw new Error('Inicia sesión con tu cuenta administradora.');
      const headers = { Authorization: `Bearer ${token}` };
      const [rProds, rSegs, rOrders, rProofs, rShip] = await Promise.all([
        fetch('/api/data/productos', { headers, cache: 'no-store' }),
        fetch('/api/data/seguimiento_claims', { headers, cache: 'no-store' }),
        fetch('/api/data/pedidos', { headers, cache: 'no-store' }),
        fetch('/api/data/comprobantes_pago', { headers, cache: 'no-store' }),
        fetch('/api/data/solicitudes_envio', { headers, cache: 'no-store' }),
      ]);
      const read = async (r: Response) => { if (!r.ok) throw new Error('No se pudieron cargar todos los datos del panel.'); const j = await r.json().catch(() => ({})); return Array.isArray(j?.data) ? j.data : []; };
      const [products, tracking, orderList, proofList, shipList] = await Promise.all([rProds,rSegs,rOrders,rProofs,rShip].map(read));
      const segMap: Record<string, any> = {};
      tracking.forEach((s: any) => { if (s?.claim_key && s?.user_email) segMap[`${s.claim_key}|${String(s.user_email).toLowerCase().trim()}`] = s; });
      let goCount = 0;
      products.forEach((p: any) => {
        Object.entries(p?.claims_integrantes || {}).forEach(([slot, raw]: [string, any]) => {
          if (!raw) return;
          const entries: Array<[string, number]> = [];
          if (typeof raw === 'string') entries.push([raw.toLowerCase().trim(), 1]);
          else if (typeof raw === 'object') Object.entries(raw).forEach(([mail, qty]: [string, any]) => { if (mail !== '_ocupado' && Number(qty) > 0) entries.push([mail.toLowerCase().trim(), Number(qty)]); });
          entries.forEach(([mail]) => { const seg = segMap[`${p.id}-${slot}|${mail}`]; if (seg?.estado_confirmacion !== 'Cancelado') goCount += 1; });
        });
      });
      const activeShopOrders = orderList.filter((p: any) => String(p.tipo_servicio || '').toUpperCase() === 'SHOP' && p.estado_confirmacion !== 'Cancelado');
      let total = 0, collected = 0, pending = 0, units = 0;
      activeShopOrders.forEach((p: any) => {
        const amount = Math.max(0, Number(p.total_pagar || 0));
        const paid = p.estado_pago === 'Pagado' ? amount : Math.min(amount, Math.max(0, Number(p.monto_abonado || 0)));
        const rawName = String(p.producto_nombre || '');
        const match = rawName.match(/^(\d+)x\s*/i);
        units += match ? Number(match[1]) : 1;
        total += amount; collected += paid; pending += Math.max(0, amount - paid);
      });
      setShop({ units, total, collected, pending });
      setGosUnits(goCount);
      setPayments(proofList.filter((p: any) => !['verificado','aprobado','rechazado'].includes(String(p.status || '').toLowerCase())));
      setShipments(shipList.filter((s: any) => !['enviado','entregado','rechazado por compañera'].includes(String(s.estado_despacho || '').toLowerCase())));
      setWarehouse(orderList.filter((p: any) => p.estado_pago === 'Pagado' && p.estado_envio !== 'Enviado' && p.estado_confirmacion !== 'Cancelado').length);
      setOrders(activeShopOrders.length + goCount);
    } catch (e: any) { setError(e?.message || 'No se pudo cargar el dashboard.'); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);
  const pendingTotal = payments.length + shipments.length;
  const greeting = useMemo(() => {
    const h = new Date().getHours(); return h < 12 ? 'Buenos días' : h < 19 ? 'Buenas tardes' : 'Buenas noches';
  }, []);

  return <AdminShell pagosPendientes={payments.length} enviosPendientes={shipments.length}>
    <div className="mx-auto max-w-5xl space-y-4 sm:space-y-6">
      <header className="rounded-[28px] border border-[#f1e1e9] bg-gradient-to-br from-[#fff0f6] via-white to-[#f0f8f3] p-5 sm:p-7">
        <div className="flex items-start justify-between gap-3">
          <div><p className="text-[10px] font-black uppercase tracking-[.22em] text-[#bd7899]">HYUNEATELIER · ADMIN</p><h1 className="mt-1 text-2xl font-black tracking-tight text-[#594653] sm:text-3xl">{greeting}, Lia ♡</h1><p className="mt-1 text-sm text-[#987f8e]">Tu centro de trabajo, organizado en un solo lugar.</p></div>
          <button onClick={load} disabled={loading} className="shrink-0 rounded-full border border-[#ead9e3] bg-white/90 px-3 py-2 text-xs font-bold text-[#916b80]">{loading ? '…' : '↻ Actualizar'}</button>
        </div>
        <div className="mt-4 rounded-2xl border border-white/80 bg-white/85 p-4 shadow-sm">
          <div className="flex items-center justify-between gap-3"><div><p className="text-xs font-bold text-[#987f8e]">Dinero recaudado · Shop</p><p className="mt-1 text-3xl font-black tracking-tight text-[#9d4f76]">{money(shop.collected)}</p><p className="text-[11px] text-[#987f8e]">Pagos recibidos de tus ventas de garage</p></div><div className="flex h-14 items-end gap-1.5" aria-hidden="true">{[18,27,22,37,31,48].map((h,i)=><span key={i} className="w-2.5 rounded-t-md bg-[#d98caf]" style={{height:`${h}px`}}/>)}</div></div>
          <div className="mt-3 grid grid-cols-2 gap-2 border-t border-[#f2e5ec] pt-3"><div><p className="text-[10px] text-[#987f8e]">Ventas Shop</p><p className="text-sm font-black text-[#594653]">{shop.units} unidades</p></div><div className="text-right"><p className="text-[10px] text-[#987f8e]">Saldo por cobrar · Shop</p><p className="text-sm font-black text-[#9a6a36]">{money(shop.pending)}</p></div></div>
        </div>
        <p className="mt-3 text-[10px] text-[#9b8793]">Los fondos de GOs se muestran como actividad operativa, no como ingresos propios.</p>
      </header>

      <section className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <Link href="/admin/centro" className="rounded-2xl border border-[#f0e1e9] bg-white p-3 shadow-sm"><span className="text-lg">▤</span><p className="mt-1 text-[11px] text-[#987f8e]">Pagos por verificar</p><p className="text-2xl font-black text-[#9d4f76]">{loading ? '—' : payments.length}</p></Link>
        <Link href="/admin/envios" className="rounded-2xl border border-[#f0e1e9] bg-white p-3 shadow-sm"><span className="text-lg">♧</span><p className="mt-1 text-[11px] text-[#987f8e]">Envíos por verificar</p><p className="text-2xl font-black text-[#9d4f76]">{loading ? '—' : shipments.length}</p></Link>
        <Link href="/admin/shop" className="rounded-2xl border border-[#e1eee5] bg-[#f7fbf8] p-3 shadow-sm"><span className="text-lg">◇</span><p className="mt-1 text-[11px] text-[#668873]">En bodega</p><p className="text-2xl font-black text-[#568468]">{loading ? '—' : warehouse}</p></Link>
        <Link href="/admin/gos" className="rounded-2xl border border-[#eee8f5] bg-[#faf8fd] p-3 shadow-sm"><span className="text-lg">▱</span><p className="mt-1 text-[11px] text-[#88799e]">Actividad GOs</p><p className="text-2xl font-black text-[#7867a3]">{loading ? '—' : gosUnits}</p></Link>
      </section>

      <section className="space-y-3"><div className="flex items-center justify-between"><h2 className="font-serif text-xl font-bold text-[#71445d]">Accesos rápidos</h2><span className="text-[10px] text-[#a58c9a]">{orders} pedidos activos</span></div><div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
        <QuickLink href="/admin/gos" icon="◇" title="Group Orders" detail="Artículos y compradores" tone="green"/>
        <QuickLink href="/admin/shop" icon="▱" title="Shop" detail="Catálogo y pedidos"/>
        <QuickLink href="/admin/centro" icon="▣" title="Pagos" detail="Comprobantes y abonos" tone="lavender"/>
        <QuickLink href="/admin/envios" icon="♧" title="Envíos" detail="Solicitudes y aprobación" tone="green"/>
        <QuickLink href="/admin/joiners" icon="♙" title="Joiners" detail="Perfiles e historial" tone="yellow"/>
        <QuickLink href="/admin/fotos" icon="▧" title="Fotos" detail="Portadas e imágenes" tone="lavender"/>
      </div></section>

      {pendingTotal > 0 && <section className="rounded-[26px] border border-[#f0e1e9] bg-white p-4 shadow-sm"><div className="mb-3 flex items-center justify-between"><div><p className="text-[10px] font-black uppercase tracking-[.18em] text-[#bd7899]">Requieren tu atención</p><h2 className="mt-1 text-lg font-black text-[#594653]">Pendientes de hoy</h2></div><span className="rounded-full bg-[#fff0f6] px-3 py-1 text-xs font-black text-[#a44e78]">{pendingTotal}</span></div><div className="space-y-2">
        {payments.slice(0,3).map((p:any)=><Link href="/admin/centro" key={`p-${p.id}`} className="flex items-center justify-between gap-3 rounded-2xl bg-[#fff8fb] p-3"><div className="min-w-0"><p className="truncate text-sm font-bold text-[#594653]">{p.payer_name || p.owner_email || 'Joiner'}</p><p className="text-xs text-[#987f8e]">Comprobante de artículos · {money(Number(p.amount || 0))}</p></div><span className="shrink-0 rounded-full bg-[#fff1d8] px-2.5 py-1 text-[10px] font-bold text-[#9a6a36]">Verificar ›</span></Link>)}
        {shipments.slice(0,3).map((s:any)=><Link href="/admin/envios" key={`s-${s.id}`} className="flex items-center justify-between gap-3 rounded-2xl bg-[#f5faf6] p-3"><div className="min-w-0"><p className="truncate text-sm font-bold text-[#594653]">{s.nombre_completo || s.user_email || 'Joiner'}</p><p className="text-xs text-[#668873]">Solicitud de envío · {s.metodo_envio || s.ciudad || 'Revisar datos'}</p></div><span className="shrink-0 rounded-full bg-[#e5f3e9] px-2.5 py-1 text-[10px] font-bold text-[#568468]">Revisar ›</span></Link>)}
      </div></section>}

      <section className="grid gap-3 sm:grid-cols-2"><div className="rounded-[24px] border border-[#f0e1e9] bg-white p-4"><h2 className="font-serif text-lg font-bold text-[#71445d]">Shop · resumen</h2><div className="mt-3 space-y-2 text-sm"><div className="flex justify-between"><span className="text-[#987f8e]">Total vendido</span><b>{money(shop.total)}</b></div><div className="flex justify-between"><span className="text-[#987f8e]">Recaudado</span><b className="text-[#568468]">{money(shop.collected)}</b></div><div className="flex justify-between"><span className="text-[#987f8e]">Pendiente</span><b className="text-[#9a6a36]">{money(shop.pending)}</b></div></div><Link href="/admin/shop" className="mt-4 block rounded-xl bg-[#fff0f6] px-3 py-2.5 text-center text-xs font-black text-[#a44e78]">Gestionar Shop →</Link></div><div className="rounded-[24px] border border-[#e1eee5] bg-white p-4"><h2 className="font-serif text-lg font-bold text-[#527b61]">GOs · actividad</h2><p className="mt-2 text-3xl font-black text-[#568468]">{gosUnits}</p><p className="text-xs text-[#789080]">Claims activos contabilizados</p><p className="mt-3 rounded-xl bg-[#f3faf5] p-3 text-xs leading-relaxed text-[#668873]">Los pagos de GOs se administran y verifican, pero no se suman a la recaudación de Shop ni a tus ingresos personales.</p><Link href="/admin/gos" className="mt-3 block rounded-xl bg-[#edf7f0] px-3 py-2.5 text-center text-xs font-black text-[#568468]">Gestionar GOs →</Link></div></section>
      {error && <p className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-bold text-rose-700">{error}</p>}
      <p className="pb-2 text-center text-[10px] text-[#b49aa8]">Hyuneatelier · Centro de administración</p>
    </div>
  </AdminShell>;
}
