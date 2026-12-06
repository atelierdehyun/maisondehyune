'use client';
import { useState, useEffect } from 'react';
import { supabase } from '../../supabase';
import { firebaseAuth } from '@/lib/firebaseClient';
import Link from 'next/link';

export const dynamic = 'force-dynamic';
const correoAdmin = 'liahwang1852@gmail.com';

type Go = {
  id: number;
  title: string;
  group_name: string;
  status?: string;
  estado_logistica?: string;
  imagen_general?: string | null;
};

type ItemTarjeta = {
  idUnico: string;
  claimKeyBase?: string;
  origen: 'GO';
  goTitulo: string;
  grupoGo?: string;
  productoNombre: string;
  imagenUrl: string | null;
  detalleSlot: string;
  cantidad: number;
  precioTotal: number;
  estadoConfirmacion: string;
  estadoPago: string;
  fechaPago: string;
  creadoEn?: string;
};

type TarjetaJoiner = {
  tarjetaId: string;
  correo: string;
  nombreReal: string;
  telefono?: string;
  categoriaTitulo: string;
  origen: 'GO';
  items: ItemTarjeta[];
  totalTarjeta: number;
  abonadoTarjeta: number;
};

type ProductoAdmin = {
  id: number;
  nombre_producto: string;
  precio: number;
  go_id: number;
  cantidad_disponible: number;
  descripcion: string | null;
  lista_slots?: string | null;
  stock_slots?: { [key: string]: number } | null;
  claims_integrantes?: Record<string, any> | null;
  imagen_producto?: string | null;
  due_date?: string | null;
};

async function optimizarImagenParaSubida(file: File): Promise<File> {
  if (!file.type.startsWith('image/')) throw new Error('Selecciona un archivo de imagen.');
  if (file.type === 'image/gif') return file;
  let bitmap: ImageBitmap | null = null;
  try {
    if (typeof createImageBitmap !== 'function') return file;
    bitmap = await createImageBitmap(file);
    const maxDimension = 1600;
    const scale = Math.min(1, maxDimension / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    if (!context) return file;
    context.drawImage(bitmap, 0, 0, width, height);
    const convertir = (mimeType: string, quality: number) =>
      new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, mimeType, quality));
    const blobWebp = await convertir('image/webp', 0.82);
    if (blobWebp && blobWebp.type === 'image/webp') {
      const nombreBase = file.name.replace(/\.[^.]+$/, '') || 'imagen';
      return new File([blobWebp], `${nombreBase}.webp`, { type: 'image/webp', lastModified: Date.now() });
    }
    const blobJpeg = await convertir('image/jpeg', 0.86);
    if (blobJpeg && blobJpeg.type === 'image/jpeg') {
      const nombreBase = file.name.replace(/\.[^.]+$/, '') || 'imagen';
      return new File([blobJpeg], `${nombreBase}.jpg`, { type: 'image/jpeg', lastModified: Date.now() });
    }
    return file;
  } catch {
    return file;
  } finally {
    bitmap?.close();
  }
}

