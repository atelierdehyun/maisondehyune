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
    const diasProximoVenc = itemsSinPagar
    .map((i) => diasParaVencer(i.dueDate))
    .filter((d): d is number => d !== null)
    .sort((a, b) => a - b)
    .at(0) ?? null;

  const totalAbonoMarcados = itemsAPagarHoy.reduce((sum, it) => {
    const sal = Math.max(0, it.precioTotal - Number(it.montoAbonado || 0));
    const val = Number(abonosPorItem[it.idUnico] ?? sal);
    return sum + (Number.isFinite(val) && val > 0 ? val : 0);
  }, 0);

  return (
    <div className="min-h-screen bg-[#FFF9FC] font-sans text-[#4F3D49] pb-24">
      {esAdminPreview && (
        <div className="bg-[#D982A7] px-4 py-2 text-white">
          <div className="mx-auto flex max-w-2xl flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-black">👁️ Admin · Viendo a:</span>
              <select
                value={joinerSimulado}
                onChange={(e) => {
                  const sel = e.target.value;
                  setJoinerSimulado(sel);
                  cargarMisPedidos(sel);
                }}
                className="rounded-lg bg-white px-2 py-1 text-xs font-extrabold text-[#493744]"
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
            <Link href="/admin/centro" className="rounded-lg bg-white/25 px-2.5 py-1 font-extrabold">
              ← Admin
            </Link>
          </div>
        </div>
      )}

      <header className="sticky top-0 z-30 border-b border-[#F2DCE8] bg-[#FFFCFE]/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-2xl items-center justify-between px-4 py-3.5">
          {vista !== 'pedidos' ? (
            <button
              type="button"
              onClick={() => setVista('pedidos')}
              className="flex items-center gap-2 text-sm font-black text-[#493744]"
            >
              <span className="grid h-8 w-8 place-items-center rounded-full bg-[#FCEAF2] text-[#B9688D]">‹</span>
              <span>{vista === 'bodega' ? 'Mi bodega y envíos' : 'Volver a Mi escritorio'}</span>
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <span className="font-serif text-xl font-black text-[#493744]">
                Hyuneatelier <span className="text-[#D982A7]">♡</span>
              </span>
            </div>
          )}

          <div className="flex items-center gap-2 text-xs font-bold">
            <Link href="/gos" className="rounded-full border border-[#EADCE5] bg-white px-3 py-1.5 text-[#8B647A]">
              GOs
            </Link>
            <Link href="/shop" className="rounded-full border border-[#EADCE5] bg-white px-3 py-1.5 text-[#8B647A]">
              Shop
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-2xl space-y-5 px-4 pt-5">
        {invitacionesCompartidas.length > 0 && (
          <div className="space-y-2">
            {invitacionesCompartidas.map((inv) => (
              <div key={inv.id} className="rounded-3xl border border-amber-300 bg-amber-50 p-4 text-xs space-y-2">
                <p className="font-black text-amber-950">
                  🤝 {inv.nombre_completo || inv.user_email} te invitó a compartir envío
                </p>
                <p className="text-[11px] text-amber-800">Destino: {inv.ciudad} — {inv.direccion}</p>
                <div className="flex gap-2 pt-1">
                  <button type="button" disabled={enviandoSolicitud} onClick={() => responderInvitacionCompartida(inv, true)} className="flex-1 rounded-xl bg-emerald-600 py-2 font-extrabold text-white">
                    ✓ Aceptar
                  </button>
                  <button type="button" disabled={enviandoSolicitud} onClick={() => responderInvitacionCompartida(inv, false)} className="flex-1 rounded-xl border border-rose-200 bg-white py-2 font-extrabold text-rose-600">
                    ✕ Rechazar
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
        {vista === 'pedidos' ? (
          <>
            <div className="flex items-center justify-between">
              <div>
                <h1 className="text-2xl font-black text-[#493744]">
                  Mi escritorio <span className="text-[#D982A7]">♡</span>
                </h1>
                <p className="text-xs text-[#806B79]">
                  Hola, {nombreJoiner.trim().split(' ').at(0) || usuarioEmail.split('@').at(0)}
                </p>
              </div>
              <span className="rounded-full border border-[#F0D7E4] bg-[#FCEAF2]/70 px-3 py-1 text-[11px] font-extrabold text-[#B9688D]">
                {instagramJoiner ? `@${instagramJoiner.replace(/^@/, '')}` : usuarioEmail}
              </span>
            </div>

            <div className="grid grid-cols-4 gap-2">
              <a href="#mis-compras" className="flex flex-col items-center gap-1.5 rounded-2xl border border-[#F0DFE8] bg-white p-3 text-center shadow-sm">
                <span className="grid h-9 w-9 place-items-center rounded-xl bg-[#FCEAF2] text-base">🛍️</span>
                <span className="text-[11px] font-extrabold text-[#493744]">Compras</span>
              </a>
              <a href="#registrar-pago" className="flex flex-col items-center gap-1.5 rounded-2xl border border-[#F0DFE8] bg-white p-3 text-center shadow-sm">
                <span className="grid h-9 w-9 place-items-center rounded-xl bg-[#FCEAF2] text-base">💳</span>
                <span className="text-[11px] font-extrabold text-[#493744]">Pagar</span>
              </a>
              <button type="button" onClick={() => setVista('bodega')} className="flex flex-col items-center gap-1.5 rounded-2xl border border-[#CFE6D9] bg-[#F0FAF4] p-3 text-center shadow-sm">
                <span className="grid h-9 w-9 place-items-center rounded-xl bg-white text-base">📦</span>
                <span className="text-[11px] font-extrabold text-[#435B4E]">Bodega</span>
              </button>
              <a href="#mi-perfil" className="flex flex-col items-center gap-1.5 rounded-2xl border border-[#F0DFE8] bg-white p-3 text-center shadow-sm">
                <span className="grid h-9 w-9 place-items-center rounded-xl bg-[#FCEAF2] text-base">👤</span>
                <span className="text-[11px] font-extrabold text-[#493744]">Perfil</span>
              </a>
            </div>

            <section className="rounded-[26px] border border-[#F0DFE8] bg-white p-4 shadow-sm space-y-3">
              <h2 className="text-sm font-black text-[#493744]">Resumen de mi cuenta</h2>
              <div className="grid grid-cols-2 gap-2.5">
                <div className="rounded-2xl border border-[#F4E6EE] bg-[#FFF9FC] p-3">
                  <p className="text-[11px] font-bold text-[#967E8D]">Saldo pendiente</p>
                  <p className="mt-1 text-xl font-black text-[#B9688D]">${totalPendientePagar.toFixed(2)}</p>
                </div>
                <div className="rounded-2xl border border-[#F4E6EE] bg-[#FFF9FC] p-3">
                  <p className="text-[11px] font-bold text-[#967E8D]">Próximo vencimiento</p>
                  <p className="mt-1 text-xl font-black text-[#B18C45]">
                    {diasProximoVenc === null ? 'Sin fecha' : diasProximoVenc < 0 ? 'Vencido' : `${diasProximoVenc} días`}
                  </p>
                </div>
                <div className="rounded-2xl border border-[#F4E6EE] bg-[#FFF9FC] p-3">
                  <p className="text-[11px] font-bold text-[#967E8D]">Artículos activos</p>
                  <p className="mt-1 text-xl font-black text-[#493744]">{todosLosItems.length}</p>
                </div>
                <div className="rounded-2xl border border-[#E2EFE8] bg-[#F0FAF4]/70 p-3">
                  <p className="text-[11px] font-bold text-[#5B7466]">En bodega</p>
                  <p className="mt-1 text-xl font-black text-[#57927E]">{itemsPagadosEnBodega.length}</p>
                </div>
              </div>

              {itemsUrgentes.length > 0 && (
                <a href="#registrar-pago" className="flex items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-3 text-xs">
                  <div>
                    <p className="font-black text-amber-950">🔔 Tienes {itemsUrgentes.length} artículo(s) por vencer</p>
                    <p className="text-[11px] text-amber-800">Evita el fee por atraso y sube tu pago a tiempo.</p>
                  </div>
                  <span className="font-black text-amber-900">›</span>
                </a>
              )}
            </section>

            <section id="mis-compras" className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-black text-[#493744]">Mis compras ({todosLosItems.length})</h2>
                <button type="button" onClick={() => setVista('bodega')} className="text-xs font-extrabold text-[#57927E]">
                  Ir a bodega ({itemsPagadosEnBodega.length}) ›
                </button>
              </div>

              {grupos.map((grupo) => (
                <article key={grupo.titulo} className="rounded-[26px] border border-[#EFDFE8] bg-white p-4 shadow-sm space-y-2.5">
                  <div className="flex items-center justify-between border-b border-[#F4EAF0] pb-2">
                    <h3 className="text-xs font-black uppercase text-[#B9688D]">{grupo.titulo}</h3>
                    <span className="text-xs font-black text-[#493744]">${grupo.totalGrupo.toFixed(2)} USD</span>
                  </div>

                  {grupo.items.map((item) => {
                    const dias = diasParaVencer(item.dueDate);
                    const abon = Number(item.montoAbonado || 0);
                    return (
                      <div key={item.idUnico} className="flex items-center gap-3 py-2 border-b last:border-b-0 border-[#FAF0F5]">
                        {item.imagenUrl ? (
                          <img src={item.imagenUrl} alt={item.productoNombre} className="h-14 w-14 rounded-2xl object-contain border border-[#F0DFE8] bg-white shrink-0" />
                        ) : (
                          <span className="grid h-14 w-14 place-items-center rounded-2xl bg-[#FCEAF2] text-xl shrink-0">
                            {item.origen === 'SHOP' ? '🛍️' : '📦'}
                          </span>
                        )}
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-black text-[#493744] truncate">
                            {item.productoNombre} {item.cantidad > 1 ? `(x${item.cantidad})` : ''}
                          </p>
                          <p className="text-[11px] text-[#806B79]">
                            {item.detalleSlot} · <strong className="text-[#B9688D]">{item.estadoPago}</strong>
                          </p>
                          {item.estadoPago !== 'Pagado' && (
                            <p className="text-[10px] text-[#967E8D]">
                              Abonado: ${abon.toFixed(2)}
                              {dias !== null && (
                                <span className="ml-1.5 font-extrabold text-amber-700">
                                  · {dias < 0 ? 'Vencido (fee)' : `Vence en ${dias}d`}
                                </span>
                              )}
                            </p>
                          )}
                        </div>
                        <div className="text-right shrink-0 space-y-1">
                          <p className="text-xs font-black text-[#493744]">${item.precioTotal.toFixed(2)}</p>
                          {item.estadoConfirmacion !== 'Cancelado' && item.estadoEnvio !== 'Enviado' && (
                            <button
                              type="button"
                              onClick={() => { setItemCeder(item); setDestinoCeder(''); }}
                              className="block ml-auto rounded-lg border border-[#EBC9D9] bg-[#FFF5F8] px-2 py-0.5 text-[10px] font-extrabold text-[#B9688D]"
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
            </section>
            {itemsSinPagar.length > 0 && (
              <section id="registrar-pago" className="rounded-[26px] border border-[#F0DFE8] bg-white p-4 sm:p-5 shadow-sm space-y-3.5">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-black text-[#493744]">💳 Registrar un pago</h2>
                  <span className="rounded-full bg-[#FCEAF2] px-3 py-1 text-xs font-black text-[#B9688D]">
                    Total: ${totalAbonoMarcados.toFixed(2)}
                  </span>
                </div>

                <div className="rounded-2xl border border-[#E7DDF0] bg-[#F8F5FC] p-3 text-[11px] text-[#71677F]">
                  <strong>Banco Pichincha · Ahorros:</strong> 2213367970 · Titular: Isabel Revollar · CI: 1752806388
                </div>

                <div className="space-y-2">
                  <p className="text-[11px] font-extrabold text-[#806B79]">1. Marca qué artículos pagas y cuánto abonas a cada uno:</p>
                  {itemsSinPagar.map((it) => {
                    const marcado = haySeleccionManualPago ? !!seleccionadosPago[it.idUnico] : true;
                    const saldoItem = Math.max(0, it.precioTotal - Number(it.montoAbonado || 0));
                    const valorInput = abonosPorItem[it.idUnico] ?? saldoItem.toFixed(2);
                    return (
                      <div key={it.idUnico} className={`flex items-center gap-2.5 rounded-2xl border p-2.5 text-xs ${marcado ? 'border-[#D982A7] bg-[#FFF8FB]' : 'border-[#F0DFE8] bg-white opacity-70'}`}>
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
                          className="h-4 w-4 accent-[#D982A7]"
                        />
                        {it.imagenUrl && <img src={it.imagenUrl} alt="" className="h-10 w-10 rounded-xl object-contain border bg-white shrink-0" />}
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-bold text-[#493744]">{it.productoNombre} ({it.detalleSlot})</p>
                          <p className="text-[10px] text-[#967E8D] truncate">{it.goTitulo} · Saldo ${saldoItem.toFixed(2)}</p>
                        </div>
                        {marcado && (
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
                            className="w-20 rounded-xl border border-[#EBC9D9] bg-white px-2 py-1 text-right font-black text-[#493744]"
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <label className="text-[10px] font-extrabold text-[#806B79]">Fecha de pago *</label>
                    <input type="date" value={fechaPagoInput} onChange={(e) => setFechaPagoInput(e.target.value)} className="mt-0.5 w-full rounded-xl border border-[#EADDE5] px-3 py-2 font-bold" />
                  </div>
                  <div>
                    <label className="text-[10px] font-extrabold text-[#806B79]">N.° comprobante *</label>
                    <input type="text" placeholder="Ej. TRF-458732" value={numeroComprobante} onChange={(e) => setNumeroComprobante(e.target.value)} className="mt-0.5 w-full rounded-xl border border-[#EADDE5] px-3 py-2 font-bold" />
                  </div>
                </div>

                <input type="text" placeholder="Titular de la cuenta que transfiere *" value={titularTransferencia} onChange={(e) => setTitularTransferencia(e.target.value)} className="w-full rounded-xl border border-[#EADDE5] px-3 py-2.5 text-xs" />

                <div className="rounded-2xl border border-dashed border-[#EBC9D9] bg-[#FFF9FC] p-3 space-y-2">
                  <label className="block text-[11px] font-extrabold text-[#B9688D]">Subir comprobante (PNG, JPG o PDF) *</label>
                  <input type="file" accept="image/*,application/pdf" onChange={(e) => { setComprobanteFile(e.target.files?.[0] || null); setMensajeComprobante(''); }} className="block w-full text-[11px]" />
                  <button
                    type="button"
                    disabled={!comprobanteFile || subiendoComprobante || totalAbonoMarcados <= 0}
                    onClick={async () => {
                      if (!comprobanteFile || totalAbonoMarcados <= 0) return;
                      const refLimpia = numeroComprobante.trim();
                      if (!refLimpia) return setMensajeComprobante('⚠️ Ingresa el N.° de comprobante.');
                      if (!fechaPagoInput) return setMensajeComprobante('⚠️ Selecciona la fecha de pago.');
                      if (!titularTransferencia.trim()) return setMensajeComprobante('⚠️ Ingresa el titular.');

                      const dup = comprobantesPropios.some(
                        (c) => String(c.status || '').toLowerCase() !== 'rechazado' && String(c.go_title || '').toLowerCase().includes(`ref: ${refLimpia.toLowerCase()}`)
                      );
                      if (dup) return setMensajeComprobante(`⚠️ Ya registraste el comprobante "${refLimpia}".`);

                      const sessionResult = await supabase.auth.getSession();
                      const token = sessionResult.data.session?.access_token;
                      if (!token) return alert('Inicia sesión nuevamente.');
                      setSubiendoComprobante(true); setMensajeComprobante('');
                      try {
                        const scopes = new Set(itemsAPagarHoy.map((i) => i.origen));
                        const detallesLista = itemsAPagarHoy.map((i) => {
                          const saldoI = Math.max(0, i.precioTotal - Number(i.montoAbonado || 0));
                          const abonoI = Math.round(Number(abonosPorItem[i.idUnico] ?? saldoI) * 100) / 100;
                          const claimBase = i.origen === 'GO' ? i.idUnico.replace(`-${usuarioEmail}`, '') : i.idUnico;
                          return { idUnico: i.idUnico, claimKey: claimBase, origen: i.origen, goTitulo: i.goTitulo, productoNombre: i.productoNombre, slot: i.detalleSlot, imagenUrl: i.imagenUrl || null, monto: abonoI > 0 ? abonoI : saldoI };
                        });
                        const form = new FormData();
                        form.append('file', comprobanteFile, comprobanteFile.name);
                        form.append('scope', scopes.size > 1 ? 'MIXTO' : scopes.has('GO') ? 'GO' : 'SHOP');
                        form.append('amount', String(totalAbonoMarcados.toFixed(2)));
                        form.append('goTitle', `Fecha pago: ${fechaPagoInput} | Ref: ${refLimpia} | Titular: ${titularTransferencia.trim()}`);
                        form.append('itemsDetalle', JSON.stringify(detallesLista));
                        form.append('payerName', titularTransferencia.trim());

                        const response = await fetch('/api/proofs', { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: form });
                        const resJson = await response.json().catch(() => ({}));
                        if (!response.ok) throw new Error(resJson.error || 'No se pudo subir.');
                        setMensajeComprobante('✅ ¡Comprobante enviado correctamente!');
                        setComprobanteFile(null);
                        setNumeroComprobante('');
                        await cargarMisPedidos();
                      } catch (err: any) { setMensajeComprobante('⚠️ ' + (err?.message || 'Error al subir.')); } finally { setSubiendoComprobante(false); }
                    }}
                    className="w-full rounded-full bg-[#D982A7] py-3 text-xs font-black text-white disabled:opacity-50"
                  >
                    {subiendoComprobante ? 'Enviando…' : `📨 Enviar comprobante ($${totalAbonoMarcados.toFixed(2)})`}
                  </button>
                  {mensajeComprobante && <p className="text-[11px] font-bold text-[#B9688D]">{mensajeComprobante}</p>}
                </div>
              </section>
            )}

            <section id="mi-perfil" className="rounded-[26px] border border-[#F0DFE8] bg-white p-4 shadow-sm space-y-3">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#D982A7] text-sm font-black text-white">{inicialAvatar}</div>
                <div className="min-w-0">
                  <h2 className="truncate text-sm font-black text-[#493744]">{nombreJoiner || 'Mi perfil'}</h2>
                  <p className="truncate text-[11px] text-[#9B8492]">{usuarioEmail}</p>
                </div>
              </div>
              <form onSubmit={handleGuardarMiPerfil} className="space-y-2">
                <input type="text" placeholder="Nombre y apellido" value={nombreJoiner} onChange={(e) => setNombreJoiner(e.target.value)} className="w-full rounded-xl border border-[#EADDE5] px-3 py-2 text-xs" />
                <div className="grid grid-cols-2 gap-2">
                  <input type="text" placeholder="@instagram" value={instagramJoiner} onChange={(e) => setInstagramJoiner(e.target.value)} className="rounded-xl border border-[#EADDE5] px-3 py-2 text-xs" />
                  <input type="tel" placeholder="Teléfono / WhatsApp" value={envioTelefono} onChange={(e) => setEnvioTelefono(e.target.value)} className="rounded-xl border border-[#EADDE5] px-3 py-2 text-xs" />
                </div>
                <button type="submit" disabled={guardandoNombre} className="w-full rounded-full bg-[#FCEAF2] py-2.5 text-xs font-black text-[#B9688D]">
                  {guardandoNombre ? 'Guardando…' : 'Guardar mis datos'}
                </button>
              </form>
            </section>
          </>
        ) : (
          <div className="space-y-4">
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
              <section className="rounded-[26px] border border-[#E4EDE7] bg-white p-4 shadow-sm space-y-2">
                <h3 className="text-xs font-black text-[#435B4E]">Mis solicitudes de envío ({solicitudesPrevias.length})</h3>
                {solicitudesPrevias.map((sol) => (
                  <div key={sol.id} className="rounded-2xl border border-[#E9EEE9] bg-[#F9FCFA] p-3 text-xs space-y-1">
                    <div className="flex justify-between font-black">
                      <span>{sol.tipo_servicio} · {sol.ciudad}</span>
                      <span className="text-[#57927E]">{sol.estado_despacho}</span>
                    </div>
                    <p className="text-[11px] text-[#6B8276] whitespace-pre-line">{sol.articulos_incluidos}</p>
                  </div>
                ))}
              </section>
            )}
          </div>
        )}
      </main>

      {itemCeder && (
        <div onClick={() => setItemCeder(null)} className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <form onClick={(e) => e.stopPropagation()} onSubmit={handleConfirmarCederItem} className="w-full max-w-md rounded-3xl bg-white p-5 shadow-2xl space-y-4">
            <h3 className="text-base font-black text-[#493744]">🔄 Ceder artículo a otra joiner</h3>
            <p className="text-xs text-[#806B79]">
              Transferirás <strong>{itemCeder.productoNombre} ({itemCeder.detalleSlot})</strong> a otra cuenta registrada.
            </p>
            <div>
              <label className="text-xs font-bold text-[#806B79]">Correo electrónico o @instagram de quien recibe *</label>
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
              <button type="button" onClick={() => setItemCeder(null)} className="flex-1 rounded-full border py-2.5 text-xs font-bold">Cancelar</button>
              <button type="submit" disabled={cediendo} className="flex-1 rounded-full bg-[#D982A7] py-2.5 text-xs font-black text-white">
                {cediendo ? 'Transfiriendo…' : 'Confirmar cesión'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
