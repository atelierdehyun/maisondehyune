'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { firebaseAuth } from '@/lib/firebaseClient';
import AdminShell from '@/components/AdminShell';

type ResumenCanal = {
  unidades: number;
  total: number;
  cobrado: number;
  pendiente: number;
};

type FilaDesglose = {
  nombre: string;
  unidades: number;
  total: number;
  cobrado: number;
  pendiente: number;
};

export default function AdminDashboard() {
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [resumenGo, setResumenGo] = useState<ResumenCanal>({ unidades: 0, total: 0, cobrado: 0, pendiente: 0 });
  const [resumenShop, setResumenShop] = useState<ResumenCanal>({ unidades: 0, total: 0, cobrado: 0, pendiente: 0 });
  const [desgloseGos, setDesgloseGos] = useState<FilaDesglose[]>([]);
  const [desgloseShop, setDesgloseShop] = useState<FilaDesglose[]>([]);
  const [pagosPendientes, setPagosPendientes] = useState<any[]>([]);
  const [enviosPendientes, setEnviosPendientes] = useState<any[]>([]);
  const [enBodegaCount, setEnBodegaCount] = useState(0);

  const cargarCuentas = useCallback(async () => {
    setCargando(true);
    setError('');
    try {
      await firebaseAuth.authStateReady();
      const token = await firebaseAuth.currentUser?.getIdToken();
      if (!token) throw new Error('Inicia sesión con tu cuenta administradora.');

      const headers = { Authorization: `Bearer ${token}` };
      const [resGos, resProds, resSegs, resPeds, resComps, resEnvios] = await Promise.all([
        fetch('/api/data/gos', { headers, cache: 'no-store' }),
        fetch('/api/data/productos', { headers, cache: 'no-store' }),
        fetch('/api/data/seguimiento_claims', { headers, cache: 'no-store' }),
        fetch('/api/data/pedidos', { headers, cache: 'no-store' }),
        fetch('/api/data/comprobantes_pago', { headers, cache: 'no-store' }),
        fetch('/api/data/solicitudes_envio', { headers, cache: 'no-store' }),
      ]);

      const gosList = (await resGos.json().catch(() => ({})))?.data || [];
      const prodsList = (await resProds.json().catch(() => ({})))?.data || [];
      const segsList = (await resSegs.json().catch(() => ({})))?.data || [];
      const pedsList = (await resPeds.json().catch(() => ({})))?.data || [];
      const compsList = (await resComps.json().catch(() => ({})))?.data || [];
      const enviosList = (await resEnvios.json().catch(() => ({})))?.data || [];

      setPagosPendientes(
        compsList.filter((c: any) => !['verificado', 'aprobado', 'rechazado'].includes(String(c.status || '').toLowerCase()))
      );
      setEnviosPendientes(
        enviosList.filter((s: any) => !['enviado', 'entregado', 'rechazado por compañera'].includes(String(s.estado_despacho || '').toLowerCase()))
      );
      setEnBodegaCount(pedsList.filter((p: any) => p.estado_pago === 'Pagado' && p.estado_envio !== 'Enviado').length);
      const mapaSeg: Record<string, any> = {};
      segsList.forEach((s: any) => {
        if (s?.claim_key && s?.user_email) {
          mapaSeg[`${s.claim_key}|${String(s.user_email).toLowerCase().trim()}`] = s;
        }
      });

      const mapaGosTitulo: Record<string, string> = {};
      gosList.forEach((g: any) => {
        mapaGosTitulo[String(g.id)] = g.title || `GO #${g.id}`;
      });

      const accGo: ResumenCanal = { unidades: 0, total: 0, cobrado: 0, pendiente: 0 };
      const porGo: Record<string, FilaDesglose> = {};

      prodsList.forEach((p: any) => {
        const goIdStr = String(p.go_id || 'sin-go');
        const goTitulo = mapaGosTitulo[goIdStr] || p?.gos?.title || 'Group Order';
        const precioUnit = Number(p.precio || 0);
        const claims = p?.claims_integrantes || {};

        Object.entries(claims).forEach(([slot, rawClaim]: [string, any]) => {
          if (!rawClaim) return;
          const entradas: Array<[string, number]> = [];
          if (typeof rawClaim === 'string' && rawClaim.trim()) {
            entradas.push([rawClaim.toLowerCase().trim(), 1]);
          } else if (typeof rawClaim === 'object') {
            Object.entries(rawClaim).forEach(([mail, q]: [string, any]) => {
              const qty = Number(q || 0);
              if (qty > 0 && mail !== '_ocupado') {
                entradas.push([mail.toLowerCase().trim(), qty]);
              }
            });
          }

          entradas.forEach(([mail, qty]) => {
            const claimKey = `${p.id}-${slot}`;
            const seg = mapaSeg[`${claimKey}|${mail}`];
            if (seg?.estado_confirmacion === 'Cancelado') return;

            const subtotal = precioUnit * qty;
            const cobrado =
              seg?.estado_pago === 'Pagado'
                ? subtotal
                : Math.min(subtotal, Math.max(0, Number(seg?.monto_abonado || 0)));
            const pendiente = Math.max(0, subtotal - cobrado);

            accGo.unidades += qty;
            accGo.total += subtotal;
            accGo.cobrado += cobrado;
            accGo.pendiente += pendiente;

            if (!porGo[goIdStr]) {
              porGo[goIdStr] = { nombre: goTitulo, unidades: 0, total: 0, cobrado: 0, pendiente: 0 };
            }
            porGo[goIdStr].unidades += qty;
            porGo[goIdStr].total += subtotal;
            porGo[goIdStr].cobrado += cobrado;
            porGo[goIdStr].pendiente += pendiente;
          });
        });
      });

      const accShop: ResumenCanal = { unidades: 0, total: 0, cobrado: 0, pendiente: 0 };
      const porProductoShop: Record<string, FilaDesglose> = {};

      pedsList.forEach((ped: any) => {
        if (String(ped.tipo_servicio || '').toUpperCase() !== 'SHOP') return;
        if (ped.estado_confirmacion === 'Cancelado') return;

        const rawNombre = String(ped.producto_nombre || ped.detalles || 'Producto Shop');
        const matchCant = rawNombre.match(/^(\d+)x\s*/i);
        const qty = matchCant ? Math.max(1, Number(matchCant[1])) : 1;
        const nombreLimpio = rawNombre.replace(/^\d+x\s*/i, '').split('(').at(0)?.trim() || rawNombre;

        const subtotal = Math.max(0, Number(ped.total_pagar || 0));
        const cobrado =
          ped.estado_pago === 'Pagado'
            ? subtotal
            : Math.min(subtotal, Math.max(0, Number(ped.monto_abonado || 0)));
        const pendiente = Math.max(0, subtotal - cobrado);

        accShop.unidades += qty;
        accShop.total += subtotal;
        accShop.cobrado += cobrado;
        accShop.pendiente += pendiente;

        const keyProd = nombreLimpio.toLowerCase();
        if (!porProductoShop[keyProd]) {
          porProductoShop[keyProd] = { nombre: nombreLimpio, unidades: 0, total: 0, cobrado: 0, pendiente: 0 };
        }
        porProductoShop[keyProd].unidades += qty;
        porProductoShop[keyProd].total += subtotal;
        porProductoShop[keyProd].cobrado += cobrado;
        porProductoShop[keyProd].pendiente += pendiente;
      });

      setResumenGo(accGo);
      setResumenShop(accShop);
      setDesgloseGos(Object.values(porGo).sort((a, b) => b.total - a.total));
      setDesgloseShop(Object.values(porProductoShop).sort((a, b) => b.total - a.total));
    } catch (err: any) {
      setError(err?.message || 'No se pudieron cargar las cuentas.');
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    cargarCuentas();
  }, [cargarCuentas]);

  const granUnidades = resumenGo.unidades + resumenShop.unidades;
  const granTotal = resumenGo.total + resumenShop.total;
  const granCobrado = resumenGo.cobrado + resumenShop.cobrado;
  const granPendiente = resumenGo.pendiente + resumenShop.pendiente;
  return (
    <AdminShell pagosPendientes={pagosPendientes.length} enviosPendientes={enviosPendientes.length}>
      <div className="space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-black tracking-tight text-[#493744] sm:text-3xl">¡Hola, Isa! ♡</h1>
            <p className="mt-0.5 text-xs sm:text-sm text-[#8d7684]">
              Aquí puedes gestionar pedidos, pagos, envíos y tus joiners.
            </p>
          </div>
          <button
            type="button"
            onClick={cargarCuentas}
            disabled={cargando}
            className="rounded-2xl border border-[#f0dce7] bg-white px-4 py-2.5 text-xs font-black text-[#a4567d] shadow-sm hover:bg-[#fff5fa] disabled:opacity-50"
          >
            {cargando ? 'Actualizando…' : '↻ Actualizar todo'}
          </button>
        </header>

        <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          <Link href="/admin/centro" className="rounded-3xl border border-[#f0dce7] bg-white p-4 shadow-sm hover:border-[#d982a7]">
            <p className="text-[11px] font-bold text-[#8d7684]">💳 Pagos por verificar</p>
            <p className="mt-1.5 text-2xl font-black text-[#b85d8a]">{pagosPendientes.length}</p>
          </Link>
          <Link href="/admin/envios" className="rounded-3xl border border-[#e2efe8] bg-white p-4 shadow-sm hover:border-[#78a997]">
            <p className="text-[11px] font-bold text-[#5b7466]">🚚 Envíos por verificar</p>
            <p className="mt-1.5 text-2xl font-black text-[#528c72]">{enviosPendientes.length}</p>
          </Link>
          <div className="rounded-3xl border border-[#f0dce7] bg-white p-4 shadow-sm">
            <p className="text-[11px] font-bold text-[#8d7684]">📦 Shop en bodega</p>
            <p className="mt-1.5 text-2xl font-black text-[#493744]">{enBodegaCount}</p>
          </div>
          <div className="rounded-3xl border border-[#f0dce7] bg-white p-4 shadow-sm">
            <p className="text-[11px] font-bold text-[#8d7684]">🛍️ Pedidos activos</p>
            <p className="mt-1.5 text-2xl font-black text-[#493744]">{granUnidades}</p>
            <p className="text-[10px] text-[#9a8793]">GOs: {resumenGo.unidades} · Shop: {resumenShop.unidades}</p>
          </div>
          <div className="col-span-2 sm:col-span-1 rounded-3xl border border-amber-200 bg-amber-50/70 p-4 shadow-sm">
            <p className="text-[11px] font-bold text-amber-800">💰 Saldo por cobrar</p>
            <p className="mt-1.5 text-2xl font-black text-amber-900">${granPendiente.toFixed(2)}</p>
          </div>
        </section>

        {(pagosPendientes.length > 0 || enviosPendientes.length > 0) && (
          <section className="rounded-[28px] border border-[#f0dce7] bg-white p-5 shadow-sm space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-black text-[#493744]">Pendientes por revisar</h2>
              <Link href="/admin/centro" className="text-xs font-extrabold text-[#b85d8a]">Ver pagos ›</Link>
            </div>
            <div className="grid gap-2.5 sm:grid-cols-2">
              {pagosPendientes.slice(0, 2).map((p: any) => (
                <Link key={p.id} href="/admin/centro" className="flex items-center justify-between rounded-2xl border border-[#f4e6ee] bg-[#fff9fc] p-3 text-xs hover:border-[#d982a7]">
                  <div>
                    <p className="font-black text-[#493744]">💳 {p.payer_name || p.owner_email}</p>
                    <p className="font-extrabold text-[#b85d8a]">${Number(p.amount || 0).toFixed(2)} USD</p>
                  </div>
                  <span className="rounded-full bg-amber-100 px-2.5 py-1 text-[10px] font-extrabold text-amber-800">Por verificar ›</span>
                </Link>
              ))}
              {enviosPendientes.slice(0, 2).map((s: any) => (
                <Link key={s.id} href="/admin/envios" className="flex items-center justify-between rounded-2xl border border-[#e4EDE7] bg-[#F6FBF8] p-3 text-xs hover:border-[#78a997]">
                  <div>
                    <p className="font-black text-[#435B4E]">🚚 {s.nombre_completo || s.user_email}</p>
                    <p className="text-[11px] text-[#5B7466]">{s.ciudad} · {s.metodo_envio}</p>
                  </div>
                  <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-[10px] font-extrabold text-emerald-800">Revisar ›</span>
                </Link>
              ))}
            </div>
          </section>
        )}

        <section className="space-y-2.5">
          <h2 className="text-sm font-black text-[#493744]">Accesos rápidos</h2>
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-2.5">
            {[
              { href: '/admin/gos', icon: '🧸', label: 'GOs', sub: `${resumenGo.unidades} claims` },
              { href: '/admin/shop', icon: '🛍️', label: 'Shop', sub: `${resumenShop.unidades} ventas` },
              { href: '/admin/centro', icon: '💳', label: 'Pagos', sub: `${pagosPendientes.length} pend.` },
              { href: '/admin/envios', icon: '🚚', label: 'Envíos', sub: `${enviosPendientes.length} pend.` },
              { href: '/admin/joiners', icon: '👥', label: 'Joiners', sub: 'Perfiles' },
              { href: '/mi-escritorio', icon: '👁️', label: 'Vista Joiner', sub: 'Simular' },
            ].map((card) => (
              <Link key={card.href} href={card.href} className="flex flex-col items-center rounded-3xl border border-[#f0dce7] bg-white p-3.5 text-center shadow-sm hover:-translate-y-0.5 hover:border-[#d982a7] transition">
                <span className="grid h-10 w-10 place-items-center rounded-2xl bg-[#FCEAF2] text-lg">{card.icon}</span>
                <p className="mt-2 text-xs font-black text-[#493744]">{card.label}</p>
                <p className="text-[10px] text-[#967E8D]">{card.sub}</p>
              </Link>
            ))}
          </div>
        </section>
        {error && (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-xs font-bold text-rose-700">{error}</div>
        )}

        <section className="rounded-[30px] border border-[#f0e3eb] bg-white p-5 sm:p-7 space-y-5 shadow-sm">
          <div>
            <p className="text-[10px] font-black uppercase tracking-[.22em] text-[#c17b9d]">Contabilidad · Hyuneatelier</p>
            <h2 className="mt-1 text-xl font-black text-[#514653]">📊 Mis Cuentas · Total Vendido y Ganancias</h2>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-2xl border border-[#f0e3eb] bg-[#fff8fc] p-4">
              <p className="text-[10px] font-black uppercase text-[#9a8793]">Total vendido (GO + Shop)</p>
              <p className="mt-1 text-2xl font-black text-[#514653]">${granTotal.toFixed(2)}</p>
              <p className="text-[11px] font-bold text-[#b34c80] mt-0.5">{granUnidades} artículos en total</p>
            </div>
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4">
              <p className="text-[10px] font-black uppercase text-emerald-700">Dinero ya cobrado</p>
              <p className="mt-1 text-2xl font-black text-emerald-800">${granCobrado.toFixed(2)}</p>
              <p className="text-[11px] font-bold text-emerald-700 mt-0.5">Pagos verificados / abonados</p>
            </div>
            <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4">
              <p className="text-[10px] font-black uppercase text-amber-800">Pendiente por cobrar</p>
              <p className="mt-1 text-2xl font-black text-amber-900">${granPendiente.toFixed(2)}</p>
              <p className="text-[11px] font-bold text-amber-800 mt-0.5">Saldos abiertos de joiners</p>
            </div>
            <div className="rounded-2xl border border-purple-200 bg-purple-50/60 p-4">
              <p className="text-[10px] font-black uppercase text-purple-800">Desglose rápido</p>
              <p className="mt-1 text-xs font-black text-[#528c72]">📦 GOs: ${resumenGo.total.toFixed(2)} ({resumenGo.unidades})</p>
              <p className="mt-1 text-xs font-black text-[#b34c80]">🛍️ Shop: ${resumenShop.total.toFixed(2)} ({resumenShop.unidades})</p>
            </div>
          </div>

          <div className="grid gap-5 lg:grid-cols-2 pt-2">
            <div className="rounded-2xl border border-[#e3efe9] bg-[#f9fdfb] p-4 space-y-2.5">
              <div className="flex justify-between items-center border-b border-[#e3efe9] pb-2">
                <h3 className="text-sm font-black text-[#528c72]">📦 Ventas por Group Order ({desgloseGos.length})</h3>
                <span className="text-xs font-black text-[#528c72]">${resumenGo.total.toFixed(2)}</span>
              </div>
              {desgloseGos.length === 0 ? (
                <p className="text-xs text-zinc-400 py-4 text-center">Sin claims registrados aún.</p>
              ) : (
                <div className="space-y-1.5 max-h-72 overflow-y-auto pr-1">
                  {desgloseGos.map((fila, i) => (
                    <div key={i} className="flex items-center justify-between gap-2 rounded-xl bg-white border border-[#e6f1ec] px-3 py-2 text-xs">
                      <div className="min-w-0">
                        <p className="font-black text-zinc-900 truncate">{fila.nombre}</p>
                        <p className="text-[10px] text-zinc-500">
                          {fila.unidades} uds · <span className="text-emerald-700 font-bold">Cobrado ${fila.cobrado.toFixed(2)}</span> · <span className="text-amber-700 font-bold">Falta ${fila.pendiente.toFixed(2)}</span>
                        </p>
                      </div>
                      <span className="shrink-0 font-black text-[#528c72]">${fila.total.toFixed(2)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-[#f2e2eb] bg-[#fffafd] p-4 space-y-2.5">
              <div className="flex justify-between items-center border-b border-[#f2e2eb] pb-2">
                <h3 className="text-sm font-black text-[#a4567d]">🛍️ Ventas en Shop ({desgloseShop.length})</h3>
                <span className="text-xs font-black text-[#a4567d]">${resumenShop.total.toFixed(2)}</span>
              </div>
              {desgloseShop.length === 0 ? (
                <p className="text-xs text-zinc-400 py-4 text-center">Sin ventas de Shop registradas aún.</p>
              ) : (
                <div className="space-y-1.5 max-h-72 overflow-y-auto pr-1">
                  {desgloseShop.map((fila, i) => (
                    <div key={i} className="flex items-center justify-between gap-2 rounded-xl bg-white border border-[#f4e5ee] px-3 py-2 text-xs">
                      <div className="min-w-0">
                        <p className="font-black text-zinc-900 truncate">{fila.nombre}</p>
                        <p className="text-[10px] text-zinc-500">
                          {fila.unidades} uds · <span className="text-emerald-700 font-bold">Cobrado ${fila.cobrado.toFixed(2)}</span> · <span className="text-amber-700 font-bold">Falta ${fila.pendiente.toFixed(2)}</span>
                        </p>
                      </div>
                      <span className="shrink-0 font-black text-[#a4567d]">${fila.total.toFixed(2)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </section>
      </div>
    </AdminShell>
  );
}
