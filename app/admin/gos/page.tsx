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
  const [goActivoId, setGoActivoId] = useState<number | null>(null);

  const [productosGoActivo, setProductosGoActivo] = useState<ProductoAdmin[]>([]);
  const [tarjetasGoActivo, setTarjetasGoActivo] = useState<TarjetaJoiner[]>([]);
  const [inputsStock, setInputsStock] = useState<Record<number, Record<string, string>>>({});
  const [fotosRotas, setFotosRotas] = useState<Record<string, boolean>>({});

  const marcarFotoRota = (key: string) => {
    setFotosRotas((prev) => (prev[key] ? prev : { ...prev, [key]: true }));
  };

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
      const portadaGo = goObj?.imagen_general || null;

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
