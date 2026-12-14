'use client';

import { useState, useEffect, useCallback } from 'react';
import { supabase } from '../supabase';
import Link from 'next/link';
import SolicitarEnvioWizard from '../../components/SolicitarEnvioWizard';

export const dynamic = 'force-dynamic';

const PRECIOS_ENVIO: Record<string, number> = {
  'Quito ($3.50)': 3.5,
  'Provincias ($6.50)': 6.5,
  'Selva o Galápagos ($7.50)': 7.5,
};

function abrirChatLia(texto: string) {
  const miNumero = ['593', '999', '530', '327'].join('');
  return `https://wa.me/${miNumero}?text=${encodeURIComponent(texto)}`;
}

function esEstadoCancelado(val: unknown): boolean {
  const s = String(val || '').trim().toLowerCase();
  return s === 'cancelado' || s === 'cancelled' || s === 'anulado';
}

type ItemEscritorio = {
  idUnico: string;
  origen: 'GO' | 'SHOP';
  goTitulo: string;
  productoNombre: string;
  imagenUrl: string | null;
  detalleSlot: string;
  cantidad: number;
  precioTotal: number;
  dueDate: string | null;
  estadoConfirmacion: string;
  estadoPago: string;
  fechaPago: string;
  estadoEnvio?: string;
  montoAbonado?: number;
  estadoLogistica?: string;
  esCancelado?: boolean;
};

type GrupoGoEscritorio = {
  titulo: string;
  origen: 'GO' | 'SHOP';
  items: ItemEscritorio[];
  totalGrupo: number;
};

