'use client';

import { useState, useEffect, useCallback } from 'react';
import { supabase } from '../supabase';
import Link from 'next/link';

export const dynamic = 'force-dynamic';

const PRECIOS_ENVIO: Record<string, number> = {
  'Quito ($3.50)': 3.5,
  'Provincias ($6.50)': 6.5,
  'Selva o Galápagos ($7.50)': 7.5,
};

function abrirChatLia(texto: string) {
  const miNumero = ['593', '999', '530', '327'].join('');
  return `https://wa.me{miNumero}?text=${encodeURIComponent(texto)}`;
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
};

type GrupoGoEscritorio = {
  titulo: string;
  origen: 'GO' | 'SHOP';
  items: ItemEscritorio[];
  totalGrupo: number;
};

export default function MiEscritorioJoiner() {
  const [vista, setVista] = useState<'pedidos' | 'bodega'>('pedidos');
  const [usuarioEmail, setUsuarioEmail] = useState('');
  const [esAdminPreview, setEsAdminPreview] = useState(false);
  const [listaJoinersPreview, setListaJoinersPreview] = useState<Array<{ user_email: string; nombre_completo?: string; usuario_red?: string }>>([]);
  const [joinerSimulado, setJoinerSimulado] = useState('');

  const [nombreJoiner, setNombreJoiner] = useState('');
  const [instagramJoiner, setInstagramJoiner] = useState('');
  const [guardandoNombre, setGuardandoNombre] = useState(false);

  const [grupos, setGrupos] = useState<GrupoGoEscritorio[]>([]);
  const [solicitudesPrevias, setSolicitudesPrevias] = useState<any[]>([]);
  const [invitacionesCompartidas, setInvitacionesCompartidas] = useState<any[]>([]);
  const [comprobantesPropios, setComprobantesPropios] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const [seleccionadosPago, setSeleccionadosPago] = useState<Record<string, boolean>>({});
  const [abonosPorItem, setAbonosPorItem] = useState<Record<string, string>>({});
  const [fechaPagoInput, setFechaPagoInput] = useState(() => new Date().toISOString().slice(0, 10));
  const [numeroComprobante, setNumeroComprobante] = useState('');
  const [titularTransferencia, setTitularTransferencia] = useState('');
  const [montoAbono, setMontoAbono] = useState('');

  const [comprobanteFile, setComprobanteFile] = useState<File | null>(null);
  const [subiendoComprobante, setSubiendoComprobante] = useState(false);
  const [mensajeComprobante, setMensajeComprobante] = useState('');

  const [itemCeder, setItemCeder] = useState<ItemEscritorio | null>(null);
  const [destinoCeder, setDestinoCeder] = useState('');
  const [cediendo, setCediento] = useState(false);

  const [seleccionadosEnvio, setSeleccionadosEnvio] = useState<Record<string, boolean>>({});
  const [esEnvioCompartido, setEsEnvioCompartido] = useState(false);
  const [companeraCompartido, setCompaneraCompartido] = useState('');
  const [incluirFueraPagina, setIncluirFueraPagina] = useState(false);

  const [envioNombre, setEnvioNombre] = useState('');
  const [envioTelefono, setEnvioTelefono] = useState('');
  const [envioCiudad, setEnvioCiudad] = useState('');
  const [envioDireccion, setEnvioDireccion] = useState('');
  const [envioMetodo, setEnvioMetodo] = useState('Quito ($3.50)');
  const [enviandoSolicitud, setEnviandoSolicitud] = useState(false);
  const [urlWhatsappEnvio, setUrlWhatsappEnvio] = useState('');
  const [itemsExtraWsp, setItemsExtraWsp] = useState<string[]>(['']);
  const [fotoExtraWspUrl, setFotoExtraWspUrl] = useState('');
  const [subiendoFotoExtraWsp, setSubiendoFotoExtraWsp] = useState(false);
  const cargarMisPedidos = useCallback(async (overrideEmail?: string) => {
    setLoading(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const rawEmail = session?.user?.email?.toLowerCase().trim() || '';
      let email = rawEmail;

      let allPerfs = listaJoinersPreview;
      if (allPerfs.length === 0 && session?.access_token) {
        const { data: perfsData } = await supabase.from('perfiles_joiners').select('user_email, nombre_completo, usuario_red');
        allPerfs = (perfsData || []).filter((p: any) => p?.user_email);
        setListaJoinersPreview(allPerfs);
      }

      if (rawEmail === 'liahwang1852@gmail.com') {
        setEsAdminPreview(true);
        const soloJoiners = allPerfs.filter((p) => p.user_email !== 'liahwang1852@gmail.com');
        const elegido = (overrideEmail || joinerSimulado || soloJoiners.at(0)?.user_email || '').toLowerCase().trim();
        if (elegido && elegido !== joinerSimulado) setJoinerSimulado(elegido);
        email = elegido;
      }

      setUsuarioEmail(email);

      if (email && session?.access_token) {
        const [{ data: perfil }, { data: segs }, { data: peds }, { data: sols }, { data: todosProdsUsuario }] = await Promise.all([
          supabase.from('perfiles_joiners').select('*').eq('user_email', email).maybeSingle(),
          supabase.from('seguimiento_claims').select('*').eq('user_email', email),
          supabase.from('pedidos').select('*').eq('user_email', email).order('id', { ascending: false }),
          supabase.from('solicitudes_envio').select('*').order('id', { ascending: false }),
          supabase.from('productos').select('id, nombre_producto, precio, go_id, imagen_producto, due_date, claims_integrantes, gos(title, estado_logistica)'),
        ]);

        try {
          const rComps = await fetch('/api/data/comprobantes_pago', {
            headers: { Authorization: `Bearer ${session.access_token}` },
            cache: 'no-store',
          });
          const jComps = await rComps.json().catch(() => ({}));
          if (Array.isArray(jComps?.data)) {
            setComprobantesPropios(jComps.data.filter((c: any) => String(c.owner_email || '').toLowerCase().trim() === email));
          }
        } catch {}

        if (perfil) {
          setNombreJoiner(perfil.nombre_completo || '');
          setTitularTransferencia(perfil.nombre_completo || '');
          setEnvioNombre(perfil.nombre_completo || '');
          setInstagramJoiner(perfil.usuario_red || '');
          if (perfil.telefono) setEnvioTelefono(perfil.telefono);
        }

        const solsList = Array.isArray(sols) ? sols : [];
        setSolicitudesPrevias(solsList.filter((s: any) => String(s.user_email || '').toLowerCase().trim() === email));
        setInvitacionesCompartidas(
          solsList.filter(
            (s: any) =>
              String(s.companera_email || '').toLowerCase().trim() === email &&
              s.estado_despacho === 'Esperando aceptación de compañera'
          )
        );
        const mapaSeg: Record<string, any> = {};
        if (Array.isArray(segs)) segs.forEach((s: any) => { if (s?.claim_key) mapaSeg[s.claim_key] = s; });

        const mapaGrupos: Record<string, GrupoGoEscritorio> = {};
        const agregarItem = (tituloGrupo: string, origen: 'GO' | 'SHOP', item: ItemEscritorio) => {
          if (!mapaGrupos[tituloGrupo]) {
            mapaGrupos[tituloGrupo] = { titulo: tituloGrupo, origen, items: [], totalGrupo: 0 };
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

            Object.entries(claims).forEach(([integrante, dataClaim]: [string, any]) => {
              if (!dataClaim) return;
              const claimKey = p.id + '-' + integrante;
              const seg = mapaSeg[claimKey];

              let qty = 0;
              if (typeof dataClaim === 'string' && dataClaim.toLowerCase().trim() === email) qty = 1;
              else if (typeof dataClaim === 'object' && dataClaim !== null) {
                qty = Object.entries(dataClaim).reduce((acc, [mailC, cant]: [string, any]) => {
                  return String(mailC).toLowerCase().trim() === email && Number(cant) > 0 ? acc + Number(cant) : acc;
                }, 0);
              }

              if (qty > 0) {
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
                  estadoConfirmacion: seg?.estado_confirmacion || 'Pendiente',
                  estadoPago: seg?.estado_pago || 'Sin pagar',
                  fechaPago: seg?.fecha_pago || '',
                  montoAbonado: Number(seg?.monto_abonado || 0),
                  estadoLogistica: goEstadoLog,
                });
              }
            });
          });
        }

        if (Array.isArray(peds)) {
          peds.forEach((ped: any) => {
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
              estadoConfirmacion: ped.estado_confirmacion || 'Pendiente',
              estadoPago: ped.estado_pago || 'Sin pagar',
              fechaPago: ped.fecha_pago || '',
              estadoEnvio: ped.estado_envio || 'En bodega',
              montoAbonado: Number(ped.monto_abonado || 0),
            });
          });
        }

        setGrupos(Object.values(mapaGrupos));
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [joinerSimulado, listaJoinersPreview]);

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
        usuario_red: instagramJoiner.trim() ? '@' + instagramJoiner.replace('@', '').trim() : '',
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
      (p) => String(p.usuario_red || '').toLowerCase().replace(/^@/, '').trim() === igBuscado
    );
    return encontrado?.user_email ? encontrado.user_email.toLowerCase().trim() : '';
  };

  async function handleConfirmarCederItem(e: React.FormEvent) {
    e.preventDefault();
    if (!itemCeder) return;
    const emailNuevo = resolverEmailJoiner(destinoCeder);
    if (!emailNuevo || emailNuevo === usuarioEmail) {
      return alert('Escribe el correo o @instagram válido de la joiner que recibirá el artículo.');
    }
    setCediento(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token;
      if (!token) throw new Error('Inicia sesión nuevamente.');
      const headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` };

      if (itemCeder.origen === 'SHOP' && itemCeder.idUnico.startsWith('shop-')) {
        const idPed = Number(itemCeder.idUnico.replace('shop-', ''));
        await fetch('/api/data/pedidos', {
          method: 'PATCH',
          headers,
          body: JSON.stringify({ filters: [['id', idPed]], values: { user_email: emailNuevo } }),
        });
      } else if (itemCeder.origen === 'GO') {
        const sinMail = itemCeder.idUnico.replace(`-${usuarioEmail}`, '');
        const guionIdx = sinMail.indexOf('-');
        const prodIdRaw = sinMail.slice(0, guionIdx);
        const prodId = Number.isNaN(Number(prodIdRaw)) ? prodIdRaw : Number(prodIdRaw);
        const { data: prodActual } = await supabase.from('productos').select('claims_integrantes').eq('id', prodId).maybeSingle();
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
          body: JSON.stringify({ filters: [['id', prodId]], values: { claims_integrantes: claims } }),
        });

        await fetch('/api/data/seguimiento_claims', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            action: 'upsert',
            records: [{ claim_key: sinMail, user_email: usuarioEmail, estado_confirmacion: 'Cancelado' }],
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
      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token;
      if (!token) throw new Error('Inicia sesión nuevamente.');
      const nuevoTexto = aceptar
        ? `${sol.articulos_incluidos || ''}\n✅ Aceptado por compañera: ${nombreJoiner || usuarioEmail} (@${instagramJoiner.replace('@', '')})`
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
      alert(aceptar ? '✅ ¡Aceptaste el envío compartido!' : '❌ Rechazaste la invitación de envío.');
      await cargarMisPedidos();
    } catch (err: any) {
      alert(err?.message || 'Error al responder invitación.');
    } finally {
      setEnviandoSolicitud(false);
    }
  }

  async function subirFotoCompraPreviaWsp(file: File) {
    setSubiendoFotoExtraWsp(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token;
      if (!token) throw new Error('Inicia sesión nuevamente.');
      const fd = new FormData();
      fd.append('file', file);
      fd.append('folder', 'envios-wsp');
      const res = await fetch('/api/media/upload', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: fd,
      });
      const json = await res.json();
      if (!res.ok || !json?.secure_url) throw new Error(json?.error || 'No se pudo subir la foto.');
      setFotoExtraWspUrl(String(json.secure_url));
    } catch (err: any) {
      alert(err?.message || 'Error al subir la foto.');
    } finally {
      setSubiendoFotoExtraWsp(false);
    }
  }
  const todosLosItems = grupos.flatMap((g) => g.items);
  const itemsPagadosTodos = todosLosItems.filter(
    (i) => i.estadoPago === 'Pagado' && i.estadoConfirmacion !== 'Cancelado' && i.estadoEnvio !== 'Enviado'
  );
  const itemsPagadosEnBodega = itemsPagadosTodos.filter((i) => i.origen === 'SHOP' || i.estadoLogistica === 'Llegó a hyuneatelier');
  const itemsPagadosEnCamino = itemsPagadosTodos.filter((i) => i.origen === 'GO' && i.estadoLogistica !== 'Llegó a hyuneatelier');
  const itemsMarcados = itemsPagadosEnBodega.filter((i) => seleccionadosEnvio[i.idUnico]);
  const costoEnvioElegido = PRECIOS_ENVIO[envioMetodo] ?? 0;

  async function handleSolicitarEnvioAcumulado(e: React.FormEvent) {
    e.preventDefault();
    const extrasLimpios = incluirFueraPagina ? itemsExtraWsp.map((t) => t.trim()).filter(Boolean) : [];
    if (itemsMarcados.length === 0 && extrasLimpios.length === 0) {
      return alert('Marca al menos 1 artículo pagado en bodega o agrega tus compras realizadas fuera de la página 📦');
    }
    if (!envioNombre || !envioTelefono || !envioCiudad || !envioDireccion) {
      return alert('Completa todos tus datos de dirección y teléfono 🚚');
    }

    let emailCompanera = '';
    if (esEnvioCompartido) {
      emailCompanera = resolverEmailJoiner(companeraCompartido);
      if (!emailCompanera || emailCompanera === usuarioEmail) {
        return alert('Ingresa el correo o @instagram válido de la joiner con quien compartirás el envío.');
      }
    }

    setEnviandoSolicitud(true);
    const lineasWeb = itemsMarcados.map((i) => `• [${i.origen} · ${i.goTitulo}] ${i.productoNombre} (${i.detalleSlot})`);
    const lineasWsp = extrasLimpios.map((txt) => `• [Compra fuera de la página] ${txt}`);
    if (incluirFueraPagina && fotoExtraWspUrl) {
      lineasWsp.push(`• [Foto compra fuera de la página] ${fotoExtraWspUrl}`);
    }
    const listaTexto = [...lineasWeb, ...lineasWsp].join('\n');
    const tipoServicioEnvio = esEnvioCompartido ? 'COMPARTIDO' : 'CONSOLIDADO';

    const { error } = await supabase.from('solicitudes_envio').insert([{
      user_email: usuarioEmail,
      companera_email: esEnvioCompartido ? emailCompanera : null,
      tipo_servicio: tipoServicioEnvio,
      nombre_completo: envioNombre.trim(),
      instagram: instagramJoiner.replace('@', '').trim(),
      telefono: envioTelefono.trim(),
      ciudad: envioCiudad.trim(),
      direccion: envioDireccion.trim(),
      metodo_envio: envioMetodo,
      costo_envio: costoEnvioElegido,
      articulos_incluidos: listaTexto,
      estado_despacho: esEnvioCompartido ? 'Esperando aceptación de compañera' : 'Pendiente',
    }]);

    if (!error) {
      for (const it of itemsMarcados) {
        if (it.origen === 'SHOP' && it.idUnico.startsWith('shop-')) {
          const idPed = Number(it.idUnico.replace('shop-', ''));
          await supabase.from('pedidos').update({ estado_envio: 'Envío solicitado' }).eq('id', idPed);
        }
      }
      if (esEnvioCompartido) {
        alert(`✅ Invitación enviada a ${emailCompanera}. Ella debe aceptarla desde su escritorio para confirmar el envío.`);
      } else {
        const msgWsp =
          '¡Holis, Lia! Quiero solicitar el envío de mis compras acumuladas en bodega:\n\n' +
          '• *Nombre:* ' + envioNombre + ' (@' + instagramJoiner.replace('@', '') + ')\n' +
          '• *Teléfono:* ' + envioTelefono + '\n' +
          '• *Destino:* ' + envioCiudad + ' — ' + envioDireccion + '\n' +
          '• *Método:* ' + envioMetodo + '\n\n' +
          '*Artículos a enviar:*\n' + listaTexto + '\n\n' +
          '• *Costo de envío:* $' + costoEnvioElegido.toFixed(2) + ' USD\n\n' +
          'Confirmo que sigo a @hyuneatelier.';
        const urlWsp = abrirChatLia(msgWsp);
        setUrlWhatsappEnvio(urlWsp);
        window.location.href = urlWsp;
      }
      setSeleccionadosEnvio({});
      await cargarMisPedidos();
    } else alert('Error: ' + error.message);
    setEnviandoSolicitud(false);
  }

  if (loading) {
    return <div className="min-h-screen bg-[#FAF8F9] flex items-center justify-center font-mono text-xs text-zinc-400">✧ cargando tu cuenta y bodega... 🎀</div>;
  }

  if (!usuarioEmail) {
    return (
      <div className="min-h-screen bg-[#FAF8F9] flex flex-col items-center justify-center p-4 gap-4">
        <p className="text-sm font-bold text-zinc-700">Inicia sesión para ver tus compras y bodega 🎀</p>
        <Link href="/joiner-login" className="px-6 py-2.5 rounded-full bg-pink-600 text-white text-xs font-bold">Iniciar sesión ➔</Link>
      </div>
    );
  }

  const hoy = new Date();
  hoy.setHours(0, 0, 0, 0);
  const diasParaVencer = (dueDate?: string | null): number | null => {
    if (!dueDate) return null;
    const limite = new Date(dueDate + 'T00:00:00');
    if (Number.isNaN(limite.getTime())) return null;
    return Math.ceil((limite.getTime() - hoy.getTime()) / (1000 * 60 * 60 * 24));
  };

  const itemsUrgentes = todosLosItems.filter((i) => {
    if (i.estadoPago === 'Pagado' || i.estadoConfirmacion === 'Cancelado' || !i.dueDate) return false;
    const d = diasParaVencer(i.dueDate);
    return d !== null && d <= 3;
  });

  const inicialAvatar = (nombreJoiner || usuarioEmail).slice(0, 2).toUpperCase();
  const itemsSinPagar = todosLosItems.filter((i) => i.estadoPago !== 'Pagado' && i.estadoConfirmacion !== 'Cancelado');
  const haySeleccionManualPago = Object.values(seleccionadosPago).some(Boolean);
  const itemsAPagarHoy = haySeleccionManualPago ? itemsSinPagar.filter((i) => seleccionadosPago[i.idUnico]) : itemsSinPagar;
  const totalAbonadoPendientes = itemsAPagarHoy.reduce((acc, i) => acc + Number(i.montoAbonado || 0), 0);
  const totalPendientePagar = Math.max(0, itemsAPagarHoy.reduce((acc, i) => acc + i.precioTotal, 0) - totalAbonadoPendientes);
  const importeTransferencia = montoAbono.trim() === '' ? totalPendientePagar : Number(montoAbono);
  const importeValido = Number.isFinite(importeTransferencia) && importeTransferencia > 0 && importeTransferencia <= totalPendientePagar + 0.005;
  return (
    <div className="min-h-screen bg-[#FFF9FC] font-sans text-[#51434D] pb-24">
      {esAdminPreview && (
        <div className="bg-[#b85d8a] px-4 py-2 text-white">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-black">👁️ Modo Admin · Viendo escritorio de:</span>
              <select
                value={joinerSimulado}
                onChange={(e) => {
                  const sel = e.target.value;
                  setJoinerSimulado(sel);
                  cargarMisPedidos(sel);
                }}
                className="rounded-lg bg-white px-2.5 py-1 text-xs font-extrabold text-[#493843]"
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
            <Link href="/admin/centro" className="rounded-lg bg-white/20 px-3 py-1 font-extrabold hover:bg-white/30">
              ← Volver a Pagos / Admin
            </Link>
          </div>
        </div>
      )}

      <header className="sticky top-0 z-30 border-b border-[#F2DCE8] bg-[#FFFCFE]/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#FCE6F0] text-xl">🎀</div>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#C47A9C]">hyuneatelier</p>
              <p className="text-sm font-black text-[#493744]">Mi escritorio</p>
            </div>
          </div>
          <nav className="flex items-center gap-2 text-xs font-bold">
            <Link href="/gos" className="rounded-full border border-[#EADCE5] bg-white px-3 py-2 text-[#8B647A]">🧸 Explorar GOs</Link>
            <Link href="/shop" className="rounded-full border border-[#EADCE5] bg-white px-3 py-2 text-[#8B647A]">🛍️ Tienda</Link>
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
        {invitacionesCompartidas.length > 0 && (
          <div className="space-y-2">
            {invitacionesCompartidas.map((inv) => (
              <div key={inv.id} className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-amber-300 bg-amber-50 p-4 text-xs">
                <div>
                  <p className="font-black text-amber-950">🤝 {inv.nombre_completo || inv.user_email} te invitó a compartir envío</p>
                  <p className="text-[11px] text-amber-800">Destino: {inv.ciudad} — {inv.direccion} ({inv.metodo_envio})</p>
                </div>
                <div className="flex gap-2">
                  <button type="button" disabled={enviandoSolicitud} onClick={() => responderInvitacionCompartida(inv, true)} className="rounded-xl bg-emerald-600 px-3.5 py-2 font-extrabold text-white hover:bg-emerald-700">
                    ✓ Aceptar envío
                  </button>
                  <button type="button" disabled={enviandoSolicitud} onClick={() => responderInvitacionCompartida(inv, false)} className="rounded-xl border border-rose-200 bg-white px-3 py-2 font-extrabold text-rose-600">
                    ✕ Rechazar
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        <section className="relative overflow-hidden rounded-[28px] border border-[#F0D7E4] bg-gradient-to-br from-[#FCEAF2] via-[#FFF5F8] to-[#F0F8F4] p-5 shadow-sm sm:p-7">
          <div className="flex flex-col justify-between gap-5 md:flex-row md:items-end">
            <div className="max-w-xl">
              <span className="inline-flex rounded-full border border-[#EBC9D9] bg-white/75 px-3 py-1 text-[10px] font-black uppercase text-[#B76C90]">Tu espacio personal</span>
              <h1 className="mt-3 text-2xl font-black text-[#493744] sm:text-3xl">Hola, {nombreJoiner.trim().split(' ').at(0) || 'bienvenida'}! <span className="text-[#D889AA]">♡</span></h1>
              <p className="mt-2 text-xs leading-6 text-[#806B79]">Revisa tus apartados, sube tus comprobantes y reúne tus compras para pedir envío.</p>
            </div>
            <div className="grid grid-cols-3 gap-2 sm:min-w-[330px]">
              <div className="rounded-2xl border border-white/80 bg-white/75 p-3 text-center"><p className="text-xl font-black text-[#B9688D]">{todosLosItems.length}</p><p className="text-[9px] font-bold uppercase text-[#967E8D]">Pedidos</p></div>
              <div className="rounded-2xl border border-white/80 bg-white/75 p-3 text-center"><p className="text-xl font-black text-[#57927E]">{itemsPagadosEnBodega.length}</p><p className="text-[9px] font-bold uppercase text-[#967E8D]">En bodega</p></div>
              <div className="rounded-2xl border border-white/80 bg-white/75 p-3 text-center"><p className="text-xl font-black text-[#B18C45]">{itemsSinPagar.length}</p><p className="text-[9px] font-bold uppercase text-[#967E8D]">Por pagar</p></div>
            </div>
          </div>
        </section>

        {itemsUrgentes.length > 0 && (
          <div className="rounded-2xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900">
            <p className="font-black">🔔 Tienes {itemsUrgentes.length} artículo(s) por vencer pronto — realiza tu pago a tiempo para evitar fee extra por atraso.</p>
          </div>
        )}

        <div className="grid grid-cols-2 gap-2 rounded-2xl border border-[#F0DFE8] bg-white p-1.5 shadow-sm sm:inline-grid sm:min-w-[390px]">
          <button type="button" onClick={() => setVista('pedidos')} className={`flex items-center justify-center gap-2 rounded-xl px-4 py-3 text-xs font-extrabold ${vista === 'pedidos' ? 'bg-[#D982A7] text-white' : 'text-[#94798A]'}`}>
            📋 Mis pedidos ({todosLosItems.length})
          </button>
          <button type="button" onClick={() => setVista('bodega')} className={`flex items-center justify-center gap-2 rounded-xl px-4 py-3 text-xs font-extrabold ${vista === 'bodega' ? 'bg-[#78A997] text-white' : 'text-[#94798A]'}`}>
            📦 Mi bodega ({itemsPagadosEnBodega.length})
          </button>
        </div>

        <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12 lg:gap-6">
          <aside className="space-y-4 lg:col-span-4">
            <section className="rounded-[26px] border border-[#F0DFE8] bg-white p-4 shadow-sm space-y-3">
              <div className="flex items-center gap-3">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#D982A7] text-sm font-black text-white">{inicialAvatar}</div>
                <div className="min-w-0"><h2 className="truncate text-sm font-black text-[#493744]">{nombreJoiner || 'Tu perfil'}</h2><p className="truncate text-[11px] text-[#9B8492]">{usuarioEmail}</p></div>
              </div>
              <form onSubmit={handleGuardarMiPerfil} className="space-y-2.5">
                <input type="text" placeholder="Nombre y apellido" value={nombreJoiner} onChange={(e) => setNombreJoiner(e.target.value)} className="w-full rounded-xl border border-[#EADDE5] bg-[#FFFBFD] px-3 py-2.5 text-xs" />
                <input type="text" placeholder="Instagram (ej. @cami_skz)" value={instagramJoiner} onChange={(e) => setInstagramJoiner(e.target.value)} className="w-full rounded-xl border border-[#EADDE5] bg-[#FFFBFD] px-3 py-2.5 text-xs" />
                <input type="tel" placeholder="Teléfono / WhatsApp" value={envioTelefono} onChange={(e) => setEnvioTelefono(e.target.value)} className="w-full rounded-xl border border-[#EADDE5] bg-[#FFFBFD] px-3 py-2.5 text-xs" />
                <button type="submit" disabled={guardandoNombre} className="w-full rounded-xl bg-[#D982A7] px-4 py-2.5 text-xs font-black text-white">{guardandoNombre ? 'Guardando…' : 'Guardar cambios'}</button>
              </form>
            </section>
            <section className="rounded-[26px] border border-[#E7DDF0] bg-[#F8F5FC] p-4 text-[11px] text-[#71677F] space-y-1">
              <h3 className="text-xs font-black text-[#786A9A]">🏦 Datos para transferencias</h3>
              <p><strong>Banco Pichincha · Ahorros:</strong> 2213367970</p>
              <p>Titular: Isabel Revollar · CI: 1752806388</p>
              <p className="mt-2 rounded-xl bg-white p-2 text-[10px]">Recuerda seguir a <strong>@atelierdehyun</strong> en Instagram para enviar tus proofs.</p>
            </section>
          </aside>

          <section className="min-w-0 space-y-4 lg:col-span-8">
            {vista === 'pedidos' ? (
              <>
                {itemsSinPagar.length > 0 && (
                  <section className="rounded-[26px] border border-[#CFE6D9] bg-gradient-to-br from-[#F0FAF4] via-white to-[#FFF8F0] p-4 sm:p-5 shadow-sm space-y-3">
                    <h3 className="text-lg font-black text-[#435B4E]">Saldo pendiente: ${totalPendientePagar.toFixed(2)} USD</h3>
                    <div className="space-y-2 rounded-2xl border border-[#E2EEE6] bg-white/80 p-3">
                      <p className="text-[11px] font-extrabold text-[#5B7466]">Marca qué vas a pagar hoy y cuánto abonas a cada artículo:</p>
                      {itemsSinPagar.map((it) => {
                        const marcado = haySeleccionManualPago ? !!seleccionadosPago[it.idUnico] : true;
                        const saldoItem = Math.max(0, it.precioTotal - Number(it.montoAbonado || 0));
                        const valorInput = abonosPorItem[it.idUnico] ?? saldoItem.toFixed(2);
                        return (
                          <div key={it.idUnico} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#EDF4F0] bg-white px-2.5 py-2 text-xs">
                            <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2">
                              <input
                                type="checkbox"
                                checked={marcado}
                                onChange={(e) => {
                                  const base: Record<string, boolean> = {};
                                  itemsSinPagar.forEach((x) => { base[x.idUnico] = haySeleccionManualPago ? !!seleccionadosPago[x.idUnico] : true; });
                                  base[it.idUnico] = e.target.checked;
                                  setSeleccionadosPago(base);
                                  const nuevosAbonos = { ...abonosPorItem };
                                  if (e.target.checked && nuevosAbonos[it.idUnico] === undefined) nuevosAbonos[it.idUnico] = saldoItem.toFixed(2);
                                  setAbonosPorItem(nuevosAbonos);
                                  const suma = itemsSinPagar.filter((x) => base[x.idUnico]).reduce((s, x) => {
                                    const salX = Math.max(0, x.precioTotal - Number(x.montoAbonado || 0));
                                    const v = Number(nuevosAbonos[x.idUnico] ?? salX);
                                    return s + (Number.isFinite(v) && v > 0 ? v : 0);
                                  }, 0);
                                  setMontoAbono(suma > 0 ? suma.toFixed(2) : '');
                                }}
                                className="h-4 w-4 accent-[#78A997]"
                              />
                              <div className="min-w-0">
                                <p className="truncate font-bold text-[#594B56]">{it.productoNombre} ({it.detalleSlot})</p>
                                <p className="text-[10px] text-[#9B8492] truncate">{it.goTitulo} · Debe ${saldoItem.toFixed(2)}</p>
                              </div>
                            </label>
                            {marcado && (
                              <div className="flex items-center gap-1 shrink-0">
                                <span className="text-[10px] font-bold text-[#5B7466]">Abono $:</span>
                                <input
                                  type="number"
                                  step="0.01"
                                  min="0"
                                  max={saldoItem}
                                  value={valorInput}
                                  onChange={(e) => {
                                    const nextAbonos = { ...abonosPorItem, [it.idUnico]: e.target.value };
                                    setAbonosPorItem(nextAbonos);
                                    const suma = itemsAPagarHoy.reduce((s, x) => {
                                      const salX = Math.max(0, x.precioTotal - Number(x.montoAbonado || 0));
                                      const v = Number(nextAbonos[x.idUnico] ?? salX);
                                      return s + (Number.isFinite(v) && v > 0 ? v : 0);
                                    }, 0);
                                    setMontoAbono(suma > 0 ? suma.toFixed(2) : '');
                                  }}
                                  className="w-20 rounded-lg border border-[#CFE6D9] bg-[#F8FCFA] px-2 py-1 text-right font-black text-[#435B4E]"
                                />
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                    <div className="grid gap-2 sm:grid-cols-2">
                      <div>
                        <label className="text-[10px] font-extrabold text-[#5B7466]">Fecha en que realizaste el pago *</label>
                        <input type="date" value={fechaPagoInput} onChange={(e) => setFechaPagoInput(e.target.value)} className="mt-0.5 w-full rounded-xl border border-[#DCE9E0] bg-white px-3 py-2 text-xs font-bold" />
                      </div>
                      <div>
                        <label className="text-[10px] font-extrabold text-[#5B7466]">N.° de comprobante / referencia *</label>
                        <input type="text" placeholder="Ej. TRF-458732" value={numeroComprobante} onChange={(e) => setNumeroComprobante(e.target.value)} className="mt-0.5 w-full rounded-xl border border-[#DCE9E0] bg-white px-3 py-2 text-xs font-bold" />
                      </div>
                    </div>
                    <input type="text" placeholder="Nombre del titular de la cuenta que transfiere *" value={titularTransferencia} onChange={(e) => setTitularTransferencia(e.target.value)} className="w-full rounded-xl border border-[#DCE9E0] bg-white px-3 py-2.5 text-xs" />
                    <input type="number" step="0.01" value={montoAbono} onChange={(e) => setMontoAbono(e.target.value)} placeholder={'Monto total a abonar (ej. ' + totalPendientePagar.toFixed(2) + ')'} className="w-full rounded-xl border border-[#DCE9E0] bg-white px-3 py-2.5 text-xs" />

                    <div className="rounded-2xl border border-[#DCE9E0] bg-white p-3 space-y-2">
                      <label className="block text-[11px] font-extrabold text-[#5B7466]">Adjuntar comprobante · Foto o PDF</label>
                      <input type="file" accept="image/*,application/pdf" onChange={(e) => { setComprobanteFile(e.target.files ? e.target.files.item(0) : null); setMensajeComprobante(''); }} className="block w-full text-[11px]" />
                      <button
                        type="button"
                        disabled={!comprobanteFile || subiendoComprobante || !importeValido}
                        onClick={async () => {
                          if (!comprobanteFile || !importeValido) return;
                          const refLimpia = numeroComprobante.trim();
                          if (!refLimpia) return setMensajeComprobante('⚠️ Ingresa el N.° de comprobante / referencia.');
                          if (!fechaPagoInput) return setMensajeComprobante('⚠️ Selecciona la fecha de pago.');
                          if (!titularTransferencia.trim()) return setMensajeComprobante('⚠️ Ingresa el titular de la transferencia.');

                          const dup = comprobantesPropios.some(
                            (c) => String(c.status || '').toLowerCase() !== 'rechazado' && String(c.go_title || '').toLowerCase().includes(`ref: ${refLimpia.toLowerCase()}`)
                          );
                          if (dup) return setMensajeComprobante(`⚠️ Ya subiste un comprobante con el número "${refLimpia}".`);

                          const sessionResult = await supabase.auth.getSession();
                          const token = sessionResult.data.session?.access_token;
                          if (!token) { alert('Inicia sesión nuevamente.'); return; }
                          setSubiendoComprobante(true); setMensajeComprobante('');
                          try {
                            const scopes = new Set(itemsAPagarHoy.map((i) => i.origen));
                            const detallesLista = itemsAPagarHoy.map((i) => {
                              const saldoI = Math.max(0, i.precioTotal - Number(i.montoAbonado || 0));
                              const abonoI = Math.round(Number(abonosPorItem[i.idUnico] ?? saldoI) * 100) / 100;
                              const claimBase = i.origen === 'GO' ? i.idUnico.replace(`-${usuarioEmail}`, '') : i.idUnico;
                              return {
                                idUnico: i.idUnico,
                                claimKey: claimBase,
                                origen: i.origen,
                                goTitulo: i.goTitulo,
                                productoNombre: i.productoNombre,
                                slot: i.detalleSlot,
                                imagenUrl: i.imagenUrl || null,
                                monto: abonoI > 0 ? abonoI : saldoI,
                              };
                            });
                            const resumenHeader = `Fecha pago: ${fechaPagoInput} | Ref: ${refLimpia} | Titular: ${titularTransferencia.trim()}`;
                            const form = new FormData();
                            form.append('file', comprobanteFile, comprobanteFile.name);
                            form.append('scope', scopes.size > 1 ? 'MIXTO' : scopes.has('GO') ? 'GO' : 'SHOP');
                            form.append('amount', String(importeTransferencia));
                            form.append('goTitle', resumenHeader);
                            form.append('itemsDetalle', JSON.stringify(detallesLista));
                            form.append('payerName', titularTransferencia.trim());

                            const response = await fetch('/api/proofs', { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: form });
                            const raw = await response.text();
                            let resJson: any = {};
                            try { resJson = JSON.parse(raw); } catch { throw new Error('Foto muy pesada o error de red.'); }
                            if (!response.ok) throw new Error(resJson.error || 'No se pudo subir el comprobante.');
                            setMensajeComprobante('✅ Comprobante recibido correctamente en el sistema.');
                            setComprobanteFile(null);
                            setNumeroComprobante('');
                          } catch (err: any) { setMensajeComprobante('⚠️ ' + (err?.message || 'Error al subir comprobante.')); } finally { setSubiendoComprobante(false); }
                        }}
                        className="w-full rounded-xl bg-[#6EAA8D] px-4 py-2.5 text-xs font-black text-white disabled:opacity-50"
                      >
                        {subiendoComprobante ? 'Subiendo comprobante…' : 'Subir comprobante'}
                      </button>
                      {mensajeComprobante && <p className="text-[11px] font-bold text-[#5B7466]">{mensajeComprobante}</p>}
                    </div>
                  </section>
                )}

                <div className="space-y-4">
                  {grupos.map((grupo) => (
                    <article key={grupo.titulo} className="rounded-[26px] border border-[#EFDFE8] bg-white p-4 shadow-sm space-y-2">
                      <div className="flex justify-between items-center border-b border-[#F4EAF0] pb-2">
                        <h3 className="text-sm font-black text-[#594553]">{grupo.titulo}</h3>
                        <span className="text-sm font-black text-[#594553]">${grupo.totalGrupo.toFixed(2)} USD</span>
                      </div>
                      {grupo.items.map((item) => {
                        const dias = diasParaVencer(item.dueDate);
                        return (
                          <div key={item.idUnico} className="flex flex-wrap items-center justify-between gap-3 py-2 text-xs border-b last:border-b-0 border-[#faf0f5]">
                            <div className="min-w-0 flex-1">
                              <p className="font-black text-[#554451]">
                                {item.productoNombre} {item.cantidad > 1 ? `(x${item.cantidad})` : ''}
                              </p>
                              <p className="text-[11px] text-[#B87595]">
                                {item.detalleSlot} · {item.estadoPago}
                                {item.estadoPago !== 'Pagado' && dias !== null && (
                                  <span className="ml-1.5 font-extrabold text-amber-700">
                                    · {dias < 0 ? '⚠️ Vencido (aplica fee)' : `Vence en ${dias} días`}
                                  </span>
                                )}
                              </p>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <span className="font-black">${item.precioTotal.toFixed(2)}</span>
                              {item.estadoConfirmacion !== 'Cancelado' && item.estadoEnvio !== 'Enviado' && (
                                <button
                                  type="button"
                                  onClick={() => { setItemCeder(item); setDestinoCeder(''); }}
                                  className="rounded-lg border border-[#ebd5e2] bg-[#fff5fa] px-2.5 py-1 text-[10px] font-extrabold text-[#a4567d] hover:bg-[#fae8f1]"
                                >
                                  🔄 Ceder
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </article>
                  ))}
                </div>
              </>
            ) : (
              <section className="rounded-[26px] border border-[#E4EDE7] bg-white p-4 sm:p-5 shadow-sm space-y-4">
                <h2 className="text-lg font-black text-[#435B4E]">📦 Mi bodega ({itemsPagadosEnBodega.length} listos)</h2>
                {itemsPagadosEnBodega.map((item) => {
                  const marcado = !!seleccionadosEnvio[item.idUnico];
                  return (
                    <label key={item.idUnico} className="flex cursor-pointer items-center gap-3 rounded-2xl border border-[#E9EEE9] p-3 text-xs">
                      <input type="checkbox" checked={marcado} onChange={(e) => setSeleccionadosEnvio((prev) => ({ ...prev, [item.idUnico]: e.target.checked }))} className="h-4 w-4 accent-[#78A997]" />
                      <span className="flex-1 font-bold">[{item.origen}] {item.productoNombre} ({item.goTitulo})</span>
                      <span className="rounded-full bg-[#E1F1E7] px-2.5 py-1 text-[9px] font-black text-[#54856D]">Listo ✓</span>
                    </label>
                  );
                })}

                <form onSubmit={handleSolicitarEnvioAcumulado} className="space-y-3 pt-4 border-t">
                  <div className="grid grid-cols-2 gap-2">
                    <button type="button" onClick={() => setEsEnvioCompartido(false)} className={`rounded-xl py-2.5 text-xs font-extrabold border ${!esEnvioCompartido ? 'bg-[#78A997] text-white border-[#78A997]' : 'bg-white text-[#5B7466]'}`}>
                      🚚 Envío individual
                    </button>
                    <button type="button" onClick={() => setEsEnvioCompartido(true)} className={`rounded-xl py-2.5 text-xs font-extrabold border ${esEnvioCompartido ? 'bg-[#b85d8a] text-white border-[#b85d8a]' : 'bg-white text-[#8b647a]'}`}>
                      🤝 Envío compartido
                    </button>
                  </div>

                  {esEnvioCompartido && (
                    <div className="rounded-2xl border border-pink-200 bg-[#fff5fa] p-3 space-y-1">
                      <label className="text-[11px] font-black text-[#a4567d]">Correo o @instagram de la joiner con quien compartes *</label>
                      <input
                        type="text"
                        required
                        placeholder="Ej. @amiga_go o amiga@gmail.com"
                        value={companeraCompartido}
                        onChange={(e) => setCompaneraCompartido(e.target.value)}
                        className="w-full rounded-xl border border-[#ebd5e2] bg-white px-3 py-2 text-xs font-bold"
                      />
                      <p className="text-[10px] text-[#8d7684]">Ella deberá aceptar la invitación en su escritorio antes de que pase a despacho.</p>
                    </div>
                  )}

                  <div className="rounded-2xl border border-[#DCEBE3] bg-[#F6FBF8] p-3.5 space-y-2">
                    <label className="flex items-center gap-2 text-xs font-black text-[#435B4E] cursor-pointer">
                      <input type="checkbox" checked={incluirFueraPagina} onChange={(e) => setIncluirFueraPagina(e.target.checked)} className="h-4 w-4 accent-[#78A997]" />
                      <span>☑️ Incluir compras realizadas fuera de la página (IG / Google Form)</span>
                    </label>

                    {incluirFueraPagina && (
                      <div className="space-y-2 pt-1">
                        {itemsExtraWsp.map((textoItem, idx) => (
                          <div key={idx} className="flex items-center gap-1.5">
                            <input
                              type="text"
                              placeholder={`Artículo externo ${idx + 1} (ej: PC Sunoo IG / Google Form)`}
                              value={textoItem}
                              onChange={(e) => setItemsExtraWsp((prev) => prev.map((v, i) => (i === idx ? e.target.value : v)))}
                              className="flex-1 rounded-xl border border-[#D4E6DC] bg-white px-3 py-2 text-xs"
                            />
                            {idx === itemsExtraWsp.length - 1 && (
                              <button type="button" onClick={() => setItemsExtraWsp((prev) => [...prev, ''])} className="rounded-xl bg-[#78A997] px-3 py-2 text-xs font-extrabold text-white">+</button>
                            )}
                          </div>
                        ))}
                        <label className="flex cursor-pointer items-center justify-center rounded-xl border border-dashed border-[#9BC2B0] bg-white px-3 py-2 text-xs font-bold text-[#4C7A65]">
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            disabled={subiendoFotoExtraWsp}
                            onChange={(e) => {
                              const f = e.target.files ? e.target.files.item(0) : null;
                              if (f) subirFotoCompraPreviaWsp(f);
                              e.target.value = '';
                            }}
                          />
                          {subiendoFotoExtraWsp ? 'Subiendo foto…' : '📸 Adjuntar foto de compras fuera de la página (opcional)'}
                        </label>
                        {fotoExtraWspUrl && <p className="text-[11px] font-bold text-emerald-700">✅ Foto adjuntada</p>}
                      </div>
                    )}
                  </div>

                  <input type="text" required placeholder="Nombre quien recibe *" value={envioNombre} onChange={(e) => setEnvioNombre(e.target.value)} className="w-full rounded-xl border px-3 py-2.5 text-xs" />
                  <input type="tel" required placeholder="Teléfono / WhatsApp *" value={envioTelefono} onChange={(e) => setEnvioTelefono(e.target.value)} className="w-full rounded-xl border px-3 py-2.5 text-xs" />
                  <input type="text" required placeholder="Ciudad / Provincia *" value={envioCiudad} onChange={(e) => setEnvioCiudad(e.target.value)} className="w-full rounded-xl border px-3 py-2.5 text-xs" />
                  <select value={envioMetodo} onChange={(e) => setEnvioMetodo(e.target.value)} className="w-full rounded-xl border px-3 py-2.5 text-xs font-bold">
                    <option value="Quito ($3.50)">Quito ($3.50)</option>
                    <option value="Provincias ($6.50)">Provincias ($6.50)</option>
                    <option value="Selva o Galápagos ($7.50)">Selva o Galápagos ($7.50)</option>
                  </select>
                  <textarea required rows={2} placeholder="Dirección exacta o agencia Servientrega *" value={envioDireccion} onChange={(e) => setEnvioDireccion(e.target.value)} className="w-full rounded-xl border px-3 py-2.5 text-xs" />
                  <button
                    type="submit"
                    disabled={enviandoSolicitud || (itemsMarcados.length === 0 && (!incluirFueraPagina || itemsExtraWsp.every((t) => !t.trim())))}
                    className="w-full rounded-full bg-[#78A997] py-3.5 text-xs font-black uppercase text-white disabled:opacity-50"
                  >
                    {enviandoSolicitud ? 'Registrando formulario…' : 'Registrar formulario de envío ♡'}
                  </button>
                </form>

                {solicitudesPrevias.length > 0 && (
                  <div className="space-y-2 border-t pt-3">
                    <p className="text-xs font-black text-[#435B4E]">Mis formularios de envío ({solicitudesPrevias.length})</p>
                    {solicitudesPrevias.map((sol) => (
                      <div key={sol.id} className="rounded-2xl border border-[#E4EDE7] bg-[#F9FCFA] p-3 text-xs space-y-1">
                        <div className="flex justify-between font-black">
                          <span>{sol.tipo_servicio} · {sol.ciudad}</span>
                          <span className="text-[#54856D]">{sol.estado_despacho}</span>
                        </div>
                        <p className="text-[11px] text-[#6B8276] whitespace-pre-line">{sol.articulos_incluidos}</p>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            )}
          </section>
        </div>
      </main>

      {itemCeder && (
        <div onClick={() => setItemCeder(null)} className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <form onClick={(e) => e.stopPropagation()} onSubmit={handleConfirmarCederItem} className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl space-y-4">
            <h3 className="text-base font-black text-[#493843]">🔄 Ceder artículo a otra joiner</h3>
            <p className="text-xs text-[#8f7b87]">
              Vas a transferir <strong>{itemCeder.productoNombre} ({itemCeder.detalleSlot})</strong> a otra cuenta registrada.
            </p>
            <div>
              <label className="text-xs font-bold text-[#7a6773]">Correo electrónico o @instagram de quien recibe *</label>
              <input
                type="text"
                required
                placeholder="Ej. amiga@gmail.com o @cami_skz"
                value={destinoCeder}
                onChange={(e) => setDestinoCeder(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#eedce6] px-3 py-2.5 text-xs font-bold"
              />
            </div>
            <div className="flex gap-2">
              <button type="button" onClick={() => setItemCeder(null)} className="flex-1 rounded-xl border border-zinc-200 py-2.5 text-xs font-bold">Cancelar</button>
              <button type="submit" disabled={cediendo} className="flex-1 rounded-xl bg-[#b85d8a] py-2.5 text-xs font-black text-white">
                {cediendo ? 'Transfiriendo…' : 'Confirmar cesión'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