function detectarEraDeTitulo(titulo: string): string {
  const t = String(titulo || '').toUpperCase();
  if (t.includes('PARALLEL WORLD')) return 'THE SIN : PARALLEL WORLD';
  if (t.includes('SEASONS GREETING')) return 'SEASONS GREETINGS';
  if (t.includes('ODD & FRESH') || t.includes('ODD AND FRESH')) return 'ODD & FRESH';
  if (t.includes('GLIDDY')) return 'GLIDDY POP-UP';
  if (t.includes('FESTA')) return "D'FESTA";
  if (t.includes('KARMA')) return 'KARMA';
  if (t.includes('HOP')) return 'HOP';
  if (t.includes('ATE')) return 'ATE';
  if (t.includes('DESIRE')) return 'DESIRE : UNLEASH';
  if (t.includes('ROMANCE')) return 'ROMANCE : UNTOLD';
  return 'OTRAS ERAS / GENERAL';
}
export default function AdminGosWorkspace() {
  const [usuarioEmail, setUsuarioEmail] = useState('');
  const [loading, setLoading] = useState(true);
  const [cargandoGo, setCargandoGo] = useState(false);

  const [vistaPrincipal, setVistaPrincipal] = useState<'go' | 'crear' | 'envios'>('go');
  const [gosAdmin, setGosAdmin] = useState<Go[]>([]);
  const [perfilesJoinersAdmin, setPerfilesJoinersAdmin] = useState<any[]>([]);
  const [solicitudesEnvio, setSolicitudesEnvio] = useState<any[]>([]);
  const [enviosCargados, setEnviosCargados] = useState(false);

  const [filtroGrupo, setFiltroGrupo] = useState<string>('TODOS');
  const [filtroEra, setFiltroEra] = useState<string>('TODAS');
  const [busquedaGo, setBusquedaGo] = useState('');
  const [seccionesGOAbiertas, setSeccionesGOAbiertas] = useState<Record<string, boolean>>({ activos: true, cerrados: false, cancelados: false });
  const [goActivoId, setGoActivoId] = useState<number | null>(null);

  const [productosGoActivo, setProductosGoActivo] = useState<ProductoAdmin[]>([]);
  const [tarjetasGoActivo, setTarjetasGoActivo] = useState<TarjetaJoiner[]>([]);
  const [inputsStock, setInputsStock] = useState<Record<number, Record<string, string>>>({});

  const [editandoProdId, setEditandoProdId] = useState<number | null>(null);
  const [editProdNombre, setEditProdNombre] = useState('');
  const [editProdPrecio, setEditProdPrecio] = useState('');
  const [editProdDesc, setEditProdDesc] = useState('');
  const [editProdImagen, setEditProdImagen] = useState('');

  const [mostrarFormManual, setMostrarFormManual] = useState(false);
  const [manualProductoId, setManualProductoId] = useState('');
  const [manualEmail, setManualEmail] = useState('');
  const [manualSlot, setManualSlot] = useState('');
  const [manualCantidad, setManualCantidad] = useState('1');
  const [guardandoClaimManual, setGuardandoClaimManual] = useState(false);
  const [busquedaJoinerManual, setBusquedaJoinerManual] = useState('');
  const [nuevoNombreManual, setNuevoNombreManual] = useState('');
  const [nuevoTelefonoManual, setNuevoTelefonoManual] = useState('');

  const [newGoTitle, setNewGoTitle] = useState('');
  const [newGoGroup, setNewGoGroup] = useState('stray kids');
  const [newGoImage, setNewGoImage] = useState('');
  const [selectedGoParaNuevoProd, setSelectedGoParaNuevoProd] = useState<string>('');
  const [newProdName, setNewProdName] = useState('');
  const [newProdPrice, setNewProdPrice] = useState('');
  const [newProdQty, setNewProdQty] = useState('1');
  const [newProdSlots, setNewProdSlots] = useState('');
  const [newProdDueDate, setNewProdDueDate] = useState('');
  const [newProdDesc, setNewProdDesc] = useState('');
  const [newProdImage, setNewProdImage] = useState('');
  const [loadingForm, setLoadingForm] = useState(false);
  const [subiendoImagen, setSubiendoImagen] = useState(false);
  const [guiasTemp, setGuiasTemp] = useState<Record<number, string>>({});

  const [comprobantesAdmin, setComprobantesAdmin] = useState<any[]>([]);
  const [revisandoProofId, setRevisandoProofId] = useState<string | null>(null);
  const [perfilModalJoiner, setPerfilModalJoiner] = useState<{
    correo: string;
    nombre: string;
    telefono: string;
    instagram?: string;
    cargando: boolean;
    items: Array<{
      origen: 'GO' | 'SHOP';
      grupoTitulo: string;
      productoNombre: string;
      slot: string;
      cantidad: number;
      total: number;
      abonado: number;
      estadoPago: string;
      estadoLogistica: string;
      imagenUrl: string | null;
    }>;
  } | null>(null);

  async function cargarIndiceInicial() {
    setLoading(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (user?.email && user.email.toLowerCase() === correoAdmin.toLowerCase()) {
        setUsuarioEmail(user.email);
        const [{ data: dataGos }, { data: dataPerfiles }] = await Promise.all([
          supabase.from('gos').select('*'),
          supabase.from('perfiles_joiners').select('*'),
        ]);
        if (dataPerfiles) setPerfilesJoinersAdmin(dataPerfiles);
        if (dataGos) {
          const listaGos = dataGos.map((g: any) => ({
            id: Number(g.id),
            title: String(g.title || ''),
            group_name: String(g.group_name || 'OTROS'),
            status: g.status || 'OPEN',
            estado_logistica: g.estado_logistica || 'Esperando cierre',
            imagen_general: g.imagen_general || null,
          }));
          setGosAdmin(listaGos);
          if (listaGos.length > 0 && !selectedGoParaNuevoProd) {
            setSelectedGoParaNuevoProd(String(listaGos[0].id));
          }
        }

        try {
          await firebaseAuth.authStateReady();
          const token = await firebaseAuth.currentUser?.getIdToken();
          if (token) {
            const resProofs = await fetch('/api/admin/operations?collections=comprobantes_pago&limit=200', {
              headers: { Authorization: `Bearer ${token}` },
              cache: 'no-store',
            });
            const jsonProofs = await resProofs.json();
            if (resProofs.ok && Array.isArray(jsonProofs?.data?.comprobantes_pago)) {
              setComprobantesAdmin(jsonProofs.data.comprobantes_pago);
            }
          }
        } catch {}
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    cargarIndiceInicial();
  }, []);
  async function abrirGoEnWorkspace(goId: number) {
    setGoActivoId(goId);
    setVistaPrincipal('go');
    setEditandoProdId(null);
    setManualProductoId('');
    setManualSlot('');
    setCargandoGo(true);
    try {
      const goObj = gosAdmin.find((g) => Number(g.id) === Number(goId));
      const goTitle = goObj?.title || 'Group Order';
      const goGroupName = goObj?.group_name || 'OTROS';

      const { data: prodsData } = await supabase.from('productos').select('*').eq('go_id', goId);
      const listaProds: ProductoAdmin[] = Array.isArray(prodsData) ? prodsData : [];
      setProductosGoActivo(listaProds);

      const estructuraStock: Record<number, Record<string, string>> = {};
      const correosEnEsteGo = new Set<string>();

      listaProds.forEach((p: any) => {
        estructuraStock[p.id] = {};
        const slotsList = p.lista_slots
          ? String(p.lista_slots).split(',').map((s: string) => s.trim()).filter(Boolean)
          : Object.keys(p.stock_slots || {});
        slotsList.forEach((s: string) => {
          estructuraStock[p.id][s] = String(p.stock_slots?.[s] ?? '0');
        });

        const claims = p.claims_integrantes || {};
        Object.values(claims).forEach((dataClaim: any) => {
          if (!dataClaim) return;
          if (typeof dataClaim === 'string') {
            correosEnEsteGo.add(dataClaim.toLowerCase().trim());
          } else if (typeof dataClaim === 'object') {
            Object.entries(dataClaim).forEach(([mail, qty]) => {
              if (mail && Number(qty) > 0) correosEnEsteGo.add(mail.toLowerCase().trim());
            });
          }
        });
      });
      setInputsStock(estructuraStock);

      let dataSeg: any[] = [];
      const listaCorreos = Array.from(correosEnEsteGo);
      if (listaCorreos.length > 0) {
        const chunks: string[][] = [];
        for (let i = 0; i < listaCorreos.length; i += 25) {
          chunks.push(listaCorreos.slice(i, i + 25));
        }
        const segResponses = await Promise.all(
          chunks.map((grupoCorreos) =>
            supabase.from('seguimiento_claims').select('*').in('user_email', grupoCorreos)
          )
        );
        segResponses.forEach((r) => {
          if (Array.isArray(r.data)) dataSeg.push(...r.data);
        });
      }

      const mapaSeg: Record<string, any> = {};
      dataSeg.forEach((s: any) => {
        const correoSeg = String(s.user_email || '').toLowerCase().trim();
        mapaSeg[s.claim_key + '__' + correoSeg] = s;
        if (!mapaSeg[s.claim_key]) mapaSeg[s.claim_key] = s;
      });

      const mapaNombres: Record<string, string> = {};
      const mapaTelefonos: Record<string, string> = {};
      perfilesJoinersAdmin.forEach((pf: any) => {
        const m = String(pf.user_email || '').toLowerCase().trim();
        if (pf.nombre_completo) mapaNombres[m] = pf.nombre_completo;
        if (pf.telefono) mapaTelefonos[m] = pf.telefono;
      });

      const agrupadoPorJoiner: Record<string, TarjetaJoiner> = {};
      const agregarATarjeta = (correoRaw: string, item: ItemTarjeta, abonoItem = 0) => {
        const correo = correoRaw.toLowerCase().trim();
        const keyTarjeta = goTitle + '__' + correo;
        if (!agrupadoPorJoiner[keyTarjeta]) {
          const aliasCorreo = correo.split('@').at(0) || correo;
          agrupadoPorJoiner[keyTarjeta] = {
            tarjetaId: keyTarjeta,
            correo,
            nombreReal: mapaNombres[correo] || aliasCorreo,
            telefono: mapaTelefonos[correo] || '',
            categoriaTitulo: goTitle,
            origen: 'GO',
            items: [],
            totalTarjeta: 0,
            abonadoTarjeta: 0,
          };
        }
        agrupadoPorJoiner[keyTarjeta].items.push(item);
        agrupadoPorJoiner[keyTarjeta].totalTarjeta += item.precioTotal;
        agrupadoPorJoiner[keyTarjeta].abonadoTarjeta += Number(abonoItem || 0);
      };

      listaProds.forEach((p: any) => {
        const claims = p.claims_integrantes || {};
        Object.entries(claims).forEach(([integrante, dataClaim]: [string, any]) => {
          if (!dataClaim) return;
          const claimKey = p.id + '-' + integrante;
          const segLegacy = mapaSeg[claimKey];

          if (typeof dataClaim === 'string') {
            const correoClaim = dataClaim.toLowerCase().trim();
            const seg = mapaSeg[claimKey + '__' + correoClaim] || segLegacy;
            agregarATarjeta(
              dataClaim,
              {
                idUnico: claimKey, claimKeyBase: claimKey, origen: 'GO', goTitulo: goTitle, grupoGo: goGroupName,
                productoNombre: p.nombre_producto, imagenUrl: p.imagen_producto || p.imagen || p.foto || p.image_url || null, detalleSlot: integrante,
                cantidad: 1, precioTotal: Number(p.precio || 0),
                estadoConfirmacion: seg?.estado_confirmacion || 'Pendiente',
                estadoPago: seg?.estado_pago || 'Sin pagar', fechaPago: seg?.fecha_pago || '', creadoEn: seg?.created_at || '',
              },
              seg?.estado_pago === 'Pagado' ? Number(p.precio || 0) : Number(seg?.monto_abonado || 0)
            );
          } else if (typeof dataClaim === 'object') {
            Object.entries(dataClaim).forEach(([correoCliente, cant]: [string, any]) => {
              if (!correoCliente || !cant) return;
              const seg = mapaSeg[claimKey + '__' + correoCliente.toLowerCase().trim()];
              agregarATarjeta(
                correoCliente,
                {
                  idUnico: claimKey + '-' + correoCliente, claimKeyBase: claimKey, origen: 'GO', goTitulo: goTitle, grupoGo: goGroupName,
                  productoNombre: p.nombre_producto, imagenUrl: p.imagen_producto || p.imagen || p.foto || p.image_url || null, detalleSlot: integrante,
                  cantidad: Number(cant), precioTotal: Number(p.precio || 0) * Number(cant),
                  estadoConfirmacion: seg?.estado_confirmacion || 'Pendiente',
                  estadoPago: seg?.estado_pago || 'Sin pagar', fechaPago: seg?.fecha_pago || '', creadoEn: seg?.created_at || '',
                },
                seg?.estado_pago === 'Pagado' ? Number(p.precio || 0) * Number(cant) : Number(seg?.monto_abonado || 0)
              );
            });
          }
        });
      });

      const listaTarjetas = Object.values(agrupadoPorJoiner).sort((a, b) => {
        const fechaA = a.items.at(0)?.creadoEn || '9999-12-31';
        const fechaB = b.items.at(0)?.creadoEn || '9999-12-31';
        return fechaA.localeCompare(fechaB);
      });
      setTarjetasGoActivo(listaTarjetas);
    } catch (error) {
      console.error(error);
    } finally {
      setCargandoGo(false);
    }
  }
    const [mapaFotosEnvio, setMapaFotosEnvio] = useState<Record<string, string>>({});

  async function cargarEnviosBajoDemanda() {
    setVistaPrincipal('envios');
    if (enviosCargados) return;
    const [{ data }, { data: prodsGo }, { data: prodsShop }] = await Promise.all([
      supabase.from('solicitudes_envio').select('*').order('id', { ascending: false }),
      supabase.from('productos').select('nombre_producto, imagen_producto'),
      supabase.from('tienda_productos').select('nombre_producto, imagen_producto, variantes'),
    ]);
    const fotos: Record<string, string> = {};
    (prodsGo || []).forEach((p: any) => {
      const k = String(p.nombre_producto || '').trim().toLowerCase();
      if (k && p.imagen_producto) fotos[k] = p.imagen_producto;
    });
    (prodsShop || []).forEach((p: any) => {
      const k = String(p.nombre_producto || '').trim().toLowerCase();
      if (k && p.imagen_producto) fotos[k] = p.imagen_producto;
      const vars = Array.isArray(p.variantes) ? p.variantes : [];
      vars.forEach((v: any) => {
        if (k && v?.nombre && v?.imagen) {
          fotos[`${k}__${String(v.nombre).trim().toLowerCase()}`] = v.imagen;
        }
      });
    });
    setMapaFotosEnvio(fotos);
    if (data) setSolicitudesEnvio(data);
    setEnviosCargados(true);
  }

  async function uploadImageHandler(
    e: React.ChangeEvent<HTMLInputElement>,
    target: 'go' | 'prod' | 'edit-prod' | 'edit-go-cover'
  ) {
    const input = e.currentTarget;
    const files: File[] = Array.from(input.files || []);
    const file = files.at(0);
    if (!file) return;
    setSubiendoImagen(true);
    try {
      await firebaseAuth.authStateReady();
      const token = await firebaseAuth.currentUser?.getIdToken();
      if (!token) throw new Error('Tu sesión ha expirado. Inicia sesión nuevamente.');

      const imagenOptimizada = await optimizarImagenParaSubida(file);
      const formData = new FormData();
      formData.append('file', imagenOptimizada);
      formData.append('folder', target === 'go' || target === 'edit-go-cover' ? 'gos' : 'productos');

      const response = await fetch('/api/media/upload', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: formData,
      });
      const result = await response.json();
      if (!response.ok || !result.secure_url) {
        throw new Error(result.error || 'No se pudo subir la imagen a Cloudinary.');
      }

      const publicUrl = String(result.secure_url);

      if (target === 'go') {
        setNewGoImage(publicUrl);
        alert('✅ Imagen del GO subida.');
      } else if (target === 'prod') {
        setNewProdImage(publicUrl);
        alert('✅ Foto del artículo subida.');
      } else if (target === 'edit-prod') {
        setEditProdImagen(publicUrl);
        alert('✅ Nueva foto lista. Pulsa «Guardar foto y precio» para aplicarla.');
      } else if (target === 'edit-go-cover' && goActivoId) {
        const resPatch = await fetch('/api/data/gos', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({ filters: [['id', goActivoId]], values: { imagen_general: publicUrl } }),
        });
        if (!resPatch.ok) throw new Error('No se pudo actualizar la portada del GO.');
        setGosAdmin((prev) =>
          prev.map((g) => (Number(g.id) === Number(goActivoId) ? { ...g, imagen_general: publicUrl } : g))
        );
        alert('✅ Portada del GO actualizada.');
      }
    } catch (error: any) {
      alert('No se pudo subir la imagen: ' + (error?.message || 'Error inesperado.'));
    } finally {
      setSubiendoImagen(false);
      input.value = '';
    }
  }

  async function ejecutarGestionClaims(payload: any) {
    await firebaseAuth.authStateReady();
    const token = await firebaseAuth.currentUser?.getIdToken();
    if (!token) throw new Error('Tu sesión ha expirado. Inicia sesión nuevamente.');
    const response = await fetch('/api/admin/claims-manage', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(payload),
    });
    const result = await response.json();
    if (!response.ok) {
      if (result.error?.startsWith('STOCK_BELOW_CLAIMS:')) {
        const [, slot, reservado] = result.error.split(':');
        throw new Error(`No puedes dejar "${slot}" con menos de ${reservado} unidades reservadas.`);
      }
      throw new Error(result.error || 'No se pudo completar la operación.');
    }
    return result.data;
  }

  async function handleGuardarStockBD(prodId: number) {
    const inputsProd = inputsStock[prodId] || {};
    const jsonNuevo: { [key: string]: number } = {};
    for (const [slot, val] of Object.entries(inputsProd)) {
      const cantidad = Number(val);
      if (!String(val).trim() || !Number.isSafeInteger(cantidad) || cantidad < 0) {
        alert(`El stock de "${slot}" debe ser un número entero igual o mayor que cero.`);
        return;
      }
      jsonNuevo[slot] = cantidad;
    }
    try {
      await ejecutarGestionClaims({ action: 'update-stock', productoId: prodId, stock_slots: jsonNuevo });
      alert('✅ ¡Stock guardado!');
      if (goActivoId) await abrirGoEnWorkspace(goActivoId);
    } catch (error: any) {
      alert('No se pudo guardar el stock: ' + (error?.message || 'Error desconocido.'));
    }
  }

  async function toggleVisibilidadGO(goId: number, statusActual?: string) {
    const nuevoStatus = statusActual === 'HIDDEN' ? 'OPEN' : 'HIDDEN';
    await supabase.from('gos').update({ status: nuevoStatus }).eq('id', goId);
    setGosAdmin((prev) => prev.map((g) => (Number(g.id) === Number(goId) ? { ...g, status: nuevoStatus } : g)));
  }

  async function actualizarEstadoLogisticaGO(goId: number, nuevoEstado: string) {
    await supabase.from('gos').update({ estado_logistica: nuevoEstado }).eq('id', goId);
    setGosAdmin((prev) => prev.map((g) => (Number(g.id) === Number(goId) ? { ...g, estado_logistica: nuevoEstado } : g)));
  }

  async function handleEliminarGO(goId: number) {
    if (!confirm('⚠️ ¿Eliminar este GO completo?')) return;
    await supabase.from('productos').delete().eq('go_id', goId);
    await supabase.from('gos').delete().eq('id', goId);
    setGoActivoId(null);
    await cargarIndiceInicial();
  }

  function iniciarEdicionProductoGo(prod: ProductoAdmin) {
    setEditandoProdId(prod.id);
    setEditProdNombre(prod.nombre_producto);
    setEditProdPrecio(String(prod.precio));
    setEditProdDesc(prod.descripcion || '');
    setEditProdImagen(prod.imagen_producto || '');
  }

  async function guardarEdicionProductoGo(prodId: number) {
    const precioNum = Number(editProdPrecio);
    if (!editProdNombre.trim() || isNaN(precioNum) || precioNum < 0) {
      alert('Revisa el nombre y el precio del artículo.');
      return;
    }
    setLoadingForm(true);
    try {
      await firebaseAuth.authStateReady();
      const token = await firebaseAuth.currentUser?.getIdToken();
      if (!token) throw new Error('Tu sesión ha expirado.');

      const res = await fetch('/api/data/productos', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          filters: [['id', prodId]],
          values: {
            nombre_producto: editProdNombre.trim().toUpperCase(),
            precio: precioNum,
            descripcion: editProdDesc.trim() || null,
            imagen_producto: editProdImagen || null,
          },
        }),
      });
      if (!res.ok) throw new Error('No se pudo guardar en Firebase.');

      setEditandoProdId(null);
      alert('✅ Artículo actualizado (precio, foto y detalles).');
      if (goActivoId) await abrirGoEnWorkspace(goActivoId);
    } catch (err: any) {
      alert('No se pudo guardar: ' + (err?.message || 'Error inesperado.'));
    } finally {
      setLoadingForm(false);
    }
  }

  async function handleEliminarProductoGo(prodId: number) {
    if (!confirm('¿Eliminar este artículo del GO?')) return;
    const { error } = await supabase.from('productos').delete().eq('id', prodId);
    if (!error && goActivoId) await abrirGoEnWorkspace(goActivoId);
  }
  async function handleEliminarUnSoloItem(tarjeta: TarjetaJoiner, item: ItemTarjeta) {
    if (!confirm('¿Quitar "' + item.productoNombre + '" (' + item.detalleSlot + ') del pedido de ' + tarjeta.nombreReal + '?')) return;
    try {
      await ejecutarGestionClaims({
        action: 'delete-items',
        email: tarjeta.correo,
        items: [{ origen: 'GO', claimKeyBase: item.claimKeyBase }],
      }).catch(() => null);

      const prodId = Number(String(item.claimKeyBase || '').split('-').at(0));
      const prodObj = productosGoActivo.find((p) => Number(p.id) === prodId);
      if (prodObj && prodObj.claims_integrantes) {
        const claimsCopia: Record<string, any> = { ...prodObj.claims_integrantes };
        const slotExacto =
          Object.keys(claimsCopia).find((k) => k.trim().toLowerCase() === item.detalleSlot.trim().toLowerCase()) ||
          item.detalleSlot;

        if (claimsCopia[slotExacto] && typeof claimsCopia[slotExacto] === 'object') {
          const mailKey = Object.keys(claimsCopia[slotExacto]).find(
            (m) => m.trim().toLowerCase() === tarjeta.correo.trim().toLowerCase()
          );
          if (mailKey) {
            delete claimsCopia[slotExacto][mailKey];
            if (Object.keys(claimsCopia[slotExacto]).length === 0) delete claimsCopia[slotExacto];
            await supabase.from('productos').update({ claims_integrantes: claimsCopia }).eq('id', prodObj.id);
          }
        }
      }
      if (goActivoId) await abrirGoEnWorkspace(goActivoId);
    } catch (error: any) {
      alert('No se pudo eliminar el artículo: ' + (error?.message || 'Error desconocido.'));
    }
  }

  async function handleEliminarTarjetaPedido(tarjeta: TarjetaJoiner) {
    if (!confirm('⚠️ ¿Eliminar todo el pedido de ' + tarjeta.nombreReal + ' y liberar sus slots?')) return;
    try {
      await ejecutarGestionClaims({
        action: 'delete-items',
        email: tarjeta.correo,
        items: tarjeta.items.map((item) => ({ origen: 'GO', claimKeyBase: item.claimKeyBase })),
      }).catch(() => null);

      for (const item of tarjeta.items) {
        const prodId = Number(String(item.claimKeyBase || '').split('-').at(0));
        const prodObj = productosGoActivo.find((p) => Number(p.id) === prodId);
        if (prodObj && prodObj.claims_integrantes) {
          const claimsCopia: Record<string, any> = { ...prodObj.claims_integrantes };
          const slotExacto =
            Object.keys(claimsCopia).find((k) => k.trim().toLowerCase() === item.detalleSlot.trim().toLowerCase()) ||
            item.detalleSlot;

          if (claimsCopia[slotExacto] && typeof claimsCopia[slotExacto] === 'object') {
            const mailKey = Object.keys(claimsCopia[slotExacto]).find(
              (m) => m.trim().toLowerCase() === tarjeta.correo.trim().toLowerCase()
            );
            if (mailKey) {
              delete claimsCopia[slotExacto][mailKey];
              if (Object.keys(claimsCopia[slotExacto]).length === 0) delete claimsCopia[slotExacto];
              await supabase.from('productos').update({ claims_integrantes: claimsCopia }).eq('id', prodObj.id);
            }
          }
        }
      }
      alert('🗑️ Pedido eliminado y slots liberados ✨');
      if (goActivoId) await abrirGoEnWorkspace(goActivoId);
    } catch (error: any) {
      alert('No se pudo eliminar el pedido: ' + (error?.message || 'Error desconocido.'));
    }
  }

  async function verArchivoComprobante(proofId: string) {
    try {
      await firebaseAuth.authStateReady();
      const token = await firebaseAuth.currentUser?.getIdToken();
      if (!token) throw new Error('Inicia sesión nuevamente.');
      const res = await fetch(`/api/proofs?id=${encodeURIComponent(proofId)}`, {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      });
      const json = await res.json();
      if (!res.ok || !json?.url) throw new Error(json?.error || 'No se pudo abrir el comprobante.');
      window.open(json.url, '_blank', 'noopener,noreferrer');
    } catch (err: any) {
      alert(err?.message || 'No se pudo abrir el comprobante.');
    }
  }

  async function cambiarEstadoComprobante(proofId: string, nuevoEstado: 'Verificado' | 'Rechazado') {
    setRevisandoProofId(proofId);
    try {
      await firebaseAuth.authStateReady();
      const token = await firebaseAuth.currentUser?.getIdToken();
      if (!token) throw new Error('Inicia sesión nuevamente.');
      const res = await fetch('/api/proofs', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ id: proofId, status: nuevoEstado }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || 'No se pudo actualizar el comprobante.');

      setComprobantesAdmin((prev) =>
        prev.map((p) => (p.id === proofId ? { ...p, status: nuevoEstado } : p))
      );
      if (goActivoId) await abrirGoEnWorkspace(goActivoId);
      alert(
        nuevoEstado === 'Verificado'
          ? '✅ ¡Comprobante verificado y pago acreditado al pedido del joiner!'
          : '❌ Comprobante marcado como rechazado.'
      );
    } catch (err: any) {
      alert(err?.message || 'Error al revisar el comprobante.');
    } finally {
      setRevisandoProofId(null);
    }
  }

  async function abrirMiniPerfilJoiner(correoRaw: string, nombreFallback: string, telefonoFallback = '') {
    const correo = correoRaw.toLowerCase().trim();
    const perfil = perfilesJoinersAdmin.find(
      (pf: any) => String(pf.user_email || '').toLowerCase().trim() === correo
    );
    setPerfilModalJoiner({
      correo,
      nombre: perfil?.nombre_completo || nombreFallback,
      telefono: perfil?.telefono || telefonoFallback || '',
      instagram: perfil?.usuario_red || '',
      cargando: true,
      items: [],
    });

    try {
      const [{ data: todosProds }, { data: segsJoiner }, { data: pedsShop }] = await Promise.all([
        supabase.from('productos').select('*'),
        supabase.from('seguimiento_claims').select('*').eq('user_email', correo),
        supabase.from('pedidos').select('*').eq('user_email', correo),
      ]);

      const mapaSeg: Record<string, any> = {};
      if (Array.isArray(segsJoiner)) {
        segsJoiner.forEach((s: any) => {
          if (s?.claim_key) mapaSeg[s.claim_key] = s;
        });
      }

      const itemsCompletos: any[] = [];
      if (Array.isArray(todosProds)) {
        todosProds.forEach((p: any) => {
          const claims = p?.claims_integrantes || {};
          const goInfo = gosAdmin.find((g) => Number(g.id) === Number(p.go_id));
          const goTitulo = goInfo?.title || p?.gos?.title || 'Group Order';
          const goEstado = goInfo?.estado_logistica || p?.gos?.estado_logistica || 'Esperando cierre';

          Object.entries(claims).forEach(([slot, rawClaim]: [string, any]) => {
            if (!rawClaim) return;
            let qty = 0;
            if (typeof rawClaim === 'string' && rawClaim.toLowerCase().trim() === correo) {
              qty = 1;
            } else if (typeof rawClaim === 'object') {
              const foundKey = Object.keys(rawClaim).find((m) => m.toLowerCase().trim() === correo);
              if (foundKey) qty = Number(rawClaim[foundKey] || 0);
            }
            if (qty > 0) {
              const claimKey = `${p.id}-${slot}`;
              const seg = mapaSeg[claimKey];
              const total = Number(p.precio || 0) * qty;
              const abonado = seg?.estado_pago === 'Pagado' ? total : Number(seg?.monto_abonado || 0);
              itemsCompletos.push({
                origen: 'GO',
                grupoTitulo: goTitulo,
                productoNombre: p.nombre_producto || 'Artículo GO',
                slot,
                cantidad: qty,
                total,
                abonado,
                estadoPago: seg?.estado_pago || (abonado >= total && total > 0 ? 'Pagado' : 'Sin pagar'),
                estadoLogistica: goEstado,
                imagenUrl: p.imagen_producto || p.imagen || p.foto || p.image_url || null,
              });
            }
          });
        });
      }

      if (Array.isArray(pedsShop)) {
        pedsShop.forEach((ped: any) => {
          if (ped.estado_confirmacion === 'Cancelado') return;
          const total = Number(ped.total_pagar || 0);
          const abonado = ped.estado_pago === 'Pagado' ? total : Number(ped.monto_abonado || 0);
          itemsCompletos.push({
            origen: 'SHOP',
            grupoTitulo: 'Tienda / Shop',
            productoNombre: ped.producto_nombre || ped.detalles || 'Artículo Tienda',
            slot: ped.estado_envio || 'En bodega',
            cantidad: 1,
            total,
            abonado,
            estadoPago: ped.estado_pago || (abonado >= total && total > 0 ? 'Pagado' : 'Sin pagar'),
            estadoLogistica: ped.estado_envio || 'En bodega',
            imagenUrl: ped.imagen_producto || null,
          });
        });
      }

      setPerfilModalJoiner((prev) =>
        prev && prev.correo === correo
          ? { ...prev, cargando: false, items: itemsCompletos }
          : prev
      );
    } catch {
      setPerfilModalJoiner((prev) => (prev ? { ...prev, cargando: false } : null));
    }
  }
  async function registrarClaimManual(e: React.FormEvent) {
    e.preventDefault();
    let emailFinal = manualEmail.toLowerCase().trim();
    const cantidad = Number(manualCantidad);
    const productoId = Number(manualProductoId);

    if (!emailFinal && nuevoNombreManual.trim() && nuevoTelefonoManual.trim()) {
      const telLimpio = nuevoTelefonoManual.replace(/\D/g, '');
      if (telLimpio.length < 7) {
        alert('Escribe un número de teléfono válido (ej: 0991234567).');
        return;
      }
      const existentePorTel = perfilesJoinersAdmin.find(
        (pf: any) => String(pf.telefono || '').replace(/\D/g, '').endsWith(telLimpio.slice(-9))
      );
      if (existentePorTel?.user_email) {
        emailFinal = String(existentePorTel.user_email).toLowerCase().trim();
      } else {
        emailFinal = `wsp-${telLimpio}@hyuneatelier.local`;
        const nuevoPerfil = {
          user_email: emailFinal,
          nombre_completo: nuevoNombreManual.trim(),
          telefono: nuevoTelefonoManual.trim(),
        };
        await supabase.from('perfiles_joiners').upsert(nuevoPerfil, { onConflict: 'user_email' });
        setPerfilesJoinersAdmin((prev) => [...prev, nuevoPerfil]);
      }
    }

    if (!goActivoId || !emailFinal || !productoId || !manualSlot || !Number.isSafeInteger(cantidad) || cantidad < 1) {
      alert('Selecciona el artículo, el integrante y elige una joiner (o escribe su Nombre y Teléfono).');
      return;
    }

    setGuardandoClaimManual(true);
    try {
      await firebaseAuth.authStateReady();
      const token = await firebaseAuth.currentUser?.getIdToken();
      if (!token) throw new Error('Tu sesión ha expirado. Inicia sesión nuevamente.');
      const response = await fetch('/api/admin/claims-manual', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ productoId, goId: String(goActivoId), email: emailFinal, slot: manualSlot, cantidad }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'No se pudo registrar el claim.');
      alert('✅ Pedido de WhatsApp registrado ✨');
      setManualEmail('');
      setBusquedaJoinerManual('');
      setNuevoNombreManual('');
      setNuevoTelefonoManual('');
      setManualSlot('');
      setManualCantidad('1');
      setMostrarFormManual(false);
      await abrirGoEnWorkspace(goActivoId);
    } catch (error: any) {
      alert('No se pudo registrar el claim: ' + (error?.message || 'Error desconocido.'));
    } finally {
      setGuardandoClaimManual(false);
    }
  }

  async function handleCreateGO(e: React.FormEvent) {
    e.preventDefault();
    if (!newGoTitle.trim()) return alert('Pon el título 🎀');
    setLoadingForm(true);
    const { error } = await supabase
      .from('gos')
      .insert([{ title: newGoTitle.toUpperCase(), group_name: newGoGroup.toLowerCase(), status: 'OPEN', imagen_general: newGoImage || null }]);
    setLoadingForm(false);
    if (!error) {
      alert('¡GO creado! ✨');
      setNewGoTitle('');
      setNewGoImage('');
      await cargarIndiceInicial();
    }
  }

  async function handleCrearProducto(e: React.FormEvent) {
    e.preventDefault();
    const goTarget = Number(selectedGoParaNuevoProd);
    if (!goTarget || !newProdName.trim() || !newProdPrice || !newProdSlots.trim()) return alert('Completa todos los datos 🧸');
    setLoadingForm(true);
    const slotsArr = newProdSlots.split(',').map((s) => s.trim()).filter(Boolean);
    const jsonStockInicial: { [key: string]: number } = {};
    slotsArr.forEach((s) => { jsonStockInicial[s] = Number(newProdQty || 0); });
    const { error } = await supabase.from('productos').insert([{
      go_id: goTarget,
      nombre_producto: newProdName.toUpperCase(),
      precio: Number(newProdPrice),
      lista_slots: slotsArr.join(', '),
      imagen_producto: newProdImage || null,
      claims_integrantes: {},
      cantidad_disponible: Number(newProdQty || 0),
      stock_slots: jsonStockInicial,
      due_date: newProdDueDate || null,
      descripcion: newProdDesc || null,
    }]);
    setLoadingForm(false);
    if (!error) {
      alert('¡Artículo publicado en el GO! 📦');
      setNewProdName('');
      setNewProdPrice('');
      setNewProdSlots('');
      setNewProdImage('');
      setNewProdDesc('');
      if (goActivoId === goTarget) await abrirGoEnWorkspace(goTarget);
    }
  }

  async function handleMarcarEnviado(solId: number) {
    const guia = (guiasTemp[solId] || '').trim();
    const { error } = await supabase
      .from('solicitudes_envio')
      .update({ estado_despacho: 'Enviado', guia_rastreo: guia || null })
      .eq('id', solId);
    if (!error) {
      alert('🚚 ¡Envío marcado como DESPACHADO!');
      setEnviosCargados(false);
      await cargarEnviosBajoDemanda();
    }
  }
  const gruposDisponibles = Array.from(
    new Set(gosAdmin.map((g) => (g.group_name || 'OTROS').toUpperCase().trim()).filter(Boolean))
  );
  const gosPorGrupo = gosAdmin.filter(
    (g) => filtroGrupo === 'TODOS' || (g.group_name || 'OTROS').toUpperCase().trim() === filtroGrupo
  );
  const erasDisponibles = Array.from(new Set(gosPorGrupo.map((g) => detectarEraDeTitulo(g.title))));
  const gosFiltradosFinal = gosPorGrupo.filter((g) => {
    if (filtroEra !== 'TODAS' && detectarEraDeTitulo(g.title) !== filtroEra) return false;
    if (busquedaGo.trim() && !g.title.toLowerCase().includes(busquedaGo.toLowerCase().trim())) return false;
    return true;
  });

  const goActivoObj = gosAdmin.find((g) => Number(g.id) === Number(goActivoId)) || null;
  const prodManualObj = productosGoActivo.find((p) => String(p.id) === manualProductoId);
  const slotsManuales = (prodManualObj?.lista_slots || '').split(',').map((s) => s.trim()).filter(Boolean);
  const clasificarGO = (go: Go): 'activos' | 'cerrados' | 'cancelados' => {
    const status = String(go.status || '').toUpperCase();
    const logistics = String(go.estado_logistica || '').toLowerCase();
    if (status.includes('CANCEL') || logistics.includes('cancel')) return 'cancelados';
    if (status.includes('CLOSED') || status.includes('COMPLET') || logistics.includes('cerrad')) return 'cerrados';
    return 'activos';
  };
  const cambiarSeccionGO = (key: string) => setSeccionesGOAbiertas((prev) => ({ ...prev, [key]: !prev[key] }));

  if (loading) {
    return <div className="min-h-screen bg-[#FFF9FB] flex items-center justify-center text-sm font-bold text-pink-700">🎀 Cargando tus Group Orders...</div>;
  }

  if (usuarioEmail.toLowerCase() !== correoAdmin.toLowerCase()) {
    return (
      <div className="min-h-screen bg-[#FFF9FB] flex items-center justify-center p-6">
        <div className="w-full max-w-md rounded-3xl border border-pink-100 bg-white p-8 text-center shadow-sm">
          <div className="text-4xl mb-3">🔒</div>
          <h1 className="text-xl font-black text-zinc-900">Área privada</h1>
          <Link href="/mi-escritorio" className="inline-flex mt-5 rounded-xl bg-pink-600 px-5 py-2.5 text-xs font-bold text-white">Volver a Mi escritorio</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[linear-gradient(135deg,#fff4f8_0%,#fffaf0_42%,#f1fbf7_100%)] font-sans text-[#514653] pb-16">
      <header className="sticky top-0 z-30 border-b border-[#f4dce8] bg-white/95 backdrop-blur px-3 sm:px-6 py-2.5">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Link href="/admin" className="rounded-xl bg-pink-100 px-2.5 py-1.5 text-xs font-black text-pink-800">👑 Admin</Link>
            <span className="text-xs font-black text-zinc-800 hidden sm:inline">Gestión de GOs</span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <Link href="/gos" className="rounded-xl border border-pink-200 bg-pink-50 px-2.5 py-1.5 text-[11px] font-extrabold text-pink-700">🧸 Ir a GOs</Link>
            <Link href="/shop" className="rounded-xl border border-indigo-200 bg-indigo-50 px-2.5 py-1.5 text-[11px] font-extrabold text-indigo-700">🛍️ Ir a Tienda</Link>
            <Link href="/admin/centro" className="rounded-xl border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-[11px] font-extrabold text-emerald-700">💳 Pagos</Link>
          </div>
        </div>
        <div className="mx-auto max-w-6xl grid grid-cols-3 gap-1.5 mt-2.5">
          <button type="button" onClick={() => setVistaPrincipal('go')} className={`py-2 px-2 rounded-xl text-xs font-black transition ${vistaPrincipal === 'go' ? 'bg-[#D96B9F] text-white' : 'bg-[#fdf2f7] text-[#8e4e70]'}`}>📂 Por GO</button>
          <button type="button" onClick={() => setVistaPrincipal('crear')} className={`py-2 px-2 rounded-xl text-xs font-black transition ${vistaPrincipal === 'crear' ? 'bg-[#D96B9F] text-white' : 'bg-[#fdf2f7] text-[#8e4e70]'}`}>✨ Crear GO</button>
          <button type="button" onClick={cargarEnviosBajoDemanda} className={`py-2 px-2 rounded-xl text-xs font-black transition ${vistaPrincipal === 'envios' ? 'bg-[#D96B9F] text-white' : 'bg-[#fdf2f7] text-[#8e4e70]'}`}>📮 Envíos</button>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-3 sm:px-6 pt-4 space-y-5">
        {vistaPrincipal === 'go' && (
          <>
            {!goActivoObj ? (
              <div className="grid grid-cols-1 lg:grid-cols-[220px_minmax(0,1fr)] gap-4 lg:gap-6 items-start">
                <aside className="lg:sticky lg:top-28 rounded-2xl border border-[#eee5eb] bg-white/90 p-3 shadow-sm">
                  <p className="px-2 pt-1 text-[10px] font-black tracking-[.18em] text-[#b17a96]">HYUNEATELIER</p>
                  <h1 className="px-2 mt-1 text-base font-black text-[#403640]">Workspace</h1>
                  <nav className="mt-3 grid grid-cols-2 lg:grid-cols-1 gap-1">
                    <Link href="/admin" className="rounded-xl px-3 py-2 text-xs font-bold text-[#746674] hover:bg-[#fff3f8]">⌂ Inicio</Link>
                    <span className="rounded-xl px-3 py-2 text-xs font-black bg-[#f9e8f0] text-[#a64f7c]">▤ Group Orders</span>
                    <Link href="/admin/shop" className="rounded-xl px-3 py-2 text-xs font-bold text-[#746674] hover:bg-[#fff3f8]">▧ Shop</Link>
                    <Link href="/admin/centro" className="rounded-xl px-3 py-2 text-xs font-bold text-[#746674] hover:bg-[#fff3f8]">◷ Operaciones / pagos</Link>
                    <Link href="/admin/fotos" className="rounded-xl px-3 py-2 text-xs font-bold text-[#746674] hover:bg-[#fff3f8]">▦ Biblioteca</Link>
                    <Link href="/admin/envios" className="rounded-xl px-3 py-2 text-xs font-bold text-[#746674] hover:bg-[#fff3f8]">⇢ Envíos</Link>
                  </nav>
                  <div className="mt-4 rounded-xl bg-[#f8f5f7] p-3">
                    <p className="text-[10px] font-bold text-[#8f8290]">TOTAL DE GOs</p>
                    <p className="mt-1 text-2xl font-black text-[#514653]">{gosAdmin.length}</p>
                    <p className="text-[10px] text-[#9b8d9a]">El historial se conserva al archivar</p>
                  </div>
                </aside>

                <div className="min-w-0 space-y-4">
                  <section className="rounded-2xl border border-[#eee5eb] bg-white p-4 sm:p-5 shadow-sm space-y-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="text-[10px] font-black tracking-[.16em] text-[#bd7d9d]">ADMINISTRACIÓN · GOS</p>
                        <h2 className="mt-1 text-xl font-black text-[#403640]">Group Orders</h2>
                        <p className="mt-1 text-xs text-[#8c7e8b]">Organiza tus pedidos por estado. Abre un GO para gestionar productos, claims y joiners.</p>
                      </div>
                      <button type="button" onClick={() => setVistaPrincipal('crear')} className="rounded-xl bg-[#c66d99] px-3.5 py-2.5 text-xs font-black text-white shadow-sm hover:bg-[#b85e8b]">＋ Crear GO</button>
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      {([
                        { key: 'activos', label: 'Activos', icon: '●', color: 'text-emerald-700', bg: 'bg-emerald-50', count: gosAdmin.filter((g) => clasificarGO(g) === 'activos').length },
                        { key: 'cerrados', label: 'Cerrados', icon: '✓', color: 'text-slate-600', bg: 'bg-slate-100', count: gosAdmin.filter((g) => clasificarGO(g) === 'cerrados').length },
                        { key: 'cancelados', label: 'Cancelados', icon: '×', color: 'text-rose-700', bg: 'bg-rose-50', count: gosAdmin.filter((g) => clasificarGO(g) === 'cancelados').length },
                      ] as const).map((item) => (
                        <div key={item.key} className={`rounded-xl ${item.bg} px-3 py-2.5`}>
                          <p className={`text-[10px] font-bold ${item.color}`}>{item.icon} {item.label}</p>
                          <p className={`mt-0.5 text-xl font-black ${item.color}`}>{item.count}</p>
                        </div>
                      ))}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-[1fr_190px_190px] gap-2">
                      <input type="text" placeholder="Buscar por nombre de GO..." value={busquedaGo} onChange={(e) => setBusquedaGo(e.target.value)} className="min-w-0 rounded-xl border border-[#e9dfe6] bg-[#fffdfd] px-3.5 py-2.5 text-xs outline-none focus:border-[#cb82a5]" />
                      <select value={filtroGrupo} onChange={(e) => setFiltroGrupo(e.target.value)} className="rounded-xl border border-[#e9dfe6] bg-white px-3 py-2.5 text-xs font-bold text-[#665866]">
                        <option value="TODOS">Todos los grupos</option>
                        {gruposDisponibles.map((grp) => <option key={grp} value={grp}>{grp}</option>)}
                      </select>
                      <select value={filtroEra} onChange={(e) => setFiltroEra(e.target.value)} className="rounded-xl border border-[#e9dfe6] bg-white px-3 py-2.5 text-xs font-bold text-[#665866]">
                        <option value="TODAS">Todas las eras</option>
                        {erasDisponibles.map((era) => <option key={era} value={era}>{era}</option>)}
                      </select>
                    </div>
                  </section>

                  {([
                    { key: 'activos', title: 'Activos', description: 'GOs en preparación, abiertos o en proceso', dot: 'bg-emerald-500', empty: 'No hay Group Orders activos.' },
                    { key: 'cerrados', title: 'Cerrados', description: 'Historial de GOs completados o cerrados', dot: 'bg-slate-400', empty: 'Todavía no hay GOs cerrados.' },
                    { key: 'cancelados', title: 'Cancelados', description: 'GOs cancelados · se conserva su historial', dot: 'bg-rose-400', empty: 'No hay GOs cancelados.' },
                  ] as const).map((section) => {
                    const items = gosAdmin.filter((g) => {
                      if (clasificarGO(g) !== section.key) return false;
                      if (filtroGrupo !== 'TODOS' && (g.group_name || 'OTROS').toUpperCase().trim() !== filtroGrupo) return false;
                      if (filtroEra !== 'TODAS' && detectarEraDeTitulo(g.title) !== filtroEra) return false;
                      if (busquedaGo.trim() && !g.title.toLowerCase().includes(busquedaGo.toLowerCase().trim())) return false;
                      return true;
                    });
                    const abierto = !!seccionesGOAbiertas[section.key];
                    return (
                      <section key={section.key} className="overflow-hidden rounded-2xl border border-[#eee5eb] bg-white shadow-sm">
                        <button type="button" onClick={() => cambiarSeccionGO(section.key)} aria-expanded={abierto} className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left hover:bg-[#fffafd]">
                          <span className="flex min-w-0 items-center gap-2.5">
                            <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${section.dot}`} />
                            <span className="min-w-0"><span className="block text-sm font-black text-[#493f49]">{section.title} <span className="ml-1 text-xs font-bold text-[#a394a1]">{items.length}</span></span><span className="mt-0.5 block text-[10px] text-[#9a8d99]">{section.description}</span></span>
                          </span>
                          <span className="text-xs font-black text-[#a88b9d]">{abierto ? '−' : '+'}</span>
                        </button>
                        {abierto && <div className="border-t border-[#f1eaf0]">
                          {items.length === 0 ? <p className="px-4 py-5 text-xs text-[#a394a1]">{section.empty}</p> : items.map((g) => (
                            <button key={g.id} type="button" onClick={() => abrirGoEnWorkspace(g.id)} className="group flex w-full items-center gap-3 border-b border-[#f5eff3] px-3.5 py-3 text-left last:border-b-0 hover:bg-[#fff9fc]">
                              {g.imagen_general ? <img src={g.imagen_general} alt="" className="h-11 w-11 shrink-0 rounded-xl border border-[#eee5eb] object-cover" /> : <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#fbf0f5] text-lg">🧸</span>}
                              <span className="min-w-0 flex-1">
                                <span className="flex flex-wrap items-center gap-1.5"><span className="text-[9px] font-black uppercase tracking-wide text-[#b47796]">{g.group_name || 'OTROS'}</span>{g.status === 'HIDDEN' && <span className="rounded-full bg-amber-50 px-1.5 py-0.5 text-[9px] font-bold text-amber-700">Oculto en tienda</span>}</span>
                                <span className="mt-0.5 block truncate text-xs font-extrabold text-[#514653] group-hover:text-[#b85e8b]">{g.title}</span>
                                <span className="mt-0.5 block truncate text-[10px] text-[#a0929f]">{g.estado_logistica || 'Sin estado logístico'} · {detectarEraDeTitulo(g.title)}</span>
                              </span>
                              <span className="shrink-0 rounded-lg bg-[#f8f2f6] px-2.5 py-1.5 text-[10px] font-black text-[#9d6281]">Abrir ↗</span>
                            </button>
                          ))}
                        </div>}
                      </section>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="space-y-5">
                <button type="button" onClick={() => { setGoActivoId(null); setProductosGoActivo([]); setTarjetasGoActivo([]); }} className="rounded-xl border border-pink-200 bg-white px-4 py-2.5 text-xs font-extrabold text-pink-700">⬅️ Cambiar de GO</button>
                <section className="rounded-3xl border border-[#EEE6EB] bg-white p-4 sm:p-5 space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      {goActivoObj.imagen_general ? <img src={goActivoObj.imagen_general} alt="" className="w-16 h-16 rounded-2xl object-cover border" /> : <div className="w-16 h-16 rounded-2xl bg-pink-50 border flex items-center justify-center text-2xl">🧸</div>}
                      <div>
                        <span className="text-[10px] font-black uppercase px-2.5 py-0.5 rounded-full bg-pink-100 text-pink-700">{goActivoObj.group_name}</span>
                        <h1 className="text-base sm:text-xl font-black text-zinc-900 mt-1">{goActivoObj.title}</h1>
                        <label className="mt-1 inline-flex items-center gap-1.5 text-[11px] font-bold text-pink-700 cursor-pointer underline">
                          <span>📸 {subiendoImagen ? 'Subiendo...' : 'Cambiar portada del GO'}</span>
                          <input type="file" accept="image/*" onChange={(e) => uploadImageHandler(e, 'edit-go-cover')} className="hidden" />
                        </label>
                      </div>
                    </div>
                                   <div className="flex flex-wrap gap-2">
                 <button
                   type="button"
                   onClick={() => {
                     const urlGo = `${window.location.origin}/gos?go=${goActivoObj.id}`;
                     navigator.clipboard?.writeText(urlGo);
                     alert('🔗 ¡Link del GO copiado!\n' + urlGo);
                   }}
                   className="px-3 py-1.5 rounded-xl text-xs font-extrabold bg-pink-600 text-white"
                 >
                   🔗 Copiar link
                 </button>
                 <button type="button" onClick={() => toggleVisibilidadGO(goActivoObj.id, goActivoObj.status)} className="px-3 py-1.5 rounded-xl text-xs font-extrabold border bg-zinc-50">{goActivoObj.status === 'HIDDEN' ? '🟢 Mostrar' : '🙈 Ocultar'}</button>
                 <button type="button" onClick={() => handleEliminarGO(goActivoObj.id)} className="px-3 py-1.5 rounded-xl text-xs font-extrabold bg-rose-50 text-rose-600 border border-rose-200">🗑️ Borrar</button>
               </div>

                  </div>
                  <select value={goActivoObj.estado_logistica || 'Esperando cierre'} onChange={(e) => actualizarEstadoLogisticaGO(goActivoObj.id, e.target.value)} className="border border-pink-300 bg-white rounded-xl px-3 py-2 text-xs font-extrabold w-full">
                    <option value="Esperando cierre">⏳ Esperando cierre</option>
                    <option value="Pedido realizado">🟡 Pedido realizado</option>
                    <option value="En bodega Corea / Japón">🇰🇷 En bodega Corea / Japón</option>
                    <option value="En camino a Ecuador">✈️ En camino a Ecuador</option>
                    <option value="Llegó a hyuneatelier">📦 ¡Llegó a hyuneatelier!</option>
                    <option value="Cerrado">✓ Cerrado / archivar historial</option>
                    <option value="Cancelado">❌ Cancelado</option>
                  </select>
                </section>
                <section className="rounded-3xl border border-[#EEE6EB] bg-white p-4 sm:p-5 space-y-4">
                  <div className="flex justify-between items-center">
                    <h2 className="text-base font-black text-zinc-900">📦 Artículos del GO ({productosGoActivo.length})</h2>
                    <button type="button" onClick={() => { setSelectedGoParaNuevoProd(String(goActivoObj.id)); setVistaPrincipal('crear'); }} className="rounded-xl bg-pink-100 px-3 py-2 text-xs font-extrabold text-pink-800">+ Añadir artículo</button>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {productosGoActivo.map((prod) => (
                      <div key={prod.id} className="rounded-2xl border border-zinc-200 bg-[#FFFFFF] p-4 space-y-3">
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-center gap-3 min-w-0">
                            {prod.imagen_producto ? <img src={prod.imagen_producto} alt="" className="w-14 h-14 rounded-xl object-contain bg-white border p-1 shrink-0" /> : <div className="w-14 h-14 rounded-xl bg-pink-50 border flex items-center justify-center text-xl shrink-0">🖼️</div>}
                            <div className="min-w-0">
                              <h3 className="text-sm font-black text-zinc-900 break-words">{prod.nombre_producto}</h3>
                              <p className="text-xs font-extrabold text-pink-600">${Number(prod.precio).toFixed(2)} USD</p>
                            </div>
                          </div>
                          <div className="flex gap-1.5">
                            <button type="button" onClick={() => editandoProdId === prod.id ? setEditandoProdId(null) : iniciarEdicionProductoGo(prod)} className="rounded-xl bg-[#e5f1fb] px-2.5 py-1.5 text-[11px] font-extrabold text-[#477b9e]">
                              {editandoProdId === prod.id ? 'Cerrar' : '✏️ Precio / Foto'}
                            </button>
                            <button type="button" onClick={() => handleEliminarProductoGo(prod.id)} className="rounded-xl bg-rose-50 px-2.5 py-1.5 text-[11px] font-extrabold text-rose-600">🗑️</button>
                          </div>
                        </div>

                        {editandoProdId === prod.id && (
                          <div className="rounded-2xl border-2 border-amber-300 bg-amber-50/90 p-3 space-y-2.5">
                            <div className="flex items-center gap-3 bg-white p-2 rounded-xl border">
                              {editProdImagen ? <img src={editProdImagen} alt="" className="w-12 h-12 rounded-lg object-contain border" /> : <div className="w-12 h-12 rounded-lg border border-dashed flex items-center justify-center">📸</div>}
                              <label className="flex-1 text-[11px] font-bold text-pink-700 cursor-pointer">
                                <span>{subiendoImagen ? 'Subiendo foto...' : '📤 Subir / Resubir foto aquí'}</span>
                                <input type="file" accept="image/*" onChange={(e) => uploadImageHandler(e, 'edit-prod')} className="block w-full text-[10px] mt-1" />
                              </label>
                            </div>
                            <div className="grid grid-cols-3 gap-2">
                              <input type="text" value={editProdNombre} onChange={(e) => setEditProdNombre(e.target.value)} className="col-span-2 border rounded-xl px-2.5 py-1.5 text-xs font-bold bg-white" />
                              <input type="number" step="0.01" value={editProdPrecio} onChange={(e) => setEditProdPrecio(e.target.value)} className="border rounded-xl px-2.5 py-1.5 text-xs font-bold bg-white" />
                            </div>
                            <textarea rows={2} value={editProdDesc} onChange={(e) => setEditProdDesc(e.target.value)} className="w-full border rounded-xl px-2.5 py-1.5 text-xs bg-white" />
                            <button type="button" disabled={loadingForm || subiendoImagen} onClick={() => guardarEdicionProductoGo(prod.id)} className="w-full rounded-xl bg-emerald-600 py-2 text-xs font-extrabold text-white">💾 Guardar foto y precio</button>
                          </div>
                        )}

                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-2 border-t">
                          {Object.entries(inputsStock[prod.id] || {}).map(([slot, val]) => (
                            <div key={slot} className="flex items-center justify-between gap-1 bg-zinc-50 border rounded-xl px-2 py-1 text-xs">
                              <span className="truncate font-bold">{slot}</span>
                              <input type="number" min="0" value={val} onChange={(e) => setInputsStock((prev) => ({ ...prev, [prod.id]: { ...(prev[prod.id] || {}), [slot]: e.target.value } }))} className="w-12 border rounded px-1 py-0.5 text-center font-black bg-white" />
                            </div>
                          ))}
                        </div>
                        <button type="button" onClick={() => handleGuardarStockBD(prod.id)} className="w-full rounded-xl bg-zinc-900 text-white py-2 text-xs font-bold">💾 Guardar stock</button>
                      </div>
                    ))}
                  </div>
                </section>
                <section className="rounded-3xl border border-[#EEE6EB] bg-white p-4 sm:p-5 space-y-4">
                  <div className="flex justify-between items-center">
                    <h2 className="text-base font-black text-zinc-900">📋 Pedidos de Joiners ({tarjetasGoActivo.length})</h2>
                    <button type="button" onClick={() => setMostrarFormManual(!mostrarFormManual)} className="rounded-xl bg-emerald-600 text-white px-3 py-2 text-xs font-bold">+ Claim WhatsApp</button>
                  </div>
                  {mostrarFormManual && (
                    <form onSubmit={registrarClaimManual} className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 space-y-2.5">
                      <p className="text-xs font-black text-emerald-900">➕ Añadir pedido tomado por WhatsApp</p>
                      <select value={manualProductoId} onChange={(e) => setManualProductoId(e.target.value)} className="w-full border rounded-xl px-3 py-2 text-xs bg-white font-bold" required>
                        <option value="">1. Selecciona artículo...</option>
                        {productosGoActivo.map((p) => <option key={p.id} value={p.id}>{p.nombre_producto} (${Number(p.precio).toFixed(2)})</option>)}
                      </select>
                      <select value={manualSlot} onChange={(e) => setManualSlot(e.target.value)} className="w-full border rounded-xl px-3 py-2 text-xs bg-white font-bold" required>
                        <option value="">2. Selecciona integrante / slot...</option>
                        {slotsManuales.map((s) => <option key={s} value={s}>{s}</option>)}
                      </select>

                      <div className="rounded-xl border border-emerald-200 bg-white p-3 space-y-2">
                        <p className="text-[11px] font-extrabold text-zinc-700">3. Busca a la joiner por Nombre o Teléfono:</p>
                        <input
                          type="text"
                          placeholder="🔍 Buscar nombre o teléfono (ej: Ariana o 099...)"
                          value={busquedaJoinerManual}
                          onChange={(e) => setBusquedaJoinerManual(e.target.value)}
                          className="w-full border rounded-xl px-3 py-2 text-xs bg-[#FFFFFF]"
                        />
                        <select
                          value={manualEmail}
                          onChange={(e) => {
                            setManualEmail(e.target.value);
                            if (e.target.value) {
                              setNuevoNombreManual('');
                              setNuevoTelefonoManual('');
                            }
                          }}
                          className="w-full border rounded-xl px-3 py-2 text-xs bg-white font-bold text-zinc-900"
                        >
                          <option value="">— Elegir joiner registrada —</option>
                          {perfilesJoinersAdmin
                            .filter((pf: any) => {
                              const q = busquedaJoinerManual.toLowerCase().trim();
                              if (!q) return true;
                              return (
                                String(pf.nombre_completo || '').toLowerCase().includes(q) ||
                                String(pf.telefono || '').toLowerCase().includes(q)
                              );
                            })
                            .map((pf: any) => (
                              <option key={pf.user_email} value={pf.user_email}>
                                {pf.nombre_completo || 'Sin nombre'} {pf.telefono ? `— 📱 ${pf.telefono}` : ''}
                              </option>
                            ))}
                        </select>

                        {!manualEmail && (
                          <div className="pt-2 border-t border-dashed space-y-2">
                            <p className="text-[11px] font-bold text-emerald-800">¿Es nueva? Regístrala solo con Nombre y Teléfono:</p>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                              <input
                                type="text"
                                placeholder="Nombre y Apellido *"
                                value={nuevoNombreManual}
                                onChange={(e) => setNuevoNombreManual(e.target.value)}
                                className="border rounded-xl px-3 py-2 text-xs bg-white"
                              />
                              <input
                                type="tel"
                                placeholder="Teléfono WhatsApp (ej: 0991234567) *"
                                value={nuevoTelefonoManual}
                                onChange={(e) => setNuevoTelefonoManual(e.target.value)}
                                className="border rounded-xl px-3 py-2 text-xs bg-white"
                              />
                            </div>
                          </div>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-zinc-700">Cantidad:</span>
                        <input type="number" min="1" value={manualCantidad} onChange={(e) => setManualCantidad(e.target.value)} className="w-24 border rounded-xl px-3 py-2 text-xs bg-white font-black" required />
                      </div>
                      <button type="submit" disabled={guardandoClaimManual} className="w-full rounded-xl bg-emerald-600 text-white py-2.5 text-xs font-extrabold">
                        {guardandoClaimManual ? 'Guardando...' : '💾 Guardar pedido de WhatsApp'}
                      </button>
                    </form>
                  )}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {tarjetasGoActivo.map((tarjeta) => {
                      const soloDigitos = (tarjeta.telefono || '').replace(/\D/g, '');
                      const numeroWsp = soloDigitos.startsWith('0')
                        ? '593' + soloDigitos.slice(1)
                        : soloDigitos.startsWith('593')
                        ? soloDigitos
                        : soloDigitos
                        ? '593' + soloDigitos
                        : '';
                      const resumenItems = tarjeta.items
                        .map((it) => `${it.productoNombre} (${it.detalleSlot} x${it.cantidad})`)
                        .join(', ');
                      const textoWsp = `¡Holis, ${tarjeta.nombreReal}! 🎀 Te escribo de *hyuneatelier* sobre tu pedido en *${tarjeta.categoriaTitulo}* (${resumenItems}) ✨`;

                      const comprobantesJoiner = comprobantesAdmin.filter((c) => {
                        if (String(c.owner_email || '').toLowerCase().trim() !== tarjeta.correo) return false;
                        const scope = String(c.scope || 'GO').toUpperCase();
                        if (scope === 'SHOP') return false;
                        const proofGo = String(c.go_title || '').toLowerCase().trim();
                        return !proofGo || proofGo === String(tarjeta.categoriaTitulo || '').toLowerCase().trim();
                      });
                      const saldoRestante = Math.max(0, tarjeta.totalTarjeta - tarjeta.abonadoTarjeta);

                      return (
                        <div key={tarjeta.tarjetaId} className="rounded-2xl border p-4 space-y-2.5 bg-[#FFFFFF]">
                          <div className="flex justify-between items-start gap-2 border-b pb-2">
                            <div className="space-y-1">
                              <button
                                type="button"
                                onClick={() => abrirMiniPerfilJoiner(tarjeta.correo, tarjeta.nombreReal, tarjeta.telefono)}
                                className="text-left text-xs font-black text-zinc-900 hover:text-pink-600 underline decoration-pink-300"
                              >
                                {tarjeta.nombreReal} ↗
                              </button>
                              {tarjeta.telefono ? (
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="text-[11px] font-extrabold text-emerald-700">📱 {tarjeta.telefono}</span>
                                  {numeroWsp && (
                                                                     <a
                                   href={'https://wa.me/' + numeroWsp + '?text=' + encodeURIComponent(textoWsp)}
                                   target="_blank"
                                   rel="noopener noreferrer"
                                   className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 px-2 py-0.5 text-[10px] font-extrabold text-white"
                                 >
                                   💬 WhatsApp
                                 </a>

                                  )}
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={async () => {
                                    const telNuevo = prompt('Escribe el WhatsApp de ' + tarjeta.nombreReal + ' (ej: 0991234567):');
                                    if (!telNuevo || !telNuevo.trim()) return;
                                    await supabase.from('perfiles_joiners').upsert(
                                      { user_email: tarjeta.correo, nombre_completo: tarjeta.nombreReal, telefono: telNuevo.trim() },
                                      { onConflict: 'user_email' }
                                    );
                                    setTarjetasGoActivo((prev) =>
                                      prev.map((t) => (t.correo === tarjeta.correo ? { ...t, telefono: telNuevo.trim() } : t))
                                    );
                                  }}
                                  className="inline-flex items-center gap-1 rounded-lg bg-amber-100 hover:bg-amber-200 px-2 py-0.5 text-[10px] font-extrabold text-amber-900"
                                >
                                  📱 + Agregar WhatsApp
                                </button>
                              )}
                            </div>
                            <div className="text-right">
                              <span className="text-xs font-black text-pink-600 block">${tarjeta.totalTarjeta.toFixed(2)}</span>
                              <span className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full ${saldoRestante <= 0.01 ? 'bg-emerald-100 text-emerald-700' : tarjeta.abonadoTarjeta > 0 ? 'bg-amber-100 text-amber-800' : 'bg-rose-100 text-rose-700'}`}>
                                {saldoRestante <= 0.01 ? 'PAGADO' : tarjeta.abonadoTarjeta > 0 ? `Abonó $${tarjeta.abonadoTarjeta.toFixed(2)}` : 'Sin pagar'}
                              </span>
                            </div>
                          </div>

                          <div className="space-y-1.5">
                            {tarjeta.items.map((item) => (
                              <div key={item.idUnico} className="flex items-center justify-between gap-2 text-xs bg-white border rounded-xl p-1.5">
                                <div className="flex items-center gap-2 min-w-0">
                                  {item.imagenUrl ? (
                                    <img src={item.imagenUrl} alt="" className="w-8 h-8 rounded-lg object-contain border shrink-0 bg-[#FFFFFF]" />
                                  ) : (
                                    <span className="w-8 h-8 rounded-lg bg-pink-50 flex items-center justify-center text-xs shrink-0">🧸</span>
                                  )}
                                  <span className="truncate font-semibold">{item.productoNombre} ({item.detalleSlot} x{item.cantidad})</span>
                                </div>
                                <button type="button" onClick={() => handleEliminarUnSoloItem(tarjeta, item)} className="text-rose-500 font-bold px-1.5">✕</button>
                              </div>
                            ))}
                          </div>

                          {comprobantesJoiner.length > 0 && (
                            <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-2.5 space-y-2">
                              <p className="text-[10px] font-black uppercase text-amber-900">💳 Comprobantes subidos ({comprobantesJoiner.length})</p>
                              {comprobantesJoiner.map((proof) => (
                                <div key={proof.id} className="rounded-lg bg-white border p-2 space-y-1.5 text-[11px]">
                                  <div className="flex justify-between items-center gap-1">
                                    <span className="font-black text-zinc-900">${Number(proof.amount || 0).toFixed(2)} USD · {proof.scope}</span>
                                    <span className={`px-2 py-0.5 rounded-full text-[9px] font-extrabold ${proof.status === 'Verificado' ? 'bg-emerald-100 text-emerald-700' : proof.status === 'Rechazado' ? 'bg-rose-100 text-rose-700' : 'bg-amber-100 text-amber-800'}`}>
                                      {proof.status}
                                    </span>
                                  </div>
                                  {proof.go_title && <p className="text-[10px] text-zinc-600 font-bold">📦 {proof.go_title}</p>}
                                  <div className="flex flex-wrap gap-1.5 pt-1">
                                    <button type="button" onClick={() => verArchivoComprobante(proof.id)} className="rounded-lg bg-zinc-100 hover:bg-zinc-200 px-2.5 py-1 text-[10px] font-extrabold text-zinc-800">👁️ Ver foto</button>
                                    {proof.status !== 'Verificado' && (
                                      <button type="button" disabled={revisandoProofId === proof.id} onClick={() => cambiarEstadoComprobante(proof.id, 'Verificado')} className="rounded-lg bg-emerald-600 hover:bg-emerald-700 px-2.5 py-1 text-[10px] font-extrabold text-white disabled:opacity-50">✅ Verificado</button>
                                    )}
                                    {proof.status !== 'Rechazado' && (
                                      <button type="button" disabled={revisandoProofId === proof.id} onClick={() => cambiarEstadoComprobante(proof.id, 'Rechazado')} className="rounded-lg bg-rose-100 hover:bg-rose-200 px-2.5 py-1 text-[10px] font-extrabold text-rose-700 disabled:opacity-50">❌ Rechazar</button>
                                    )}
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}

                          <button type="button" onClick={() => handleEliminarTarjetaPedido(tarjeta)} className="w-full py-1.5 rounded-xl bg-zinc-100 hover:bg-rose-600 hover:text-white text-zinc-500 text-[11px] font-bold">🗑️ Eliminar pedido / Liberar slots</button>
                        </div>
                      );
                    })}
                  </div>
                </section>
              </div>
            )}
          </>
        )}
        {vistaPrincipal === 'crear' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <form onSubmit={handleCreateGO} className="rounded-3xl border border-[#EEE6EB] bg-white p-5 space-y-3">
              <h2 className="text-base font-black text-zinc-900">1. Crear nuevo Group Order</h2>
              <input type="text" placeholder="Título del GO *" value={newGoTitle} onChange={(e) => setNewGoTitle(e.target.value)} className="border rounded-xl px-3.5 py-2.5 text-xs w-full font-bold" required />
              <select value={newGoGroup} onChange={(e) => setNewGoGroup(e.target.value)} className="border rounded-xl px-3.5 py-2.5 text-xs w-full font-bold">
                <option value="stray kids">🎤 Stray Kids</option>
                <option value="enhypen">🎤 Enhypen</option>
                <option value="evan">🎤 Evan</option>
                <option value="otros">✨ Otros grupos</option>
              </select>
              <input type="file" accept="image/*" onChange={(e) => uploadImageHandler(e, 'go')} className="text-xs w-full" />
              {newGoImage && <img src={newGoImage} alt="" className="h-24 rounded-xl border object-contain" />}
              <button type="submit" disabled={loadingForm || subiendoImagen} className="w-full rounded-xl bg-zinc-900 text-white text-xs font-extrabold py-3">{subiendoImagen ? 'Subiendo foto...' : '✨ Crear Group Order'}</button>
            </form>

            <form onSubmit={handleCrearProducto} className="rounded-3xl border border-[#EEE6EB] bg-white p-5 space-y-3">
              <h2 className="text-base font-black text-pink-600">2. Añadir artículo a un GO</h2>
              <select value={selectedGoParaNuevoProd} onChange={(e) => setSelectedGoParaNuevoProd(e.target.value)} className="border rounded-xl px-3.5 py-2.5 text-xs w-full font-bold" required>
                <option value="">Seleccionar GO...</option>
                {gosAdmin.map((g) => <option key={g.id} value={g.id}>{g.title}</option>)}
              </select>
              <input type="text" placeholder="Nombre del artículo *" value={newProdName} onChange={(e) => setNewProdName(e.target.value)} className="border rounded-xl px-3.5 py-2.5 text-xs w-full font-bold" required />
              <div className="grid grid-cols-2 gap-2">
                <input type="number" step="0.01" placeholder="Precio USD *" value={newProdPrice} onChange={(e) => setNewProdPrice(e.target.value)} className="border rounded-xl px-3.5 py-2.5 text-xs font-bold" required />
                <input type="number" min="0" placeholder="Stock por slot *" value={newProdQty} onChange={(e) => setNewProdQty(e.target.value)} className="border rounded-xl px-3.5 py-2.5 text-xs font-bold" required />
              </div>
              <input type="text" placeholder="Integrantes separados por coma *" value={newProdSlots} onChange={(e) => setNewProdSlots(e.target.value)} className="border rounded-xl px-3.5 py-2.5 text-xs w-full" required />
              <input type="date" value={newProdDueDate} onChange={(e) => setNewProdDueDate(e.target.value)} className="border rounded-xl px-3.5 py-2 text-xs w-full" />
              <textarea rows={2} placeholder="Descripción" value={newProdDesc} onChange={(e) => setNewProdDesc(e.target.value)} className="border rounded-xl px-3.5 py-2 text-xs w-full" />
              <input type="file" accept="image/*" onChange={(e) => uploadImageHandler(e, 'prod')} className="text-xs w-full" />
              {newProdImage && <img src={newProdImage} alt="" className="h-24 rounded-xl border object-contain" />}
              <button type="submit" disabled={loadingForm || subiendoImagen} className="w-full rounded-xl bg-[#D96B9F] text-white text-xs font-extrabold py-3">{subiendoImagen ? 'Subiendo foto...' : '📦 Publicar artículo en GO'}</button>
            </form>
          </div>
        )}

                {vistaPrincipal === 'envios' && (
          <div className="space-y-4">
            <h2 className="text-base font-black text-zinc-900">📮 Solicitudes de envío ({solicitudesEnvio.length})</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {solicitudesEnvio.map((sol) => {
                const rawTexto = String(sol.articulos_incluidos || '');
                const piezas = rawTexto
                  .split(/\n|•|\s+\+\s+(?=\d+x\s)/)
                  .map((s) => s.replace(/^•\s*/, '').trim())
                  .filter(Boolean);

                const soloDigitos = String(sol.telefono || '').replace(/\D/g, '');
                const numWsp = soloDigitos.startsWith('0')
                  ? '593' + soloDigitos.slice(1)
                  : soloDigitos.startsWith('593')
                  ? soloDigitos
                  : soloDigitos
                  ? '593' + soloDigitos
                  : '';

                return (
                  <div key={sol.id} className="bg-white border border-[#EEE6EB] rounded-3xl p-5 space-y-3 shadow-xs">
                    <div className="flex justify-between items-start gap-2 border-b pb-2.5">
                      <div className="space-y-1">
                        <h3 className="text-sm font-black text-zinc-900">
                          {sol.nombre_completo} {sol.instagram ? `(@${sol.instagram})` : ''}
                        </h3>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-xs font-extrabold text-emerald-700">📱 {sol.telefono}</span>
                          {numWsp && (
                            <a
                              href={`https://wa.me/${numWsp}?text=${encodeURIComponent(`¡Holis, ${sol.nombre_completo}! 🎀 Te escribo de *hyuneatelier* sobre tu envío a *${sol.ciudad}* ✨`)}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2 py-0.5 text-[10px] font-extrabold text-white"
                            >
                              💬 WhatsApp
                            </a>
                          )}
                        </div>
                      </div>
                      <span className={`text-[10px] font-extrabold px-2.5 py-1 rounded-full ${sol.estado_despacho === 'Enviado' ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-800'}`}>
                        {sol.estado_despacho}
                      </span>
                    </div>

                    <p className="text-xs bg-[#FFFFFF] border border-pink-100 rounded-xl p-2.5">
                      <strong>📍 Destino:</strong> {sol.ciudad} — {sol.direccion} <span className="text-pink-700 font-bold">({sol.metodo_envio})</span>
                    </p>

                    <div className="space-y-1.5">
                      <p className="text-[10px] font-black uppercase text-zinc-400">📦 Artículos a empacar ({piezas.length})</p>
                      {piezas.map((linea, i) => {
                        const esShop = linea.toLowerCase().includes('[tienda') || linea.toLowerCase().includes('shop]');
                        const limpio = linea.replace(/^\[[^\]]+\]\s*/, '').replace(/^\d+x\s*/i, '');
                        const baseNombre = limpio.split('[')[0].split('(')[0].trim().toLowerCase();
                        const matchVar = limpio.match(/\[([^\]]+)\]/);
                        const varKey = matchVar ? `${baseNombre}__${matchVar[1].trim().toLowerCase()}` : '';
                        const esFotoWsp = linea.startsWith('[Foto compra previa WhatsApp]');
                    const urlFotoWsp = esFotoWsp ? linea.replace('[Foto compra previa WhatsApp]', '').trim() : '';
                    const foto = urlFotoWsp || (varKey && mapaFotosEnvio[varKey]) || mapaFotosEnvio[baseNombre] || null;

                        return (
                          <div key={i} className="flex items-center gap-2.5 rounded-xl border border-zinc-100 bg-[#FFFFFF] p-2 text-xs">
                            {foto ? (
                              <img src={foto} alt="" className="w-10 h-10 rounded-lg object-contain border bg-white shrink-0" />
                            ) : (
                              <div className="w-10 h-10 rounded-lg bg-pink-50 border flex items-center justify-center text-sm shrink-0">
                                {esShop ? '🛍️' : '🧸'}
                              </div>
                            )}
                            <div className="min-w-0 flex-1">
                              <span className={`text-[9px] font-black uppercase px-1.5 py-0.5 rounded ${esShop ? 'bg-purple-100 text-purple-700' : 'bg-pink-100 text-pink-700'}`}>
                                {esShop ? 'Shop' : 'GO'}
                              </span>
                              <p className="font-bold text-zinc-800 leading-snug mt-0.5">{linea.replace(/^\[[^\]]+\]\s*/, '')}</p>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    <div className="flex gap-2 pt-1">
                      <input type="text" placeholder={sol.guia_rastreo || 'Guía Servientrega...'} value={guiasTemp[sol.id] ?? (sol.guia_rastreo || '')} onChange={(e) => setGuiasTemp((prev) => ({ ...prev, [sol.id]: e.target.value }))} className="border rounded-xl px-3 py-2 text-xs flex-1 bg-zinc-50" />
                      <button type="button" onClick={() => handleMarcarEnviado(sol.id)} className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold">🚚 Enviado</button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {perfilModalJoiner && (
          <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-white border border-pink-100 rounded-3xl max-w-2xl w-full max-h-[88vh] overflow-y-auto p-5 sm:p-6 space-y-4 shadow-2xl">
              <div className="flex justify-between items-start gap-3 border-b pb-3">
                <div>
                  <p className="text-[10px] font-black uppercase tracking-widest text-pink-500">Perfil del Joiner</p>
                  <h3 className="text-lg font-black text-zinc-900">{perfilModalJoiner.nombre}</h3>
                  <div className="flex flex-wrap items-center gap-2 mt-1">
                    {perfilModalJoiner.telefono && <span className="text-xs font-extrabold text-emerald-700">📱 {perfilModalJoiner.telefono}</span>}
                    {perfilModalJoiner.instagram && <span className="text-xs font-bold text-pink-600">{perfilModalJoiner.instagram}</span>}
                  </div>
                </div>
                <button type="button" onClick={() => setPerfilModalJoiner(null)} className="rounded-full bg-zinc-100 px-3 py-1.5 text-xs font-black text-zinc-600">✕ Cerrar</button>
              </div>

              {perfilModalJoiner.cargando ? (
                <p className="text-xs text-center text-zinc-400 py-8">Cargando historial de GOs, Shop y comprobantes...</p>
              ) : (
                (() => {
                  const totalGlobal = perfilModalJoiner.items.reduce((s, it) => s + it.total, 0);
                  const abonadoGlobal = perfilModalJoiner.items.reduce((s, it) => s + it.abonado, 0);
                  const pendienteGlobal = Math.max(0, totalGlobal - abonadoGlobal);
                  const proofsJoiner = comprobantesAdmin.filter(
                    (c) => String(c.owner_email || '').toLowerCase().trim() === perfilModalJoiner.correo
                  );
                  return (
                    <div className="space-y-4">
                      <div className="grid grid-cols-3 gap-2">
                        <div className="rounded-2xl bg-[#FFF9FB] border border-pink-100 p-3 text-center">
                          <p className="text-base font-black text-zinc-900">${totalGlobal.toFixed(2)}</p>
                          <p className="text-[10px] font-bold uppercase text-zinc-400">Total pedidos</p>
                        </div>
                        <div className="rounded-2xl bg-emerald-50 border border-emerald-100 p-3 text-center">
                          <p className="text-base font-black text-emerald-700">${abonadoGlobal.toFixed(2)}</p>
                          <p className="text-[10px] font-bold uppercase text-emerald-700">Pagado / Abonado</p>
                        </div>
                        <div className="rounded-2xl bg-amber-50 border border-amber-100 p-3 text-center">
                          <p className="text-base font-black text-amber-800">${pendienteGlobal.toFixed(2)}</p>
                          <p className="text-[10px] font-bold uppercase text-amber-800">Pendiente</p>
                        </div>
                      </div>

                      {proofsJoiner.length > 0 && (
                        <div className="rounded-2xl border border-amber-200 bg-amber-50/60 p-3.5 space-y-2">
                          <p className="text-xs font-black text-amber-900">💳 Comprobantes de pago ({proofsJoiner.length})</p>
                          {proofsJoiner.map((pr) => (
                            <div key={pr.id} className="rounded-xl bg-white border p-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                              <div>
                                <p className="font-black text-zinc-900">${Number(pr.amount || 0).toFixed(2)} USD · {pr.scope} {pr.go_title ? `(${pr.go_title})` : ''}</p>
                                <p className="text-[10px] text-zinc-500">Estado: <strong>{pr.status}</strong></p>
                              </div>
                              <div className="flex gap-1.5">
                                <button type="button" onClick={() => verArchivoComprobante(pr.id)} className="rounded-lg bg-zinc-100 px-2.5 py-1 text-[11px] font-bold">👁️ Ver</button>
                                {pr.status !== 'Verificado' && (
                                  <button type="button" onClick={() => cambiarEstadoComprobante(pr.id, 'Verificado')} className="rounded-lg bg-emerald-600 text-white px-2.5 py-1 text-[11px] font-bold">✅ Verificado</button>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}

                      <div className="space-y-2">
                        <p className="text-xs font-black text-zinc-800">📦 Todos sus GOs y compras en Shop ({perfilModalJoiner.items.length})</p>
                        {perfilModalJoiner.items.map((it, idx) => (
                          <div key={idx} className="rounded-2xl border p-3 flex items-center justify-between gap-3 bg-[#FFFFFF]">
                            <div className="flex items-center gap-3 min-w-0">
                              {it.imagenUrl ? (
                                <img src={it.imagenUrl} alt="" className="w-12 h-12 rounded-xl object-contain border bg-white shrink-0" />
                              ) : (
                                <div className="w-12 h-12 rounded-xl bg-pink-50 border flex items-center justify-center shrink-0">🧸</div>
                              )}
                              <div className="min-w-0">
                                <span className={`text-[9px] font-black uppercase px-2 py-0.5 rounded-full ${it.origen === 'SHOP' ? 'bg-purple-100 text-purple-700' : 'bg-pink-100 text-pink-700'}`}>
                                  {it.grupoTitulo}
                                </span>
                                <p className="text-xs font-black text-zinc-900 truncate mt-0.5">{it.productoNombre}</p>
                                <p className="text-[11px] text-zinc-500">{it.slot} · x{it.cantidad} · {it.estadoLogistica}</p>
                              </div>
                            </div>
                            <div className="text-right shrink-0">
                              <p className="text-xs font-black text-zinc-900">${it.total.toFixed(2)}</p>
                              <span className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full ${it.estadoPago === 'Pagado' ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-800'}`}>
                                {it.estadoPago}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })()
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