export default function MiEscritorioJoiner() {
  const [seccionActiva, setSeccionActiva] = useState<'inicio' | 'compras' | 'pagar' | 'bodega'>('inicio');
  const [tabCompras, setTabCompras] = useState<'TODOS' | 'GO' | 'SHOP' | 'CANCELADOS'>('TODOS');
  const [tabPagos, setTabPagos] = useState<'TODOS' | 'GO' | 'SHOP'>('TODOS');
  const [usuarioEmail, setUsuarioEmail] = useState('');
  const [esAdminPreview, setEsAdminPreview] = useState(false);
  const [listaJoinersPreview, setListaJoinersPreview] = useState<
    Array<{ user_email: string; nombre_completo?: string; usuario_red?: string; saldo_billetera?: number }>
  >([]);
  const [joinerSimulado, setJoinerSimulado] = useState('');

  const [nombreJoiner, setNombreJoiner] = useState('');
  const [instagramJoiner, setInstagramJoiner] = useState('');
  const [saldoBilletera, setSaldoBilletera] = useState(0);
  const [guardandoNombre, setGuardandoNombre] = useState(false);

  const [grupos, setGrupos] = useState<GrupoGoEscritorio[]>([]);
  const [itemsCancelados, setItemsCancelados] = useState<ItemEscritorio[]>([]);
  const [solicitudesPrevias, setSolicitudesPrevias] = useState<any[]>([]);
  const [invitacionesCompartidas, setInvitacionesCompartidas] = useState<any[]>([]);
  const [comprobantesPropios, setComprobantesPropios] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const [seleccionadosPago, setSeleccionadosPago] = useState<Record<string, boolean>>({});
  const [abonosPorItem, setAbonosPorItem] = useState<Record<string, string>>({});
  const [fechaPagoInput, setFechaPagoInput] = useState(() => {
    const d = new Date();
    return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  });
  const [numeroComprobante, setNumeroComprobante] = useState('');
  const [titularTransferencia, setTitularTransferencia] = useState('');

  const [comprobanteFile, setComprobanteFile] = useState<File | null>(null);
  const [subiendoComprobante, setSubiendoComprobante] = useState(false);
  const [mensajeComprobante, setMensajeComprobante] = useState('');

  const [itemCeder, setItemCeder] = useState<ItemEscritorio | null>(null);
  const [destinoCeder, setDestinoCeder] = useState('');
  const [cediendo, setCediento] = useState(false);

  const [envioTelefono, setEnvioTelefono] = useState('');
  const [enviandoSolicitud, setEnviandoSolicitud] = useState(false);

  const cargarMisPedidos = useCallback(
    async (overrideEmail?: string) => {
      setLoading(true);
      try {
        const {
          data: { session },
        } = await supabase.auth.getSession();
        const rawEmail = session?.user?.email?.toLowerCase().trim() || '';
        let email = rawEmail;

        let allPerfs = listaJoinersPreview;
        if (allPerfs.length === 0 && session?.access_token) {
          const { data: perfsData } = await supabase
            .from('perfiles_joiners')
            .select('user_email, nombre_completo, usuario_red, saldo_billetera');
          allPerfs = (perfsData || []).filter((p: any) => p?.user_email);
          setListaJoinersPreview(allPerfs);
        }

        if (rawEmail === 'liahwang1852@gmail.com') {
          setEsAdminPreview(true);
          const soloJoiners = allPerfs.filter((p) => p.user_email !== 'liahwang1852@gmail.com');
          const elegido = (
            overrideEmail ||
            joinerSimulado ||
            soloJoiners.at(0)?.user_email ||
            ''
          )
            .toLowerCase()
            .trim();
          if (elegido && elegido !== joinerSimulado) setJoinerSimulado(elegido);
          email = elegido;
        }

        setUsuarioEmail(email);

        if (email && session?.access_token) {
          const [
            { data: perfil },
            { data: segs },
            { data: peds },
            { data: sols },
            { data: todosProdsUsuario },
          ] = await Promise.all([
            supabase.from('perfiles_joiners').select('*').eq('user_email', email).maybeSingle(),
            supabase.from('seguimiento_claims').select('*').eq('user_email', email),
            supabase
              .from('pedidos')
              .select('*')
              .eq('user_email', email)
              .order('id', { ascending: false }),
            supabase.from('solicitudes_envio').select('*').order('id', { ascending: false }),
            supabase
              .from('productos')
              .select(
                'id, nombre_producto, precio, go_id, imagen_producto, due_date, claims_integrantes, gos(title, estado_logistica, status, estado)'
              ),
          ]);

          try {
            const rComps = await fetch('/api/data/comprobantes_pago', {
              headers: { Authorization: `Bearer ${session.access_token}` },
              cache: 'no-store',
            });
            const jComps = await rComps.json().catch(() => ({}));
            if (Array.isArray(jComps?.data)) {
              setComprobantesPropios(
                jComps.data.filter(
                  (c: any) => String(c.owner_email || '').toLowerCase().trim() === email
                )
              );
            }
          } catch {}

          let walletVal = Number(
            (perfil as any)?.saldo_billetera ?? (perfil as any)?.walletBalance ?? 0
          );

          try {
            const joinerUrl =
              esAdminPreview && email
                ? `/api/joiner?povUid=${encodeURIComponent(email)}`
                : '/api/joiner';
            const rJoiner = await fetch(joinerUrl, {
              headers: { Authorization: `Bearer ${session.access_token}` },
              cache: 'no-store',
            });
            if (rJoiner.ok) {
              const jData = await rJoiner.json().catch(() => null);
              const apiWallet = Number(
                jData?.walletBalance ??
                  jData?.profile?.walletBalance ??
                  jData?.profile?.saldo_billetera ??
                  NaN
              );
              if (Number.isFinite(apiWallet)) {
                walletVal = apiWallet;
              }
            }
          } catch {}

          setSaldoBilletera(Number.isFinite(walletVal) && walletVal > 0 ? Math.round(walletVal * 100) / 100 : 0);

          if (perfil) {
            setNombreJoiner(perfil.nombre_completo || '');
            setTitularTransferencia(perfil.nombre_completo || '');
            setInstagramJoiner(perfil.usuario_red || '');
            if (perfil.telefono) setEnvioTelefono(perfil.telefono);
          }

          const solsList = Array.isArray(sols) ? sols : [];
          setSolicitudesPrevias(
            solsList.filter((s: any) => String(s.user_email || '').toLowerCase().trim() === email)
          );
          setInvitacionesCompartidas(
            solsList.filter(
              (s: any) =>
                String(s.companera_email || '').toLowerCase().trim() === email &&
                s.estado_despacho === 'Esperando aceptación de compañera'
            )
          );

          const mapaSeg: Record<string, any> = {};
          if (Array.isArray(segs)) {
            segs.forEach((s: any) => {
              if (s?.claim_key) mapaSeg[s.claim_key] = s;
            });
          }

          const mapaGrupos: Record<string, GrupoGoEscritorio> = {};
          const canceladosList: ItemEscritorio[] = [];

          const agregarItem = (
            tituloGrupo: string,
            origen: 'GO' | 'SHOP',
            item: ItemEscritorio
          ) => {
            if (item.esCancelado || esEstadoCancelado(item.estadoConfirmacion)) {
              canceladosList.push({
                ...item,
                esCancelado: true,
                estadoConfirmacion: 'Cancelado',
              });
              return;
            }
            if (!mapaGrupos[tituloGrupo]) {
              mapaGrupos[tituloGrupo] = {
                titulo: tituloGrupo,
                origen,
                items: [],
                totalGrupo: 0,
              };
            }
            mapaGrupos[tituloGrupo].items.push(item);
            mapaGrupos[tituloGrupo].totalGrupo += item.precioTotal;
          };

          if (Array.isArray(todosProdsUsuario)) {
            todosProdsUsuario.forEach((p: any) => {
              const claims = p?.claims_integrantes || {};
              const goObj = Array.isArray(p?.gos) ? p.gos.at(0) : p?.gos;
              const goTitle = goObj?.title || 'Group Order';
              const goEstadoLog = goObj?.estado_logistica || 'Esperando cierre';
              const goCancelado =
                esEstadoCancelado(goObj?.status) ||
                esEstadoCancelado(goObj?.estado) ||
                esEstadoCancelado(goObj?.estado_logistica);

              Object.entries(claims).forEach(([integrante, dataClaim]: [string, any]) => {
                if (!dataClaim) return;
                const claimKey = p.id + '-' + integrante;
                const seg = mapaSeg[claimKey];

                let qty = 0;
                if (typeof dataClaim === 'string' && dataClaim.toLowerCase().trim() === email) {
                  qty = 1;
                } else if (typeof dataClaim === 'object' && dataClaim !== null) {
                  qty = Object.entries(dataClaim).reduce((acc, [mailC, cant]: [string, any]) => {
                    return String(mailC).toLowerCase().trim() === email && Number(cant) > 0
                      ? acc + Number(cant)
                      : acc;
                  }, 0);
                }

                if (qty > 0) {
                  const itemCancelado =
                    goCancelado || esEstadoCancelado(seg?.estado_confirmacion);
                  agregarItem(goTitle, 'GO', {
                    idUnico: claimKey + '-' + email,
                    origen: 'GO',
                    goTitulo: goTitle,
                    productoNombre: p.nombre_producto || 'Artículo GO',
                    imagenUrl: p.imagen_producto || null,
                    detalleSlot: integrante,
                    cantidad: qty,
                    precioTotal: Number(p.precio || 0) * qty,
                    dueDate: p.due_date || null,
                    estadoConfirmacion: itemCancelado
                      ? 'Cancelado'
                      : seg?.estado_confirmacion || 'Pendiente',
                    estadoPago: seg?.estado_pago || 'Sin pagar',
                    fechaPago: seg?.fecha_pago || '',
                    montoAbonado: Number(seg?.monto_abonado || 0),
                    estadoLogistica: goEstadoLog,
                    esCancelado: itemCancelado,
                  });
                }
              });
            });
          }

          if (Array.isArray(peds)) {
            peds.forEach((ped: any) => {
              const pedCancelado =
                esEstadoCancelado(ped.estado_confirmacion) || esEstadoCancelado(ped.status);
              agregarItem('Tienda / Shop', 'SHOP', {
                idUnico: 'shop-' + ped.id,
                origen: 'SHOP',
                goTitulo: 'Tienda / Shop',
                productoNombre: ped.producto_nombre || ped.detalles || 'Compra Tienda',
                imagenUrl: ped.imagen_producto || null,
                detalleSlot: ped.estado_envio || 'En bodega',
                cantidad: 1,
                precioTotal: Number(ped.total_pagar || 0),
                dueDate: null,
                estadoConfirmacion: pedCancelado
                  ? 'Cancelado'
                  : ped.estado_confirmacion || 'Pendiente',
                estadoPago: ped.estado_pago || 'Sin pagar',
                fechaPago: ped.fecha_pago || '',
                estadoEnvio: ped.estado_envio || 'En bodega',
                montoAbonado: Number(ped.monto_abonado || 0),
                esCancelado: pedCancelado,
              });
            });
          }

          setGrupos(Object.values(mapaGrupos));
          setItemsCancelados(canceladosList);
        }
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    },
    [joinerSimulado, listaJoinersPreview, esAdminPreview]
  );

  useEffect(() => {
    cargarMisPedidos();
  }, []);

  async function handleGuardarMiPerfil(e: React.FormEvent) {
    e.preventDefault();
    if (!usuarioEmail || !nombreJoiner.trim()) return;
    setGuardandoNombre(true);
    const { error } = await supabase.from('perfiles_joiners').upsert(
      {
        user_email: usuarioEmail.toLowerCase().trim(),
        nombre_completo: nombreJoiner.trim(),
        usuario_red: instagramJoiner.trim()
          ? '@' + instagramJoiner.replace('@', '').trim()
          : '',
        telefono: envioTelefono.trim(),
      },
      { onConflict: 'user_email' }
    );
    setGuardandoNombre(false);
    if (error) alert('Error al guardar: ' + error.message);
    else {
      alert('✅ ¡Tus datos quedaron guardados!');
      cargarMisPedidos();
    }
  }

  const resolverEmailJoiner = (entrada: string): string => {
    const limpio = entrada.trim().toLowerCase();
    if (!limpio) return '';
    if (limpio.includes('@') && limpio.includes('.')) return limpio;
    const igBuscado = limpio.replace(/^@/, '');
    const encontrado = listaJoinersPreview.find(
      (p) =>
        String(p.usuario_red || '')
          .toLowerCase()
          .replace(/^@/, '')
          .trim() === igBuscado
    );
    return encontrado?.user_email ? encontrado.user_email.toLowerCase().trim() : '';
  };

  async function handleConfirmarCederItem(e: React.FormEvent) {
    e.preventDefault();
    if (!itemCeder) return;
    const emailNuevo = resolverEmailJoiner(destinoCeder);
    if (!emailNuevo || emailNuevo === usuarioEmail) {
      return alert(
        'Escribe el correo o @instagram válido de la joiner que recibirá el artículo.'
      );
    }
    setCediento(true);
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      const token = session?.access_token;
      if (!token) throw new Error('Inicia sesión nuevamente.');
      const headers = {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      };

      if (itemCeder.origen === 'SHOP' && itemCeder.idUnico.startsWith('shop-')) {
        const idPed = Number(itemCeder.idUnico.replace('shop-', ''));
        await fetch('/api/data/pedidos', {
          method: 'PATCH',
          headers,
          body: JSON.stringify({
            filters: [['id', idPed]],
            values: { user_email: emailNuevo },
          }),
        });
      } else if (itemCeder.origen === 'GO') {
        const sinMail = itemCeder.idUnico.replace(`-${usuarioEmail}`, '');
        const guionIdx = sinMail.indexOf('-');
        const prodIdRaw = sinMail.slice(0, guionIdx);
        const prodId = Number.isNaN(Number(prodIdRaw)) ? prodIdRaw : Number(prodIdRaw);
        const { data: prodActual } = await supabase
          .from('productos')
          .select('claims_integrantes')
          .eq('id', prodId)
          .maybeSingle();
        const claims = { ...(prodActual?.claims_integrantes || {}) };
        const slotVal = claims[itemCeder.detalleSlot];

        if (typeof slotVal === 'string') {
          claims[itemCeder.detalleSlot] = emailNuevo;
        } else if (slotVal && typeof slotVal === 'object') {
          const objSlot = { ...slotVal };
          const cantMover = Number(objSlot[usuarioEmail] || itemCeder.cantidad || 1);
          delete objSlot[usuarioEmail];
          objSlot[emailNuevo] = Number(objSlot[emailNuevo] || 0) + cantMover;
          claims[itemCeder.detalleSlot] = objSlot;
        }

        await fetch('/api/data/productos', {
          method: 'PATCH',
          headers,
          body: JSON.stringify({
            filters: [['id', prodId]],
            values: { claims_integrantes: claims },
          }),
        });

        await fetch('/api/data/seguimiento_claims', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            action: 'upsert',
            records: [
              {
                claim_key: sinMail,
                user_email: usuarioEmail,
                estado_confirmacion: 'Cancelado',
              },
            ],
          }),
        });
      }

      alert(`✅ ¡Artículo cedido exitosamente a ${emailNuevo}!`);
      setItemCeder(null);
      setDestinoCeder('');
      await cargarMisPedidos();
    } catch (err: any) {
      alert(err?.message || 'Error al ceder el artículo.');
    } finally {
      setCediento(false);
    }
  }

  async function responderInvitacionCompartida(sol: any, aceptar: boolean) {
    setEnviandoSolicitud(true);
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      const token = session?.access_token;
      if (!token) throw new Error('Inicia sesión nuevamente.');
      const nuevoTexto = aceptar
        ? `${sol.articulos_incluidos || ''}\n✅ Aceptado por compañera: ${
            nombreJoiner || usuarioEmail
          } (@${instagramJoiner.replace('@', '')})`
        : sol.articulos_incluidos;

      await fetch('/api/data/solicitudes_envio', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          filters: [['id', sol.id]],
          values: {
            estado_despacho: aceptar ? 'Pendiente' : 'Rechazado por compañera',
            articulos_incluidos: nuevoTexto,
          },
        }),
      });
      alert(
        aceptar
          ? '✅ ¡Aceptaste el envío compartido!'
          : '❌ Rechazaste la invitación de envío.'
      );
      await cargarMisPedidos();
    } catch (err: any) {
      alert(err?.message || 'Error al responder invitación.');
    } finally {
      setEnviandoSolicitud(false);
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-[#FAF8F9] flex items-center justify-center font-mono text-xs text-zinc-400">
        ✧ cargando tu cuenta y bodega... 🎀
      </div>
    );
  }

  if (!usuarioEmail) {
    return (
      <div className="min-h-screen bg-[#FAF8F9] flex flex-col items-center justify-center p-4 gap-4">
        <p className="text-sm font-bold text-zinc-700">
          Inicia sesión para ver tus compras y bodega 🎀
        </p>
        <Link
          href="/joiner-login"
          className="px-6 py-2.5 rounded-full bg-pink-600 text-white text-xs font-bold"
        >
          Iniciar sesión ➔
        </Link>
      </div>
    );
  }

  const todosLosItems = grupos
    .flatMap((g) => g.items)
    .filter((i) => !i.esCancelado && !esEstadoCancelado(i.estadoConfirmacion));
  const itemsSinPagar = todosLosItems.filter((i) => i.estadoPago !== 'Pagado');
  const itemsPagadosTodos = todosLosItems.filter(
    (i) => i.estadoPago === 'Pagado' && i.estadoEnvio !== 'Enviado'
  );
  const itemsPagadosEnBodega = itemsPagadosTodos.filter(
    (i) => i.origen === 'SHOP' || i.estadoLogistica === 'Llegó a hyuneatelier'
  );

  const hoy = new Date();
  hoy.setHours(0, 0, 0, 0);

  const diasParaVencer = (dueDate?: string | null): number | null => {
    if (!dueDate) return null;
    const limite = new Date(dueDate + 'T00:00:00');
    if (Number.isNaN(limite.getTime())) return null;
    return Math.ceil((limite.getTime() - hoy.getTime()) / (1000 * 60 * 60 * 24));
  };

  const itemsVencidos = itemsSinPagar.filter((i) => {
    const d = diasParaVencer(i.dueDate);
    return d !== null && d < 0;
  });
  const itemsPorVencer = itemsSinPagar.filter((i) => {
    const d = diasParaVencer(i.dueDate);
    return d !== null && d >= 0 && d <= 3;
  });
  const itemsUrgentes = [...itemsVencidos, ...itemsPorVencer];
  const formatearFechaLimite = (fecha?: string | null) => {
    if (!fecha) return '';
    const partes = String(fecha).slice(0, 10).split('-');
    if (partes.length !== 3) return String(fecha);
    return `${partes[2]}/${partes[1]}/${partes[0]}`;
  };

  const diasProximoVenc =
    itemsSinPagar
      .map((i) => diasParaVencer(i.dueDate))
      .filter((d): d is number => d !== null)
      .sort((a, b) => a - b)
      .at(0) ?? null;

  const inicialAvatar = (nombreJoiner || usuarioEmail).slice(0, 2).toUpperCase();
  const itemsAPagarHoy = itemsSinPagar.filter((i) => !!seleccionadosPago[i.idUnico]);
  const diasMoraPorItem = (dueDate?: string | null) => {
    if (!dueDate || !fechaPagoInput) return 0;
    const due = new Date(`${dueDate}T00:00:00`);
    const paid = new Date(`${fechaPagoInput}T00:00:00`);
    if (Number.isNaN(due.getTime()) || Number.isNaN(paid.getTime())) return 0;
    return Math.max(0, Math.floor((paid.getTime() - due.getTime()) / 86400000));
  };
  const moraPorItem = (it: ItemEscritorio) =>
    Math.round(diasMoraPorItem(it.dueDate) * 0.5 * 100) / 100;

  // No se resta la billetera automáticamente de la deuda total porque cada joiner elige en qué aplicarla.
  const saldoPendienteCuenta = itemsSinPagar.reduce(
    (sum, it) => sum + Math.max(0, Number(it.precioTotal || 0) - Number(it.montoAbonado || 0)),
    0
  );
  const totalPendientePagar = itemsAPagarHoy.reduce(
    (sum, it) => sum + Math.max(0, it.precioTotal - Number(it.montoAbonado || 0)),
    0
  );
  const totalPrincipalMarcado = itemsAPagarHoy.reduce((sum, it) => {
    const saldo = Math.max(0, it.precioTotal - Number(it.montoAbonado || 0));
    const val = Number(abonosPorItem[it.idUnico] ?? saldo);
    return sum + (Number.isFinite(val) && val > 0 && val <= saldo + 0.005 ? val : 0);
  }, 0);
  const totalMoraMarcada = itemsAPagarHoy.reduce((sum, it) => sum + moraPorItem(it), 0);
  const totalAbonoMarcados =
    Math.round((totalPrincipalMarcado + totalMoraMarcada) * 100) / 100;
  const importeValido =
    itemsAPagarHoy.length > 0 &&
    totalPrincipalMarcado > 0 &&
    totalPrincipalMarcado <= totalPendientePagar + 0.005;

  const itemsCompraVisibles =
    tabCompras === 'CANCELADOS'
      ? itemsCancelados
      : todosLosItems.filter((i) => (tabCompras === 'TODOS' ? true : i.origen === tabCompras));
  const itemsPagoVisibles = itemsSinPagar.filter((i) =>
    tabPagos === 'TODOS' ? true : i.origen === tabPagos
  );
  const bodegaGo = itemsPagadosEnBodega.filter((i) => i.origen === 'GO');
  const bodegaShop = itemsPagadosEnBodega.filter((i) => i.origen === 'SHOP');

  return (
    <div className="min-h-screen bg-[#FFF9FC] font-sans text-[#4F3D49] pb-32">
      {esAdminPreview && (
        <div className="bg-[#D982A7] px-4 py-2 text-white">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-black">👁️ Modo Admin · Viendo a:</span>
              <select
                value={joinerSimulado}
                onChange={(e) => {
                  const sel = e.target.value;
                  setJoinerSimulado(sel);
                  cargarMisPedidos(sel);
                }}
                className="rounded-lg bg-white px-2.5 py-1 text-xs font-extrabold text-[#493744]"
              >
                {listaJoinersPreview
                  .filter((j) => j.user_email !== 'liahwang1852@gmail.com')
                  .map((j) => (
                    <option key={j.user_email} value={j.user_email}>
                      {j.nombre_completo ? `${j.nombre_completo} (${j.user_email})` : j.user_email}
                    </option>
                  ))}
              </select>
            </div>
            <Link
              href="/admin/centro"
              className="rounded-lg bg-white/25 px-3 py-1 font-extrabold"
            >
              ← Volver a Admin
            </Link>
          </div>
        </div>
      )}

      <header className="sticky top-0 z-30 border-b border-[#F2DCE8] bg-[#FFFCFE]/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3.5 sm:px-6">
          {seccionActiva !== 'inicio' ? (
            <button
              type="button"
              onClick={() => setSeccionActiva('inicio')}
              className="flex items-center gap-2 text-sm font-black text-[#493744]"
            >
              <span className="grid h-8 w-8 place-items-center rounded-full bg-[#FCEAF2] text-[#B9688D]">
                ‹
              </span>
              <span>
                {seccionActiva === 'compras'
                  ? 'Mis compras'
                  : seccionActiva === 'pagar'
                  ? 'Registrar un pago'
                  : 'Mi bodega y envíos'}
              </span>
            </button>
          ) : (
            <span className="font-serif text-xl font-black text-[#493744]">
              Hyuneatelier <span className="text-[#D982A7]">♡</span>
            </span>
          )}
          <div className="flex items-center gap-2 text-xs font-bold">
            <Link
              href="/gos"
              className="rounded-full border border-[#EADCE5] bg-white px-3 py-1.5 text-[#8B647A]"
            >
              🧸 GOs
            </Link>
            <Link
              href="/shop"
              className="rounded-full border border-[#EADCE5] bg-white px-3 py-1.5 text-[#8B647A]"
            >
              🛍️ Shop
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 pt-5 sm:px-6 space-y-5">
        {invitacionesCompartidas.length > 0 && (
          <div className="space-y-2">
            {invitacionesCompartidas.map((inv) => (
              <div
                key={inv.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-amber-300 bg-amber-50 p-4 text-xs"
              >
                <div>
                  <p className="font-black text-amber-950">
                    🤝 {inv.nombre_completo || inv.user_email} te invitó a compartir envío
                  </p>
                  <p className="text-[11px] text-amber-800">
                    Destino: {inv.ciudad} — {inv.direccion}
                  </p>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={enviandoSolicitud}
                    onClick={() => responderInvitacionCompartida(inv, true)}
                    className="rounded-xl bg-emerald-600 px-3.5 py-2 font-extrabold text-white"
                  >
                    ✓ Aceptar
                  </button>
                  <button
                    type="button"
                    disabled={enviandoSolicitud}
                    onClick={() => responderInvitacionCompartida(inv, false)}
                    className="rounded-xl border border-rose-200 bg-white px-3 py-2 font-extrabold text-rose-600"
                  >
                    ✕ Rechazar
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h1 className="text-2xl font-black text-[#493744] sm:text-3xl">
              Mi escritorio <span className="text-[#D982A7]">♡</span>
            </h1>
            <p className="text-xs text-[#806B79]">
              Hola, {nombreJoiner.trim().split(' ').at(0) || usuarioEmail.split('@').at(0)}
            </p>
          </div>
          <span className="rounded-full border border-[#F0D7E4] bg-[#FCEAF2]/70 px-3.5 py-1 text-xs font-extrabold text-[#B9688D]">
            {instagramJoiner ? `@${instagramJoiner.replace(/^@/, '')}` : usuarioEmail}
          </span>
        </div>

        <div className="grid grid-cols-4 gap-2 sm:max-w-lg">
          {[
            { id: 'inicio', icon: '🏠', label: 'Resumen' },
            { id: 'compras', icon: '🛍️', label: 'Mis compras' },
            { id: 'pagar', icon: '💳', label: 'Registrar pago' },
            { id: 'bodega', icon: '📦', label: 'Bodega / Envío' },
          ].map((nav) => (
            <button
              key={nav.id}
              type="button"
              onClick={() => setSeccionActiva(nav.id as any)}
              className={`flex flex-col items-center gap-1 rounded-2xl border p-2.5 text-center transition ${
                seccionActiva === nav.id
                  ? 'border-[#D982A7] bg-[#FCEAF2] text-[#B9688D] shadow-sm'
                  : 'border-[#F0DFE8] bg-white text-[#806B79]'
              }`}
            >
              <span className="text-base">{nav.icon}</span>
              <span className="text-[11px] font-extrabold leading-tight">{nav.label}</span>
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
          <aside className="space-y-4 lg:col-span-4">
            <section className="rounded-[26px] border border-[#F0DFE8] bg-white p-4 shadow-sm space-y-3">
              <h2 className="text-sm font-black text-[#493744]">Resumen de mi cuenta</h2>
              <div className="grid grid-cols-2 gap-2.5">
                <div className="rounded-2xl border border-[#F4E6EE] bg-[#FFF9FC] p-3">
                  <p className="text-[11px] font-bold text-[#967E8D]">Saldo pendiente</p>
                  <p className="mt-1 text-xl font-black text-[#B9688D]">
                    ${saldoPendienteCuenta.toFixed(2)}
                  </p>
                </div>
                <div className="rounded-2xl border border-[#E7D5FF] bg-[#FAF5FF] p-3">
                  <p className="text-[11px] font-bold text-[#6B21A8]">Billetera virtual</p>
                  <p className="mt-1 text-xl font-black text-[#6B21A8]">
                    ${saldoBilletera.toFixed(2)}
                  </p>
                  <p className="mt-0.5 text-[10px] text-[#7E22CE]">Saldo a favor a elección</p>
                </div>
                <div className="rounded-2xl border border-[#F4E6EE] bg-[#FFF9FC] p-3">
                  <p className="text-[11px] font-bold text-[#967E8D]">Próximo vencimiento</p>
                  <p className="mt-1 text-xl font-black text-[#B18C45]">
                    {diasProximoVenc === null
                      ? 'Sin fecha'
                      : diasProximoVenc < 0
                      ? 'Vencido'
                      : `${diasProximoVenc} días`}
                  </p>
                </div>
                <div className="rounded-2xl border border-[#E2EFE8] bg-[#F0FAF4]/70 p-3">
                  <p className="text-[11px] font-bold text-[#5B7466]">En bodega</p>
                  <p className="mt-1 text-xl font-black text-[#57927E]">
                    {itemsPagadosEnBodega.length}
                  </p>
                </div>
              </div>

              {itemsUrgentes.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSeccionActiva('pagar')}
                  className={`w-full text-left flex items-center justify-between gap-2 rounded-2xl border p-3 text-xs ${
                    itemsVencidos.length
                      ? 'border-red-300 bg-red-50'
                      : 'border-amber-200 bg-amber-50'
                  }`}
                >
                  <div>
                    {itemsVencidos.length > 0 && (
                      <p className="font-black text-red-800">
                        ⚠️ {itemsVencidos.length} artículo(s) vencido(s)
                      </p>
                    )}
                    {itemsPorVencer.length > 0 && (
                      <p className="font-black text-amber-950">
                        🔔 {itemsPorVencer.length} artículo(s) por vencer en los próximos 3 días
                      </p>
                    )}
                    <p
                      className={`text-[10px] ${
                        itemsVencidos.length ? 'text-red-700' : 'text-amber-800'
                      }`}
                    >
                      Revisa las fechas límite en tus artículos GO.
                    </p>
                  </div>
                  <span
                    className={`font-black ${
                      itemsVencidos.length ? 'text-red-800' : 'text-amber-900'
                    }`}
                  >
                    ›
                  </span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setSeccionActiva('pagar')}
                className="w-full rounded-full bg-[#D982A7] py-3 text-xs font-black text-white shadow-sm"
              >
                ⊕ Registrar un pago
              </button>
            </section>

            <section className="rounded-[26px] border border-[#E4EDE7] bg-white p-4 shadow-sm space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-black text-[#435B4E]">📦 Mi bodega</h3>
                <span className="rounded-full bg-[#F0FAF4] px-2.5 py-0.5 text-[11px] font-extrabold text-[#57927E]">
                  {itemsPagadosEnBodega.length} artículos
                </span>
              </div>
              <p className="text-[11px] text-[#6B8276]">
                GOs en bodega: <strong>{bodegaGo.length}</strong> · Shop en bodega:{' '}
                <strong>{bodegaShop.length}</strong>
              </p>
              <button
                type="button"
                onClick={() => setSeccionActiva('bodega')}
                className="w-full rounded-full bg-[#78A997] py-2.5 text-xs font-black text-white"
              >
                Solicitar envío (Individual / Compartido) ›
              </button>
            </section>

            <section className="rounded-[26px] border border-[#F0DFE8] bg-white p-4 shadow-sm space-y-2.5">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#D982A7] text-xs font-black text-white">
                  {inicialAvatar}
                </div>
                <div className="min-w-0">
                  <h3 className="truncate text-xs font-black text-[#493744]">
                    {nombreJoiner || 'Mi perfil'}
                  </h3>
                  <p className="truncate text-[10px] text-[#9B8492]">{usuarioEmail}</p>
                </div>
              </div>
              <form onSubmit={handleGuardarMiPerfil} className="space-y-2">
                <input
                  type="text"
                  placeholder="Nombre y apellido"
                  value={nombreJoiner}
                  onChange={(e) => setNombreJoiner(e.target.value)}
                  className="w-full rounded-xl border border-[#EADDE5] px-3 py-2 text-xs"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    placeholder="@instagram"
                    value={instagramJoiner}
                    onChange={(e) => setInstagramJoiner(e.target.value)}
                    className="rounded-xl border border-[#EADDE5] px-3 py-2 text-xs"
                  />
                  <input
                    type="tel"
                    placeholder="Teléfono"
                    value={envioTelefono}
                    onChange={(e) => setEnvioTelefono(e.target.value)}
                    className="rounded-xl border border-[#EADDE5] px-3 py-2 text-xs"
                  />
                </div>
                <button
                  type="submit"
                  disabled={guardandoNombre}
                  className="w-full rounded-full bg-[#FCEAF2] py-2 text-xs font-black text-[#B9688D]"
                >
                  {guardandoNombre ? 'Guardando…' : 'Guardar datos'}
                </button>
              </form>
            </section>
          </aside>

          <section className="space-y-4 lg:col-span-8">
            {(seccionActiva === 'inicio' || seccionActiva === 'compras') && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-base font-black text-[#493744]">
                    Mis compras ({itemsCompraVisibles.length})
                  </h2>
                  <div className="flex flex-wrap gap-1.5">
                    {(
                      [
                        { id: 'TODOS', label: `Todas (${todosLosItems.length})` },
                        {
                          id: 'GO',
                          label: `GOs (${todosLosItems.filter((i) => i.origen === 'GO').length})`,
                        },
                        {
                          id: 'SHOP',
                          label: `Shop (${todosLosItems.filter((i) => i.origen === 'SHOP').length})`,
                        },
                        {
                          id: 'CANCELADOS',
                          label: `Cancelados (${itemsCancelados.length})`,
                        },
                      ] as const
                    ).map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setTabCompras(tab.id)}
                        className={`rounded-full px-3.5 py-1.5 text-xs font-extrabold transition ${
                          tabCompras === tab.id
                            ? tab.id === 'CANCELADOS'
                              ? 'bg-amber-600 text-white shadow-sm'
                              : 'bg-[#D982A7] text-white shadow-sm'
                            : 'bg-white border border-[#F0DFE8] text-[#806B79]'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                </div>

                {itemsCompraVisibles.length === 0 ? (
                  <div className="rounded-[26px] border border-[#F0DFE8] bg-white p-8 text-center text-xs text-[#967E8D]">
                    No tienes artículos registrados en esta sección.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {itemsCompraVisibles.map((it) => {
                      const esCanc = Boolean(
                        it.esCancelado || esEstadoCancelado(it.estadoConfirmacion)
                      );
                      const abon =
                        !esCanc && it.estadoPago === 'Pagado'
                          ? it.precioTotal
                          : Number(it.montoAbonado || 0);
                      const saldo = esCanc ? 0 : Math.max(0, it.precioTotal - abon);
                      const pct =
                        it.precioTotal > 0
                          ? Math.min(100, Math.round((abon / it.precioTotal) * 100))
                          : 100;
                      const dias = diasParaVencer(it.dueDate);

                      return (
                        <article
                          key={it.idUnico}
                          className={`rounded-[26px] border p-4 shadow-sm space-y-2.5 ${
                            esCanc
                              ? 'border-amber-200 bg-amber-50/40'
                              : 'border-[#F0DFE8] bg-white'
                          }`}
                        >
                          <div className="flex items-start gap-3">
                            {it.imagenUrl ? (
                              <img
                                src={it.imagenUrl}
                                alt=""
                                onError={(e) => {
                                  (e.currentTarget as HTMLImageElement).style.display = 'none';
                                }}
                                className="h-14 w-14 rounded-2xl object-contain border border-[#F0DFE8] bg-white shrink-0"
                              />
                            ) : (
                              <span className="grid h-14 w-14 place-items-center rounded-2xl bg-[#FCEAF2] text-xl shrink-0">
                                {esCanc ? '🚫' : it.origen === 'SHOP' ? '🛍️' : '📦'}
                              </span>
                            )}

                            <div className="min-w-0 flex-1">
                              <div className="flex items-start justify-between gap-2">
                                <span
                                  className={`rounded-full px-2.5 py-0.5 text-[10px] font-black truncate ${
                                    esCanc
                                      ? 'bg-amber-200 text-amber-950'
                                      : 'bg-[#FCEAF2] text-[#B9688D]'
                                  }`}
                                >
                                  {it.origen} · {it.goTitulo}
                                </span>
                                <span className="text-sm font-black text-[#493744] shrink-0">
                                  ${it.precioTotal.toFixed(2)}
                                </span>
                              </div>
                              <p className="mt-1 text-xs font-black text-[#493744]">
                                {it.productoNombre}{' '}
                                {it.cantidad > 1 ? `(x${it.cantidad})` : ''}
                              </p>
                              <p className="text-[11px] text-[#806B79]">{it.detalleSlot}</p>
                            </div>
                          </div>

                          {!esCanc && (
                            <div className="space-y-1">
                              <div className="flex justify-between text-[11px] text-[#806B79]">
                                <span>
                                  Abonado: <strong>${abon.toFixed(2)}</strong>
                                </span>
                                <span>
                                  Falta:{' '}
                                  <strong className="text-[#B9688D]">
                                    ${saldo.toFixed(2)}
                                  </strong>{' '}
                                  · {pct}%
                                </span>
                              </div>
                              <div className="h-2 w-full rounded-full bg-[#F5E7EF] overflow-hidden">
                                <div
                                  className={`h-full transition-all ${
                                    it.estadoPago === 'Pagado'
                                      ? 'bg-[#78A997]'
                                      : 'bg-[#D982A7]'
                                  }`}
                                  style={{ width: `${pct}%` }}
                                />
                              </div>
                            </div>
                          )}

                          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#FAF0F5] pt-2 text-[11px]">
                            {esCanc ? (
                              <span className="rounded-full bg-amber-100 px-3 py-1 font-extrabold text-amber-900">
                                Cancelado · No suma deuda
                                {abon > 0
                                  ? ` (Abono previo: $${abon.toFixed(2)})`
                                  : saldoBilletera > 0
                                  ? ` (Saldo en billetera: $${saldoBilletera.toFixed(2)})`
                                  : ''}
                              </span>
                            ) : it.estadoPago === 'Pagado' ? (
                              <span className="rounded-full bg-[#F0FAF4] px-3 py-1 font-extrabold text-[#57927E]">
                                ✓ Pagado completo
                              </span>
                            ) : dias !== null ? (
                              <span
                                className={`rounded-full px-3 py-1 font-extrabold ${
                                  dias < 0
                                    ? 'bg-rose-100 text-rose-700'
                                    : 'bg-amber-50 text-amber-800'
                                }`}
                              >
                                📅{' '}
                                {it.origen === 'GO' && it.dueDate
                                  ? `FECHA LÍMITE ${formatearFechaLimite(it.dueDate)} · `
                                  : ''}
                                {dias < 0
                                  ? 'Vencido (aplica fee por atraso)'
                                  : `Vence en ${dias} días`}
                              </span>
                            ) : (
                              <span className="rounded-full bg-[#FCEAF2] px-3 py-1 font-extrabold text-[#B9688D]">
                                Pendiente de pago
                              </span>
                            )}

                            {!esCanc &&
                              it.estadoConfirmacion !== 'Cancelado' &&
                              it.estadoEnvio !== 'Enviado' && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setItemCeder(it);
                                    setDestinoCeder('');
                                  }}
                                  className="rounded-xl border border-[#EBC9D9] bg-[#FFF5F8] px-3 py-1 text-[11px] font-extrabold text-[#B9688D]"
                                >
                                  🔄 Ceder artículo
                                </button>
                              )}
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {seccionActiva === 'pagar' && (
              <div className="space-y-4">
                <div className="rounded-[26px] border border-[#CDE6D9] bg-[#E8F6EF]/70 p-4 text-xs text-[#3D6B56]">
                  💳 <strong>Registrar un pago:</strong> Marca los artículos que vas a pagar hoy
                  (de <strong>GOs</strong> o <strong>Shop</strong>) y escribe cuánto abonas a cada
                  uno.
                </div>

                <section className="rounded-[26px] border border-[#E2EFE8] bg-white p-4 sm:p-5 shadow-sm space-y-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-sm font-black text-[#3B5E4E]">
                      1. Tus artículos pendientes de pago ({itemsSinPagar.length})
                    </h2>
                    <div className="flex gap-1.5">
                      {(['TODOS', 'GO', 'SHOP'] as const).map((t) => (
                        <button
                          key={t}
                          type="button"
                          onClick={() => setTabPagos(t)}
                          className={`rounded-full px-3 py-1 text-[11px] font-extrabold ${
                            tabPagos === t
                              ? t === 'SHOP'
                                ? 'bg-[#7B64B4] text-white'
                                : t === 'GO'
                                ? 'bg-[#D982A7] text-white'
                                : 'bg-[#57927E] text-white'
                              : 'bg-[#F6FBF8] text-[#5B7466] border border-[#DCEBE3]'
                          }`}
                        >
                          {t === 'TODOS'
                            ? `Todos (${itemsSinPagar.length})`
                            : t === 'GO'
                            ? `🧸 GOs (${itemsSinPagar.filter((i) => i.origen === 'GO').length})`
                            : `🛍️ Shop (${
                                itemsSinPagar.filter((i) => i.origen === 'SHOP').length
                              })`}
                        </button>
                      ))}
                    </div>
                  </div>

                  {itemsPagoVisibles.length === 0 ? (
                    <p className="py-6 text-center text-xs text-[#6B8276]">
                      ¡No tienes artículos pendientes de pago aquí! 🎉
                    </p>
                  ) : (
                    <div className="space-y-2.5">
                      {itemsPagoVisibles.map((it) => {
                        const marcado = !!seleccionadosPago[it.idUnico];
                        const abonPrev = Number(it.montoAbonado || 0);
                        const saldoItem = Math.max(0, it.precioTotal - abonPrev);
                        const valorInput = abonosPorItem[it.idUnico] ?? saldoItem.toFixed(2);
                        const restanteDespues = Math.max(
                          0,
                          saldoItem - Math.max(0, Number(valorInput || 0))
                        );
                        const esShop = it.origen === 'SHOP';

                        return (
                          <div
                            key={it.idUnico}
                            className={`rounded-2xl border p-3 text-xs space-y-2 transition ${
                              marcado
                                ? 'border-[#78A997] bg-[#F5FBF8]'
                                : 'border-[#EAE6F2] bg-white opacity-75'
                            }`}
                          >
                            <label className="flex items-center gap-3 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={marcado}
                                onChange={(e) => {
                                  const base: Record<string, boolean> = {
                                    ...seleccionadosPago,
                                  };
                                  base[it.idUnico] = e.target.checked;
                                  setSeleccionadosPago(base);
                                  const nuevosAbonos = { ...abonosPorItem };
                                  if (
                                    e.target.checked &&
                                    nuevosAbonos[it.idUnico] === undefined
                                  ) {
                                    nuevosAbonos[it.idUnico] = saldoItem.toFixed(2);
                                  }
                                  setAbonosPorItem(nuevosAbonos);
                                }}
                                className="h-4 w-4 accent-[#57927E]"
                              />
                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap gap-1.5">
                                  <span
                                    className={`rounded-full px-2 py-0.5 text-[9px] font-black ${
                                      esShop
                                        ? 'bg-[#F2EEFC] text-[#6F58A8]'
                                        : 'bg-[#FCEAF2] text-[#C4658E]'
                                    }`}
                                  >
                                    {esShop ? '🛍️ SHOP' : '🧸 GO'} · {it.goTitulo}
                                  </span>
                                  <span className="rounded-full bg-[#FFF6E0] px-2 py-0.5 text-[9px] font-extrabold text-[#B4781E]">
                                    {it.detalleSlot}
                                  </span>
                                </div>
                                <p className="mt-1 font-black text-[#493744] truncate">
                                  {it.productoNombre}
                                </p>
                                {it.origen === 'GO' && it.dueDate && (
                                  <p
                                    className={`mt-1 inline-flex rounded-lg border px-2 py-1 text-[10px] font-black ${
                                      diasParaVencer(it.dueDate)! <= 3
                                        ? 'border-red-300 bg-red-50 text-red-700'
                                        : 'border-[#F1D5DF] bg-[#FFF5F8] text-[#B9688D]'
                                    }`}
                                  >
                                    📅 FECHA LÍMITE: {formatearFechaLimite(it.dueDate)}
                                    {diasParaVencer(it.dueDate)! < 0
                                      ? ' · VENCIDO'
                                      : diasParaVencer(it.dueDate)! <= 3
                                      ? ' · POR VENCER'
                                      : ''}
                                  </p>
                                )}
                                {it.dueDate && (
                                  <p className="text-[10px] text-[#9A6A82]">
                                    Mora según fecha elegida: ${moraPorItem(it).toFixed(2)}
                                  </p>
                                )}
                                <p className="text-[11px] text-[#6B8276]">
                                  Abonado: ${abonPrev.toFixed(2)} / ${it.precioTotal.toFixed(2)} ·{' '}
                                  <strong className="text-[#B4781E]">
                                    Falta: ${saldoItem.toFixed(2)}
                                  </strong>
                                </p>
                              </div>
                            </label>

                            {marcado && (
                              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#DCEBE3] pt-2">
                                <span className="text-[11px] font-bold text-[#4C7A65]">
                                  {restanteDespues > 0.005
                                    ? `🟡 Abono parcial (faltará $${restanteDespues.toFixed(2)})`
                                    : '🟢 Completa el pago'}
                                </span>
                                <div className="flex items-center gap-1">
                                  <span className="font-black text-[#468A6E]">$</span>
                                  <input
                                    type="number"
                                    step="0.01"
                                    min="0"
                                    max={saldoItem}
                                    value={valorInput}
                                    onChange={(e) =>
                                      setAbonosPorItem((prev) => ({
                                        ...prev,
                                        [it.idUnico]: e.target.value,
                                      }))
                                    }
                                    className="w-24 rounded-xl border border-[#9BC2B0] bg-white px-2.5 py-1 text-right font-black text-[#3B5E4E]"
                                  />
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>

                <section className="rounded-[26px] border border-[#E2EFE8] bg-white p-4 sm:p-5 shadow-sm space-y-3.5 text-xs">
                  <div className="rounded-2xl bg-[#E8F6EF] px-4 py-3 space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-black text-[#3B5E4E]">Subtotal de artículos</span>
                      <span className="font-black text-[#468A6E]">
                        ${totalPrincipalMarcado.toFixed(2)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-[#5B7466]">
                        Mora · $0.50 por día después del vencimiento
                      </span>
                      <span className="font-bold text-[#A65D7C]">
                        ${totalMoraMarcada.toFixed(2)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between border-t border-[#CDE4D7] pt-1">
                      <span className="font-black text-[#3B5E4E]">
                        Total de este comprobante
                      </span>
                      <span className="text-lg font-black text-[#468A6E]">
                        ${totalAbonoMarcados.toFixed(2)} USD
                      </span>
                    </div>
                    <p className="text-[10px] text-[#6B8276]">
                      La mora usa la fecha real de transferencia, no el día de subida del
                      comprobante.
                    </p>
                  </div>

                  <div className="rounded-2xl border border-[#E7DDF0] bg-[#F6F3FC] p-3 text-[11px] text-[#5F5282]">
                    <strong>🏦 Banco Pichincha · Ahorros:</strong> 2213367970 · Titular: Isabel
                    Revollar · CI: 1752806388
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-[10px] font-extrabold text-[#5B7466]">
                        Fecha de pago *
                      </label>
                      <input
                        type="date"
                        value={fechaPagoInput}
                        onChange={(e) => setFechaPagoInput(e.target.value)}
                        className="mt-0.5 w-full rounded-xl border border-[#D4E6DC] px-3 py-2 font-bold"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-extrabold text-[#5B7466]">
                        N.° comprobante *
                      </label>
                      <input
                        type="text"
                        placeholder="Ej. TRF-458732"
                        value={numeroComprobante}
                        onChange={(e) => setNumeroComprobante(e.target.value)}
                        className="mt-0.5 w-full rounded-xl border border-[#D4E6DC] px-3 py-2 font-bold"
                      />
                    </div>
                  </div>

                  <input
                    type="text"
                    placeholder="Titular de la transferencia *"
                    value={titularTransferencia}
                    onChange={(e) => setTitularTransferencia(e.target.value)}
                    className="w-full rounded-xl border border-[#D4E6DC] px-3 py-2.5"
                  />

                  <div className="rounded-2xl border border-dashed border-[#9BC2B0] bg-[#F6FBF8] p-3.5 space-y-2">
                    <label className="block font-extrabold text-[#468A6E]">
                      Comprobante de pago (PNG, JPG o PDF) *
                    </label>
                    <input
                      type="file"
                      accept="image/*,application/pdf"
                      onChange={(e) => {
                        setComprobanteFile(e.target.files?.[0] || null);
                        setMensajeComprobante('');
                      }}
                      className="block w-full text-[11px]"
                    />
                    <button
                      type="button"
                      disabled={!comprobanteFile || subiendoComprobante || totalAbonoMarcados <= 0}
                      onClick={async () => {
                        if (!comprobanteFile || totalAbonoMarcados <= 0) return;
                        const refLimpia = numeroComprobante.trim();
                        if (!refLimpia)
                          return setMensajeComprobante('⚠️ Ingresa el N.° de comprobante.');
                        if (!fechaPagoInput)
                          return setMensajeComprobante('⚠️ Selecciona la fecha de pago.');
                        if (!titularTransferencia.trim())
                          return setMensajeComprobante('⚠️ Ingresa el titular.');
                        const dup = comprobantesPropios.some(
                          (c) =>
                            String(c.status || '').toLowerCase() !== 'rechazado' &&
                            (String(c.reference || '').trim().toLowerCase() ===
                              refLimpia.toLowerCase() ||
                              String(c.go_title || '')
                                .toLowerCase()
                                .includes(`ref: ${refLimpia.toLowerCase()}`))
                        );
                        if (dup)
                          return setMensajeComprobante(
                            `⚠️ Ya registraste el comprobante "${refLimpia}".`
                          );
                        const {
                          data: { session },
                        } = await supabase.auth.getSession();
                        const token = session?.access_token;
                        if (!token) return alert('Inicia sesión nuevamente.');
                        setSubiendoComprobante(true);
                        setMensajeComprobante('');
                        try {
                          if (!importeValido)
                            throw new Error(
                              'Selecciona al menos un artículo e ingresa un abono válido para cada uno.'
                            );
                          const scopes = new Set(itemsAPagarHoy.map((i) => i.origen));
                          const detallesLista = itemsAPagarHoy.map((i) => {
                            const saldoI = Math.max(
                              0,
                              i.precioTotal - Number(i.montoAbonado || 0)
                            );
                            const abonoI =
                              Math.round(Number(abonosPorItem[i.idUnico] ?? saldoI) * 100) / 100;
                            if (
                              !Number.isFinite(abonoI) ||
                              abonoI <= 0 ||
                              abonoI > saldoI + 0.005
                            )
                              throw new Error(`Revisa el abono de ${i.productoNombre}.`);
                            const claimBase =
                              i.origen === 'GO'
                                ? i.idUnico.replace(`-${usuarioEmail}`, '')
                                : i.idUnico;
                            return {
                              idUnico: i.idUnico,
                              claimKey: claimBase,
                              origen: i.origen,
                              goTitulo: i.goTitulo,
                              productoNombre: i.productoNombre,
                              slot: i.detalleSlot,
                              imagenUrl: i.imagenUrl || null,
                              monto: abonoI,
                              mora: moraPorItem(i),
                              diasMora: diasMoraPorItem(i.dueDate),
                            };
                          });
                          const form = new FormData();
                          form.append('file', comprobanteFile, comprobanteFile.name);
                          form.append(
                            'scope',
                            scopes.size > 1 ? 'MIXTO' : scopes.has('GO') ? 'GO' : 'SHOP'
                          );
                          form.append('amount', String(totalAbonoMarcados.toFixed(2)));
                          form.append('paymentDate', fechaPagoInput);
                          form.append('reference', refLimpia);
                          form.append('lateFee', String(totalMoraMarcada.toFixed(2)));
                          form.append(
                            'goTitle',
                            `Fecha pago: ${fechaPagoInput} | Ref: ${refLimpia} | Titular: ${titularTransferencia.trim()}`
                          );
                          form.append('itemsDetalle', JSON.stringify(detallesLista));
                          form.append('payerName', titularTransferencia.trim());
                          const response = await fetch('/api/proofs', {
                            method: 'POST',
                            headers: { Authorization: `Bearer ${token}` },
                            body: form,
                          });
                          const resJson = await response.json().catch(() => ({}));
                          if (!response.ok)
                            throw new Error(resJson.error || 'No se pudo subir.');
                          setMensajeComprobante(
                            '✅ ¡Comprobante enviado! Lia lo revisará pronto.'
                          );
                          setComprobanteFile(null);
                          setNumeroComprobante('');
                          await cargarMisPedidos();
                        } catch (err: any) {
                          setMensajeComprobante(
                            '⚠️ ' + (err?.message || 'Error al subir.')
                          );
                        } finally {
                          setSubiendoComprobante(false);
                        }
                      }}
                      className="w-full rounded-full bg-[#57927E] py-3 text-xs font-black text-white disabled:opacity-50"
                    >
                      {subiendoComprobante
                        ? 'Enviando…'
                        : `📨 Enviar comprobante ($${totalAbonoMarcados.toFixed(2)})`}
                    </button>
                    {mensajeComprobante && (
                      <p className="text-[11px] font-bold text-[#468A6E]">
                        {mensajeComprobante}
                      </p>
                    )}
                  </div>
                </section>
              </div>
            )}

            {seccionActiva === 'bodega' && (
              <div className="space-y-4">
                <section className="rounded-[26px] border border-[#E4EDE7] bg-white p-4 shadow-sm space-y-3 text-xs">
                  <h2 className="text-sm font-black text-[#435B4E]">
                    📦 Mi bodega ({itemsPagadosEnBodega.length} artículos)
                  </h2>
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="rounded-2xl border border-[#E2EFE8] bg-[#F0FAF4]/70 p-3">
                      <p className="font-black text-[#57927E]">
                        🧸 GOs en bodega ({bodegaGo.length})
                      </p>
                      <p className="mt-1 text-[11px] text-[#6B8276]">
                        {bodegaGo.map((i) => i.productoNombre).join(', ') || 'Sin ítems aún'}
                      </p>
                    </div>
                    <div className="rounded-2xl border border-[#F0DFE8] bg-[#FFF9FC] p-3">
                      <p className="font-black text-[#B9688D]">
                        🛍️ Shop en bodega ({bodegaShop.length})
                      </p>
                      <p className="mt-1 text-[11px] text-[#806B79]">
                        {bodegaShop.map((i) => i.productoNombre).join(', ') || 'Sin ítems aún'}
                      </p>
                    </div>
                  </div>
                </section>

                <SolicitarEnvioWizard
                  usuarioEmail={usuarioEmail}
                  nombreInicial={nombreJoiner}
                  instagramInicial={instagramJoiner}
                  telefonoInicial={envioTelefono}
                  itemsEnBodega={itemsPagadosEnBodega}
                  todosLosItems={todosLosItems}
                  listaJoiners={listaJoinersPreview}
                  onSuccess={cargarMisPedidos}
                />

                {solicitudesPrevias.length > 0 && (
                  <section className="rounded-[26px] border border-[#E4EDE7] bg-white p-4 shadow-sm space-y-2 text-xs">
                    <h3 className="font-black text-[#435B4E]">
                      Mis solicitudes de envío ({solicitudesPrevias.length})
                    </h3>
                    {solicitudesPrevias.map((sol) => (
                      <div
                        key={sol.id}
                        className="rounded-2xl border border-[#E9EEE9] bg-[#F9FCFA] p-3 space-y-1"
                      >
                        <div className="flex justify-between font-black">
                          <span>
                            {sol.tipo_servicio} · {sol.ciudad}
                          </span>
                          <span className="text-[#57927E]">{sol.estado_despacho}</span>
                        </div>
                        <p className="text-[11px] text-[#6B8276] whitespace-pre-line">
                          {sol.articulos_incluidos}
                        </p>
                      </div>
                    ))}
                  </section>
                )}
              </div>
            )}
          </section>
        </div>
      </main>

      {itemCeder && (
        <div
          onClick={() => setItemCeder(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleConfirmarCederItem}
            className="w-full max-w-md rounded-3xl bg-white p-5 shadow-2xl space-y-4"
          >
            <h3 className="text-base font-black text-[#493744]">
              🔄 Ceder artículo a otra joiner
            </h3>
            <p className="text-xs text-[#806B79]">
              Transferirás{' '}
              <strong>
                {itemCeder.productoNombre} ({itemCeder.detalleSlot})
              </strong>{' '}
              a otra cuenta registrada.
            </p>
            <div>
              <label className="text-xs font-bold text-[#806B79]">
                Correo electrónico o @instagram de quien recibe *
              </label>
              <input
                type="text"
                required
                placeholder="Ej. amiga@gmail.com o @cami_skz"
                value={destinoCeder}
                onChange={(e) => setDestinoCeder(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#EADDE5] px-3 py-2.5 text-xs font-bold"
              />
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setItemCeder(null)}
                className="flex-1 rounded-full border py-2.5 text-xs font-bold"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={cediendo}
                className="flex-1 rounded-full bg-[#D982A7] py-2.5 text-xs font-black text-white"
              >
                {cediendo ? 'Transfiriendo…' : 'Confirmar cesión'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
