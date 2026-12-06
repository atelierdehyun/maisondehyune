'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { firebaseAuth } from '@/lib/firebaseClient';
import AdminShell from '@/components/AdminShell';

type ItemJoiner = {
  id: string;
  origen: 'GO' | 'SHOP';
  grupoTitulo: string;
  productoNombre: string;
  integrante: string;
  era: string;
  imagenUrl: string | null;
  cantidad: number;
  precioTotal: number;
  abonado: number;
  estadoPago: string;
};

type PerfilResumen = {
  email: string;
  nombre: string;
  instagram: string;
  telefono: string;
  avatarUrl?: string;
  items: ItemJoiner[];
  comprobantes: any[];
  envios: any[];
};

export default function AdminJoinersPage() {
  const [perfiles, setPerfiles] = useState<PerfilResumen[]>([]);
  const [cargando, setCargando] = useState(true);
  const [busqueda, setBusqueda] = useState('');
  const [emailActivo, setEmailActivo] = useState('');
  const [tabCanal, setTabCanal] = useState<'TODOS' | 'SHOP' | 'GO'>('TODOS');
  const [vistaSub, setVistaSub] = useState<'pedidos' | 'pagos' | 'envios' | 'notas'>('pedidos');
  const [editando, setEditando] = useState(false);
  const [guardandoPerfil, setGuardandoPerfil] = useState(false);
  const [formPerfil, setFormPerfil] = useState({ nombre: '', instagram: '', telefono: '' });

  const cargarTodo = useCallback(async () => {
    setCargando(true);
    try {
      await firebaseAuth.authStateReady();
      const token = await firebaseAuth.currentUser?.getIdToken();
      if (!token) return;
      const headers = { Authorization: `Bearer ${token}` };

      const [rPerfs, rGos, rProds, rSegs, rPeds, rShopCat, rComps, rEnvios] = await Promise.all([
        fetch('/api/data/perfiles_joiners', { headers, cache: 'no-store' }),
        fetch('/api/data/gos', { headers, cache: 'no-store' }),
        fetch('/api/data/productos', { headers, cache: 'no-store' }),
        fetch('/api/data/seguimiento_claims', { headers, cache: 'no-store' }),
        fetch('/api/data/pedidos', { headers, cache: 'no-store' }),
        fetch('/api/data/tienda_productos', { headers, cache: 'no-store' }),
        fetch('/api/data/comprobantes_pago', { headers, cache: 'no-store' }),
        fetch('/api/data/solicitudes_envio', { headers, cache: 'no-store' }),
      ]);

      const perfsData = (await rPerfs.json().catch(() => ({})))?.data || [];
      const gosData = (await rGos.json().catch(() => ({})))?.data || [];
      const prodsData = (await rProds.json().catch(() => ({})))?.data || [];
      const segsData = (await rSegs.json().catch(() => ({})))?.data || [];
      const pedsData = (await rPeds.json().catch(() => ({})))?.data || [];
      const shopCatData = (await rShopCat.json().catch(() => ({})))?.data || [];
      const compsData = (await rComps.json().catch(() => ({})))?.data || [];
      const enviosData = (await rEnvios.json().catch(() => ({})))?.data || [];

      const mapaGos: Record<string, any> = {};
      gosData.forEach((g: any) => { mapaGos[String(g.id)] = g; });

      const mapaSeg: Record<string, any> = {};
      segsData.forEach((s: any) => {
        if (s?.claim_key && s?.user_email) {
          mapaSeg[`${s.claim_key}|${String(s.user_email).toLowerCase().trim()}`] = s;
        }
      });

      const mapaJoiners: Record<string, PerfilResumen> = {};
      const asegurar = (mailRaw: string) => {
        const mail = String(mailRaw || '').toLowerCase().trim();
        if (!mail || mail === 'liahwang1852@gmail.com') return null;
        if (!mapaJoiners[mail]) {
          mapaJoiners[mail] = {
            email: mail,
            nombre: mail.split('@').at(0) || mail,
            instagram: '',
            telefono: '',
            avatarUrl: '',
            items: [],
            comprobantes: [],
            envios: [],
          };
        }
        return mapaJoiners[mail];
      };

         perfsData.forEach((p: any) => {
     const j = asegurar(p.user_email);
     if (!j) return;
     if (p.nombre_completo) j.nombre = String(p.nombre_completo);
     if (p.usuario_red) j.instagram = String(p.usuario_red);
     if (p.telefono) j.telefono = String(p.telefono);
     if (p.avatar_url || p.foto_perfil || p.photo_url) j.avatarUrl = String(p.avatar_url || p.foto_perfil || p.photo_url);
   });

      prodsData.forEach((prod: any) => {
        const goObj = mapaGos[String(prod.go_id)] || prod?.gos || {};
        const goTitle = goObj?.title || 'Group Order';
        const eraTxt = goObj?.era || goObj?.grupo || goTitle;
        const precioUnit = Number(prod.precio || 0);
        const claims = prod?.claims_integrantes || {};

        Object.entries(claims).forEach(([slot, raw]: [string, any]) => {
          if (!raw) return;
          const pares: Array<[string, number]> = [];
          if (typeof raw === 'string' && raw.trim()) pares.push([raw, 1]);
          else if (typeof raw === 'object') {
            Object.entries(raw).forEach(([m, q]: [string, any]) => {
              if (Number(q || 0) > 0 && m !== '_ocupado') pares.push([m, Number(q)]);
            });
          }

          pares.forEach(([mail, qty]) => {
            const j = asegurar(mail);
            if (!j) return;
            const claimKey = `${prod.id}-${slot}`;
            const seg = mapaSeg[`${claimKey}|${j.email}`];
            if (seg?.estado_confirmacion === 'Cancelado') return;
            const total = precioUnit * qty;
            const abon = seg?.estado_pago === 'Pagado' ? total : Math.min(total, Number(seg?.monto_abonado || 0));

            j.items.push({
              id: `go-${claimKey}-${j.email}`,
              origen: 'GO',
              grupoTitulo: `GO: ${goTitle}`,
              productoNombre: prod.nombre_producto || 'Artículo GO',
              integrante: slot,
              era: eraTxt,
              imagenUrl: prod.imagen_producto || null,
              cantidad: qty,
              precioTotal: total,
              abonado: abon,
              estadoPago: seg?.estado_pago || (abon > 0 ? 'Abonado' : 'Sin pagar'),
            });
          });
        });
      });

      pedsData.forEach((ped: any) => {
        if (ped.estado_confirmacion === 'Cancelado') return;
        const j = asegurar(ped.user_email);
        if (!j) return;
        const rawNom = String(ped.producto_nombre || ped.detalles || 'Producto Shop');
        const baseNom = rawNom.replace(/^\d+x\s*/i, '').split('[').at(0)?.split('(').at(0)?.trim().toLowerCase() || '';
        const cat = shopCatData.find((sp: any) => String(sp.nombre_producto || '').trim().toLowerCase() === baseNom);
        const total = Number(ped.total_pagar || 0);
        const abon = ped.estado_pago === 'Pagado' ? total : Math.min(total, Number(ped.monto_abonado || 0));

        j.items.push({
          id: `shop-${ped.id}`,
          origen: 'SHOP',
          grupoTitulo: 'TIENDA / SHOP',
          productoNombre: rawNom,
          integrante: cat?.integrante || 'Shop',
          era: cat?.grupo || 'Tienda',
          imagenUrl: ped.imagen_producto || cat?.imagen_producto || null,
          cantidad: 1,
          precioTotal: total,
          abonado: abon,
          estadoPago: ped.estado_pago || (abon > 0 ? 'Abonado' : 'Sin pagar'),
        });
      });

      compsData.forEach((c: any) => {
        const j = asegurar(c.owner_email);
        if (j) j.comprobantes.push(c);
      });

      enviosData.forEach((s: any) => {
        const j = asegurar(s.user_email);
        if (j) j.envios.push(s);
      });

      const listaFinal = Object.values(mapaJoiners).sort((a, b) => b.items.length - a.items.length);
      setPerfiles(listaFinal);
          const paramMail = typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('email')?.toLowerCase().trim() : '';
    if (paramMail && listaFinal.some((x) => x.email === paramMail)) {
      setEmailActivo(paramMail);
    } else if (!emailActivo && listaFinal.at(0)) {
      setEmailActivo(listaFinal.at(0)!.email);
    }

    } finally {
      setCargando(false);
    }
  }, [emailActivo]);

  useEffect(() => {
    cargarTodo();
  }, []);
  const perfilesFiltrados = perfiles.filter((p) => {
    if (!busqueda.trim()) return true;
    const q = busqueda.toLowerCase();
    return (
      p.nombre.toLowerCase().includes(q) ||
      p.email.toLowerCase().includes(q) ||
      p.instagram.toLowerCase().includes(q)
    );
  });

  const activo = perfiles.find((p) => p.email === emailActivo) || perfilesFiltrados.at(0) || null;
  const resumirItems = (items: ItemJoiner[]) => {
    const total = items.reduce((s, i) => s + Math.max(0, Number(i.precioTotal) || 0), 0);
    const pagado = items.reduce((s, i) => s + Math.min(
      Math.max(0, Number(i.precioTotal) || 0),
      Math.max(0, Number(i.abonado) || 0),
    ), 0);
    return { total, pagado, pendiente: Math.max(0, total - pagado) };
  };
  const resumenGO = resumirItems((activo?.items || []).filter((i) => i.origen === 'GO'));
  const resumenShop = resumirItems((activo?.items || []).filter((i) => i.origen === 'SHOP'));
  const resumenGeneral = resumirItems(activo?.items || []);
  const totalCompras = resumenGeneral.total;
  const totalPagado = resumenGeneral.pagado;
  const saldoPendiente = resumenGeneral.pendiente;
  const telLimpio = activo ? String(activo.telefono || '').replace(/\D/g, '') : '';

  const itemsFiltrados = (activo?.items || []).filter((i) =>
    tabCanal === 'TODOS' ? true : i.origen === tabCanal
  );

  const gruposMapa: Record<string, ItemJoiner[]> = {};
  itemsFiltrados.forEach((it) => {
    if (!gruposMapa[it.grupoTitulo]) gruposMapa[it.grupoTitulo] = [];
    gruposMapa[it.grupoTitulo].push(it);
  });

  return (
    <AdminShell>
      <div className="min-h-[calc(100vh-5rem)] space-y-4 rounded-[26px] bg-[#FCF6FA] p-2 sm:p-4 lg:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 px-1">
          <div className="flex items-center gap-3">
            <Link href="/admin/joiners" className="font-serif text-xl font-black tracking-tight text-[#493744]">maison de hyune<span className="text-[#D982A7]">✦</span></Link>
            <span className="hidden text-[#BBAAB5] sm:inline">←</span>
            <span className="text-xs font-semibold text-[#806B79]">Clientes / Perfil</span>
          </div>
          <div className="flex items-center gap-2">
            <label className="sr-only" htmlFor="buscar-joiner">Buscar cliente</label>
            <input id="buscar-joiner" type="search" placeholder="Buscar cliente…" value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              className="w-36 rounded-xl border border-[#EDE1E8] bg-white px-3 py-2 text-[11px] font-semibold sm:w-52" />
            <button type="button" onClick={() => { if (activo) setFormPerfil({ nombre: activo.nombre, instagram: activo.instagram, telefono: activo.telefono }); setEditando(true); }}
              className="rounded-xl border border-[#E9DDE5] bg-white px-3 py-2 text-[11px] font-bold text-[#6F5968]">✎ Editar cliente</button>
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 px-1">
          <p className="text-[11px] font-bold text-[#9A8492]">Seleccionar cliente</p>
          <select value={emailActivo} onChange={(e) => setEmailActivo(e.target.value)}
            className="max-w-[230px] rounded-xl border border-[#EDE1E8] bg-white px-3 py-2 text-[11px] font-bold text-[#6F5968]">
            {perfilesFiltrados.map((p) => <option key={p.email} value={p.email}>{p.nombre} · {p.email}</option>)}
          </select>
        </div>


        {cargando ? (
          <p className="py-10 text-center text-xs font-bold text-[#9a8793]">Cargando perfiles de joiners…</p>
        ) : !activo ? (
          <div className="rounded-3xl border border-[#EEE6EB] bg-white p-10 text-center text-xs text-[#9a8793]">
            No se encontraron joiners con ese criterio.
          </div>
        ) : (
          <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-[310px_minmax(0,1fr)]">
            <aside className="space-y-3">
              <section className="space-y-4 rounded-[24px] border border-[#F0E5EB] bg-white p-4 shadow-[0_5px_20px_rgba(115,72,95,.045)] sm:p-5">
                <div className="flex items-center gap-3.5">
                  {activo.avatarUrl ? <img src={activo.avatarUrl} alt="" className="h-[68px] w-[68px] shrink-0 rounded-full border-2 border-[#F6E5ED] bg-[#F9EDF2] object-cover" /> : <div className="grid h-[68px] w-[68px] shrink-0 place-items-center rounded-full bg-[#F9EDF2] text-base font-black text-[#B9688D]">{activo.nombre.slice(0, 2).toUpperCase()}</div>}
                  <div className="min-w-0">
                    <h2 className="truncate text-base font-black text-[#493744]">{activo.nombre}</h2>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px]">
                      {activo.telefono && <span className="font-bold text-[#6F5B68]">📞 {activo.telefono}</span>}
                      {telLimpio && (
                        <a
                          href={`https://wa.me/${telLimpio.startsWith('593') ? telLimpio : '593' + telLimpio.replace(/^0/, '')}`}
                          target="_blank"
                          rel="noreferrer"
                          className="rounded-full bg-[#57927E] px-2.5 py-0.5 text-[10px] font-extrabold text-white"
                        >
                          💬 WhatsApp
                        </a>
                      )}
                    </div>
                    <p className="mt-0.5 truncate text-[11px] font-bold text-[#B9688D]">
                      {activo.instagram ? `@${activo.instagram.replace(/^@/, '')}` : activo.email}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-4 gap-1.5 rounded-2xl bg-[#FCF8FA] p-2.5 text-center">
                  <div>
                    <p className="text-sm font-black text-[#493744]">{activo.items.length}</p>
                    <p className="text-[10px] text-[#967E8D]">Items</p>
                  </div>
                  <div>
                    <p className="text-sm font-black text-[#493744]">${totalCompras.toFixed(2)}</p>
                    <p className="text-[10px] text-[#967E8D]">Total</p>
                  </div>
                  <div>
                    <p className="text-sm font-black text-[#57927E]">${totalPagado.toFixed(2)}</p>
                    <p className="text-[10px] text-[#967E8D]">Pagado</p>
                  </div>
                  <div>
                    <p className="text-sm font-black text-[#B4781E]">${saldoPendiente.toFixed(2)}</p>
                    <p className="text-[10px] text-[#967E8D]">Pendiente</p>
                  </div>
                </div>

                <div className="space-y-1 border-t border-[#F2E8ED] pt-3 text-xs font-extrabold">
                  <button
                    type="button"
                    onClick={() => setVistaSub('pedidos')}
                    className={`w-full flex items-center justify-between rounded-2xl px-3.5 py-2.5 ${vistaSub === 'pedidos' ? 'bg-[#F9EDF2] text-[#A44E78]' : 'text-[#6F5B68]'}`}
                  >
                    <span>◇ Pedidos y GOs ({activo.items.length})</span>
                    <span>›</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setVistaSub('pagos')}
                    className={`w-full flex items-center justify-between rounded-2xl px-3.5 py-2.5 ${vistaSub === 'pagos' ? 'bg-[#F9EDF2] text-[#A44E78]' : 'text-[#6F5B68]'}`}
                  >
                    <span>▤ Pagos / Comprobantes ({activo.comprobantes.length})</span>
                    <span>›</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setVistaSub('envios')}
                    className={`w-full flex items-center justify-between rounded-2xl px-3.5 py-2.5 ${vistaSub === 'envios' ? 'bg-[#F9EDF2] text-[#A44E78]' : 'text-[#6F5B68]'}`}
                  >
                    <span>♧ Envíos ({activo.envios.length})</span>
                    <span>›</span>
                  </button>
                  <button type="button" onClick={() => setVistaSub('notas')}
                    className={`w-full flex items-center justify-between rounded-2xl px-3.5 py-2.5 ${vistaSub === 'notas' ? 'bg-[#F9EDF2] text-[#A44E78]' : 'text-[#6F5B68]'}`}>
                    <span>▤ Notas (0)</span><span>›</span>
                  </button>
                </div>

                <div className="space-y-2.5">
                  <div className="rounded-2xl border border-[#EEE6EB] bg-[#FFFFFF] p-3.5 space-y-2 text-xs">
                    <div className="flex items-center justify-between">
                      <p className="font-black text-[#A44E78]">🧸 Group Orders</p>
                      <span className="rounded-full bg-[#F9EDF2] px-2 py-0.5 text-[10px] font-extrabold text-[#A44E78]">GO</span>
                    </div>
                    <div className="grid grid-cols-3 gap-2 text-center">
                      <div><p className="text-[10px] text-[#967E8D]">Compras</p><p className="mt-0.5 font-black text-[#493744]">${resumenGO.total.toFixed(2)}</p></div>
                      <div><p className="text-[10px] text-[#967E8D]">Pagado</p><p className="mt-0.5 font-black text-[#57927E]">${resumenGO.pagado.toFixed(2)}</p></div>
                      <div><p className="text-[10px] text-[#967E8D]">Debe</p><p className="mt-0.5 font-black text-[#B4781E]">${resumenGO.pendiente.toFixed(2)}</p></div>
                    </div>
                  </div>

                  <div className="rounded-2xl border border-[#E4EDE7] bg-[#F7FCF9] p-3.5 space-y-2 text-xs">
                    <div className="flex items-center justify-between">
                      <p className="font-black text-[#468A6E]">🛍️ Shop</p>
                      <span className="rounded-full bg-[#E8F6EF] px-2 py-0.5 text-[10px] font-extrabold text-[#468A6E]">SHOP</span>
                    </div>
                    <div className="grid grid-cols-3 gap-2 text-center">
                      <div><p className="text-[10px] text-[#7A9587]">Compras</p><p className="mt-0.5 font-black text-[#493744]">${resumenShop.total.toFixed(2)}</p></div>
                      <div><p className="text-[10px] text-[#7A9587]">Pagado</p><p className="mt-0.5 font-black text-[#57927E]">${resumenShop.pagado.toFixed(2)}</p></div>
                      <div><p className="text-[10px] text-[#7A9587]">Debe</p><p className="mt-0.5 font-black text-[#B4781E]">${resumenShop.pendiente.toFixed(2)}</p></div>
                    </div>
                  </div>

                  <div className="rounded-2xl border border-[#EEE6EB] bg-white p-3.5 space-y-1.5 text-xs">
                    <p className="font-black text-[#493744]">Resumen general</p>
                    <div className="flex justify-between text-[#806B79]"><span>Total de compras</span><strong className="text-[#493744]">${totalCompras.toFixed(2)}</strong></div>
                    <div className="flex justify-between text-[#806B79]"><span>Total pagado</span><strong className="text-[#57927E]">${totalPagado.toFixed(2)}</strong></div>
                    <div className="flex justify-between border-t border-[#EEE6EB] pt-1.5 font-black text-[#B9688D]"><span>Deuda total</span><span>${saldoPendiente.toFixed(2)}</span></div>
                  </div>
                </div>
              </section>
            </aside>
            <section className="min-w-0 space-y-4">
              {vistaSub === 'pedidos' && (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#F0E5EB] bg-white p-2.5">
                    <div className="flex min-w-0 gap-1.5 overflow-x-auto">
                      {[
                        { id: 'TODOS', label: `Todos (${activo.items.length})` },
                        { id: 'SHOP', label: `🛍️ Tienda (${activo.items.filter((i) => i.origen === 'SHOP').length})` },
                        { id: 'GO', label: `🧸 GOs (${activo.items.filter((i) => i.origen === 'GO').length})` },
                      ].map((t) => (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => setTabCanal(t.id as any)}
                          className={`shrink-0 rounded-full px-4 py-2 text-[11px] font-extrabold transition ${
                            tabCanal === t.id ? 'bg-[#C96F96] text-white shadow-sm' : 'bg-[#FCF8FA] border border-[#F0E5EB] text-[#7B6673]'
                          }`}
                        >
                          {t.label}
                        </button>
                      ))}
                    </div>
                    <label className="flex items-center gap-2 text-[10px] font-semibold text-[#806B79]">Ordenar por
                      <span className="rounded-lg border border-[#EEE6EB] bg-white px-2.5 py-2 text-[10px] font-bold text-[#6F5968]">Más reciente</span>
                    </label>
                  </div>

                  {Object.keys(gruposMapa).length === 0 ? (
                    <div className="rounded-3xl border border-[#EEE6EB] bg-white p-8 text-center text-xs text-[#9a8793]">
                      Sin artículos en esta categoría.
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {Object.entries(gruposMapa).map(([tituloGrupo, lista]) => {
                        const todosPagados = lista.every((i) => i.estadoPago === 'Pagado');
                        return (
                          <article key={tituloGrupo} className="rounded-[18px] border border-[#F0E5EB] bg-white p-3.5 sm:p-4 shadow-[0_4px_16px_rgba(115,72,95,.035)] space-y-2.5">
                            <div className="flex items-center justify-between border-b border-[#F4EAF0] pb-2.5">
                              <h3 className="text-xs sm:text-sm font-black text-[#493744]">
                                {tituloGrupo} <span className="font-bold text-[#967E8D]">({lista.length} items)</span>
                              </h3>
                              <span
                                className={`rounded-full px-3 py-1 text-[10px] font-extrabold ${
                                  todosPagados ? 'bg-[#E8F6EF] text-[#468A6E]' : 'bg-[#FFF6E0] text-[#B4781E]'
                                }`}
                              >
                                {todosPagados ? 'Pagado' : 'Pendiente'}
                              </span>
                            </div>

                            <div className="divide-y divide-[#FAF0F5]">
                              {lista.map((it) => (
                                <div key={it.id} className="flex items-center gap-2.5 py-2.5 first:pt-1 last:pb-1">
                                  {it.imagenUrl ? (
                                    <img
                                      src={it.imagenUrl}
                                      alt=""
                                      onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = 'none'; }}
                                      className="h-11 w-11 rounded-xl object-contain border border-[#EEE6EB] bg-white shrink-0"
                                    />
                                  ) : (
                                    <span className="grid h-11 w-11 place-items-center rounded-xl bg-[#F9EDF2] text-xl shrink-0">
                                      {it.origen === 'SHOP' ? '🛍️' : '🧸'}
                                    </span>
                                  )}

                                  <div className="min-w-0 flex-1">
                                    <p className="text-xs sm:text-sm font-black text-[#493744] truncate">{it.productoNombre}</p>
                                    <div className="mt-1 flex flex-wrap gap-1.5">
                                      <span className="rounded-full bg-[#F9EDF2] px-2.5 py-0.5 text-[10px] font-extrabold text-[#B9688D]">
                                        🎀 {it.integrante}
                                      </span>
                                      <span className="rounded-full bg-[#F2EEFC] px-2.5 py-0.5 text-[10px] font-extrabold text-[#6F58A8]">
                                        💮 {it.era}
                                      </span>
                                    </div>
                                  </div>

                                  <div className="text-right shrink-0 space-y-1">
                                    <p className="text-xs sm:text-sm font-black text-[#493744]">${it.precioTotal.toFixed(2)} USD</p>
                                    <p className="text-[10px] text-[#967E8D]">x{it.cantidad}</p>
                                    <span
                                      className={`inline-block rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${
                                        it.estadoPago === 'Pagado'
                                          ? 'bg-[#E8F6EF] text-[#468A6E]'
                                          : it.abonado > 0
                                          ? 'bg-[#FFF6E0] text-[#B4781E]'
                                          : 'bg-[#FFF1F5] text-[#C45882]'
                                      }`}
                                    >
                                      {it.estadoPago === 'Pagado' ? 'Pagado' : it.abonado > 0 ? `Abonó $${it.abonado.toFixed(2)}` : 'Sin pagar'}
                                    </span>
                                  </div>
                                </div>
                              ))}
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#F0E5EB] bg-white px-4 py-3 text-xs shadow-sm">
                    <span>Total de items: <strong>{itemsFiltrados.length}</strong></span>
                    <span>Total: <strong>${totalCompras.toFixed(2)} USD</strong></span>
                    <span className="rounded-full bg-[#FFF6E0] px-3 py-1 font-black text-[#B4781E]">
                      Saldo pendiente: ${saldoPendiente.toFixed(2)} USD
                    </span>
                  </div>
                </>
              )}

              {vistaSub === 'pagos' && (
                <div className="space-y-3">
                  <h3 className="text-sm font-black text-[#493744]">Comprobantes enviados ({activo.comprobantes.length})</h3>
                  {activo.comprobantes.length === 0 ? (
                    <p className="rounded-3xl border border-[#EEE6EB] bg-white p-6 text-xs text-[#9a8793]">Sin comprobantes registrados.</p>
                  ) : (
                    activo.comprobantes.map((c: any) => (
                      <div key={c.id} className="rounded-2xl border border-[#EEE6EB] bg-white p-4 text-xs flex flex-wrap justify-between gap-2">
                        <div>
                          <p className="font-black text-[#493744]">${Number(c.amount || 0).toFixed(2)} USD · {c.status || 'Pendiente'}</p>
                          <p className="text-[11px] text-[#806B79]">{c.go_title}</p>
                        </div>
                        <Link href="/admin/centro" className="rounded-xl bg-[#F9EDF2] px-3 py-1.5 font-extrabold text-[#B9688D] self-center">
                          Abrir en Pagos ›
                        </Link>
                      </div>
                    ))
                  )}
                </div>
              )}

              {vistaSub === 'notas' && (
                <div className="rounded-2xl border border-[#F0E5EB] bg-white p-8 text-center">
                  <p className="text-sm font-black text-[#493744]">Notas del cliente</p>
                  <p className="mt-2 text-xs text-[#967E8D]">Todavía no hay notas registradas para este joiner.</p>
                </div>
              )}

              {vistaSub === 'envios' && (
                <div className="space-y-3">
                  <h3 className="text-sm font-black text-[#493744]">Solicitudes de envío ({activo.envios.length})</h3>
                  {activo.envios.length === 0 ? (
                    <p className="rounded-3xl border border-[#E4EDE7] bg-white p-6 text-xs text-[#6B8276]">Sin solicitudes de envío aún.</p>
                  ) : (
                    activo.envios.map((s: any) => (
                      <div key={s.id} className="rounded-2xl border border-[#E4EDE7] bg-white p-4 text-xs space-y-1">
                        <div className="flex justify-between font-black">
                          <span>{s.ciudad} · {s.metodo_envio}</span>
                          <span className="text-[#57927E]">{s.estado_despacho}</span>
                        </div>
                        <p className="text-[11px] text-[#6B8276] whitespace-pre-line">{s.articulos_incluidos}</p>
                      </div>
                    ))
                  )}
                </div>
              )}
            </section>
          </div>
        )}

        {editando && activo && (
          <div className="fixed inset-0 z-[80] flex items-center justify-center bg-[#3C2634]/35 p-4" role="dialog" aria-modal="true" aria-labelledby="editar-joiner-title">
            <div className="w-full max-w-md space-y-4 rounded-3xl border border-[#F0E5EB] bg-white p-5 shadow-2xl">
              <div className="flex items-center justify-between">
                <h2 id="editar-joiner-title" className="text-base font-black text-[#493744]">Editar cliente</h2>
                <button type="button" onClick={() => setEditando(false)} className="rounded-full px-2 py-1 text-lg text-[#967E8D]" aria-label="Cerrar">×</button>
              </div>
              <label className="block space-y-1 text-[11px] font-bold text-[#806B79]">Nombre completo
                <input value={formPerfil.nombre} onChange={(e) => setFormPerfil((v) => ({ ...v, nombre: e.target.value }))} className="w-full rounded-xl border border-[#EDE1E8] px-3 py-2.5 text-sm text-[#493744]" />
              </label>
              <label className="block space-y-1 text-[11px] font-bold text-[#806B79]">Instagram
                <input value={formPerfil.instagram} onChange={(e) => setFormPerfil((v) => ({ ...v, instagram: e.target.value }))} className="w-full rounded-xl border border-[#EDE1E8] px-3 py-2.5 text-sm text-[#493744]" />
              </label>
              <label className="block space-y-1 text-[11px] font-bold text-[#806B79]">Teléfono / WhatsApp
                <input value={formPerfil.telefono} onChange={(e) => setFormPerfil((v) => ({ ...v, telefono: e.target.value }))} className="w-full rounded-xl border border-[#EDE1E8] px-3 py-2.5 text-sm text-[#493744]" />
              </label>
              <p className="break-all text-[10px] text-[#9A8492]">{activo.email}</p>
              <div className="flex gap-2 pt-1">
                <button type="button" onClick={() => setEditando(false)} className="flex-1 rounded-full border border-[#EDE1E8] py-2.5 text-xs font-bold text-[#806B79]">Cancelar</button>
                <button type="button" disabled={guardandoPerfil || !formPerfil.nombre.trim()} onClick={async () => {
                  setGuardandoPerfil(true);
                  try {
                    await firebaseAuth.authStateReady();
                    const token = await firebaseAuth.currentUser?.getIdToken();
                    if (!token) throw new Error('Tu sesión expiró. Inicia sesión nuevamente.');
                    const response = await fetch('/api/data/perfiles_joiners', {
                      method: 'PATCH',
                      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
                      body: JSON.stringify({ filters: [['user_email', activo.email]], values: { nombre_completo: formPerfil.nombre.trim(), usuario_red: formPerfil.instagram.replace(/^@/, '').trim(), telefono: formPerfil.telefono.trim() } }),
                    });
                    const result = await response.json().catch(() => ({}));
                    if (!response.ok) throw new Error(result.error || 'No se pudo actualizar el perfil.');
                    setEditando(false);
                    await cargarTodo();
                  } catch (error: any) { alert(error?.message || 'No se pudo guardar el perfil.'); }
                  finally { setGuardandoPerfil(false); }
                }} className="flex-1 rounded-full bg-[#C96F96] py-2.5 text-xs font-black text-white disabled:opacity-50">{guardandoPerfil ? 'Guardando…' : 'Guardar cambios'}</button>
              </div>
            </div>
          </div>
        )}
      </div>
    </AdminShell>
  );
}
