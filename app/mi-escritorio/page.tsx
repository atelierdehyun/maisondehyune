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
const [seccionActiva, setSeccionActiva] = useState<'inicio' | 'compras' | 'pagar' | 'bodega' | 'perfil'>('inicio');
const [gruposAbiertos, setGruposAbiertos] = useState<Record<string, boolean>>({});
const [tabCompras, setTabCompras] = useState<'TODOS' | 'GO' | 'SHOP'>('TODOS');
const [tabPagos, setTabPagos] = useState<'TODOS' | 'GO' | 'SHOP'>('TODOS');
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
      const quierePreview = typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('preview') === '1';
      if (!quierePreview) {
        window.location.replace('/admin');
        return;
      }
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
        const rawId = itemCeder.idUnico.replace('shop-', '');
        const idPed = /^\d+$/.test(rawId) ? Number(rawId) : rawId;
        const rShop = await fetch('/api/data/pedidos', {
          method: 'PATCH',
          headers,
          body: JSON.stringify({ filters: [['id', idPed]], values: { user_email: emailNuevo } }),
        });
        if (!rShop.ok) throw new Error('No se pudo transferir el pedido de Shop.');
      } else if (itemCeder.origen === 'GO') {
        const sinMail = itemCeder.idUnico.replace(`-${usuarioEmail}`, '');
        const guionIdx = sinMail.indexOf('-');
        const prodIdRaw = sinMail.slice(0, guionIdx);
        const prodId = /^\d+$/.test(prodIdRaw) ? Number(prodIdRaw) : prodIdRaw;
        const { data: prodActual } = await supabase.from('productos').select('claims_integrantes').eq('id', prodId).maybeSingle();
        const claims = { ...(prodActual?.claims_integrantes || {}) };
        const slotVal = claims[itemCeder.detalleSlot];

        if (typeof slotVal === 'string') {
          claims[itemCeder.detalleSlot] = emailNuevo;
        } else if (slotVal && typeof slotVal === 'object') {
          const objSlot = { ...slotVal };
          const claveReal = Object.keys(objSlot).find((k) => k.toLowerCase().trim() === usuarioEmail) || usuarioEmail;
          const cantMover = Number(objSlot[claveReal] || itemCeder.cantidad || 1);
          delete objSlot[claveReal];
          objSlot[emailNuevo] = Number(objSlot[emailNuevo] || 0) + cantMover;
          claims[itemCeder.detalleSlot] = objSlot;
        }

        const rProd = await fetch('/api/data/productos', {
          method: 'PATCH',
          headers,
          body: JSON.stringify({ filters: [['id', prodId]], values: { claims_integrantes: claims } }),
        });
        if (!rProd.ok) throw new Error('No se pudo actualizar el claim en el GO.');

        await fetch('/api/data/seguimiento_claims', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            action: 'upsert',
            records: [
              { claim_key: sinMail, user_email: usuarioEmail, estado_confirmacion: 'Cancelado' },
              {
                claim_key: sinMail,
                user_email: emailNuevo,
                monto_abonado: Number(itemCeder.montoAbonado || 0),
                estado_pago: itemCeder.estadoPago || 'Sin pagar',
                estado_confirmacion: 'Confirmado',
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
      setCediendo(false);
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
  const todosLosItems = grupos.flatMap((g) => g.items).filter((i) => i.estadoConfirmacion !== 'Cancelado');
const itemsSinPagar = todosLosItems.filter((i) => i.estadoPago !== 'Pagado');
const itemsPagadosTodos = todosLosItems.filter((i) => i.estadoPago === 'Pagado' && i.estadoEnvio !== 'Enviado');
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


  const itemsUrgentes = itemsSinPagar.filter((i) => {
    const d = diasParaVencer(i.dueDate);
    return d !== null && d <= 3;
  });

  const diasProximoVenc = itemsSinPagar
    .map((i) => diasParaVencer(i.dueDate))
    .filter((d): d is number => d !== null)
    .sort((a, b) => a - b)
    .at(0) ?? null;

  const inicialAvatar = (nombreJoiner || usuarioEmail).slice(0, 2).toUpperCase();
  const haySeleccionManualPago = Object.values(seleccionadosPago).some(Boolean);
  const itemsAPagarHoy = haySeleccionManualPago ? itemsSinPagar.filter((i) => seleccionadosPago[i.idUnico]) : itemsSinPagar;
  const totalAbonadoPendientes = itemsAPagarHoy.reduce((acc, i) => acc + Number(i.montoAbonado || 0), 0);
  const totalPendientePagar = Math.max(0, itemsAPagarHoy.reduce((acc, i) => acc + i.precioTotal, 0) - totalAbonadoPendientes);
  const importeTransferencia = montoAbono.trim() === '' ? totalPendientePagar : Number(montoAbono);
  const importeValido = Number.isFinite(importeTransferencia) && importeTransferencia > 0 && importeTransferencia <= totalPendientePagar + 0.005;

  const totalAbonoMarcados = itemsAPagarHoy.reduce((sum, it) => {
    const sal = Math.max(0, it.precioTotal - Number(it.montoAbonado || 0));
    const val = Number(abonosPorItem[it.idUnico] ?? sal);
    return sum + (Number.isFinite(val) && val > 0 ? val : 0);
  }, 0);

  const itemsCompraVisibles = todosLosItems.filter((i) => (tabCompras === 'TODOS' ? true : i.origen === tabCompras));
  const itemsPagoVisibles = itemsSinPagar.filter((i) => (tabPagos === 'TODOS' ? true : i.origen === tabPagos));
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
                      <Link href="/admin" className="rounded-lg bg-white/25 px-3 py-1 font-extrabold">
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
              <span className="grid h-8 w-8 place-items-center rounded-full bg-[#FCEAF2] text-[#B9688D]">‹</span>
              <span>
                {seccionActiva === 'compras' ? 'Mis compras' : seccionActiva === 'pagar' ? 'Registrar un pago' : 'Mi bodega y envíos'}
              </span>
            </button>
          ) : (
            <span className="font-serif text-xl font-black text-[#493744]">
              Hyuneatelier <span className="text-[#D982A7]">♡</span>
            </span>
          )}
          <div className="flex items-center gap-2 text-xs font-bold">
            <Link href="/gos" className="rounded-full border border-[#EADCE5] bg-white px-3 py-1.5 text-[#8B647A]">🧸 GOs</Link>
            <Link href="/shop" className="rounded-full border border-[#EADCE5] bg-white px-3 py-1.5 text-[#8B647A]">🛍️ Shop</Link>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 pt-5 sm:px-6 space-y-5">
        {invitacionesCompartidas.length > 0 && (
          <div className="space-y-2">
            {invitacionesCompartidas.map((inv) => (
              <div key={inv.id} className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-amber-300 bg-amber-50 p-4 text-xs">
                <div>
                  <p className="font-black text-amber-950">🤝 {inv.nombre_completo || inv.user_email} te invitó a compartir envío</p>
                  <p className="text-[11px] text-amber-800">Destino: {inv.ciudad} — {inv.direccion}</p>
                </div>
                <div className="flex gap-2">
                  <button type="button" disabled={enviandoSolicitud} onClick={() => responderInvitacionCompartida(inv, true)} className="rounded-xl bg-emerald-600 px-3.5 py-2 font-extrabold text-white">
                    ✓ Aceptar
                  </button>
                  <button type="button" disabled={enviandoSolicitud} onClick={() => responderInvitacionCompartida(inv, false)} className="rounded-xl border border-rose-200 bg-white px-3 py-2 font-extrabold text-rose-600">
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

        <div className="hidden sm:grid sm:max-w-lg sm:grid-cols-4 sm:gap-2">
          {[{ id: 'inicio', icon: '⌂', label: 'Resumen' }, { id: 'compras', icon: '▱', label: 'Mis compras' }, { id: 'pagar', icon: '▣', label: 'Mis pagos' }, { id: 'bodega', icon: '♧', label: 'Envíos' }].map((nav) => (
            <button key={nav.id} type="button" onClick={() => setSeccionActiva(nav.id as any)} className={`flex flex-col items-center gap-1 rounded-2xl border p-2.5 text-center transition ${seccionActiva === nav.id ? 'border-[#D982A7] bg-[#FCEAF2] text-[#B9688D] shadow-sm' : 'border-[#F0DFE8] bg-white text-[#806B79]'}`}>
              <span className="text-base">{nav.icon}</span><span className="text-[11px] font-extrabold leading-tight">{nav.label}</span>
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
          <aside className={`${seccionActiva === 'inicio' ? 'space-y-4' : 'hidden lg:block space-y-4'} lg:col-span-4`}>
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
                <button
                  type="button"
                  onClick={() => setSeccionActiva('pagar')}
                  className="w-full text-left flex items-center justify-between gap-2 rounded-2xl border border-amber-200 bg-amber-50 p-3 text-xs"
                >
                  <div>
                    <p className="font-black text-amber-950">🔔 {itemsUrgentes.length} artículo(s) por vencer</p>
                    <p className="text-[10px] text-amber-800">Evita el fee por atraso y paga a tiempo.</p>
                  </div>
                  <span className="font-black text-amber-900">›</span>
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
                GOs en bodega: <strong>{bodegaGo.length}</strong> · Shop en bodega: <strong>{bodegaShop.length}</strong>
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
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#D982A7] text-xs font-black text-white">{inicialAvatar}</div>
                <div className="min-w-0">
                  <h3 className="truncate text-xs font-black text-[#493744]">{nombreJoiner || 'Mi perfil'}</h3>
                  <p className="truncate text-[10px] text-[#9B8492]">{usuarioEmail}</p>
                </div>
              </div>
              <form onSubmit={handleGuardarMiPerfil} className="space-y-2">
                <input type="text" placeholder="Nombre y apellido" value={nombreJoiner} onChange={(e) => setNombreJoiner(e.target.value)} className="w-full rounded-xl border border-[#EADDE5] px-3 py-2 text-xs" />
                <div className="grid grid-cols-2 gap-2">
                  <input type="text" placeholder="@instagram" value={instagramJoiner} onChange={(e) => setInstagramJoiner(e.target.value)} className="rounded-xl border border-[#EADDE5] px-3 py-2 text-xs" />
                  <input type="tel" placeholder="Teléfono" value={envioTelefono} onChange={(e) => setEnvioTelefono(e.target.value)} className="rounded-xl border border-[#EADDE5] px-3 py-2 text-xs" />
                </div>
                <button type="submit" disabled={guardandoNombre} className="w-full rounded-full bg-[#FCEAF2] py-2 text-xs font-black text-[#B9688D]">
                  {guardandoNombre ? 'Guardando…' : 'Guardar datos'}
                </button>
              </form>
            </section>
          </aside>

                      {seccionActiva === 'inicio' && (
              <div className="space-y-4">
                <div className="rounded-[26px] border border-[#F0DFE8] bg-white p-5 shadow-sm space-y-3">
                  <h2 className="text-base font-black text-[#493744]">¿Qué deseas hacer hoy?</h2>
                  <p className="text-xs text-[#806B79]">Toca una opción para abrirla:</p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => setSeccionActiva('compras')}
                      className="flex items-center justify-between rounded-2xl border border-[#F0DFE8] bg-[#FFF9FC] p-4 text-left hover:border-[#D982A7] transition"
                    >
                      <div className="flex items-center gap-3">
                        <span className="grid h-11 w-11 place-items-center rounded-2xl bg-[#FCEAF2] text-xl">🛍️</span>
                        <div>
                          <p className="text-sm font-black text-[#493744]">Mis compras ({todosLosItems.length})</p>
                          <p className="text-[11px] text-[#806B79]">Ver tus GOs y pedidos de Shop</p>
                        </div>
                      </div>
                      <span className="text-lg font-black text-[#B9688D]">›</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setSeccionActiva('pagar')}
                      className="flex items-center justify-between rounded-2xl border border-[#DCEBE3] bg-[#F5FBF8] p-4 text-left hover:border-[#78A997] transition"
                    >
                      <div className="flex items-center gap-3">
                        <span className="grid h-11 w-11 place-items-center rounded-2xl bg-[#E8F6EF] text-xl">💳</span>
                        <div>
                          <p className="text-sm font-black text-[#3B5E4E]">Registrar un pago ({itemsSinPagar.length})</p>
                          <p className="text-[11px] text-[#5B7466]">Subir comprobante o abonar</p>
                        </div>
                      </div>
                      <span className="text-lg font-black text-[#468A6E]">›</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setSeccionActiva('bodega')}
                      className="flex items-center justify-between rounded-2xl border border-[#E7DDF0] bg-[#F8F5FC] p-4 text-left hover:border-[#7B64B4] transition"
                    >
                      <div className="flex items-center gap-3">
                        <span className="grid h-11 w-11 place-items-center rounded-2xl bg-[#F2EEFC] text-xl">📦</span>
                        <div>
                          <p className="text-sm font-black text-[#4B3B73]">Mi bodega y envíos ({itemsPagadosEnBodega.length})</p>
                          <p className="text-[11px] text-[#6F58A8]">Solicitar envío nacional</p>
                        </div>
                      </div>
                      <span className="text-lg font-black text-[#6F58A8]">›</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setSeccionActiva('perfil')}
                      className="flex items-center justify-between rounded-2xl border border-[#F5E6C8] bg-[#FFFDF7] p-4 text-left hover:border-[#D4A44C] transition"
                    >
                      <div className="flex items-center gap-3">
                        <span className="grid h-11 w-11 place-items-center rounded-2xl bg-[#FFF6E0] text-xl">👤</span>
                        <div>
                          <p className="text-sm font-black text-[#6E4D14]">Mis datos y perfil</p>
                          <p className="text-[11px] text-[#9A7432]">Nombre, @instagram y teléfono</p>
                        </div>
                      </div>
                      <span className="text-lg font-black text-[#B4781E]">›</span>
                    </button>
                  </div>
                </div>
              </div>
            )}
            {seccionActiva === 'compras' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex gap-1.5">
                    {(['GO', 'SHOP', 'TODOS'] as const).map((tab) => (
                      <button
                        key={tab}
                        type="button"
                        onClick={() => setTabCompras(tab)}
                        className={`rounded-full px-3.5 py-1.5 text-xs font-extrabold transition ${
                          tabCompras === tab ? 'bg-[#D982A7] text-white shadow-sm' : 'bg-white border border-[#F0DFE8] text-[#806B79]'
                        }`}
                      >
                        {tab === 'GO'
                          ? `🧸 GOs (${todosLosItems.filter((i) => i.origen === 'GO').length})`
                          : tab === 'SHOP'
                          ? `🛍️ Shop (${todosLosItems.filter((i) => i.origen === 'SHOP').length})`
                          : `Todas (${todosLosItems.length})`}
                      </button>
                    ))}
                  </div>
                </div>

                {(() => {
                  const mapaAgrupado: Record<string, typeof itemsCompraVisibles> = {};
                  itemsCompraVisibles.forEach((it) => {
                    const keyG = `${it.origen === 'SHOP' ? '🛍️' : '🧸'} ${it.goTitulo}`;
                    if (!mapaAgrupado[keyG]) mapaAgrupado[keyG] = [];
                    mapaAgrupado[keyG].push(it);
                  });
                  const entradasG = Object.entries(mapaAgrupado);
                  if (entradasG.length === 0) {
                    return (
                      <div className="rounded-[26px] border border-[#F0DFE8] bg-white p-8 text-center text-xs text-[#967E8D]">
                        No tienes artículos registrados en esta pestaña.
                      </div>
                    );
                  }
                  return (
                    <div className="space-y-3">
                      {entradasG.map(([tituloG, listaG]) => {
                        const abierto = Boolean(gruposAbiertos[tituloG]);
                        const totalG = listaG.reduce((s, x) => s + x.precioTotal, 0);
                        return (
                          <div key={tituloG} className="rounded-[26px] border border-[#F0DFE8] bg-white shadow-sm overflow-hidden">
                            <button
                              type="button"
                              onClick={() => setGruposAbiertos((prev) => ({ ...prev, [tituloG]: !prev[tituloG] }))}
                              className="w-full flex items-center justify-between gap-3 p-4 text-left hover:bg-[#FFF9FC]"
                            >
                              <div className="min-w-0">
                                <p className="text-xs sm:text-sm font-black text-[#493744] truncate">{tituloG}</p>
                                <p className="text-[11px] text-[#806B79]">{listaG.length} artículo(s) · Total ${totalG.toFixed(2)}</p>
                              </div>
                              <span className="rounded-full bg-[#FCEAF2] px-3 py-1 text-xs font-black text-[#B9688D] shrink-0">
                                {abierto ? 'Ocultar ▲' : 'Ver ítems ▼'}
                              </span>
                            </button>
                            {abierto && (
                              <div className="divide-y divide-[#FAF0F5] border-t border-[#F4E6EE] px-4 pb-3">
                                {listaG.map((it) => {
                                  const abon = it.estadoPago === 'Pagado' ? it.precioTotal : Number(it.montoAbonado || 0);
                                  const saldo = Math.max(0, it.precioTotal - abon);
                                  const pct = it.precioTotal > 0 ? Math.min(100, Math.round((abon / it.precioTotal) * 100)) : 100;
                                  const dias = diasParaVencer(it.dueDate);
                                  return (
                                    <div key={it.idUnico} className="py-3 space-y-2">
                                      <div className="flex items-center gap-3">
                                        {it.imagenUrl ? (
                                          <img src={it.imagenUrl} alt="" onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = 'none'; }} className="h-14 w-14 rounded-2xl object-contain border border-[#F0DFE8] bg-white shrink-0" />
                                        ) : (
                                          <span className="grid h-14 w-14 place-items-center rounded-2xl bg-[#FCEAF2] text-xl shrink-0">{it.origen === 'SHOP' ? '🛍️' : '📦'}</span>
                                        )}
                                        <div className="min-w-0 flex-1">
                                          <p className="text-xs font-black text-[#493744] truncate">{it.productoNombre}</p>
                                          <p className="text-[11px] text-[#806B79]">{it.detalleSlot} · ${it.precioTotal.toFixed(2)}</p>
                                          <p className="text-[10px] text-[#967E8D]">Abonado: ${abon.toFixed(2)} · Falta: <strong className="text-[#B9688D]">${saldo.toFixed(2)}</strong> ({pct}%)</p>
                                        </div>
                                        {it.estadoConfirmacion !== 'Cancelado' && it.estadoEnvio !== 'Enviado' && (
                                          <button
                                            type="button"
                                            onClick={() => { setItemCeder(it); setDestinoCeder(''); }}
                                            className="rounded-xl border border-[#EBC9D9] bg-[#FFF5F8] px-2.5 py-1.5 text-[11px] font-extrabold text-[#B9688D] shrink-0"
                                          >
                                            🔄 Ceder
                                          </button>
                                        )}
                                      </div>
                                      <div className="h-1.5 w-full rounded-full bg-[#F5E7EF] overflow-hidden">
                                        <div className={`h-full ${it.estadoPago === 'Pagado' ? 'bg-[#78A997]' : 'bg-[#D982A7]'}`} style={{ width: `${pct}%` }} />
                                      </div>
                                      {it.estadoPago !== 'Pagado' && dias !== null && (
                                        <p className="text-[10px] font-bold text-amber-800">
                                          📅 {dias < 0 ? 'Vencido (aplica fee por atraso)' : `Vence en ${dias} días`}
                                        </p>
                                      )}
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  );
                })()}
              </div>
            )}

            {seccionActiva === 'perfil' && (
              <div className="rounded-[26px] border border-[#F0DFE8] bg-white p-5 shadow-sm space-y-3">
                <div className="flex items-center gap-3">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#D982A7] text-sm font-black text-white">{inicialAvatar}</div>
                  <div className="min-w-0">
                    <h2 className="truncate text-base font-black text-[#493744]">{nombreJoiner || 'Mis datos y perfil'}</h2>
                    <p className="truncate text-xs text-[#9B8492]">{usuarioEmail}</p>
                  </div>
                </div>
                <form onSubmit={handleGuardarMiPerfil} className="space-y-2.5">
                  <input type="text" placeholder="Nombre y apellido" value={nombreJoiner} onChange={(e) => setNombreJoiner(e.target.value)} className="w-full rounded-xl border border-[#EADDE5] px-3.5 py-2.5 text-xs" />
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input type="text" placeholder="@instagram" value={instagramJoiner} onChange={(e) => setInstagramJoiner(e.target.value)} className="rounded-xl border border-[#EADDE5] px-3.5 py-2.5 text-xs" />
                    <input type="tel" placeholder="Teléfono / WhatsApp" value={envioTelefono} onChange={(e) => setEnvioTelefono(e.target.value)} className="rounded-xl border border-[#EADDE5] px-3.5 py-2.5 text-xs" />
                  </div>
                  <button type="submit" disabled={guardandoNombre} className="w-full rounded-full bg-[#D982A7] py-3 text-xs font-black text-white">
                    {guardandoNombre ? 'Guardando…' : 'Guardar mis datos'}
                  </button>
                </form>
              </div>
            )}

                        {seccionActiva === 'pagar' && (
              <div className="space-y-4">
                <div className="rounded-[26px] border border-[#CDE6D9] bg-[#E8F6EF]/70 p-4 text-xs text-[#3D6B56]">
                  💳 <strong>Registrar un pago:</strong> Marca los artículos que vas a pagar hoy (de <strong>GOs</strong> o <strong>Shop</strong>) y escribe cuánto abonas a cada uno.
                </div>

                <section className="rounded-[26px] border border-[#E2EFE8] bg-white p-4 sm:p-5 shadow-sm space-y-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-sm font-black text-[#3B5E4E]">1. Tus artículos pendientes de pago ({itemsSinPagar.length})</h2>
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
                            : `🛍️ Shop (${itemsSinPagar.filter((i) => i.origen === 'SHOP').length})`}
                        </button>
                      ))}
                    </div>
                  </div>

                  {itemsPagoVisibles.length === 0 ? (
                    <p className="py-6 text-center text-xs text-[#6B8276]">¡No tienes artículos pendientes de pago aquí! 🎉</p>
                  ) : (
                    <div className="space-y-2.5">
                      {itemsPagoVisibles.map((it) => {
                        const marcado = haySeleccionManualPago ? !!seleccionadosPago[it.idUnico] : true;
                        const abonPrev = Number(it.montoAbonado || 0);
                        const saldoItem = Math.max(0, it.precioTotal - abonPrev);
                        const valorInput = abonosPorItem[it.idUnico] ?? saldoItem.toFixed(2);
                        const restanteDespues = Math.max(0, saldoItem - Math.max(0, Number(valorInput || 0)));
                        const esShop = it.origen === 'SHOP';

                        return (
                          <div
                            key={it.idUnico}
                            className={`rounded-2xl border p-3 text-xs space-y-2 transition ${
                              marcado ? 'border-[#78A997] bg-[#F5FBF8]' : 'border-[#EAE6F2] bg-white opacity-75'
                            }`}
                          >
                            <label className="flex items-center gap-3 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={marcado}
                                onChange={(e) => {
                                  const base: Record<string, boolean> = {};
                                  itemsSinPagar.forEach((x) => {
                                    base[x.idUnico] = haySeleccionManualPago ? !!seleccionadosPago[x.idUnico] : true;
                                  });
                                  base[it.idUnico] = e.target.checked;
                                  setSeleccionadosPago(base);
                                  const nuevosAbonos = { ...abonosPorItem };
                                  if (e.target.checked && nuevosAbonos[it.idUnico] === undefined) {
                                    nuevosAbonos[it.idUnico] = saldoItem.toFixed(2);
                                  }
                                  setAbonosPorItem(nuevosAbonos);
                                }}
                                className="h-4 w-4 accent-[#57927E]"
                              />
                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap gap-1.5">
                                  <span className={`rounded-full px-2 py-0.5 text-[9px] font-black ${esShop ? 'bg-[#F2EEFC] text-[#6F58A8]' : 'bg-[#FCEAF2] text-[#C4658E]'}`}>
                                    {esShop ? '🛍️ SHOP' : '🧸 GO'} · {it.goTitulo}
                                  </span>
                                  <span className="rounded-full bg-[#FFF6E0] px-2 py-0.5 text-[9px] font-extrabold text-[#B4781E]">
                                    {it.detalleSlot}
                                  </span>
                                </div>
                                <p className="mt-1 font-black text-[#493744] truncate">{it.productoNombre}</p>
                                <p className="text-[11px] text-[#6B8276]">
                                  Abonado: ${abonPrev.toFixed(2)} / ${it.precioTotal.toFixed(2)} ·{' '}
                                  <strong className="text-[#B4781E]">Falta: ${saldoItem.toFixed(2)}</strong>
                                </p>
                              </div>
                            </label>

                            {marcado && (
                              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#DCEBE3] pt-2">
                                <span className="text-[11px] font-bold text-[#4C7A65]">
                                  {restanteDespues > 0.005 ? `🟡 Abono parcial (faltará $${restanteDespues.toFixed(2)})` : '🟢 Completa el pago'}
                                </span>
                                <div className="flex items-center gap-1">
                                  <span className="font-black text-[#468A6E]">$</span>
                                  <input
                                    type="number"
                                    step="0.01"
                                    min="0"
                                    max={saldoItem}
                                    value={valorInput}
                                    onChange={(e) => setAbonosPorItem((prev) => ({ ...prev, [it.idUnico]: e.target.value }))}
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
                  <div className="flex items-center justify-between rounded-2xl bg-[#E8F6EF] px-4 py-3">
                    <span className="font-black text-[#3B5E4E]">Total de este comprobante</span>
                    <span className="text-lg font-black text-[#468A6E]">${totalAbonoMarcados.toFixed(2)} USD</span>
                  </div>

                  <div className="rounded-2xl border border-[#E7DDF0] bg-[#F6F3FC] p-3 text-[11px] text-[#5F5282]">
                    <strong>🏦 Banco Pichincha · Ahorros:</strong> 2213367970 · Titular: Isabel Revollar · CI: 1752806388
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-[10px] font-extrabold text-[#5B7466]">Fecha de pago *</label>
                      <input type="date" value={fechaPagoInput} onChange={(e) => setFechaPagoInput(e.target.value)} className="mt-0.5 w-full rounded-xl border border-[#D4E6DC] px-3 py-2 font-bold" />
                    </div>
                    <div>
                      <label className="text-[10px] font-extrabold text-[#5B7466]">N.° comprobante *</label>
                      <input type="text" placeholder="Ej. TRF-458732" value={numeroComprobante} onChange={(e) => setNumeroComprobante(e.target.value)} className="mt-0.5 w-full rounded-xl border border-[#D4E6DC] px-3 py-2 font-bold" />
                    </div>
                  </div>

                  <input type="text" placeholder="Titular de la transferencia *" value={titularTransferencia} onChange={(e) => setTitularTransferencia(e.target.value)} className="w-full rounded-xl border border-[#D4E6DC] px-3 py-2.5" />

                  <div className="rounded-2xl border border-dashed border-[#9BC2B0] bg-[#F6FBF8] p-3.5 space-y-2">
                    <label className="block font-extrabold text-[#468A6E]">Comprobante de pago (PNG, JPG o PDF) *</label>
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
                          (c) => String(c.status || '').toLowerCase() !== 'rechazado' && (String(c.reference || '').toLowerCase() === refLimpia.toLowerCase() || String(c.go_title || '').toLowerCase().includes(`ref: ${refLimpia.toLowerCase()}`))
                        );
                        if (dup) return setMensajeComprobante(`⚠️ Ya registraste el comprobante "${refLimpia}".`);
                        const { data: { session } } = await supabase.auth.getSession();
                        const token = session?.access_token;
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
                          form.append('paymentDate', fechaPagoInput);
                          form.append('reference', refLimpia);
                          const response = await fetch('/api/proofs', { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: form });
                          const resJson = await response.json().catch(() => ({}));
                          if (!response.ok) throw new Error(resJson.error || 'No se pudo subir.');
                          setMensajeComprobante('✅ ¡Comprobante enviado! Lia lo revisará pronto.');
                          setComprobanteFile(null); setNumeroComprobante('');
                          await cargarMisPedidos();
                        } catch (err: any) { setMensajeComprobante('⚠️ ' + (err?.message || 'Error al subir.')); } finally { setSubiendoComprobante(false); }
                      }}
                      className="w-full rounded-full bg-[#57927E] py-3 text-xs font-black text-white disabled:opacity-50"
                    >
                      {subiendoComprobante ? 'Enviando…' : `📨 Enviar comprobante ($${totalAbonoMarcados.toFixed(2)})`}
                    </button>
                    {mensajeComprobante && <p className="text-[11px] font-bold text-[#468A6E]">{mensajeComprobante}</p>}
                  </div>
                </section>
              </div>
            )}


                        {seccionActiva === 'bodega' && (
              <div className="space-y-4">
                <section className="rounded-[26px] border border-[#E4EDE7] bg-white p-4 shadow-sm space-y-3 text-xs">
                  <h2 className="text-sm font-black text-[#435B4E]">📦 Mi bodega ({itemsPagadosEnBodega.length} artículos)</h2>
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="rounded-2xl border border-[#E2EFE8] bg-[#F0FAF4]/70 p-3">
                      <p className="font-black text-[#57927E]">🧸 GOs en bodega ({bodegaGo.length})</p>
                      <p className="mt-1 text-[11px] text-[#6B8276]">{bodegaGo.map((i) => i.productoNombre).join(', ') || 'Sin ítems aún'}</p>
                    </div>
                    <div className="rounded-2xl border border-[#F0DFE8] bg-[#FFF9FC] p-3">
                      <p className="font-black text-[#B9688D]">🛍️ Shop en bodega ({bodegaShop.length})</p>
                      <p className="mt-1 text-[11px] text-[#806B79]">{bodegaShop.map((i) => i.productoNombre).join(', ') || 'Sin ítems aún'}</p>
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
                    <h3 className="font-black text-[#435B4E]">Mis solicitudes de envío ({solicitudesPrevias.length})</h3>
                    {solicitudesPrevias.map((sol) => (
                      <div key={sol.id} className="rounded-2xl border border-[#E9EEE9] bg-[#F9FCFA] p-3 space-y-1">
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
          </section>
        </div>
      </main>

      <nav className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-4 border-t border-[#efdce6] bg-white/95 px-2 pb-[max(env(safe-area-inset-bottom),8px)] pt-2 shadow-[0_-5px_22px_rgba(126,77,103,.08)] backdrop-blur sm:hidden">
        {[{id:'inicio',icon:'⌂',label:'Inicio'},{id:'compras',icon:'▱',label:'Compras'},{id:'pagar',icon:'▣',label:'Pagos'},{id:'bodega',icon:'♧',label:'Envíos'}].map(nav => <button key={nav.id} type="button" onClick={() => setSeccionActiva(nav.id as any)} className={`flex min-h-[52px] flex-col items-center justify-center gap-0.5 rounded-xl text-[10px] font-bold ${seccionActiva === nav.id ? 'bg-[#FCEAF2] text-[#A44E78]' : 'text-[#927F8B]'}`}><span className="text-xl leading-6">{nav.icon}</span>{nav.label}</button>)}
      </nav>

      {itemCeder && (
        <div onClick={() => setItemCeder(null)} className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <form onClick={(e) => e.stopPropagation()} onSubmit={handleConfirmarCederItem} className="w-full max-w-md rounded-3xl bg-white p-5 shadow-2xl space-y-4">
            <h3 className="text-base font-black text-[#493744]">🔄 Ceder artículo a otra joiner</h3>
            <p className="text-xs text-[#806B79]">
              Transferirás <strong>{itemCeder.productoNombre} ({itemCeder.detalleSlot})</strong> a otra cuenta registrada.
            </p>
            <div>
              <label className="text-xs font-bold text-[#806B79]">Correo electrónico o @instagram de quien recibe *</label>
              <input type="text" required placeholder="Ej. amiga@gmail.com o @cami_skz" value={destinoCeder} onChange={(e) => setDestinoCeder(e.target.value)} className="mt-1 w-full rounded-xl border border-[#EADDE5] px-3 py-2.5 text-xs font-bold" />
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
