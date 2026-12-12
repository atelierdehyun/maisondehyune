'use client';
import ShopCompradoresModal from '@/components/ShopCompradoresModal';
import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { firebaseAuth } from '@/lib/firebaseClient';

type ShopVariant = {
  nombre: string;
  integrante?: string | null;
  precio: number;
  stock: number;
  stock_feria?: number;
  codigo_feria?: string | null;
  imagen?: string | null;
};

type ShopProduct = {
  id: number | string;
  nombre_producto?: string;
  precio?: number;
  descripcion?: string | null;
  grupo?: string | null;
  integrante?: string | null;
  categoria?: string | null;
  era?: string | null;
  tipo_pc?: string | null;
  destacado?: boolean;
  badge_especial?: string | null;
  imagen_producto?: string | null;
  fotos_extra?: string[] | null;
  cantidad_disponible?: number;
  stock_feria?: number;
  codigo_feria?: string | null;
  variantes?: ShopVariant[] | null;
  due_date?: string;
};

type EditableVariant = {
  nombre: string;
  integrante: string;
  precio: string;
  stock: string;
  stock_feria: string;
  codigo_feria: string;
  imagen: string;
};

type ProductForm = {
  nombre_producto: string;
  grupo: string;
  integrante: string;
  precio: string;
  cantidad_disponible: string;
  stock_feria: string;
  codigo_feria: string;
  categoria: string;
  era: string;
  tipo_pc: string;
  descripcion: string;
  imagen_producto: string;
  fotos_extra: string[];
  destacado: boolean;
  es_set: boolean;
};

const emptyForm: ProductForm = {
  nombre_producto: '',
  grupo: '',
  integrante: '',
  precio: '0',
  cantidad_disponible: '0',
  stock_feria: '0',
  codigo_feria: '',
  categoria: '',
  era: '',
  tipo_pc: '',
  descripcion: '',
  imagen_producto: '',
  fotos_extra: [],
  destacado: false,
  es_set: true,
};

function normalizarTexto(raw?: string | null): string {
  return String(raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\bsunghoo\b/g, 'sunghoon')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizarGrupoTexto(raw?: string | null): string {
  const limpio = String(raw || '').trim();
  if (!limpio) return '';
  return limpio.toUpperCase();
}

function inferirGrupoDesdeTexto(texto: string): string {
  const upper = String(texto || '').toUpperCase();
  const gruposConocidos = [
    'STRAY KIDS',
    'ENHYPEN',
    'EVAN',
    'BOYNEXTDOOR',
    'TXT',
    'ATEEZ',
    'SEVENTEEN',
    'RIIZE',
    'ZEROBASEONE',
    'NCT',
    'AESPA',
    'NEWJEANS',
    'LESSERAFIM',
    'IVE',
    'TWICE',
    'BTS',
  ];
  const encontrado = gruposConocidos.find((grp) => upper.includes(grp));
  return encontrado || 'SIN GRUPO';
}

function separarIdols(raw?: string | null): string[] {
  return String(raw || '')
    .split(/[,+/&]+/)
    .map((x) => x.trim())
    .filter(Boolean);
}

function extraerOpcionYCantidad(ped: any): { opcion: string; cantidad: number } {
  const textoProd = String(ped?.producto_nombre || ped?.opcion || ped?.variante || '').trim();
  const matchCant = textoProd.match(/^(\d+)x\s*/i);
  const cantidad = Math.max(
    1,
    Number(ped?.cantidad || (matchCant ? matchCant[1] : 1) || 1)
  );
  const sinCant = textoProd.replace(/^\d+x\s*/i, '');
  const matchCorchete = sinCant.match(/\[([^\]]+)\]/);
  const matchParentesis = sinCant.match(/\(([^)]+)\)(?!.*\()/);

  const candidatoDirecto = String(
    ped?.opcion || ped?.variante || ped?.opcion_seleccionada || ped?.claim_opcion || ''
  ).trim();

  const detallesRaw = String(ped?.detalles || '').trim();
  const esDatosCliente =
    /nombre:|ig:|@|en bodega|quito|provincia|selva|tel:|wa\.me/i.test(detallesRaw);

  const opcion =
    candidatoDirecto ||
    (matchCorchete ? String(matchCorchete[1]).trim() : '') ||
    (!esDatosCliente && detallesRaw ? detallesRaw : '') ||
    (matchParentesis ? String(matchParentesis[1]).trim() : '') ||
    sinCant ||
    'Opción estándar';

  return { opcion, cantidad };
}

function pedidoCoincideConProducto(ped: any, item: ShopProduct): boolean {
  const itemId = String(item.id ?? '').trim();
  const pedItemId = String(ped?.itemId ?? ped?.productId ?? ped?.producto_id ?? '').trim();
  if (itemId && pedItemId && itemId === pedItemId) return true;

  const prodNorm = normalizarTexto(item.nombre_producto);
  if (!prodNorm) return false;

  const rawProd = String(ped?.producto_nombre || '').replace(/^\d+x\s*/i, '');
  const baseSinCorchetes = rawProd.split('[')[0]?.trim() || rawProd;
  const baseNorm = normalizarTexto(baseSinCorchetes);
  const fullNorm = normalizarTexto(rawProd);

  const { opcion } = extraerOpcionYCantidad(ped);
  const opNorm = normalizarTexto(opcion);

  if (
    (baseNorm && baseNorm === prodNorm) ||
    (fullNorm && fullNorm === prodNorm) ||
    (opNorm && opNorm === prodNorm)
  ) {
    return true;
  }

  if (
    prodNorm.length >= 6 &&
    ((baseNorm && baseNorm.includes(prodNorm)) || (fullNorm && fullNorm.includes(prodNorm)))
  ) {
    return true;
  }

  // Caso específico del set de Sunghoon ("Sunghoon season set" vs "Sunghoon set", incluyendo typo "sunghoo")
  const tokensProd = prodNorm.split(' ').filter(Boolean);
  const esSetSunghoonProducto =
    tokensProd.includes('sunghoon') && tokensProd.includes('set');

  if (esSetSunghoonProducto) {
    const combinadoPedido = `${baseNorm} ${fullNorm} ${opNorm}`.trim();
    const tokensPedido = combinadoPedido.split(' ').filter(Boolean);
    const palabrasExcluidas = [
      'polaroid',
      'weverse',
      'vanish',
      'bliss',
      'collection',
      'event',
      'gguggu',
      'jake',
      'jay',
      'heeseung',
      'sunoo',
      'niki',
      'jungwon',
    ];
    const tieneExcluida = palabrasExcluidas.some((p) => tokensPedido.includes(p));
    const tieneCodigoAlbum = /\b(d|u|id)\b/.test(combinadoPedido) || combinadoPedido.includes('d u');

    if (
      !tieneExcluida &&
      !tieneCodigoAlbum &&
      tokensPedido.includes('sunghoon') &&
      tokensPedido.includes('set')
    ) {
      return true;
    }
  }

  return false;
}

