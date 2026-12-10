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
  codigoJoiner: string;
  nombre: string;
  instagram: string;
  telefono: string;
  items: ItemJoiner[];
  comprobantes: any[];
  envios: any[];
};

function isPaidStatus(val: unknown): boolean {
  const s = String(val || '').trim().toLowerCase();
  return s === 'pagado' || s === 'pagado completo' || s === 'aprobado' || s === 'confirmado';
}

function isApprovedComprobante(c: any): boolean {
  const s = String(c?.status || c?.estado || '').trim().toLowerCase();
  return s === 'aprobado' || s === 'approved' || s === 'confirmado' || s === 'verificado';
}

export default function AdminJoinersPage() {
  const [perfiles, setPerfiles] = useState<PerfilResumen[]>([]);
  const [cargando, setCargando] = useState(true);
  const [busqueda, setBusqueda] = useState('');
  const [emailActivo, setEmailActivo] = useState('');
  const [tabCanal, setTabCanal] = useState<'TODOS' | 'SHOP' | 'GO'>('TODOS');
  const [vistaSub, setVistaSub] = useState<'pedidos' | 'pagos' | 'envios'>('pedidos');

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
      gosData.forEach((g: any) => {
        mapaGos[String(g.id)] = g;
      });

      const mapaSeg: Record<string, any> = {};
      segsData.forEach((s: any) => {
        const mail = String(s?.user_email || s?.email || '').toLowerCase().trim();
        if (s?.claim_key && mail) {
          mapaSeg[`${s.claim_key}|${mail}`] = s;
        }
      });

      const mapaJoiners: Record<string, PerfilResumen> = {};
      const codeToEmail: Record<string, string> = {};

      const asegurar = (mailRaw: string, codeRaw?: string) => {
        const cleanCode = String(codeRaw || '').trim().toUpperCase();
        let mail = String(mailRaw || '').toLowerCase().trim();
        if (!mail && cleanCode && codeToEmail[cleanCode]) {
          mail = codeToEmail[cleanCode];
        }
        if (!mail || mail === 'liahwang1852@gmail.com') return null;
        if (!mapaJoiners[mail]) {
          mapaJoiners[mail] = {
            email: mail,
            codigoJoiner: cleanCode,
            nombre: mail.split('@').at(0) || mail,
            instagram: '',
            telefono: '',
            items: [],
            comprobantes: [],
            envios: [],
          };
        }
        if (cleanCode && !mapaJoiners[mail].codigoJoiner) {
          mapaJoiners[mail].codigoJoiner = cleanCode;
          codeToEmail[cleanCode] = mail;
        }
        return mapaJoiners[mail];
      };

      perfsData.forEach((p: any) => {
        const mail = String(p.user_email || p.email || p.correo || '').toLowerCase().trim();
        const code = String(p.codigo_joiner || p.joinerCode || p.codigo || '').trim().toUpperCase();
        if (mail && code) codeToEmail[code] = mail;
        const j = asegurar(mail, code);
        if (!j) return;
        if (p.nombre_completo || p.nombre) j.nombre = String(p.nombre_completo || p.nombre);
        if (p.usuario_red || p.instagram) j.instagram = String(p.usuario_red || p.instagram);
        if (p.telefono || p.whatsapp) j.telefono = String(p.telefono || p.whatsapp);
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
            if (String(seg?.estado_confirmacion || '').toLowerCase() === 'cancelado') return;
            const total = precioUnit * qty;
            const abon = isPaidStatus(seg?.estado_pago)
              ? total
              : Math.min(total, Number(seg?.monto_abonado || 0));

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
              estadoPago: seg?.estado_pago || (abon >= total && total > 0 ? 'Pagado' : abon > 0 ? 'Abonado' : 'Sin pagar'),
            });
          });
        });
      });

      pedsData.forEach((ped: any) => {
        if (String(ped.estado_confirmacion || '').toLowerCase() === 'cancelado') return;
        const mail = String(ped.user_email || ped.email || ped.correo_joiner || '').toLowerCase().trim();
        const code = String(ped.codigo_joiner || ped.joinerCode || '').trim().toUpperCase();
        const j = asegurar(mail, code);
        if (!j) return;
        if (!j.nombre && (ped.nombre_joiner || ped.joinerName)) {
          j.nombre = String(ped.nombre_joiner || ped.joinerName);
        }
        const rawNom = String(ped.producto_nombre || ped.itemTitle || ped.detalles || 'Producto Shop');
        const baseNom =
          rawNom
            .replace(/^\d+x\s*/i, '')
            .split('[')
            .at(0)
            ?.split('(')
            .at(0)
            ?.trim()
            .toLowerCase() || '';
        const cat = shopCatData.find(
          (sp: any) => String(sp.nombre_producto || '').trim().toLowerCase() === baseNom
        );
        const total = Number(ped.total_pagar ?? ped.totalPrice ?? 0);
        const rawEstado = String(ped.estado_pago || ped.status || '');
        const abon = isPaidStatus(rawEstado)
          ? total
          : Math.min(total, Number(ped.monto_abonado ?? ped.amountPaid ?? 0));

        j.items.push({
          id: `shop-${ped.id}`,
          origen: 'SHOP',
          grupoTitulo: 'TIENDA / SHOP',
          productoNombre: rawNom,
          integrante: cat?.integrante || 'Shop',
          era: cat?.grupo || 'Tienda',
          imagenUrl: ped.imagen_producto || ped.itemImage || cat?.imagen_producto || null,
          cantidad: 1,
          precioTotal: total,
          abonado: abon,
          estadoPago: rawEstado || (abon >= total && total > 0 ? 'Pagado' : abon > 0 ? 'Abonado' : 'Sin pagar'),
        });
      });

      compsData.forEach((c: any) => {
        const mail = String(c.owner_email || c.user_email || c.email || c.userEmail || '').toLowerCase().trim();
        const code = String(c.codigo_joiner || c.joinerCode || '').trim().toUpperCase();
        const j = asegurar(mail, code);
        if (j) j.comprobantes.push(c);
      });

      enviosData.forEach((s: any) => {
        const mail = String(s.user_email || s.email || s.userEmail || '').toLowerCase().trim();
        const code = String(s.codigo_joiner || s.joinerCode || '').trim().toUpperCase();
        const j = asegurar(mail, code);
        if (j) j.envios.push(s);
      });

      Object.values(mapaJoiners).forEach((j) => {
        const approvedSum = j.comprobantes
          .filter((c) => isApprovedComprobante(c))
          .reduce((sum, c) => sum + Number(c.amount ?? c.monto ?? c.total ?? 0), 0);
        const currentItemPaid = j.items.reduce((sum, it) => sum + Number(it.abonado || 0), 0);
        let extraCredit = Math.max(0, approvedSum - currentItemPaid);

        if (extraCredit > 0) {
          for (const it of j.items) {
            if (extraCredit <= 0) break;
            const pending = Math.max(0, Number(it.precioTotal || 0) - Number(it.abonado || 0));
            if (pending > 0) {
              const applyNow = Math.min(pending, extraCredit);
              it.abonado = Number(it.abonado || 0) + applyNow;
              extraCredit -= applyNow;
              if (it.abonado >= Number(it.precioTotal || 0) - 0.001) {
                it.estadoPago = 'Pagado';
              } else {
                it.estadoPago = 'Abonado';
              }
            }
          }
        }
      });

      const listaFinal = Object.values(mapaJoiners).sort((a, b) => b.items.length - a.items.length);
      setPerfiles(listaFinal);
      const paramMail =
        typeof window !== 'undefined'
          ? new URLSearchParams(window.location.search).get('email')?.toLowerCase().trim()
          : '';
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
      p.instagram.toLowerCase().includes(q) ||
      p.codigoJoiner.toLowerCase().includes(q)
    );
  });

  const activo = perfiles.find((p) => p.email === emailActivo) || perfilesFiltrados.at(0) || null;
  const resumirItems = (items: ItemJoiner[]) => {
    const total = items.reduce((s, i) => s + Math.max(0, Number(i.precioTotal) || 0), 0);
    const pagado = items.reduce(
      (s, i) =>
        s +
        Math.min(
          Math.max(0, Number(i.precioTotal) || 0),
          Math.max(0, Number(i.abonado) || 0)
        ),
      0
    );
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
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-black text-[#493744]">👥 Clientes / Perfil de Joiner</h1>
            <p className="text-xs text-[#8d7684]">Revisa todas las compras, abonos y envíos de cada persona.</p>
          </div>
          <input
            type="text"
            placeholder="🔍 Buscar joiner por nombre, @ig o correo…"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            className="w-full sm:w-72 rounded-2xl border border-[#F0DFE8] bg-white px-4 py-2.5 text-xs font-bold"
          />
        </div>

        <div className="flex gap-2 overflow-x-auto pb-1">
          {perfilesFiltrados.map((p) => {
            const sel = activo?.email === p.email;
            return (
              <button
                key={p.email}
                type="button"
                onClick={() => setEmailActivo(p.email)}
                className={`shrink-0 rounded-full px-3.5 py-2 text-xs font-extrabold transition ${
                  sel
                    ? 'bg-[#B85D8A] text-white shadow-sm'
                    : 'bg-white border border-[#F0DFE8] text-[#6F5B68]'
                }`}
              >
                {p.nombre} ({p.items.length})
              </button>
            );
          })}
        </div>

        {cargando ? (
          <p className="py-10 text-center text-xs font-bold text-[#9a8793]">
            Cargando perfiles de joiners…
          </p>
        ) : !activo ? (
          <div className="rounded-3xl border border-[#F0DFE8] bg-white p-10 text-center text-xs text-[#9a8793]">
            No se encontraron joiners con ese criterio.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
            <aside className="space-y-4 lg:col-span-4">
              <section className="rounded-[28px] border border-[#F0DFE8] bg-white p-5 shadow-sm space-y-4">
                <div className="flex items-center gap-3.5">
                  <div className="grid h-14 w-14 shrink-0 place-items-center rounded-full bg-[#FCEAF2] text-base font-black text-[#B9688D]">
                    {activo.nombre.slice(0, 2).toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <h2 className="truncate text-base font-black text-[#493744]">{activo.nombre}</h2>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px]">
                      {activo.telefono && (
                        <span className="font-bold text-[#6F5B68]">📞 {activo.telefono}</span>
                      )}
                      {telLimpio && (
                        <a
                          href={`https://wa.me/${
                            telLimpio.startsWith('593')
                              ? telLimpio
                              : '593' + telLimpio.replace(/^0/, '')
                          }`}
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

                <div className="grid grid-cols-4 gap-2 rounded-2xl border border-[#F4E6EE] bg-[#FFF9FC] p-3 text-center">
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

                <div className="space-y-1.5 text-xs font-extrabold">
                  <button
                    type="button"
                    onClick={() => setVistaSub('pedidos')}
                    className={`w-full flex items-center justify-between rounded-2xl px-3.5 py-2.5 ${
                      vistaSub === 'pedidos' ? 'bg-[#FCEAF2] text-[#A44E78]' : 'text-[#6F5B68]'
                    }`}
                  >
                    <span>🧸 Pedidos y GOs ({activo.items.length})</span>
                    <span>›</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setVistaSub('pagos')}
                    className={`w-full flex items-center justify-between rounded-2xl px-3.5 py-2.5 ${
                      vistaSub === 'pagos' ? 'bg-[#FCEAF2] text-[#A44E78]' : 'text-[#6F5B68]'
                    }`}
                  >
                    <span>🧾 Comprobantes ({activo.comprobantes.length})</span>
                    <span>›</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setVistaSub('envios')}
                    className={`w-full flex items-center justify-between rounded-2xl px-3.5 py-2.5 ${
                      vistaSub === 'envios' ? 'bg-[#FCEAF2] text-[#A44E78]' : 'text-[#6F5B68]'
                    }`}
                  >
                    <span>🚚 Envíos ({activo.envios.length})</span>
                    <span>›</span>
                  </button>
                </div>

                <div className="space-y-2.5">
                  <div className="rounded-2xl border border-[#F0DFE8] bg-[#FFF9FC] p-3.5 space-y-2 text-xs">
                    <div className="flex items-center justify-between">
                      <p className="font-black text-[#A44E78]">🧸 Group Orders</p>
                      <span className="rounded-full bg-[#FCEAF2] px-2 py-0.5 text-[10px] font-extrabold text-[#A44E78]">
                        GO
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-2 text-center">
                      <div>
                        <p className="text-[10px] text-[#967E8D]">Compras</p>
                        <p className="mt-0.5 font-black text-[#493744]">${resumenGO.total.toFixed(2)}</p>
                      </div>
                      <div>
                        <p className="text-[10px] text-[#967E8D]">Pagado</p>
                        <p className="mt-0.5 font-black text-[#57927E]">${resumenGO.pagado.toFixed(2)}</p>
                      </div>
                      <div>
                        <p className="text-[10px] text-[#967E8D]">Debe</p>
                        <p className="mt-0.5 font-black text-[#B4781E]">${resumenGO.pendiente.toFixed(2)}</p>
                      </div>
                    </div>
                  </div>

                  <div className="rounded-2xl border border-[#E4EDE7] bg-[#F7FCF9] p-3.5 space-y-2 text-xs">
                    <div className="flex items-center justify-between">
                      <p className="font-black text-[#468A6E]">🛍️ Shop</p>
                      <span className="rounded-full bg-[#E8F6EF] px-2 py-0.5 text-[10px] font-extrabold text-[#468A6E]">
                        SHOP
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-2 text-center">
                      <div>
                        <p className="text-[10px] text-[#7A9587]">Compras</p>
                        <p className="mt-0.5 font-black text-[#493744]">${resumenShop.total.toFixed(2)}</p>
                      </div>
                      <div>
                        <p className="text-[10px] text-[#7A9587]">Pagado</p>
                        <p className="mt-0.5 font-black text-[#57927E]">${resumenShop.pagado.toFixed(2)}</p>
                      </div>
                      <div>
                        <p className="text-[10px] text-[#7A9587]">Debe</p>
                        <p className="mt-0.5 font-black text-[#B4781E]">${resumenShop.pendiente.toFixed(2)}</p>
                      </div>
                    </div>
                  </div>

                  <div className="rounded-2xl border border-[#F4E6EE] bg-white p-3.5 space-y-1.5 text-xs">
                    <p className="font-black text-[#493744]">Resumen general</p>
                    <div className="flex justify-between text-[#806B79]">
                      <span>Total de compras</span>
                      <strong className="text-[#493744]">${totalCompras.toFixed(2)}</strong>
                    </div>
                    <div className="flex justify-between text-[#806B79]">
                      <span>Total pagado</span>
                      <strong className="text-[#57927E]">${totalPagado.toFixed(2)}</strong>
                    </div>
                    <div className="flex justify-between border-t border-[#F0DFE8] pt-1.5 font-black text-[#B9688D]">
                      <span>Deuda total</span>
                      <span>${saldoPendiente.toFixed(2)}</span>
                    </div>
                  </div>
                </div>
              </section>
            </aside>

            <section className="space-y-4 lg:col-span-8">
              {vistaSub === 'pedidos' && (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex gap-2">
                      {[
                        { id: 'TODOS', label: `Todos (${activo.items.length})` },
                        {
                          id: 'SHOP',
                          label: `🛍️ Tienda (${activo.items.filter((i) => i.origen === 'SHOP').length})`,
                        },
                        {
                          id: 'GO',
                          label: `🧸 GOs (${activo.items.filter((i) => i.origen === 'GO').length})`,
                        },
                      ].map((t) => (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => setTabCanal(t.id as any)}
                          className={`rounded-full px-4 py-2 text-xs font-extrabold transition ${
                            tabCanal === t.id
                              ? 'bg-[#B85D8A] text-white shadow-sm'
                              : 'bg-white border border-[#F0DFE8] text-[#7B6673]'
                          }`}
                        >
                          {t.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {Object.keys(gruposMapa).length === 0 ? (
                    <div className="rounded-3xl border border-[#F0DFE8] bg-white p-8 text-center text-xs text-[#9a8793]">
                      Sin artículos en esta categoría.
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {Object.entries(gruposMapa).map(([tituloGrupo, lista]) => {
                        const todosPagados = lista.every(
                          (i) => i.abonado >= i.precioTotal - 0.001 || isPaidStatus(i.estadoPago)
                        );
                        return (
                          <article
                            key={tituloGrupo}
                            className="rounded-[28px] border border-[#F0DFE8] bg-white p-4 sm:p-5 shadow-sm space-y-3"
                          >
                            <div className="flex items-center justify-between border-b border-[#F4E6EE] pb-2.5">
                              <h3 className="text-xs sm:text-sm font-black text-[#493744]">
                                {tituloGrupo}{' '}
                                <span className="font-bold text-[#967E8D]">
                                  ({lista.length} items)
                                </span>
                              </h3>
                              <span
                                className={`rounded-full px-3 py-1 text-[10px] font-extrabold ${
                                  todosPagados
                                    ? 'bg-[#E8F6EF] text-[#468A6E]'
                                    : 'bg-[#FFF6E0] text-[#B4781E]'
                                }`}
                              >
                                {todosPagados ? 'Pagado' : 'Pendiente'}
                              </span>
                            </div>

                            <div className="divide-y divide-[#FAF0F5]">
                              {lista.map((it) => {
                                const pagadoCompleto =
                                  it.abonado >= it.precioTotal - 0.001 || isPaidStatus(it.estadoPago);
                                return (
                                  <div
                                    key={it.id}
                                    className="flex items-center gap-3 py-3 first:pt-1 last:pb-1"
                                  >
                                    {it.imagenUrl ? (
                                      <img
                                        src={it.imagenUrl}
                                        alt=""
                                        onError={(e) => {
                                          (e.currentTarget as HTMLImageElement).style.display =
                                            'none';
                                        }}
                                        className="h-14 w-14 rounded-2xl object-contain border border-[#F0DFE8] bg-white shrink-0"
                                      />
                                    ) : (
                                      <span className="grid h-14 w-14 place-items-center rounded-2xl bg-[#FCEAF2] text-xl shrink-0">
                                        {it.origen === 'SHOP' ? '🛍️' : '🧸'}
                                      </span>
                                    )}

                                    <div className="min-w-0 flex-1">
                                      <p className="text-xs sm:text-sm font-black text-[#493744] truncate">
                                        {it.productoNombre}
                                      </p>
                                      <div className="mt-1 flex flex-wrap gap-1.5">
                                        <span className="rounded-full bg-[#FCEAF2] px-2.5 py-0.5 text-[10px] font-extrabold text-[#B9688D]">
                                          🎀 {it.integrante}
                                        </span>
                                        <span className="rounded-full bg-[#F2EEFC] px-2.5 py-0.5 text-[10px] font-extrabold text-[#6F58A8]">
                                          💮 {it.era}
                                        </span>
                                      </div>
                                    </div>

                                    <div className="text-right shrink-0 space-y-1">
                                      <p className="text-xs sm:text-sm font-black text-[#493744]">
                                        ${it.precioTotal.toFixed(2)} USD
                                      </p>
                                      <p className="text-[10px] text-[#967E8D]">x{it.cantidad}</p>
                                      <span
                                        className={`inline-block rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${
                                          pagadoCompleto
                                            ? 'bg-[#E8F6EF] text-[#468A6E]'
                                            : it.abonado > 0
                                            ? 'bg-[#FFF6E0] text-[#B4781E]'
                                            : 'bg-[#FFF1F5] text-[#C45882]'
                                        }`}
                                      >
                                        {pagadoCompleto
                                          ? 'Pagado'
                                          : it.abonado > 0
                                          ? `Abonó $${it.abonado.toFixed(2)}`
                                          : 'Sin pagar'}
                                      </span>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-[26px] border border-[#F0DFE8] bg-white px-5 py-3.5 text-xs shadow-sm">
                    <span>
                      Total de items: <strong>{itemsFiltrados.length}</strong>
                    </span>
                    <span>
                      Total: <strong>${totalCompras.toFixed(2)} USD</strong>
                    </span>
                    <span className="rounded-full bg-[#FFF6E0] px-3 py-1 font-black text-[#B4781E]">
                      Saldo pendiente: ${saldoPendiente.toFixed(2)} USD
                    </span>
                  </div>
                </>
              )}

              {vistaSub === 'pagos' && (
                <div className="space-y-3">
                  <h3 className="text-sm font-black text-[#493744]">
                    Comprobantes enviados ({activo.comprobantes.length})
                  </h3>
                  {activo.comprobantes.length === 0 ? (
                    <p className="rounded-3xl border border-[#F0DFE8] bg-white p-6 text-xs text-[#9a8793]">
                      Sin comprobantes registrados.
                    </p>
                  ) : (
                    activo.comprobantes.map((c: any) => (
                      <div
                        key={c.id}
                        className="rounded-2xl border border-[#F0DFE8] bg-white p-4 text-xs flex flex-wrap justify-between gap-2"
                      >
                        <div>
                          <p className="font-black text-[#493744]">
                            ${Number(c.amount ?? c.monto ?? c.total ?? 0).toFixed(2)} USD ·{' '}
                            {c.status || c.estado || 'Pendiente'}
                          </p>
                          <p className="text-[11px] text-[#806B79]">{c.go_title}</p>
                        </div>
                        <Link
                          href="/admin/centro"
                          className="rounded-xl bg-[#FCEAF2] px-3 py-1.5 font-extrabold text-[#B9688D] self-center"
                        >
                          Abrir en Pagos ›
                        </Link>
                      </div>
                    ))
                  )}
                </div>
              )}

              {vistaSub === 'envios' && (
                <div className="space-y-3">
                  <h3 className="text-sm font-black text-[#493744]">
                    Solicitudes de envío ({activo.envios.length})
                  </h3>
                  {activo.envios.length === 0 ? (
                    <p className="rounded-3xl border border-[#E4EDE7] bg-white p-6 text-xs text-[#6B8276]">
                      Sin solicitudes de envío aún.
                    </p>
                  ) : (
                    activo.envios.map((s: any) => (
                      <div
                        key={s.id}
                        className="rounded-2xl border border-[#E4EDE7] bg-white p-4 text-xs space-y-1"
                      >
                        <div className="flex justify-between font-black">
                          <span>
                            {s.ciudad} · {s.metodo_envio}
                          </span>
                          <span className="text-[#57927E]">{s.estado_despacho}</span>
                        </div>
                        <p className="text-[11px] text-[#6B8276] whitespace-pre-line">
                          {s.articulos_incluidos}
                        </p>
                      </div>
                    ))
                  )}
                </div>
              )}
            </section>
          </div>
        )}
      </div>
    </AdminShell>
  );
}