export default function ShopAdmin() {
  const [productoCompradores, setProductoCompradores] = useState<any | null>(null);
  const [vistaShop, setVistaShop] = useState<'catalogo' | 'pedidos'>('catalogo');
  const [agrupacionPedidos, setAgrupacionPedidos] = useState<'cliente' | 'set'>('cliente');
  const [pedidoGroupFilter, setPedidoGroupFilter] = useState<string>('TODOS');
  const [items, setItems] = useState<ShopProduct[]>([]);
  const [pedidosShop, setPedidosShop] = useState<any[]>([]);
  const [perfilesJoiners, setPerfilesJoiners] = useState<any[]>([]);
  const [comprobantesShop, setComprobantesShop] = useState<any[]>([]);
  const [revisandoProofId, setRevisandoProofId] = useState<string | null>(null);
  const [perfilModalShop, setPerfilModalShop] = useState<{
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

  const [busy, setBusy] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [search, setSearch] = useState('');
  const [groupFilter, setGroupFilter] = useState('TODOS');
  const [stockFilter, setStockFilter] = useState('TODOS');
  const [showForm, setShowForm] = useState(false);
  const [modalTab, setModalTab] = useState<'general' | 'variantes' | 'inventario' | 'pedidos'>('general');
  const [modalOrderSearch, setModalOrderSearch] = useState('');
  const [modalOrderEstadoFilter, setModalOrderEstadoFilter] = useState<'TODOS' | 'PAGADO' | 'PENDIENTE'>('TODOS');
  const [mostrarFiltroPedidosModal, setMostrarFiltroPedidosModal] = useState(false);
  const [mostrarHistorialModal, setMostrarHistorialModal] = useState(false);
  const [selectedOrderIds, setSelectedOrderIds] = useState<string[]>([]);
  const [ajusteStockManual, setAjusteStockManual] = useState('1');
  const [nuevoIdolInput, setNuevoIdolInput] = useState<Record<number, string>>({});
  const [mostrarInputUrlGeneral, setMostrarInputUrlGeneral] = useState(false);
  const [urlGeneralTemporal, setUrlGeneralTemporal] = useState('');
  const [editing, setEditing] = useState<ShopProduct | null>(null);
  const [form, setForm] = useState<ProductForm>(emptyForm);
  const [variants, setVariants] = useState<EditableVariant[]>([]);
  const [fotosRotas, setFotosRotas] = useState<Record<string, boolean>>({});

  const marcarFotoRota = (key: string) => {
    setFotosRotas((prev) => (prev[key] ? prev : { ...prev, [key]: true }));
  };

  const getToken = useCallback(async () => {
    await firebaseAuth.authStateReady();
    const token = await firebaseAuth.currentUser?.getIdToken();
    if (!token) throw new Error('Inicia sesión con tu cuenta administradora.');
    return token;
  }, []);

  const load = useCallback(async () => {
    setBusy(true);
    setError('');
    try {
      const token = await getToken();
      const [resProds, resPeds, resPerfiles, resOps] = await Promise.all([
        fetch('/api/data/tienda_productos?order=%5B%22id%22%2Cfalse%5D', {
          headers: { Authorization: `Bearer ${token}` },
          cache: 'no-store',
        }),
        fetch('/api/data/pedidos?order=%5B%22id%22%2Cfalse%5D', {
          headers: { Authorization: `Bearer ${token}` },
          cache: 'no-store',
        }),
        fetch('/api/data/perfiles_joiners', {
          headers: { Authorization: `Bearer ${token}` },
          cache: 'no-store',
        }),
        fetch('/api/admin/operations?collections=comprobantes_pago&limit=200', {
          headers: { Authorization: `Bearer ${token}` },
          cache: 'no-store',
        }),
      ]);

      const jProds = await resProds.json();
      if (!resProds.ok) throw new Error(jProds.error || 'No se pudo cargar el catálogo.');
      setItems(Array.isArray(jProds.data) ? jProds.data : []);

      const jPeds = await resPeds.json().catch(() => ({}));
      const listaPeds = Array.isArray(jPeds.data) ? jPeds.data : [];
      setPedidosShop(
        listaPeds.filter((p: any) => {
          const tipo = String(p?.tipo_servicio || '').toUpperCase().trim();
          if (tipo === 'SHOP') return true;
          if (tipo === 'GO' || p?.go_id) return false;
          return Boolean(p?.producto_nombre || p?.itemId || p?.productId || p?.opcion || p?.variante);
        })
      );

      const jPerfiles = await resPerfiles.json().catch(() => ({}));
      setPerfilesJoiners(Array.isArray(jPerfiles.data) ? jPerfiles.data : []);

      const jOps = await resOps.json().catch(() => ({}));
      const listaProofs = Array.isArray(jOps?.data?.comprobantes_pago) ? jOps.data.comprobantes_pago : [];
      setComprobantesShop(listaProofs.filter((c: any) => ['SHOP', 'MIXTO'].includes(String(c.scope || '').toUpperCase())));
    } catch (err: any) {
      setError(err.message || 'No se pudo cargar el catálogo.');
    } finally {
      setBusy(false);
    }
  }, [getToken]);

  useEffect(() => {
    load();
  }, [load]);

  const resolverInfoCliente = useCallback(
    (ped: any) => {
      const correo = String(ped?.user_email || ped?.email || '').toLowerCase().trim();
      const perfil = perfilesJoiners.find(
        (pf: any) => correo && String(pf.user_email || '').toLowerCase().trim() === correo
      );
      const nombreDirecto = String(
        perfil?.nombre_completo ||
          ped?.nombre_completo ||
          ped?.cliente_nombre ||
          ped?.joiner_nombre ||
          ''
      ).trim();
      const aliasCorreo = correo ? correo.split('@').at(0) || correo : '';
      const nombre = nombreDirecto || aliasCorreo || 'Cliente Joiner';
      const telefono = String(perfil?.telefono || ped?.telefono || '').trim();
      const instagram = String(perfil?.usuario_red || ped?.instagram || '').trim();
      return {
        correo,
        nombre,
        telefono,
        instagram,
      };
    },
    [perfilesJoiners]
  );

  const obtenerMetaShop = useCallback(
    (ped: any) => {
      const rawProd = String(ped.producto_nombre || '').replace(/^\d+x\s*/i, '');
      const baseNom = normalizarTexto(rawProd.split('[')[0]?.split('(')[0] || '');
      const { opcion } = extraerOpcionYCantidad(ped);
      const varNom = normalizarTexto(opcion);

      const prodCat =
        items.find((it) => pedidoCoincideConProducto(ped, it)) ||
        items.find((it) => {
          const n = normalizarTexto(it.nombre_producto);
          return n && baseNom && n === baseNom;
        });

      const varCat = prodCat?.variantes?.find(
        (v) => normalizarTexto(v.nombre) === varNom
      );

      const fotoDirecta = ped.imagen_producto ? String(ped.imagen_producto).trim() : '';
      const foto = varCat?.imagen || prodCat?.imagen_producto || (fotoDirecta || null);

      const grupoDetectado =
        normalizarGrupoTexto(ped?.grupo || prodCat?.grupo || prodCat?.due_date) ||
        inferirGrupoDesdeTexto(`${ped?.producto_nombre || ''} ${prodCat?.nombre_producto || ''} ${prodCat?.era || ''}`);

      return {
        foto,
        nombreBase: prodCat?.nombre_producto || (rawProd.split('[')[0]?.trim() || 'Artículo Shop'),
        integrante: varCat?.integrante || prodCat?.integrante || '',
        era: prodCat?.era || '',
        version: varCat?.nombre || opcion || prodCat?.tipo_pc || '',
        grupo: grupoDetectado,
      };
    },
    [items]
  );

  const abrirMiniPerfilShop = async (correoRaw: string, nombreFallback: string, telefonoFallback = '') => {
    const correo = correoRaw.toLowerCase().trim();
    const perfil = perfilesJoiners.find(
      (pf: any) => correo && String(pf.user_email || '').toLowerCase().trim() === correo
    );
    setPerfilModalShop({
      correo,
      nombre: perfil?.nombre_completo || nombreFallback || 'Cliente Joiner',
      telefono: perfil?.telefono || telefonoFallback || '',
      instagram: perfil?.usuario_red || '',
      cargando: true,
      items: [],
    });

    try {
      const token = await getToken();
      const [resGos, resProdsGo, resSegs, resPeds] = await Promise.all([
        fetch('/api/data/gos', { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' }),
        fetch('/api/data/productos', { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' }),
        correo
          ? fetch(`/api/data/seguimiento_claims?filters=${encodeURIComponent(JSON.stringify([['user_email', correo]]))}`, {
              headers: { Authorization: `Bearer ${token}` },
              cache: 'no-store',
            })
          : Promise.resolve(null),
        correo
          ? fetch(`/api/data/pedidos?filters=${encodeURIComponent(JSON.stringify([['user_email', correo]]))}`, {
              headers: { Authorization: `Bearer ${token}` },
              cache: 'no-store',
            })
          : Promise.resolve(null),
      ]);

      const gosList = (await resGos.json().catch(() => ({})))?.data || [];
      const prodsGoList = (await resProdsGo.json().catch(() => ({})))?.data || [];
      const segsList = resSegs ? ((await resSegs.json().catch(() => ({})))?.data || []) : [];
      const pedsList = resPeds
        ? ((await resPeds.json().catch(() => ({})))?.data || [])
        : pedidosShop.filter((p: any) => {
            const info = resolverInfoCliente(p);
            return info.nombre.toLowerCase() === String(nombreFallback || '').toLowerCase();
          });

      const mapaSeg: Record<string, any> = {};
      segsList.forEach((s: any) => {
        if (s?.claim_key) mapaSeg[s.claim_key] = s;
      });

      const itemsCompletos: any[] = [];
      if (correo) {
        prodsGoList.forEach((p: any) => {
          const claims = p?.claims_integrantes || {};
          const goInfo = gosList.find((g: any) => Number(g.id) === Number(p.go_id));
          const goTitulo = goInfo?.title || 'Group Order';
          const goEstado = goInfo?.estado_logistica || 'Esperando cierre';

          Object.entries(claims).forEach(([slot, rawClaim]: [string, any]) => {
            if (!rawClaim) return;
            let qty = 0;
            if (typeof rawClaim === 'string' && rawClaim.toLowerCase().trim() === correo) qty = 1;
            else if (typeof rawClaim === 'object') {
              const fk = Object.keys(rawClaim).find((m) => m.toLowerCase().trim() === correo);
              if (fk) qty = Number(rawClaim[fk] || 0);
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
                imagenUrl: p.imagen_producto || null,
              });
            }
          });
        });
      }

      pedsList.forEach((ped: any) => {
        if (ped.estado_confirmacion === 'Cancelado') return;
        const total = Number(ped.total_pagar || 0);
        const abonado = ped.estado_pago === 'Pagado' ? total : Number(ped.monto_abonado || 0);
        const meta = obtenerMetaShop(ped);
        const { opcion, cantidad } = extraerOpcionYCantidad(ped);
        const detallesTexto = [
          opcion && `✨ ${opcion}`,
          meta.integrante && `🎤 ${meta.integrante}`,
          meta.era && `💿 ${meta.era}`,
        ]
          .filter(Boolean)
          .join(' · ');
        itemsCompletos.push({
          origen: 'SHOP',
          grupoTitulo: meta.grupo ? `Shop · ${meta.grupo}` : 'Tienda / Shop',
          productoNombre: ped.producto_nombre || opcion || 'Artículo Tienda',
          slot: detallesTexto || ped.estado_envio || 'En bodega',
          cantidad,
          total,
          abonado,
          estadoPago: ped.estado_pago || (abonado >= total && total > 0 ? 'Pagado' : 'Sin pagar'),
          estadoLogistica: ped.estado_envio || 'En bodega',
          imagenUrl: meta.foto,
        });
      });

      setPerfilModalShop((prev) =>
        prev && prev.correo === correo ? { ...prev, cargando: false, items: itemsCompletos } : prev
      );
    } catch {
      setPerfilModalShop((prev) => (prev ? { ...prev, cargando: false } : null));
    }
  };

  const groups = useMemo(
    () =>
      Array.from(
        new Set(items.map((item) => item.grupo?.trim()).filter(Boolean) as string[])
      ).sort(),
    [items]
  );

  const gruposPedidosDisponibles = useMemo(() => {
    const setGrupos = new Set<string>();
    pedidosShop.forEach((ped) => {
      const meta = obtenerMetaShop(ped);
      if (meta.grupo) setGrupos.add(meta.grupo);
    });
    return Array.from(setGrupos).sort();
  }, [pedidosShop, obtenerMetaShop]);

  const pedidosFiltradosPorGrupo = useMemo(() => {
    if (pedidoGroupFilter === 'TODOS') return pedidosShop;
    return pedidosShop.filter((ped) => obtenerMetaShop(ped).grupo === pedidoGroupFilter);
  }, [pedidosShop, pedidoGroupFilter, obtenerMetaShop]);

  const filteredItems = useMemo(() => {
    const term = search.trim().toLowerCase();
    return items.filter((item) => {
      const variantsText = (item.variantes || [])
        .map((v) => `${v.nombre || ''} ${v.integrante || ''} ${v.codigo_feria || ''}`)
        .join(' ');
      const matchesSearch =
        !term ||
        [
          item.nombre_producto,
          item.grupo,
          item.integrante,
          item.era,
          item.categoria,
          item.tipo_pc,
          item.codigo_feria,
          variantsText,
        ]
          .filter(Boolean)
          .some((value) => String(value).toLowerCase().includes(term));

      const matchesGroup = groupFilter === 'TODOS' || item.grupo === groupFilter;
      const stock = Number(item.cantidad_disponible || 0);
      const matchesStock =
        stockFilter === 'TODOS' ||
        (stockFilter === 'DISPONIBLE' && stock > 0) ||
        (stockFilter === 'AGOTADO' && stock <= 0);

      return matchesSearch && matchesGroup && matchesStock;
    });
  }, [items, search, groupFilter, stockFilter]);

  const totalStock = items.reduce(
    (total, item) => total + Math.max(0, Number(item.cantidad_disponible || 0)),
    0
  );

  const openNew = () => {
    setEditing(null);
    setForm(emptyForm);
    setVariants([]);
    setSelectedOrderIds([]);
    setModalOrderSearch('');
    setModalOrderEstadoFilter('TODOS');
    setMostrarHistorialModal(false);
    setModalTab('general');
    setShowForm(true);
    setError('');
    setNotice('');
  };

  const openEdit = (
    item: ShopProduct,
    tabInicial: 'general' | 'variantes' | 'inventario' | 'pedidos' = 'general'
  ) => {
    const tieneVars = Array.isArray(item.variantes) && item.variantes.length > 0;
    setEditing(item);
    setForm({
      nombre_producto: item.nombre_producto || '',
      grupo: item.grupo || '',
      integrante: item.integrante || '',
      precio: String(item.precio ?? 0),
      cantidad_disponible: String(item.cantidad_disponible ?? 0),
      stock_feria: String(item.stock_feria ?? 0),
      codigo_feria: item.codigo_feria || '',
      categoria: item.categoria || '',
      era: item.era || '',
      tipo_pc: item.tipo_pc || '',
      descripcion: item.descripcion || '',
      destacado: Boolean(item.destacado),
      imagen_producto: item.imagen_producto || '',
      fotos_extra: Array.isArray(item.fotos_extra) ? item.fotos_extra : [],
      es_set: tieneVars,
    });
    setVariants(
      (item.variantes || []).map((variant) => ({
        nombre: variant.nombre || '',
        integrante: variant.integrante || '',
        precio: String(variant.precio ?? 0),
        stock: String(variant.stock ?? 0),
        stock_feria: String(variant.stock_feria ?? 0),
        codigo_feria: variant.codigo_feria || '',
        imagen: variant.imagen || '',
      }))
    );
    setSelectedOrderIds([]);
    setModalOrderSearch('');
    setModalOrderEstadoFilter('TODOS');
    setMostrarHistorialModal(false);
    setModalTab(tabInicial);
    setShowForm(true);
    setError('');
    setNotice('');
  };

  const addVariant = () => {
    setForm((prev) => ({ ...prev, es_set: true }));
    setVariants((current) => [
      ...current,
      {
        nombre: '',
        integrante: '',
        precio: '0',
        stock: '1',
        stock_feria: '0',
        codigo_feria: '',
        imagen: '',
      },
    ]);
  };

  const updateVariant = (index: number, field: keyof EditableVariant, value: string) => {
    setVariants((current) =>
      current.map((variant, i) => (i === index ? { ...variant, [field]: value } : variant))
    );
  };

  const removeVariant = (index: number) => {
    setVariants((current) => current.filter((_, i) => i !== index));
  };

  const agregarIdolAVariante = (index: number, idolRaw: string) => {
    const limpio = idolRaw.trim();
    if (!limpio) return;
    setVariants((current) =>
      current.map((variant, i) => {
        if (i !== index) return variant;
        const actuales = separarIdols(variant.integrante);
        const yaExiste = actuales.some((m) => m.toLowerCase() === limpio.toLowerCase());
        const siguientes = yaExiste ? actuales : [...actuales, limpio];
        return { ...variant, integrante: siguientes.join(', ') };
      })
    );
    setNuevoIdolInput((prev) => ({ ...prev, [index]: '' }));
  };

  const quitarIdolDeVariante = (index: number, idolAEliminar: string) => {
    setVariants((current) =>
      current.map((variant, i) => {
        if (i !== index) return variant;
        const restantes = separarIdols(variant.integrante).filter((m) => m !== idolAEliminar);
        return { ...variant, integrante: restantes.join(', ') };
      })
    );
  };

  const comprimirFotoShop = async (file: File): Promise<File> => {
    if (!file.type.startsWith('image/') || file.type === 'image/gif') return file;
    try {
      const bmp = await createImageBitmap(file);
      const scale = Math.min(1, 1400 / Math.max(bmp.width, bmp.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(bmp.width * scale));
      canvas.height = Math.max(1, Math.round(bmp.height * scale));
      const ctx = canvas.getContext('2d');
      if (!ctx) return file;
      ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
      bmp.close();
      const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/webp', 0.82));
      if (blob) return new File([blob], 'shop.webp', { type: 'image/webp' });
      return file;
    } catch {
      return file;
    }
  };

  const uploadCover = async (file: File) => {
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const token = await getToken();
      const optimizada = await comprimirFotoShop(file);
      const data = new FormData();
      data.append('file', optimizada);
      data.append('folder', 'shop');

      const response = await fetch('/api/media/upload', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: data,
      });
      const result = await response.json();
      if (!response.ok || !result.secure_url) {
        throw new Error(result.error || 'No se pudo subir la imagen.');
      }
      setForm((current) => {
        const nextExtras =
          current.imagen_producto && current.imagen_producto !== result.secure_url
            ? Array.from(new Set([...current.fotos_extra, current.imagen_producto]))
            : current.fotos_extra;
        return { ...current, imagen_producto: result.secure_url, fotos_extra: nextExtras };
      });
      setNotice('✅ ¡Foto subida! Ahora dale clic abajo a "Guardar cambios" ♡');
    } catch (error: any) {
      setError(error.message || 'No se pudo subir la portada.');
    } finally {
      setSaving(false);
    }
  };

  const uploadVariantImage = async (index: number, file: File) => {
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const token = await getToken();
      const data = new FormData();
      data.append('file', file);
      data.append('folder', 'shop');

      const response = await fetch('/api/media/upload', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: data,
      });
      const result = await response.json();
      if (!response.ok || !result.secure_url) {
        throw new Error(result.error || 'No se pudo subir la imagen.');
      }
      setVariants((current) =>
        current.map((variant, i) => (i === index ? { ...variant, imagen: result.secure_url } : variant))
      );
      setNotice('¡Foto de PC subida correctamente! ♡');
    } catch (error: any) {
      setError(error.message || 'No se pudo subir la foto de la variante.');
    } finally {
      setSaving(false);
    }
  };

  const saveProduct = async () => {
    if (!form.nombre_producto.trim()) {
      setError('Escribe el nombre del producto o set.');
      return;
    }
    if (!form.grupo.trim()) {
      setError('Indica el grupo del producto.');
      return;
    }
    const price = Number(form.precio);
    const stock = Number(form.cantidad_disponible);
    const feriaStockNum = Number(form.stock_feria);
    if (!Number.isFinite(price) || price < 0) {
      setError('El precio debe ser un número válido.');
      return;
    }
    if (!Number.isInteger(stock) || stock < 0) {
      setError('El stock debe ser un número entero igual o mayor que cero.');
      return;
    }
    if (!Number.isInteger(feriaStockNum) || feriaStockNum < 0) {
      setError('El stock de feria debe ser un número entero igual o mayor que cero.');
      return;
    }
    for (const variant of variants) {
      const variantPrice = Number(variant.precio);
      const variantStock = Number(variant.stock);
      const variantFeriaStock = Number(variant.stock_feria);
      if (!variant.nombre.trim()) {
        setError('Todas las PCs / variantes deben tener un nombre.');
        return;
      }
      if (!Number.isFinite(variantPrice) || variantPrice < 0) {
        setError('Revisa el precio de las PCs del set.');
        return;
      }
      if (!Number.isInteger(variantStock) || variantStock < 0) {
        setError('El stock de cada PC debe ser un número entero igual o mayor que cero.');
        return;
      }
      if (!Number.isInteger(variantFeriaStock) || variantFeriaStock < 0) {
        setError('El stock de feria de cada PC debe ser un número entero igual o mayor que cero.');
        return;
      }
    }

    setSaving(true);
    setError('');
    setNotice('');
    try {
      const token = await getToken();
      const variantesLimpias = variants.map((variant) => ({
        nombre: variant.nombre.trim(),
        integrante: variant.integrante.trim() || null,
        precio: Number(variant.precio),
        stock: Number(variant.stock),
        stock_feria: Number(variant.stock_feria),
        codigo_feria: variant.codigo_feria.trim() || null,
        imagen: variant.imagen.trim() || null,
      }));

      const tieneVariantes = form.es_set && variantesLimpias.length > 0;
      const setIdolsUnicos = new Set<string>();
      separarIdols(form.integrante).forEach((m) => setIdolsUnicos.add(m));
      variantesLimpias.forEach((v) => {
        separarIdols(v.integrante).forEach((m) => setIdolsUnicos.add(m));
      });
      const integrantesSet = Array.from(setIdolsUnicos).join(', ');
      const precioFinal = tieneVariantes
        ? Math.min(...variantesLimpias.map((v) => v.precio))
        : price;
      const stockFinal = tieneVariantes
        ? variantesLimpias.reduce((acc, v) => acc + v.stock, 0)
        : stock;
      const stockFeriaFinal = tieneVariantes
        ? variantesLimpias.reduce((acc, v) => acc + v.stock_feria, 0)
        : feriaStockNum;

      const values = {
        nombre_producto: form.nombre_producto.trim(),
        grupo: form.grupo.trim(),
        due_date: form.grupo.trim().toLowerCase(),
        integrante: integrantesSet || form.integrante.trim() || null,
        precio: precioFinal,
        cantidad_disponible: stockFinal,
        stock_feria: stockFeriaFinal,
        codigo_feria: form.codigo_feria.trim() || null,
        estado_pago: stockFinal > 0 ? 'INSTOCK' : 'SOLD OUT',
        categoria: form.categoria.trim() || null,
        era: form.era.trim() || null,
        tipo_pc: form.tipo_pc.trim() || null,
        descripcion: form.descripcion.trim() || null,
        destacado: form.destacado,
        imagen_producto: form.imagen_producto.trim() || null,
        fotos_extra: form.fotos_extra,
        variantes: form.es_set ? variantesLimpias : [],
      };

      const isEditing = Boolean(editing);
      let response = await fetch('/api/data/tienda_productos', {
        method: isEditing ? 'PATCH' : 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(
          isEditing
            ? { filters: [['id', editing!.id]], values }
            : { records: [{ ...values, fotos_extra: form.fotos_extra }] }
        ),
      });
      let result = await response.json();
      if (isEditing && response.ok && result.data?.count === 0) {
        response = await fetch('/api/data/tienda_productos', {
          method: 'PATCH',
          headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ filters: [['__id', String(editing!.id)]], values }),
        });
        result = await response.json();
      }
      if (!response.ok) throw new Error(result.error || 'No se pudo guardar el producto.');

      setShowForm(false);
      setEditing(null);
      setForm(emptyForm);
      setNotice(isEditing ? 'Producto actualizado correctamente.' : 'Producto agregado al catálogo.');
      await load();
    } catch (err: any) {
      setError(err.message || 'No se pudo guardar el producto.');
    } finally {
      setSaving(false);
    }
  };

  const deleteProduct = async (item: ShopProduct) => {
    if (!window.confirm(`¿Eliminar "${item.nombre_producto || 'este producto'}" del catálogo?`)) return;
    setSaving(true);
    try {
      const token = await getToken();
      const response = await fetch('/api/data/tienda_productos', {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ filters: [['id', item.id]] }),
      });
      if (!response.ok) throw new Error('No se pudo eliminar el producto.');
      setNotice('Producto eliminado del catálogo.');
      await load();
    } catch (err: any) {
      setError(err.message || 'No se pudo eliminar.');
    } finally {
      setSaving(false);
    }
  };

  const quitarPedidoShop = async (ped: any, nombreCliente: string, devolverStock: boolean) => {
    const { opcion, cantidad } = extraerOpcionYCantidad(ped);
    const msg = devolverStock
      ? `¿Quitar "${opcion}" de ${nombreCliente} y DEVOLVER +${cantidad} al stock?`
      : `¿Eliminar el duplicado "${opcion}" de ${nombreCliente} SIN sumar stock (mantener agotado)?`;
    if (!window.confirm(msg)) return;
    setSaving(true);
    setError('');
    try {
      const token = await getToken();
      let resDel = await fetch('/api/data/pedidos', {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ filters: [['id', ped.id]] }),
      });
      const jsonDel = await resDel.json().catch(() => ({}));
      if (resDel.ok && jsonDel?.data?.count === 0) {
        resDel = await fetch('/api/data/pedidos', {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ filters: [['__id', String(ped.id)]] }),
        });
      }
      if (!resDel.ok) throw new Error('No se pudo quitar el pedido.');

      if (devolverStock) {
        const cantDevuelta = cantidad;
        const prodCat = items.find((it) => pedidoCoincideConProducto(ped, it));
        if (prodCat) {
          const vars = Array.isArray(prodCat.variantes) ? [...prodCat.variantes] : [];
          let nuevoStockTotal = Number(prodCat.cantidad_disponible || 0) + cantDevuelta;
          if (vars.length > 0 && opcion) {
            const idxV = vars.findIndex(
              (v) => normalizarTexto(v.nombre) === normalizarTexto(opcion)
            );
            if (idxV >= 0) {
              vars[idxV] = { ...vars[idxV], stock: Number(vars[idxV].stock || 0) + cantDevuelta };
              nuevoStockTotal = vars.reduce((s, v) => s + Math.max(0, Number(v.stock || 0)), 0);
            }
          }
          await fetch('/api/data/tienda_productos', {
            method: 'PATCH',
            headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({
              filters: [['id', prodCat.id]],
              values: {
                cantidad_disponible: nuevoStockTotal,
                estado_pago: nuevoStockTotal > 0 ? 'INSTOCK' : 'SOLD OUT',
                ...(vars.length > 0 ? { variantes: vars } : {}),
              },
            }),
          });
        }
      }

      setSelectedOrderIds((prev) => prev.filter((id) => id !== String(ped.id)));
      setNotice(
        devolverStock
          ? `✅ Se quitó "${opcion}" y se devolvió el stock.`
          : `✅ Duplicado "${opcion}" eliminado sin sumar stock.`
      );
      await load();
    } catch (err: any) {
      setError(err?.message || 'Error al quitar el pedido.');
    } finally {
      setSaving(false);
    }
  };

  const devolverStockManualEnEditor = async (delta: number) => {
    if (!editing) return;
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const token = await getToken();
      const currentTotal = Number(form.cantidad_disponible || 0);
      const nextTotal = Math.max(0, currentTotal + delta);

      const nextVariants =
        variants.length > 0
          ? variants.map((v, idx) => {
              if (idx !== 0) return v;
              return { ...v, stock: String(Math.max(0, Number(v.stock || 0) + delta)) };
            })
          : [];

      const finalStock =
        nextVariants.length > 0
          ? nextVariants.reduce((sum, v) => sum + Math.max(0, Number(v.stock || 0)), 0)
          : nextTotal;

      const res = await fetch('/api/data/tienda_productos', {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          filters: [['id', editing.id]],
          values: {
            cantidad_disponible: finalStock,
            estado_pago: finalStock > 0 ? 'INSTOCK' : 'SOLD OUT',
            ...(nextVariants.length > 0
              ? {
                  variantes: nextVariants.map((v) => ({
                    nombre: v.nombre.trim(),
                    integrante: v.integrante.trim() || null,
                    precio: Number(v.precio || 0),
                    stock: Number(v.stock || 0),
                    stock_feria: Number(v.stock_feria || 0),
                    codigo_feria: v.codigo_feria.trim() || null,
                    imagen: v.imagen.trim() || null,
                  })),
                }
              : {}),
          },
        }),
      });
      if (!res.ok) throw new Error('No se pudo actualizar el stock.');

      setForm((prev) => ({ ...prev, cantidad_disponible: String(finalStock) }));
      if (nextVariants.length > 0) setVariants(nextVariants);
      setNotice(
        delta >= 0
          ? `✅ Stock devuelto (+${delta}). Nuevo stock total: ${finalStock}.`
          : `✅ Stock ajustado (${delta}). Nuevo stock total: ${finalStock}.`
      );
      await load();
    } catch (err: any) {
      setError(err?.message || 'Error al ajustar stock.');
    } finally {
      setSaving(false);
    }
  };

  const verComprobanteShop = async (proofId: string) => {
    try {
      const token = await getToken();
      const res = await fetch(`/api/proofs?id=${encodeURIComponent(proofId)}`, {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      });
      const json = await res.json();
      if (!res.ok || !json?.url) throw new Error(json?.error || 'No se pudo abrir el comprobante.');
      window.open(json.url, '_blank', 'noopener,noreferrer');
    } catch (err: any) {
      alert(err?.message || 'Error al abrir comprobante.');
    }
  };

  const aprobarComprobanteShop = async (proofId: string, status: 'Verificado' | 'Rechazado') => {
    setRevisandoProofId(proofId);
    try {
      const token = await getToken();
      const res = await fetch('/api/proofs', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ id: proofId, status }),
      });
      if (!res.ok) throw new Error('No se pudo actualizar el comprobante.');
      await load();
      alert(status === 'Verificado' ? '✅ ¡Comprobante verificado y pago acreditado!' : '❌ Comprobante rechazado.');
    } catch (err: any) {
      alert(err?.message || 'Error al revisar comprobante.');
    } finally {
      setRevisandoProofId(null);
    }
  };

  const pedidosActivosShop = pedidosShop.filter((ped) => ped.estado_confirmacion !== 'Cancelado');
  const productosConPedidos = new Set(
    items
      .filter((item) => pedidosActivosShop.some((ped) => pedidoCoincideConProducto(ped, item)))
      .map((item) => normalizarTexto(item.nombre_producto))
      .filter(Boolean)
  ).size;
  const pedidosPagadosShop = pedidosActivosShop.filter((ped) => ped.estado_pago === 'Pagado').length;
  const pedidosPorEntregar = pedidosActivosShop.filter(
    (ped) => !['Enviado', 'Entregado'].includes(String(ped.estado_envio || '').trim())
  );

  const pedidosBaseProductoEnModal = useMemo(() => {
    if (!editing) return [];
    return pedidosActivosShop.filter((ped) => pedidoCoincideConProducto(ped, editing));
  }, [editing, pedidosActivosShop]);

  const pedidosDelProductoEnModal = useMemo(() => {
    return pedidosBaseProductoEnModal.filter((ped) => {
      if (modalOrderEstadoFilter === 'PAGADO' && ped.estado_pago !== 'Pagado') return false;
      if (modalOrderEstadoFilter === 'PENDIENTE' && ped.estado_pago === 'Pagado') return false;
      const q = modalOrderSearch.trim().toLowerCase();
      if (!q) return true;
      const cli = resolverInfoCliente(ped);
      const { opcion } = extraerOpcionYCantidad(ped);
      return (
        cli.nombre.toLowerCase().includes(q) ||
        opcion.toLowerCase().includes(q) ||
        String(ped.producto_nombre || '').toLowerCase().includes(q) ||
        String(ped.estado_pago || '').toLowerCase().includes(q)
      );
    });
  }, [pedidosBaseProductoEnModal, modalOrderSearch, modalOrderEstadoFilter, resolverInfoCliente]);

  const pedidosSeleccionadosEnModal = useMemo(
    () => pedidosDelProductoEnModal.filter((p) => selectedOrderIds.includes(String(p.id))),
    [pedidosDelProductoEnModal, selectedOrderIds]
  );

  const toggleSelectOrder = (id: string) => {
    setSelectedOrderIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const galeriaGeneral = useMemo(() => {
    const urls = [
      form.imagen_producto,
      ...(form.fotos_extra || []),
      ...variants.map((v) => v.imagen),
    ]
      .map((u) => String(u || '').trim())
      .filter(Boolean);
    return Array.from(new Set(urls));
  }, [form.imagen_producto, form.fotos_extra, variants]);

  const idolsAsociadosProducto = useMemo(() => {
    const setIds = new Set<string>();
    separarIdols(form.integrante).forEach((m) => setIds.add(m));
    variants.forEach((v) => separarIdols(v.integrante).forEach((m) => setIds.add(m)));
    return Array.from(setIds);
  }, [form.integrante, variants]);

  return (
    <main className="min-h-screen bg-[#fff9fc] px-3 py-4 pb-24 text-[#594653] sm:px-6 sm:py-6 lg:px-9">
      <div className="mx-auto max-w-[1450px] space-y-4 sm:space-y-6">
        <header className="flex flex-col items-stretch justify-between gap-4 rounded-[24px] border border-[#f0e3eb] bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:rounded-[28px] sm:p-7">
          <div>
            <p className="text-[10px] font-black uppercase tracking-[.22em] text-[#bd83a0]">Hyuneatelier · administración</p>
            <h1 className="mt-1 text-2xl font-black sm:text-3xl">Hyuneatelier Shop 🛍️</h1>
            <p className="mt-1 text-sm text-[#93818d]">Catálogo visual, sets de photocards por PC individual y pedidos de tienda.</p>
          </div>

          <div className="grid grid-cols-3 gap-2 sm:flex sm:flex-wrap">
            <Link href="/admin" className="rounded-xl border border-[#efdfE8] px-2 py-3 text-center text-xs font-bold sm:px-4 sm:py-2.5 sm:text-sm">← Dashboard</Link>
            <Link href="/shop" target="_blank" className="rounded-xl border border-[#efdfE8] px-2 py-3 text-center text-xs font-bold text-[#a4567d] sm:px-4 sm:py-2.5 sm:text-sm">Ver tienda ↗</Link>
            <button onClick={load} disabled={busy || saving} className="rounded-xl bg-[#f8e8f0] px-2 py-3 text-center text-xs font-bold text-[#a4567d] disabled:opacity-50 sm:px-4 sm:py-2.5 sm:text-sm">↻ Actualizar</button>
          </div>
        </header>

        <div className="grid grid-cols-2 gap-2 sm:max-w-md">
          <button
            type="button"
            onClick={() => setVistaShop('catalogo')}
            className={`min-h-12 rounded-2xl px-2 py-3 text-xs font-black transition sm:px-4 sm:text-sm ${vistaShop === 'catalogo' ? 'bg-[#b34c80] text-white shadow-sm' : 'bg-white border border-[#f0e3eb] text-[#8e4e70]'}`}
          >
            🛍️ Catálogo ({items.length})
          </button>
          <button
            type="button"
            onClick={() => setVistaShop('pedidos')}
            className={`min-h-12 rounded-2xl px-2 py-3 text-xs font-black transition sm:px-4 sm:text-sm ${vistaShop === 'pedidos' ? 'bg-[#b34c80] text-white shadow-sm' : 'bg-white border border-[#f0e3eb] text-[#8e4e70]'}`}
          >
            📋 Pedidos Shop ({pedidosShop.length})
          </button>
        </div>

        {vistaShop === 'catalogo' && (
          <section className="grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-3">
            {[
              { label: 'Productos', value: items.length, icon: '📦', tone: 'bg-white' },
              { label: 'Con compradores', value: productosConPedidos, icon: '👥', tone: 'bg-[#fff2f8]' },
              { label: 'Pagados', value: pedidosPagadosShop, icon: '💳', tone: 'bg-[#f0faf4]' },
              { label: 'Por entregar', value: pedidosPorEntregar.length, icon: '🚚', tone: 'bg-[#f4f3ff]' },
            ].map((stat) => (
              <article key={stat.label} className={`${stat.tone} rounded-2xl border border-[#f0e3eb] p-3 sm:rounded-3xl sm:p-4`}>
                <p className="text-[11px] font-semibold text-[#987f8e]">{stat.icon} {stat.label}</p>
                <p className="mt-1 text-2xl font-black tabular-nums sm:text-3xl">{stat.value}</p>
              </article>
            ))}
          </section>
        )}

        {error && <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">{error}</div>}
        {notice && <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">{notice}</div>}

        {vistaShop === 'catalogo' && (
          <section className="rounded-[24px] border border-[#f0e3eb] bg-white p-3 sm:rounded-[28px] sm:p-7 space-y-4 sm:space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-xl font-black sm:text-2xl">Tu catálogo visual</h2>
                <p className="mt-1 text-sm text-[#93818d]">{items.length} publicaciones · {totalStock} unidades disponibles en total.</p>
              </div>
              <button onClick={openNew} disabled={saving} className="w-full rounded-2xl bg-[#b34c80] px-5 py-3 text-sm font-black text-white shadow-sm hover:bg-[#9f3e70] sm:w-auto">
                + Agregar producto / set
              </button>
            </div>

            <div className="grid gap-3 md:grid-cols-[1fr_220px_190px]">
              <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar producto, grupo, integrante, PC o #feria…" className="min-w-0 rounded-2xl border border-[#eee3eb] bg-[#fffafd] px-4 py-3 text-sm outline-none" />
              <select value={groupFilter} onChange={(e) => setGroupFilter(e.target.value)} className="rounded-2xl border border-[#eee3eb] bg-white px-4 py-3 text-sm outline-none">
                <option value="TODOS">Todos los grupos</option>
                {groups.map((group) => <option key={group} value={group}>{group}</option>)}
              </select>
              <select value={stockFilter} onChange={(e) => setStockFilter(e.target.value)} className="rounded-2xl border border-[#eee3eb] bg-white px-4 py-3 text-sm outline-none">
                <option value="TODOS">Todo el inventario</option>
                <option value="DISPONIBLE">Con stock</option>
                <option value="AGOTADO">Agotados</option>
              </select>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3 xl:grid-cols-4">
              {filteredItems.map((item, idx) => {
                const stock = Number(item.cantidad_disponible || 0);
                const vars = Array.isArray(item.variantes) ? item.variantes : [];
                const fotoKey = `cat-${item.id || idx}`;
                const compradores = pedidosActivosShop.filter((ped) => pedidoCoincideConProducto(ped, item));
                return (
                  <article key={item.id || idx} className="rounded-3xl border border-[#f0e3eb] bg-[#fffcfd] overflow-hidden flex flex-col justify-between shadow-sm">
                    <div>
                      <div className="relative h-60 bg-white border-b border-[#f5eaf0] flex items-center justify-center p-3 sm:h-52">
                        {item.imagen_producto && !fotosRotas[fotoKey] ? (
                          <img
                            src={item.imagen_producto}
                            alt={item.nombre_producto || ''}
                            onError={() => marcarFotoRota(fotoKey)}
                            className="max-h-full max-w-full object-contain"
                          />
                        ) : (
                          <span className="text-4xl">🛍️</span>
                        )}
                        <span className={`absolute top-3 right-3 rounded-full px-2.5 py-1 text-[10px] font-black ${stock > 0 ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'}`}>
                          {stock > 0 ? `${stock} disp.` : 'AGOTADO'}
                        </span>
                      </div>

                      <div className="p-4 space-y-2">
                        <div className="flex flex-wrap gap-1">
                          {item.grupo && <span className="rounded-full bg-pink-100 px-2.5 py-0.5 text-[10px] font-black uppercase text-pink-700">{item.grupo}</span>}
                          {item.integrante && <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-[10px] font-bold text-indigo-700">{item.integrante}</span>}
                        </div>
                        <h3 className="text-sm font-black text-zinc-900 line-clamp-2">{item.nombre_producto}</h3>
                        <p className="text-base font-black text-[#b34c80]">
                          {vars.length > 0 ? `Desde $${Number(item.precio || 0).toFixed(2)}` : `$${Number(item.precio || 0).toFixed(2)}`} USD
                        </p>

                        {vars.length > 0 && (
                          <div className="pt-1 space-y-1">
                            <p className="text-[10px] font-black uppercase text-zinc-400">PCs del set ({vars.length}):</p>
                            <div className="flex flex-wrap gap-1">
                              {vars.map((v, vi) => (
                                <span key={vi} className={`rounded-lg border px-2 py-0.5 text-[10px] font-bold ${Number(v.stock || 0) > 0 ? 'bg-white border-pink-200 text-zinc-700' : 'bg-zinc-100 border-zinc-200 text-zinc-400 line-through'}`}>
                                  {v.integrante ? `${v.integrante}: ` : ''}{v.nombre} (${Number(v.precio || 0).toFixed(2)} · x{v.stock})
                                </span>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="mx-4 mb-3 flex items-center justify-between rounded-xl border border-[#e3efe9] bg-[#f4fbf8] px-3 py-2">
                      <span className="text-xs font-bold text-[#4c7a65]">👥 {compradores.length} comprador{compradores.length === 1 ? '' : 'es'}</span>
                      <button type="button" onClick={() => openEdit(item, 'pedidos')} className="text-xs font-extrabold text-[#4c7a65]">Ver detalle ›</button>
                    </div>

                    <div className="p-3 pt-0 space-y-2 sm:p-4 sm:pt-0">
                      <div className="flex gap-2">
                        <button onClick={() => openEdit(item, 'general')} disabled={saving} className="min-h-11 flex-1 rounded-xl bg-[#f8e8f0] hover:bg-[#f0d5e3] py-2.5 text-xs font-black text-[#a4567d]">✏️ Editar</button>
                        <button onClick={() => deleteProduct(item)} disabled={saving} className="min-h-11 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-bold text-rose-600">🗑️</button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        )}

        {vistaShop === 'pedidos' && (
          <section className="rounded-[28px] border border-[#f0e3eb] bg-white p-5 sm:p-7 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-xl font-black">📋 Pedidos realizados en Shop ({pedidosFiltradosPorGrupo.length} de {pedidosShop.length})</h2>
                <p className="text-xs text-[#93818d] mt-0.5">Revisa la opción exacta de cada pedido antes de borrar duplicados.</p>
              </div>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => setAgrupacionPedidos('cliente')}
                  className={`rounded-xl px-3 py-1.5 text-xs font-black ${agrupacionPedidos === 'cliente' ? 'bg-[#b34c80] text-white' : 'bg-[#f8e8f0] text-[#a4567d]'}`}
                >
                  👤 Por cliente
                </button>
                <button
                  type="button"
                  onClick={() => setAgrupacionPedidos('set')}
                  className={`rounded-xl px-3 py-1.5 text-xs font-black ${agrupacionPedidos === 'set' ? 'bg-[#b34c80] text-white' : 'bg-[#f8e8f0] text-[#a4567d]'}`}
                >
                  📦 Por set / producto
                </button>
              </div>
            </div>

            {gruposPedidosDisponibles.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                <button
                  type="button"
                  onClick={() => setPedidoGroupFilter('TODOS')}
                  className={`rounded-full px-3 py-1.5 text-xs font-extrabold transition ${pedidoGroupFilter === 'TODOS' ? 'bg-zinc-900 text-white' : 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200'}`}
                >
                  Todos los grupos ({pedidosShop.length})
                </button>
                {gruposPedidosDisponibles.map((grp) => {
                  const countGrp = pedidosShop.filter((p) => obtenerMetaShop(p).grupo === grp).length;
                  return (
                    <button
                      key={grp}
                      type="button"
                      onClick={() => setPedidoGroupFilter(grp)}
                      className={`rounded-full px-3 py-1.5 text-xs font-extrabold uppercase transition ${pedidoGroupFilter === grp ? 'bg-[#b34c80] text-white' : 'bg-pink-50 text-pink-700 hover:bg-pink-100'}`}
                    >
                      🎤 {grp} ({countGrp})
                    </button>
                  );
                })}
              </div>
            )}

            {pedidosFiltradosPorGrupo.length === 0 ? (
              <p className="text-sm text-zinc-400 py-8 text-center">No hay pedidos registrados en la tienda para este filtro.</p>
            ) : agrupacionPedidos === 'cliente' ? (
              (() => {
                const agrupados: Record<
                  string,
                  {
                    clave: string;
                    correo: string;
                    nombreCliente: string;
                    telefono: string;
                    pedidos: any[];
                    total: number;
                    pagado: boolean;
                    gruposSet: Set<string>;
                  }
                > = {};

                pedidosFiltradosPorGrupo.forEach((ped) => {
                  const cli = resolverInfoCliente(ped);
                  const meta = obtenerMetaShop(ped);
                  const clave = cli.correo || `nombre:${cli.nombre.toLowerCase()}`;
                  if (!agrupados[clave]) {
                    agrupados[clave] = {
                      clave,
                      correo: cli.correo,
                      nombreCliente: cli.nombre,
                      telefono: cli.telefono,
                      pedidos: [],
                      total: 0,
                      pagado: true,
                      gruposSet: new Set<string>(),
                    };
                  }
                  if (cli.nombre && agrupados[clave].nombreCliente === 'Cliente Joiner') {
                    agrupados[clave].nombreCliente = cli.nombre;
                  }
                  if (cli.telefono && !agrupados[clave].telefono) {
                    agrupados[clave].telefono = cli.telefono;
                  }
                  if (meta.grupo) agrupados[clave].gruposSet.add(meta.grupo);
                  agrupados[clave].pedidos.push(ped);
                  agrupados[clave].total += Number(ped.total_pagar || 0);
                  if (ped.estado_pago !== 'Pagado') agrupados[clave].pagado = false;
                });

                const listaClientes = Object.values(agrupados);
                const seccionesPorGrupo: Record<string, typeof listaClientes> = {};
                listaClientes.forEach((entry) => {
                  const grupoPrincipal =
                    pedidoGroupFilter !== 'TODOS'
                      ? pedidoGroupFilter
                      : Array.from(entry.gruposSet).at(0) || 'SIN GRUPO';
                  if (!seccionesPorGrupo[grupoPrincipal]) seccionesPorGrupo[grupoPrincipal] = [];
                  seccionesPorGrupo[grupoPrincipal].push(entry);
                });

                return (
                  <div className="space-y-6">
                    {Object.entries(seccionesPorGrupo).map(([nombreGrupo, clientesGrupo]) => (
                      <div key={nombreGrupo} className="space-y-3">
                        <div className="flex items-center justify-between border-b border-pink-100 pb-2">
                          <h3 className="text-sm font-black uppercase tracking-wide text-[#a4567d]">
                            🎤 Grupo: {nombreGrupo}
                          </h3>
                          <span className="rounded-full bg-pink-100 px-2.5 py-0.5 text-[11px] font-black text-pink-700">
                            {clientesGrupo.length} comprador{clientesGrupo.length === 1 ? '' : 'es'}
                          </span>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                          {clientesGrupo.map((grupo) => {
                            const { correo, nombreCliente, telefono: tel } = grupo;
                            const digitos = tel.replace(/\D/g, '');
                            const numWsp = digitos.startsWith('0')
                              ? '593' + digitos.slice(1)
                              : digitos.startsWith('593')
                              ? digitos
                              : digitos
                              ? '593' + digitos
                              : '';
                            const proofsCliente = comprobantesShop.filter(
                              (c) => correo && String(c.owner_email || '').toLowerCase().trim() === correo
                            );

                            return (
                              <article
                                key={`${nombreGrupo}-${grupo.clave}`}
                                onClick={() => abrirMiniPerfilShop(correo, nombreCliente, tel)}
                                className="cursor-pointer rounded-3xl border border-[#f0e3eb] hover:border-pink-400 bg-[#fffcfd] p-4 space-y-3 transition"
                              >
                                <div className="flex justify-between items-start gap-2 border-b pb-2.5">
                                  <div>
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        abrirMiniPerfilShop(correo, nombreCliente, tel);
                                      }}
                                      className="text-left text-sm font-black text-zinc-900 hover:text-[#b34c80] underline decoration-pink-300"
                                    >
                                      {nombreCliente} ↗
                                    </button>
                                    {tel ? (
                                      <div className="flex items-center gap-1.5 mt-1">
                                        <span className="text-xs font-extrabold text-emerald-700">📱 {tel}</span>
                                        {numWsp && (
                                          <a
                                            href={'https://wa.me/' + numWsp + '?text=' + encodeURIComponent('¡Holis, ' + nombreCliente + '! 🎀 Te escribo de *hyuneatelier* sobre tus compras en Shop ✨')}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            onClick={(e) => e.stopPropagation()}
                                            className="rounded-lg bg-emerald-600 px-2 py-0.5 text-[10px] font-extrabold text-white"
                                          >
                                            💬 WhatsApp
                                          </a>
                                        )}
                                      </div>
                                    ) : (
                                      <p className="text-[11px] text-zinc-400 mt-0.5">Sin teléfono registrado</p>
                                    )}
                                  </div>
                                  <div className="text-right">
                                    <span className="text-xs font-black text-[#b34c80] block">${grupo.total.toFixed(2)}</span>
                                    <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-black ${grupo.pagado ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-800'}`}>
                                      {grupo.pagado ? 'Pagado' : 'Pendiente'}
                                    </span>
                                  </div>
                                </div>

                                <div className="space-y-2">
                                  {grupo.pedidos.map((ped) => {
                                    const meta = obtenerMetaShop(ped);
                                    const { opcion, cantidad } = extraerOpcionYCantidad(ped);
                                    const fotoKey = `ped-${ped.id}`;
                                    return (
                                      <div
                                        key={ped.id}
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          abrirMiniPerfilShop(correo, nombreCliente, tel);
                                        }}
                                        className="flex items-center gap-3 bg-white border hover:border-pink-200 rounded-2xl p-2.5 transition"
                                      >
                                        {meta.foto && !fotosRotas[fotoKey] ? (
                                          <img
                                            src={meta.foto}
                                            alt=""
                                            onError={() => marcarFotoRota(fotoKey)}
                                            className="w-12 h-12 rounded-xl object-contain border shrink-0 bg-white"
                                          />
                                        ) : (
                                          <div className="w-12 h-12 rounded-xl bg-pink-50 flex items-center justify-center text-lg shrink-0">🛍️</div>
                                        )}
                                        <div className="min-w-0 flex-1 space-y-0.5">
                                          <p className="text-[11px] font-extrabold text-[#b34c80]">👤 {nombreCliente}</p>
                                          <p className="text-xs font-black text-zinc-900">{ped.producto_nombre}</p>
                                          <p className="text-[11px] font-bold text-pink-700">
                                            Opción: {opcion} · Cant: x{cantidad}
                                          </p>
                                          <div className="flex flex-wrap gap-1">
                                            {meta.grupo && <span className="rounded bg-zinc-100 px-1.5 py-0.5 text-[10px] font-black text-zinc-700">🎤 {meta.grupo}</span>}
                                            {meta.integrante && <span className="rounded bg-pink-50 px-1.5 py-0.5 text-[10px] font-extrabold text-pink-700">⭐ {meta.integrante}</span>}
                                            {meta.era && <span className="rounded bg-purple-50 px-1.5 py-0.5 text-[10px] font-bold text-purple-700">💿 {meta.era}</span>}
                                            {meta.version && <span className="rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">✨ {meta.version}</span>}
                                          </div>
                                          {ped.created_at && (
                                            <p className="text-[10px] text-zinc-400">
                                              🕒 {new Date(ped.created_at).toLocaleString('es-EC', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}
                                            </p>
                                          )}
                                          <div className="flex flex-wrap items-center justify-between gap-1.5 pt-0.5" onClick={(e) => e.stopPropagation()}>
                                            <p className="text-xs font-black text-[#b34c80]">${Number(ped.total_pagar || 0).toFixed(2)} USD · <span className="text-[10px] font-bold text-zinc-500">{ped.estado_pago}</span></p>
                                            <div className="flex gap-1">
                                              <button
                                                type="button"
                                                disabled={saving}
                                                onClick={() => quitarPedidoShop(ped, nombreCliente, false)}
                                                className="rounded-lg border border-rose-200 bg-rose-50 px-2 py-0.5 text-[10px] font-extrabold text-rose-600 hover:bg-rose-100 disabled:opacity-50"
                                              >
                                                🗑️ Duplicado
                                              </button>
                                              <button
                                                type="button"
                                                disabled={saving}
                                                onClick={() => quitarPedidoShop(ped, nombreCliente, true)}
                                                className="rounded-lg border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-extrabold text-amber-800 hover:bg-amber-100 disabled:opacity-50"
                                              >
                                                ↩️ +Stock
                                              </button>
                                            </div>
                                          </div>
                                        </div>
                                      </div>
                                    );
                                  })}
                                </div>

                                {proofsCliente.length > 0 && (
                                  <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-2.5 space-y-2" onClick={(e) => e.stopPropagation()}>
                                    <p className="text-[10px] font-black uppercase text-amber-900">💳 Comprobantes ({proofsCliente.length})</p>
                                    {proofsCliente.map((pr) => (
                                      <div key={pr.id} className="rounded-xl bg-white border p-2 flex flex-wrap items-center justify-between gap-1.5 text-[11px]">
                                        <div>
                                          <p className="font-black">${Number(pr.amount || 0).toFixed(2)} USD</p>
                                          <p className="text-[10px] text-zinc-500">{pr.status}</p>
                                        </div>
                                        <div className="flex gap-1">
                                          <button type="button" onClick={() => verComprobanteShop(pr.id)} className="rounded-lg bg-zinc-100 px-2 py-1 text-[10px] font-bold">👁️ Ver</button>
                                          {pr.status !== 'Verificado' && (
                                            <button type="button" disabled={revisandoProofId === pr.id} onClick={() => aprobarComprobanteShop(pr.id, 'Verificado')} className="rounded-lg bg-emerald-600 text-white px-2 py-1 text-[10px] font-bold">✅ Verificado</button>
                                          )}
                                        </div>
                                      </div>
                                    ))}
                                  </div>
                                )}
                              </article>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                );
              })()
            ) : (
              (() => {
                const porSet: Record<string, { titulo: string; grupo: string; foto: string | null; pedidos: any[] }> = {};
                pedidosFiltradosPorGrupo.forEach((ped) => {
                  const meta = obtenerMetaShop(ped);
                  const clave = `${meta.grupo}__${meta.nombreBase.toLowerCase()}`;
                  if (!porSet[clave]) {
                    porSet[clave] = { titulo: meta.nombreBase, grupo: meta.grupo || 'SIN GRUPO', foto: meta.foto, pedidos: [] };
                  }
                  if (!porSet[clave].foto && meta.foto) porSet[clave].foto = meta.foto;
                  porSet[clave].pedidos.push(ped);
                });

                const setsPorGrupo: Record<string, Array<[string, { titulo: string; grupo: string; foto: string | null; pedidos: any[] }]>> = {};
                Object.entries(porSet).forEach(([clave, grupoSet]) => {
                  const g = grupoSet.grupo || 'SIN GRUPO';
                  if (!setsPorGrupo[g]) setsPorGrupo[g] = [];
                  setsPorGrupo[g].push([clave, grupoSet]);
                });

                return (
                  <div className="space-y-6">
                    {Object.entries(setsPorGrupo).map(([nombreGrupo, listaSets]) => (
                      <div key={nombreGrupo} className="space-y-3">
                        <div className="flex items-center justify-between border-b border-pink-100 pb-2">
                          <h3 className="text-sm font-black uppercase tracking-wide text-[#a4567d]">🎤 Grupo: {nombreGrupo}</h3>
                          <span className="rounded-full bg-pink-100 px-2.5 py-0.5 text-[11px] font-black text-pink-700">{listaSets.length} set(s)</span>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          {listaSets.map(([clave, grupoSet]) => {
                            const fotoKey = `set-${clave}`;
                            return (
                              <article key={clave} className="rounded-3xl border border-[#f0e3eb] bg-[#fffcfd] p-4 space-y-3">
                                <div className="flex items-center gap-3 border-b pb-2.5">
                                  {grupoSet.foto && !fotosRotas[fotoKey] ? (
                                    <img
                                      src={grupoSet.foto}
                                      alt=""
                                      onError={() => marcarFotoRota(fotoKey)}
                                      className="w-12 h-12 rounded-xl object-contain border shrink-0 bg-white"
                                    />
                                  ) : (
                                    <div className="w-12 h-12 rounded-xl bg-pink-50 flex items-center justify-center text-lg shrink-0">📦</div>
                                  )}
                                  <div>
                                    <span className="rounded-full bg-pink-100 px-2 py-0.5 text-[10px] font-black uppercase text-pink-700">{grupoSet.grupo}</span>
                                    <h4 className="text-sm font-black text-zinc-900 mt-0.5">{grupoSet.titulo} ({grupoSet.pedidos.length})</h4>
                                  </div>
                                </div>
                                <div className="space-y-1.5">
                                  {grupoSet.pedidos.map((ped) => {
                                    const cli = resolverInfoCliente(ped);
                                    const { opcion, cantidad } = extraerOpcionYCantidad(ped);
                                    return (
                                      <button
                                        key={ped.id}
                                        type="button"
                                        onClick={() => abrirMiniPerfilShop(cli.correo, cli.nombre, cli.telefono)}
                                        className="w-full text-left flex items-center justify-between gap-2 rounded-xl bg-white border hover:border-pink-400 px-3 py-2 text-xs transition"
                                      >
                                        <div className="min-w-0">
                                          <p className="font-black text-zinc-900 truncate">{cli.nombre} ↗</p>
                                          <p className="text-[11px] font-semibold text-pink-700 truncate">{opcion} · x{cantidad}</p>
                                        </div>
                                        <span className="font-black text-[#b34c80] shrink-0">${Number(ped.total_pagar || 0).toFixed(2)}</span>
                                      </button>
                                    );
                                  })}
                                </div>
                              </article>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                );
              })()
            )}
          </section>
        )}

        {perfilModalShop && (
          <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-end justify-center p-0 sm:items-center sm:p-4">
            <div className="bg-white border border-pink-100 rounded-t-3xl sm:rounded-3xl max-w-2xl w-full max-h-[92vh] overflow-y-auto p-4 pb-8 sm:p-6 space-y-4 shadow-2xl">
              <div className="flex justify-between items-start gap-3 border-b pb-3">
                <div>
                  <p className="text-[10px] font-black uppercase tracking-widest text-pink-500">Perfil del Joiner / Cliente</p>
                  <h3 className="text-lg font-black text-zinc-900">{perfilModalShop.nombre}</h3>
                  <div className="flex flex-wrap items-center gap-2 mt-1">
                    {perfilModalShop.telefono && <span className="text-xs font-extrabold text-emerald-700">📱 {perfilModalShop.telefono}</span>}
                    {perfilModalShop.instagram && <span className="text-xs font-bold text-pink-600">{perfilModalShop.instagram}</span>}
                  </div>
                </div>
                <button type="button" onClick={() => setPerfilModalShop(null)} className="rounded-full bg-zinc-100 px-3 py-1.5 text-xs font-black text-zinc-600">✕ Cerrar</button>
              </div>

              {perfilModalShop.cargando ? (
                <p className="text-xs text-center text-zinc-400 py-8">Cargando todos sus GOs y compras en Shop...</p>
              ) : (
                (() => {
                  const totalGlobal = perfilModalShop.items.reduce((s, it) => s + it.total, 0);
                  const abonadoGlobal = perfilModalShop.items.reduce((s, it) => s + it.abonado, 0);
                  const pendienteGlobal = Math.max(0, totalGlobal - abonadoGlobal);
                  return (
                    <div className="space-y-4">
                      <div className="grid grid-cols-3 gap-2">
                        <div className="rounded-2xl bg-[#fff7fa] border border-pink-100 p-3 text-center">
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

                      <div className="space-y-2">
                        <p className="text-xs font-black text-zinc-800">📦 Todos sus GOs y compras en Shop ({perfilModalShop.items.length})</p>
                        {perfilModalShop.items.map((it, idx) => {
                          const fotoKey = `modal-${idx}`;
                          return (
                            <div key={idx} className="rounded-2xl border p-3 flex items-center justify-between gap-3 bg-[#fffcfd]">
                              <div className="flex items-center gap-3 min-w-0">
                                {it.imagenUrl && !fotosRotas[fotoKey] ? (
                                  <img
                                    src={it.imagenUrl}
                                    alt=""
                                    onError={() => marcarFotoRota(fotoKey)}
                                    className="w-12 h-12 rounded-xl object-contain border bg-white shrink-0"
                                  />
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
                          );
                        })}
                      </div>
                    </div>
                  );
                })()
              )}
            </div>
          </div>
        )}
      </div>

      {showForm && (
        <div className="fixed inset-0 z-50 flex items-stretch justify-center overflow-hidden bg-[#352532]/45 p-0 backdrop-blur-sm sm:items-center sm:overflow-y-auto sm:p-3">
          <div className="flex h-[100dvh] w-full max-w-none flex-col overflow-y-auto border-0 border-[#f0e3eb] bg-white px-3 pb-5 pt-0 shadow-2xl sm:my-auto sm:h-auto sm:max-h-[94vh] sm:max-w-5xl sm:rounded-[28px] sm:border sm:p-7">
            <div className="sticky top-0 z-30 -mx-3 border-b border-[#f1e5ec] bg-white px-3 pt-3 pb-2 sm:static sm:mx-0 sm:border-0 sm:px-0 sm:pt-0">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold text-[#93818d]">
                    ← Productos / <span className="font-bold text-[#594653]">{form.grupo || 'SHOP'} — {form.nombre_producto || 'Nuevo artículo'}</span>
                  </p>
                  <div className="mt-1 flex items-center gap-2.5">
                    <h2 className="text-xl sm:text-2xl font-black text-[#251922]">{editing ? 'Editar producto' : 'Agregar producto / set'}</h2>
                    <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-extrabold ${Number(form.cantidad_disponible || 0) > 0 ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'}`}>
                      {Number(form.cantidad_disponible || 0) > 0 ? 'En stock' : 'Agotado'}
                    </span>
                  </div>
                </div>
                <button onClick={() => setShowForm(false)} disabled={saving} className="rounded-full bg-[#faf2f6] px-3 py-2 text-sm font-bold">✕</button>
              </div>

              <div className="mt-3 flex min-w-0 gap-1 overflow-x-auto pb-1 sm:mt-4 sm:grid sm:grid-cols-4 sm:gap-2 sm:overflow-visible sm:pb-2">
                <button
                  type="button"
                  onClick={() => setModalTab('general')}
                  className={`min-w-[76px] flex-1 whitespace-nowrap px-2 py-2.5 rounded-xl text-[11px] sm:text-xs font-black border transition ${
                    modalTab === 'general'
                      ? 'bg-[#fce8f1] border-[#e86da0] text-[#b82556]'
                      : 'bg-[#fffafd] border-[#f0e3eb] text-[#7c6a75]'
                  }`}
                >
                  🏠 General
                </button>
                <button
                  type="button"
                  onClick={() => setModalTab('variantes')}
                  className={`min-w-[76px] flex-1 whitespace-nowrap px-2 py-2.5 rounded-xl text-[11px] sm:text-xs font-black border transition ${
                    modalTab === 'variantes'
                      ? 'bg-[#fce8f1] border-[#e86da0] text-[#b82556]'
                      : 'bg-[#fffafd] border-[#f0e3eb] text-[#7c6a75]'
                  }`}
                >
                  ✨ Variantes ({variants.length})
                </button>
                <button
                  type="button"
                  onClick={() => setModalTab('inventario')}
                  className={`min-w-[76px] flex-1 whitespace-nowrap px-2 py-2.5 rounded-xl text-[11px] sm:text-xs font-black border transition ${
                    modalTab === 'inventario'
                      ? 'bg-[#fce8f1] border-[#e86da0] text-[#b82556]'
                      : 'bg-[#fffafd] border-[#f0e3eb] text-[#7c6a75]'
                  }`}
                >
                  📦 Inventario
                </button>
                <button
                  type="button"
                  onClick={() => setModalTab('pedidos')}
                  className={`min-w-[76px] flex-1 whitespace-nowrap px-2 py-2.5 rounded-xl text-[11px] sm:text-xs font-black border transition ${
                    modalTab === 'pedidos'
                      ? 'bg-[#fce8f1] border-[#e86da0] text-[#b82556]'
                      : 'bg-[#fffafd] border-[#f0e3eb] text-[#7c6a75]'
                  }`}
                >
                  🛍️ Pedidos ({pedidosBaseProductoEnModal.length})
                </button>
              </div>
            </div>

            {saving && <div className="mt-3 rounded-xl bg-amber-50 border border-amber-200 p-2.5 text-xs font-bold text-amber-800">⏳ Procesando y subiendo foto… espera un segundito ♡</div>}
            {error && <div className="mt-3 rounded-xl bg-rose-50 border border-rose-200 p-2.5 text-xs font-bold text-rose-700">{error}</div>}
            {notice && <div className="mt-3 rounded-xl bg-emerald-50 border border-emerald-200 p-2.5 text-xs font-bold text-emerald-800">{notice}</div>}

            {modalTab === 'general' && (
              <div className="mt-5 space-y-4">
                <div className="space-y-2.5">
                  <div className="grid grid-cols-[minmax(0,1fr)_76px] sm:grid-cols-[minmax(0,1fr)_88px] gap-2.5 items-stretch">
                    <div className="relative h-[230px] sm:h-[300px] min-w-0 rounded-[20px] border border-[#f0e3eb] bg-[#fff1f7] flex items-center justify-center p-3 overflow-hidden">
                      <span className="absolute top-3 left-3 rounded-lg bg-[#d94b8c] px-2.5 py-1 text-[11px] font-extrabold text-white shadow-xs">
                        Principal
                      </span>
                      {form.imagen_producto ? (
                        <img
                          src={form.imagen_producto}
                          alt=""
                          onError={(e) => {
                            e.currentTarget.style.display = 'none';
                          }}
                          className="max-h-full max-w-full object-contain rounded-xl"
                        />
                      ) : (
                        <span className="text-4xl">🛍️</span>
                      )}
                    </div>

                    <div className="grid grid-cols-1 grid-rows-4 gap-2">
                      {galeriaGeneral.slice(0, 3).map((imgUrl, idxImg) => (
                        <button
                          key={imgUrl + idxImg}
                          type="button"
                          onClick={() => setForm((prev) => ({ ...prev, imagen_producto: imgUrl }))}
                          className={`h-full min-h-0 w-full rounded-xl border overflow-hidden bg-white p-1 transition ${
                            form.imagen_producto === imgUrl ? 'border-[#e86da0] ring-2 ring-pink-200' : 'border-[#eee3eb]'
                          }`}
                        >
                          <img src={imgUrl} alt="" className="h-full w-full object-cover rounded-lg" />
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => {
                          setUrlGeneralTemporal(form.imagen_producto || '');
                          setMostrarInputUrlGeneral((prev) => !prev);
                        }}
                        className="h-full min-h-0 w-full rounded-xl border border-[#eee3eb] bg-[#faf4f8] flex items-center justify-center text-xs font-black text-[#594653]"
                      >
                        +{Math.max(1, galeriaGeneral.length)}
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <label className="flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[#e7d4de] bg-white hover:bg-[#fff7fb] px-4 py-2.5 text-xs font-extrabold text-[#594653]">
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        disabled={saving}
                        onChange={(e) => {
                          const f = e.target.files ? e.target.files.item(0) : null;
                          if (f) uploadCover(f);
                          e.target.value = '';
                        }}
                      />
                      🖼️ Subir desde galería
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setUrlGeneralTemporal(form.imagen_producto || '');
                        setMostrarInputUrlGeneral((prev) => !prev);
                      }}
                      className="rounded-xl border border-[#e7d4de] bg-white hover:bg-[#fff7fb] px-4 py-2.5 text-xs font-extrabold text-[#594653]"
                    >
                      🔗 Añadir desde URL
                    </button>
                  </div>

                  {mostrarInputUrlGeneral && (
                    <div className="flex gap-2">
                      <input
                        value={urlGeneralTemporal}
                        onChange={(e) => setUrlGeneralTemporal(e.target.value)}
                        placeholder="https://..."
                        className="flex-1 rounded-xl border border-[#eee3eb] px-3 py-2 text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          setForm((prev) => ({ ...prev, imagen_producto: urlGeneralTemporal.trim() }));
                          setMostrarInputUrlGeneral(false);
                        }}
                        className="rounded-xl bg-[#b34c80] px-4 py-2 text-xs font-black text-white"
                      >
                        Aplicar URL
                      </button>
                    </div>
                  )}
                </div>

                <div className="grid gap-3.5 sm:grid-cols-2">
                  <label className="sm:col-span-2">
                    <span className="mb-1 block text-xs font-extrabold text-[#251922]">Nombre del producto *</span>
                    <input value={form.nombre_producto} onChange={(e) => setForm({ ...form, nombre_producto: e.target.value })} className="w-full rounded-xl border border-[#e8dce3] bg-white px-4 py-2.5 text-sm font-medium text-[#251922]" />
                  </label>

                  <label className="sm:col-span-2">
                    <span className="mb-1 block text-xs font-extrabold text-[#251922]">Descripción</span>
                    <textarea value={form.descripcion} onChange={(e) => setForm({ ...form, descripcion: e.target.value })} rows={2} className="w-full rounded-xl border border-[#e8dce3] bg-white px-4 py-2.5 text-sm text-[#251922]" />
                  </label>

                  <label>
                    <span className="mb-1 block text-xs font-extrabold text-[#251922]">Grupo / Idol *</span>
                    <input value={form.grupo} onChange={(e) => setForm({ ...form, grupo: e.target.value })} className="w-full rounded-xl border border-[#e8dce3] bg-white px-4 py-2.5 text-sm font-medium text-[#251922]" />
                  </label>

                  <label>
                    <span className="mb-1 block text-xs font-extrabold text-[#251922]">Categoría *</span>
                    <input value={form.categoria} onChange={(e) => setForm({ ...form, categoria: e.target.value })} placeholder="Ej: Photocards" className="w-full rounded-xl border border-[#e8dce3] bg-white px-4 py-2.5 text-sm font-medium text-[#251922]" />
                  </label>

                  <div className="sm:col-span-2 space-y-1.5">
                    <span className="block text-xs font-extrabold text-[#251922]">Tipo de producto</span>
                    <div className="grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={() => setForm({ ...form, es_set: false })}
                        className={`py-2.5 px-3 rounded-xl border text-xs font-black transition ${
                          !form.es_set
                            ? 'bg-[#fce8f1] border-[#e86da0] text-[#b82556]'
                            : 'bg-white border-[#e8dce3] text-[#594653]'
                        }`}
                      >
                        ♡ Venta simple
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setForm({ ...form, es_set: true });
                          setModalTab('variantes');
                        }}
                        className={`py-2.5 px-3 rounded-xl border text-xs font-black transition ${
                          form.es_set
                            ? 'bg-[#fce8f1] border-[#e86da0] text-[#b82556]'
                            : 'bg-white border-[#e8dce3] text-[#594653]'
                        }`}
                      >
                        ⊞ Set con opciones
                      </button>
                    </div>
                  </div>

                  <label>
                    <span className="mb-1 block text-xs font-extrabold text-[#251922]">Precio base (USD)</span>
                    <input type="number" min="0" step="0.01" value={form.precio} onChange={(e) => setForm({ ...form, precio: e.target.value })} className="w-full rounded-xl border border-[#e8dce3] bg-white px-4 py-2.5 text-sm font-bold text-[#251922]" />
                  </label>

                  <label>
                    <span className="mb-1 block text-xs font-extrabold text-[#251922]">Stock general</span>
                    <input type="number" min="0" step="1" value={form.cantidad_disponible} onChange={(e) => setForm({ ...form, cantidad_disponible: e.target.value })} className="w-full rounded-xl border border-[#e8dce3] bg-white px-4 py-2.5 text-sm font-bold text-[#251922]" />
                  </label>

                  <label>
                    <span className="mb-1 block text-xs font-extrabold text-[#251922]">🏷️ Código Sticker Feria</span>
                    <input value={form.codigo_feria} onChange={(e) => setForm({ ...form, codigo_feria: e.target.value })} placeholder="Ej: PEL-02" className="w-full rounded-xl border border-[#e8dce3] bg-white px-4 py-2.5 text-sm text-[#251922]" />
                  </label>

                  <label>
                    <span className="mb-1 block text-xs font-extrabold text-[#251922]">🎪 Stock para Feria</span>
                    <input type="number" min="0" step="1" value={form.stock_feria} onChange={(e) => setForm({ ...form, stock_feria: e.target.value })} className="w-full rounded-xl border border-[#e8dce3] bg-white px-4 py-2.5 text-sm font-bold text-[#251922]" />
                  </label>

                  <label className="sm:col-span-2">
                    <span className="mb-1 block text-xs font-extrabold text-[#251922]">Integrante(s) generales</span>
                    <input value={form.integrante} onChange={(e) => setForm({ ...form, integrante: e.target.value })} placeholder="Ej: Jake, Jay, Sunghoon, Ni-ki" className="w-full rounded-xl border border-[#e8dce3] bg-white px-4 py-2.5 text-sm text-[#251922]" />
                  </label>
                </div>

                <div className="rounded-2xl border border-[#eee3eb] bg-[#faf7f9] p-3.5 flex items-center justify-between gap-3">
                  <div className="flex items-start gap-2.5">
                    <span className="text-sm font-black text-[#93818d]">ⓘ</span>
                    <div className="text-xs text-[#594653]">
                      <p className="font-black text-[#251922]">Variantes (opciones)</p>
                      <p className="text-[#93818d] mt-0.5">
                        Edita las opciones del set ({variants.length}) en la pestaña Variantes.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setModalTab('variantes')}
                    className="rounded-xl bg-[#fce8f1] border border-[#e86da0] px-3 py-2 text-xs font-black text-[#b82556] shrink-0"
                  >
                    Ir a Variantes →
                  </button>
                </div>
              </div>
            )}

            {modalTab === 'variantes' && (
              <section className="mt-4 space-y-3.5">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-lg font-black text-[#251922]">Variantes / Opciones del set</h3>
                  <button type="button" onClick={addVariant} className="rounded-xl border border-[#e8dce3] bg-white hover:bg-[#fff7fb] px-3.5 py-2 text-xs font-black text-[#251922] shrink-0">
                    + Añadir variante
                  </button>
                </div>

                <div className="space-y-3.5">
                  {variants.map((variant, index) => {
                    const idolsActuales = separarIdols(variant.integrante);
                    return (
                      <div key={index} className="rounded-[20px] border border-[#ece0e7] bg-white p-3 sm:p-4 space-y-3 shadow-sm">
                        <div className="flex items-start gap-3">
                          <div className="w-[76px] h-[76px] sm:w-24 sm:h-24 rounded-xl border border-[#f0e3eb] bg-[#fff1f7] overflow-hidden shrink-0 flex items-center justify-center">
                            {variant.imagen ? (
                              <img
                                src={variant.imagen}
                                alt=""
                                onError={(e) => {
                                  e.currentTarget.style.display = 'none';
                                }}
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <span className="text-xl">✨</span>
                            )}
                          </div>

                          <div className="min-w-0 flex-1 space-y-2">
                            <div className="flex items-center justify-between gap-2">
                              <input
                                value={variant.nombre}
                                onChange={(e) => updateVariant(index, 'nombre', e.target.value)}
                                placeholder="Nombre de la variante *"
                                className="w-full rounded-lg border border-transparent hover:border-[#e8dce3] focus:border-[#e86da0] px-1.5 py-0.5 text-sm font-black text-[#251922] outline-none"
                              />
                              <button type="button" onClick={() => removeVariant(index)} className="text-xs font-bold text-rose-500 shrink-0">Eliminar</button>
                            </div>

                            <div className="flex flex-wrap items-center gap-1.5">
                              {idolsActuales.map((idol) => (
                                <span
                                  key={idol}
                                  className="rounded-md border border-pink-200 bg-[#fff2f8] text-[#b82556] px-2 py-0.5 text-[11px] font-bold inline-flex items-center gap-1"
                                >
                                  {idol}
                                  <button
                                    type="button"
                                    onClick={() => quitarIdolDeVariante(index, idol)}
                                    className="text-[#b82556] hover:text-rose-700 font-black"
                                  >
                                    ×
                                  </button>
                                </span>
                              ))}
                              <input
                                value={nuevoIdolInput[index] || ''}
                                onChange={(e) => setNuevoIdolInput((prev) => ({ ...prev, [index]: e.target.value }))}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    e.preventDefault();
                                    agregarIdolAVariante(index, nuevoIdolInput[index] || '');
                                  }
                                }}
                                placeholder="+ idol"
                                className="w-20 rounded-md border border-dashed border-pink-300 px-2 py-0.5 text-[11px] outline-none"
                              />
                            </div>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
                          <label>
                            <span className="mb-1 block text-[11px] font-bold text-[#7c6a75]">Precio (USD)</span>
                            <input
                              type="number"
                              min="0"
                              step="0.01"
                              value={variant.precio}
                              onChange={(e) => updateVariant(index, 'precio', e.target.value)}
                              className="w-full rounded-xl border border-[#e8dce3] bg-white px-3 py-2.5 text-sm font-semibold text-[#251922] outline-none focus:border-[#e86da0] focus:ring-2 focus:ring-pink-100"
                            />
                          </label>
                          <label>
                            <span className="mb-1 block text-[11px] font-bold text-[#7c6a75]">Stock</span>
                            <input
                              type="number"
                              min="0"
                              step="1"
                              value={variant.stock}
                              onChange={(e) => updateVariant(index, 'stock', e.target.value)}
                              className="w-full rounded-xl border border-[#e8dce3] bg-white px-3 py-2.5 text-sm font-semibold text-[#251922] outline-none focus:border-[#e86da0] focus:ring-2 focus:ring-pink-100"
                            />
                          </label>
                          <label>
                            <span className="mb-1 block text-[11px] font-bold text-[#7c6a75]">🏷️ Código Feria</span>
                            <input
                              value={variant.codigo_feria}
                              onChange={(e) => updateVariant(index, 'codigo_feria', e.target.value)}
                              placeholder="Ej: PC-35"
                              className="w-full rounded-xl border border-pink-200 bg-pink-50/40 px-3 py-2 text-xs font-bold text-[#a4567d]"
                            />
                          </label>
                          <label>
                            <span className="mb-1 block text-[11px] font-bold text-[#7c6a75]">🎪 Stock Feria</span>
                            <input
                              type="number"
                              min="0"
                              step="1"
                              value={variant.stock_feria}
                              onChange={(e) => updateVariant(index, 'stock_feria', e.target.value)}
                              className="w-full rounded-xl border border-[#e8dce3] bg-white px-3 py-2 text-xs font-bold text-[#251922]"
                            />
                          </label>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <label className="flex cursor-pointer items-center justify-center rounded-xl border border-dashed border-[#d9a6bf] bg-[#fff7fb] px-3 py-2 text-xs font-semibold text-[#a64d78]">
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              disabled={saving}
                              onChange={(e) => {
                                const f = e.target.files ? e.target.files.item(0) : null;
                                if (f) uploadVariantImage(index, f);
                                e.target.value = '';
                              }}
                            />
                            ♡ Foto desde galería
                          </label>
                          <input
                            value={variant.imagen}
                            onChange={(e) => updateVariant(index, 'imagen', e.target.value)}
                            placeholder="O pega URL de foto de esta variante..."
                            className="rounded-xl border border-[#e8dce3] px-3 py-2 text-xs"
                          />
                        </div>

                        {idolsActuales.length > 0 && (
                          <p className="text-[11px] font-semibold text-emerald-700">
                            ✓ Incluido en búsquedas de: {idolsActuales.join(', ')}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>

                <div className="rounded-2xl border border-[#eee3eb] bg-[#faf7f9] p-3.5 flex items-start gap-2.5">
                  <span className="text-sm font-black text-[#93818d]">ⓘ</span>
                  <div className="text-xs text-[#594653]">
                    <p className="font-black text-[#251922]">Asociación por idol</p>
                    <p className="text-[#93818d] mt-0.5">
                      Al vincular miembros a cada variante, el producto también aparecerá cuando alguien busque ese idol.
                      {idolsAsociadosProducto.length > 0 && ` Activos: ${idolsAsociadosProducto.join(', ')}.`}
                    </p>
                  </div>
                </div>
              </section>
            )}

            {modalTab === 'inventario' && (
              <section className="mt-5 rounded-2xl border border-[#f0e3eb] bg-[#fffafd] p-4 space-y-4">
                <div className="grid grid-cols-3 gap-2">
                  <div className="rounded-xl sm:rounded-2xl bg-white border border-[#f0e3eb] p-2 sm:p-3 text-center">
                    <p className="text-lg font-black text-zinc-900">{Number(form.cantidad_disponible || 0)}</p>
                    <p className="text-[10px] font-bold uppercase text-zinc-400">Stock total</p>
                  </div>
                  <div className="rounded-xl sm:rounded-2xl bg-white border border-[#f0e3eb] p-2 sm:p-3 text-center">
                    <p className="text-base sm:text-lg font-black text-[#b34c80]">{Number(form.stock_feria || 0)}</p>
                    <p className="text-[10px] font-bold uppercase text-zinc-400">Stock feria</p>
                  </div>
                  <div className="rounded-xl sm:rounded-2xl bg-white border border-[#f0e3eb] p-2 sm:p-3 text-center">
                    <p className="text-base sm:text-lg font-black text-emerald-700">{pedidosBaseProductoEnModal.length}</p>
                    <p className="text-[10px] font-bold uppercase text-zinc-400">Pedidos activos</p>
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <label>
                    <span className="mb-1 block text-xs font-bold">Stock general disponible</span>
                    <input type="number" min="0" step="1" value={form.cantidad_disponible} onChange={(e) => setForm({ ...form, cantidad_disponible: e.target.value })} className="w-full rounded-xl border bg-white px-3.5 py-2.5 text-sm font-bold" />
                  </label>
                  <label>
                    <span className="mb-1 block text-xs font-bold">Stock reservado para feria</span>
                    <input type="number" min="0" step="1" value={form.stock_feria} onChange={(e) => setForm({ ...form, stock_feria: e.target.value })} className="w-full rounded-xl border bg-white px-3.5 py-2.5 text-sm font-bold" />
                  </label>
                </div>
              </section>
            )}

            {modalTab === 'pedidos' && (
              <div className="mt-5 space-y-4">
                <div className="grid grid-cols-4 gap-1.5 sm:gap-2">
                  <div className="rounded-xl sm:rounded-2xl bg-white border border-[#f0e3eb] p-2 sm:p-3 text-center">
                    <p className="text-base sm:text-lg font-black text-[#251922]">{pedidosBaseProductoEnModal.length}</p>
                    <p className="text-[9px] sm:text-[11px] leading-tight font-medium text-[#93818d]">Compras</p>
                  </div>
                  <div className="rounded-xl sm:rounded-2xl bg-white border border-[#f0e3eb] p-2 sm:p-3 text-center">
                    <p className="text-base sm:text-lg font-black text-[#251922]">
                      {pedidosBaseProductoEnModal.reduce((s, p) => s + extraerOpcionYCantidad(p).cantidad, 0)}
                    </p>
                    <p className="text-[9px] sm:text-[11px] leading-tight font-medium text-[#93818d]">Unidades vendidas</p>
                  </div>
                  <div className="rounded-xl sm:rounded-2xl bg-white border border-[#f0e3eb] p-2 sm:p-3 text-center">
                    <p className="text-base sm:text-lg font-black text-[#251922]">{Number(form.cantidad_disponible || 0)}</p>
                    <p className="text-[9px] sm:text-[11px] leading-tight font-medium text-[#93818d]">Stock total</p>
                  </div>
                  <div className="rounded-xl sm:rounded-2xl bg-white border border-[#f0e3eb] p-2 sm:p-3 text-center">
                    <p className="text-base sm:text-lg font-black text-[#b82556]">
                      ${pedidosBaseProductoEnModal.reduce((s, p) => s + Number(p.total_pagar || 0), 0).toFixed(2)}
                    </p>
                    <p className="text-[9px] sm:text-[11px] leading-tight font-medium text-[#93818d]">Ingresos</p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <input
                    value={modalOrderSearch}
                    onChange={(e) => setModalOrderSearch(e.target.value)}
                    placeholder="Buscar comprador, opción o estado..."
                    className="flex-1 rounded-xl border border-[#e8dce3] bg-white px-3.5 py-2.5 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => setMostrarFiltroPedidosModal((prev) => !prev)}
                    className="rounded-xl border border-[#e8dce3] bg-white px-3.5 py-2.5 text-xs font-bold text-[#251922] shrink-0"
                  >
                    ▽ Filtrar
                  </button>
                </div>

                {mostrarFiltroPedidosModal && (
                  <div className="flex flex-wrap gap-1.5">
                    {(['TODOS', 'PAGADO', 'PENDIENTE'] as const).map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setModalOrderEstadoFilter(st)}
                        className={`rounded-full px-3 py-1 text-[11px] font-extrabold ${
                          modalOrderEstadoFilter === st ? 'bg-[#b34c80] text-white' : 'bg-[#f8e8f0] text-[#a4567d]'
                        }`}
                      >
                        {st === 'TODOS' ? 'Todos' : st === 'PAGADO' ? 'Pagado' : 'Pendiente'}
                      </button>
                    ))}
                  </div>
                )}

                {pedidosDelProductoEnModal.length === 0 ? (
                  <p className="text-xs text-zinc-400 py-6 text-center rounded-2xl border border-[#f0e3eb] bg-[#fffafd]">
                    No hay pedidos activos registrados para este producto o set.
                  </p>
                ) : (
                  <div className="overflow-x-auto rounded-2xl border border-[#f0e3eb] bg-white">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-[#f0e3eb] text-[10px] font-black uppercase text-[#93818d]">
                        <tr>
                          <th className="py-2.5 px-3 w-8"></th>
                          <th className="py-2.5 px-3">Comprador</th>
                          <th className="py-2.5 px-3">Opción / Variante</th>
                          <th className="py-2.5 px-3 text-center">Cant.</th>
                          <th className="py-2.5 px-3 text-right">Estado</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#f6ecf1]">
                        {pedidosDelProductoEnModal.map((ped) => {
                          const cli = resolverInfoCliente(ped);
                          const { opcion, cantidad } = extraerOpcionYCantidad(ped);
                          const checked = selectedOrderIds.includes(String(ped.id));
                          const esPagado = ped.estado_pago === 'Pagado';
                          return (
                            <tr
                              key={ped.id}
                              onClick={() => toggleSelectOrder(String(ped.id))}
                              className={`cursor-pointer transition ${checked ? 'bg-[#fff2f8]' : 'hover:bg-[#fffafd]'}`}
                            >
                              <td className="py-2.5 px-3">
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() => {}}
                                  className="rounded border-pink-300 text-[#b34c80]"
                                />
                              </td>
                              <td className="py-2.5 px-3 font-extrabold text-[#251922]">{cli.nombre}</td>
                              <td className="py-2.5 px-3">
                                <span className="font-bold text-[#251922] block">{opcion}</span>
                                <span className="text-[11px] font-semibold text-[#93818d]">
                                  ${Number(ped.total_pagar || 0).toFixed(2)} USD
                                </span>
                              </td>
                              <td className="py-2.5 px-3 text-center font-extrabold text-[#251922]">{cantidad}</td>
                              <td className="py-2.5 px-3 text-right">
                                <span
                                  className={`inline-block rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                                    esPagado
                                      ? 'bg-emerald-100 text-emerald-700'
                                      : 'bg-amber-100 text-amber-800'
                                  }`}
                                >
                                  {esPagado ? 'Pagado' : 'Pendiente'}
                                </span>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}

                <div className="space-y-3 pt-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="text-sm font-black text-[#251922]">Acciones del pedido</h4>
                    <div className="flex items-center gap-1.5 text-xs">
                      <span className="text-[11px] text-[#93818d]">Unidades:</span>
                      <input
                        type="number"
                        min="1"
                        step="1"
                        value={ajusteStockManual}
                        onChange={(e) => setAjusteStockManual(e.target.value)}
                        className="w-16 rounded-lg border border-[#e8dce3] bg-white px-2 py-1 text-center text-xs font-black"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-1.5 sm:gap-2.5">
                    <button
                      type="button"
                      disabled={saving || pedidosSeleccionadosEnModal.length === 0}
                      onClick={() => {
                        const target = pedidosSeleccionadosEnModal[0];
                        if (!target) return;
                        const cli = resolverInfoCliente(target);
                        quitarPedidoShop(target, cli.nombre, false);
                      }}
                      className="min-w-0 rounded-xl sm:rounded-2xl border border-rose-200 bg-rose-50/60 hover:bg-rose-100/70 disabled:opacity-45 p-2 sm:p-3.5 text-left transition"
                    >
                      <p className="text-[10px] sm:text-xs font-black text-rose-600 leading-tight">🗑️ Cancelar claim</p>
                      <p className="block text-[9px] sm:text-[11px] leading-snug text-rose-600/80 mt-0.5">
                        Anula la compra del joiner y libera el stock.
                      </p>
                    </button>

                    <button
                      type="button"
                      disabled={saving || pedidosSeleccionadosEnModal.length === 0}
                      onClick={() => {
                        const target = pedidosSeleccionadosEnModal[0];
                        if (!target) return;
                        const cli = resolverInfoCliente(target);
                        quitarPedidoShop(target, cli.nombre, true);
                      }}
                      className="min-w-0 rounded-xl sm:rounded-2xl border border-emerald-200 bg-emerald-50/60 hover:bg-emerald-100/70 disabled:opacity-45 p-2 sm:p-3.5 text-left transition"
                    >
                      <p className="text-[10px] sm:text-xs font-black text-emerald-700 leading-tight">↩️ Liberar stock</p>
                      <p className="block text-[9px] sm:text-[11px] leading-snug text-emerald-700/80 mt-0.5">
                        Restaura el stock de la compra seleccionada.
                      </p>
                    </button>

                    <button
                      type="button"
                      disabled={saving || !editing}
                      onClick={() => {
                        const qty = Math.max(1, Math.floor(Number(ajusteStockManual || 1)));
                        devolverStockManualEnEditor(qty);
                      }}
                      className="min-w-0 rounded-xl sm:rounded-2xl border border-sky-200 bg-sky-50/60 hover:bg-sky-100/70 disabled:opacity-45 p-2 sm:p-3.5 text-left transition"
                    >
                      <p className="text-[10px] sm:text-xs font-black text-sky-800 leading-tight">📦 Devolver stock</p>
                      <p className="block text-[9px] sm:text-[11px] leading-snug text-sky-700/80 mt-0.5">
                        Ajusta manualmente el inventario (+/- unidades).
                      </p>
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => setMostrarHistorialModal((prev) => !prev)}
                    className="w-full rounded-2xl border border-[#ece0e7] bg-white hover:bg-[#fffafd] px-4 py-3 flex items-center justify-between text-xs font-extrabold text-[#251922]"
                  >
                    <span>🕒 Ver historial de cambios</span>
                    <span>›</span>
                  </button>

                  {mostrarHistorialModal && (
                    <div className="rounded-2xl border border-[#f0e3eb] bg-[#fffafd] p-3 text-xs space-y-1.5">
                      {pedidosBaseProductoEnModal.map((p) => {
                        const cli = resolverInfoCliente(p);
                        const { opcion, cantidad } = extraerOpcionYCantidad(p);
                        return (
                          <div key={p.id} className="flex justify-between text-[11px] text-[#594653]">
                            <span>{cli.nombre} — {opcion} (x{cantidad})</span>
                            <span className="font-bold">{p.estado_pago || 'Pendiente'}</span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            )}

            <div className="sticky bottom-0 -mx-3 mt-6 flex justify-end gap-2 border-t border-[#f1e5ec] bg-white px-3 pt-3 sm:static sm:mx-0 sm:border-0 sm:px-0 sm:pt-0">
              <button onClick={() => setShowForm(false)} disabled={saving} className="rounded-xl border border-[#eee3eb] px-5 py-3 text-sm font-bold">Cancelar</button>
              <button onClick={saveProduct} disabled={saving} className="rounded-xl bg-[#b34c80] px-5 py-3 text-sm font-black text-white disabled:opacity-50">
                {saving ? 'Guardando…' : editing ? 'Guardar cambios' : 'Agregar producto'}
              </button>
            </div>
          </div>
        </div>
      )}
      <ShopCompradoresModal
        producto={productoCompradores}
        onClose={() => setProductoCompradores(null)}
      />
    </main>
  );
}
