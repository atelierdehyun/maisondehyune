'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { firebaseAuth } from '@/lib/firebaseClient';

type ProofRecord = {
  id: string;
  owner_email: string;
  payer_name?: string | null;
  scope?: string;
  go_title?: string | null;
  items_detalle?: any[];
  amount: number;
  status: string;
  created_at?: string;
  payment_date?: string;
  reference?: string;
  late_fee?: number;
  storage_path?: string;
};

type ItemPagable = {
  key: string;
  origen: 'GO' | 'SHOP';
  tituloGrupo: string;
  nombre: string;
  detalle: string;
  cantidad: number;
  total: number;
  abonadoPrevio: number;
  imagenUrl: string | null;
  claimKey?: string;
  pedidoId?: any;
  userEmail: string;
};

function normalizarTelefonoEc(tel?: string | null): string {
  const digitos = String(tel || '').replace(/\D/g, '');
  if (!digitos) return '';
  if (digitos.startsWith('593')) return digitos;
  if (digitos.startsWith('0') && digitos.length === 10) return '593' + digitos.slice(1);
  if (digitos.length === 9) return '593' + digitos;
  return digitos;
}

export default function PagosAdminPage() {
  const [cargando, setCargando] = useState(true);
  const [procesando, setProcesando] = useState(false);
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');

  const [proofs, setProofs] = useState<ProofRecord[]>([]);
  const [perfiles, setPerfiles] = useState<any[]>([]);
  const [gos, setGos] = useState<any[]>([]);
  const [productosGo, setProductosGo] = useState<any[]>([]);
  const [seguimientos, setSeguimientos] = useState<any[]>([]);
  const [pedidosShop, setPedidosShop] = useState<any[]>([]);
  const [productosShop, setProductosShop] = useState<any[]>([]);

  const [tabEstado, setTabEstado] = useState<'pendientes' | 'verificados' | 'rechazados' | 'todos'>('pendientes');
  const [filtroTipo, setFiltroTipo] = useState<'TODOS' | 'SHOP' | 'GO'>('TODOS');
  const [orden, setOrden] = useState<'recientes' | 'antiguos'>('recientes');
  const [busqueda, setBusqueda] = useState('');

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [itemsSeleccionados, setItemsSeleccionados] = useState<Record<string, boolean>>({});
  const [montoRecibidoInput, setMontoRecibidoInput] = useState<string>('0');

  const [fotoModalUrl, setFotoModalUrl] = useState<string | null>(null);
  const [cargandoFoto, setCargandoFoto] = useState(false);

  const [modalManual, setModalManual] = useState(false);
  const [manualEmail, setManualEmail] = useState('');
  const [manualMonto, setManualMonto] = useState('');
  const [manualNota, setManualNota] = useState('');

  const getToken = useCallback(async () => {
    await firebaseAuth.authStateReady();
    const token = await firebaseAuth.currentUser?.getIdToken();
    if (!token) throw new Error('Inicia sesión como administradora.');
    return token;
  }, []);

  const cargarTodo = useCallback(async () => {
    setCargando(true);
    setError('');
    try {
      const token = await getToken();
      const headers = { Authorization: `Bearer ${token}` };
      const [rOps, rPerf, rGos, rProdsGo, rSegs, rPeds, rProdsShop] = await Promise.all([
        fetch('/api/admin/operations?collections=comprobantes_pago&limit=300', { headers, cache: 'no-store' }),
        fetch('/api/data/perfiles_joiners', { headers, cache: 'no-store' }),
        fetch('/api/data/gos', { headers, cache: 'no-store' }),
        fetch('/api/data/productos', { headers, cache: 'no-store' }),
        fetch('/api/data/seguimiento_claims', { headers, cache: 'no-store' }),
        fetch('/api/data/pedidos', { headers, cache: 'no-store' }),
        fetch('/api/data/tienda_productos', { headers, cache: 'no-store' }),
      ]);
                const opsData = await rOps.json().catch(() => ({}));
      const extraerComprobantes = (obj: any): ProofRecord[] => {
        if (Array.isArray(obj)) return obj;
        if (!obj || typeof obj !== 'object') return [];
        if (Array.isArray(obj.comprobantes_pago)) return obj.comprobantes_pago;
        if (Array.isArray(obj.data)) return obj.data;
        if (obj.data && Array.isArray(obj.data.comprobantes_pago)) return obj.data.comprobantes_pago;
        if (obj.collections && Array.isArray(obj.collections.comprobantes_pago)) return obj.collections.comprobantes_pago;
        if (obj.results && Array.isArray(obj.results.comprobantes_pago)) return obj.results.comprobantes_pago;
        for (const val of Object.values(obj)) {
          if (Array.isArray(val) && val.length > 0 && (val[0] as any)?.owner_email) return val as ProofRecord[];
          if (val && typeof val === 'object' && Array.isArray((val as any).comprobantes_pago)) {
            return (val as any).comprobantes_pago;
          }
        }
        return [];
      };
      let listaComps = extraerComprobantes(opsData);
      if (listaComps.length === 0) {
        const rDirect = await fetch('/api/data/comprobantes_pago', { headers, cache: 'no-store' });
        const jDirect = await rDirect.json().catch(() => ({}));
        if (Array.isArray(jDirect?.data)) listaComps = jDirect.data;
      }
      setProofs(listaComps);

      setPerfiles((await rPerf.json().catch(() => ({})))?.data || []);
      setGos((await rGos.json().catch(() => ({})))?.data || []);
      setProductosGo((await rProdsGo.json().catch(() => ({})))?.data || []);
      setSeguimientos((await rSegs.json().catch(() => ({})))?.data || []);
      setPedidosShop((await rPeds.json().catch(() => ({})))?.data || []);
      setProductosShop((await rProdsShop.json().catch(() => ({})))?.data || []);
    } catch (err: any) {
      setError(err?.message || 'Error al cargar comprobantes.');
    } finally {
      setCargando(false);
    }
  }, [getToken]);

  useEffect(() => {
    cargarTodo();
  }, [cargarTodo]);
  const obtenerPerfil = useCallback(
    (email: string, fallbackName?: string | null) => {
      const mail = String(email || '').toLowerCase().trim();
      const pf = perfiles.find((p) => String(p.user_email || '').toLowerCase().trim() === mail);
      const nombre = pf?.nombre_completo || fallbackName || mail.split('@').at(0) || 'Joiner';
      const ig = pf?.usuario_red ? `@${String(pf.usuario_red).replace(/^@/, '')}` : '';
      const telefono = pf?.telefono || '';
      const iniciales = nombre.split(' ').slice(0, 2).map((w: string) => w.charAt(0).toUpperCase()).join('') || 'JN';
      return { mail, nombre, ig, telefono, iniciales };
    },
    [perfiles]
  );

  const esPendiente = (st?: string) => {
    const s = String(st || '').toLowerCase();
    return !s.includes('verific') && !s.includes('rechaz');
  };
  const esVerificado = (st?: string) => String(st || '').toLowerCase().includes('verific');
  const esRechazado = (st?: string) => String(st || '').toLowerCase().includes('rechaz');

  const conteos = useMemo(() => {
    let pendientes = 0;
    let verificados = 0;
    let rechazados = 0;
    proofs.forEach((p) => {
      if (esVerificado(p.status)) verificados++;
      else if (esRechazado(p.status)) rechazados++;
      else pendientes++;
    });
    return { pendientes, verificados, rechazados, todos: proofs.length };
  }, [proofs]);

  const posiblesDuplicados = useMemo(() => {
    const dupIds = new Set<string>();
    const mapa = new Map<string, string>();
    proofs.forEach((p) => {
      const dia = String(p.created_at || '').slice(0, 10);
      const llave = `${String(p.owner_email || '').toLowerCase()}|${Number(p.amount || 0).toFixed(2)}|${dia}`;
      if (mapa.has(llave)) {
        dupIds.add(mapa.get(llave)!);
        dupIds.add(p.id);
      } else {
        mapa.set(llave, p.id);
      }
    });
    return dupIds;
  }, [proofs]);

  const proofsFiltrados = useMemo(() => {
    return proofs
      .filter((p) => {
        if (tabEstado === 'pendientes' && !esPendiente(p.status)) return false;
        if (tabEstado === 'verificados' && !esVerificado(p.status)) return false;
        if (tabEstado === 'rechazados' && !esRechazado(p.status)) return false;
        const sc = String(p.scope || 'GO').toUpperCase();
        if (filtroTipo === 'SHOP' && sc === 'GO') return false;
        if (filtroTipo === 'GO' && sc === 'SHOP') return false;
        if (busqueda.trim()) {
          const q = busqueda.toLowerCase().trim();
          const pf = obtenerPerfil(p.owner_email, p.payer_name);
          const texto = [pf.nombre, pf.mail, pf.ig, p.go_title, ...(p.items_detalle || []).map((i: any) => JSON.stringify(i))].filter(Boolean).join(' ').toLowerCase();
          if (!texto.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const cmp = String(a.created_at || '').localeCompare(String(b.created_at || ''));
        return orden === 'recientes' ? -cmp : cmp;
      });
  }, [proofs, tabEstado, filtroTipo, busqueda, orden, obtenerPerfil]);

  const proofActivo = useMemo(
    () => proofsFiltrados.find((p) => p.id === selectedId) || proofsFiltrados.at(0) || null,
    [proofsFiltrados, selectedId]
  );

  const itemsDelProofActivo: ItemPagable[] = useMemo(() => {
    if (!proofActivo) return [];
    const mail = String(proofActivo.owner_email || '').toLowerCase().trim();
    const resultado: ItemPagable[] = [];
    const mapaGos: Record<string, string> = {};
    gos.forEach((g) => { mapaGos[String(g.id)] = g.title || 'Group Order'; });

    productosGo.forEach((prod) => {
      const claims = prod?.claims_integrantes || {};
      Object.entries(claims).forEach(([slot, raw]: [string, any]) => {
        let qty = 0;
        if (typeof raw === 'string' && raw.toLowerCase().trim() === mail) qty = 1;
        else if (raw && typeof raw === 'object' && Number(raw[mail] || 0) > 0) qty = Number(raw[mail]);
        if (qty <= 0) return;
        const claimKey = `${prod.id}-${slot}`;
        const seg = seguimientos.find((s) => s.claim_key === claimKey && String(s.user_email || '').toLowerCase().trim() === mail);
        if (seg?.estado_confirmacion === 'Cancelado') return;
        const total = Number(prod.precio || 0) * qty;
        const abonado = seg?.estado_pago === 'Pagado' ? total : Number(seg?.monto_abonado || 0);
        if (abonado >= total && esPendiente(proofActivo.status)) return;
        resultado.push({
          key: `go:${claimKey}`,
          origen: 'GO',
          tituloGrupo: mapaGos[String(prod.go_id)] || 'Group Order',
          nombre: prod.nombre_producto || 'Artículo GO',
          detalle: slot,
          cantidad: qty,
          total,
          abonadoPrevio: abonado,
          imagenUrl: prod.imagen_producto || null,
          claimKey,
          userEmail: mail,
        });
      });
    });

    pedidosShop.forEach((ped) => {
      if (String(ped.user_email || '').toLowerCase().trim() !== mail) return;
      if (String(ped.tipo_servicio || '').toUpperCase() !== 'SHOP') return;
      if (ped.estado_confirmacion === 'Cancelado') return;
      const total = Number(ped.total_pagar || 0);
      const abonado = ped.estado_pago === 'Pagado' ? total : Number(ped.monto_abonado || 0);
      if (abonado >= total && esPendiente(proofActivo.status)) return;
      const rawProd = String(ped.producto_nombre || '').replace(/^\d+x\s*/i, '');
      const baseNom = rawProd.split('[').at(0)?.split('(').at(0)?.trim().toLowerCase() || '';
      const prodCat = productosShop.find((it) => String(it.nombre_producto || '').trim().toLowerCase() === baseNom);
      resultado.push({
        key: `shop:${ped.id}`,
        origen: 'SHOP',
        tituloGrupo: prodCat?.grupo ? `Tienda: ${prodCat.grupo}` : 'Tienda / Shop',
        nombre: ped.producto_nombre || 'Artículo Tienda',
        detalle: ped.detalles || 'Shop',
        cantidad: 1,
        total,
        abonadoPrevio: abonado,
        imagenUrl: prodCat?.imagen_producto || null,
        pedidoId: ped.id,
        userEmail: mail,
      });
    });

    return resultado;
  }, [proofActivo, gos, productosGo, seguimientos, pedidosShop, productosShop]);
        useEffect(() => {
    if (!proofActivo) return;
    const monto = Number(proofActivo.amount || 0);
    setMontoRecibidoInput(String(monto.toFixed(2)));
    const detalleKeys = new Set(
      (proofActivo.items_detalle || [])
        .map((d: any) => String(d.claimKey || d.claim_key || d.pedidoId || d.key || ''))
        .filter(Boolean)
    );
    const refTexto = String(proofActivo.go_title || '').toLowerCase().trim();
    const scopeProof = String(proofActivo.scope || '').toUpperCase();
    const sel: Record<string, boolean> = {};

    if (detalleKeys.size > 0) {
      itemsDelProofActivo.forEach((it) => {
        sel[it.key] =
          detalleKeys.has(it.claimKey || '') ||
          detalleKeys.has(String(it.pedidoId || '')) ||
          detalleKeys.has(it.key);
      });
    } else {
      const ordenados = [...itemsDelProofActivo].sort((a, b) => {
        const aScope = scopeProof === 'SHOP' ? (a.origen === 'SHOP' ? 2 : 0) : scopeProof === 'GO' ? (a.origen === 'GO' ? 2 : 0) : 1;
        const bScope = scopeProof === 'SHOP' ? (b.origen === 'SHOP' ? 2 : 0) : scopeProof === 'GO' ? (b.origen === 'GO' ? 2 : 0) : 1;
        const aMatch = refTexto && (refTexto.includes(a.tituloGrupo.toLowerCase()) || refTexto.includes(a.nombre.toLowerCase())) ? 1 : 0;
        const bMatch = refTexto && (refTexto.includes(b.tituloGrupo.toLowerCase()) || refTexto.includes(b.nombre.toLowerCase())) ? 1 : 0;
        return (bScope + bMatch) - (aScope + aMatch);
      });
      let acumulado = 0;
      ordenados.forEach((it) => {
        const falta = Math.max(0, it.total - it.abonadoPrevio);
        const coincideCanal =
          scopeProof === 'SHOP' ? it.origen === 'SHOP' : scopeProof === 'GO' ? it.origen === 'GO' : true;
        const coincideTexto =
          !refTexto ||
          scopeProof === 'SHOP' ||
          refTexto.includes(it.tituloGrupo.toLowerCase()) ||
          it.tituloGrupo.toLowerCase().includes(refTexto) ||
          refTexto.includes(it.nombre.toLowerCase());

        if (coincideCanal && coincideTexto && acumulado + falta <= monto + 0.05) {
          sel[it.key] = true;
          acumulado += falta;
        } else {
          sel[it.key] = false;
        }
      });
    }
    setItemsSeleccionados(sel);
  }, [proofActivo?.id]);



  const eliminarComprobanteDuplicado = async (proofId: string) => {
    if (!window.confirm('¿Eliminar este comprobante definitivamente? Esta acción no se puede deshacer.')) return;
    setProcesando(true);
    try {
      const token = await getToken();
      const response = await fetch('/api/proofs?id=' + encodeURIComponent(proofId), {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || `HTTP ${response.status}`);
      setAviso('🗑️ Comprobante eliminado.');
      await cargarTodo();
    } catch {
      setError('No se pudo eliminar el comprobante.');
    } finally {
      setProcesando(false);
    }
  };


  const abrirFotoComprobante = async (proofId: string) => {
    setCargandoFoto(true);
    setError('');
    try {
      const token = await getToken();
      const res = await fetch('/api/proofs?id=' + encodeURIComponent(proofId), { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' });
      const json = await res.json();
      if (!res.ok || !json.url) throw new Error(json.error || 'No se pudo abrir la foto del comprobante.');
      setFotoModalUrl(json.url);
    } catch (err: any) {
      setError(err?.message || 'Error al abrir comprobante.');
    } finally {
      setCargandoFoto(false);
    }
  };

  const procesarVerificacion = async (nuevoEstado: 'Verificado' | 'Rechazado') => {
    if (!proofActivo) return;
    setProcesando(true);
    setError('');
    setAviso('');
    try {
      const token = await getToken();
      const headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` };
      const resProof = await fetch('/api/proofs', {
        method: 'PATCH',
        headers,
        body: JSON.stringify({ id: proofActivo.id, status: nuevoEstado, skipAutoCredit: true }),
      });
      if (!resProof.ok) throw new Error('No se pudo actualizar el estado del comprobante.');

      if (nuevoEstado === 'Verificado') {
        // El total transferido incluye la mora. Solo el principal se acredita
        // contra los artículos para no descontar dos veces la penalidad.
        let saldoDisponible = pagoPrincipalNum;
        const elegidos = itemsDelProofActivo.filter((it) => itemsSeleccionados[it.key]);
        for (const it of elegidos) {
          const faltaItem = Math.max(0, it.total - it.abonadoPrevio);
          const aplicar = Math.min(faltaItem, saldoDisponible);
          saldoDisponible = Math.max(0, Number((saldoDisponible - aplicar).toFixed(2)));
          const nuevoAbonado = Number((it.abonadoPrevio + aplicar).toFixed(2));
          const pagadoCompleto = nuevoAbonado >= it.total - 0.01;
          if (it.origen === 'GO' && it.claimKey) {
            await fetch('/api/data/seguimiento_claims', {
              method: 'POST',
              headers,
              body: JSON.stringify({
                action: 'upsert',
                records: [{ claim_key: it.claimKey, user_email: it.userEmail, monto_abonado: nuevoAbonado, estado_pago: pagadoCompleto ? 'Pagado' : nuevoAbonado > 0 ? 'Abonado' : 'Sin pagar', ...(pagadoCompleto ? { fecha_pago: (proofActivo as any).payment_date || new Date().toISOString().slice(0, 10) } : {}) }],
              }),
            });
          } else if (it.origen === 'SHOP' && it.pedidoId !== undefined) {
            await fetch('/api/data/pedidos', {
              method: 'PATCH',
              headers,
              body: JSON.stringify({
                filters: [['id', it.pedidoId]],
                values: { monto_abonado: nuevoAbonado, estado_pago: pagadoCompleto ? 'Pagado' : nuevoAbonado > 0 ? 'Abonado' : 'Sin pagar', ...(pagadoCompleto ? { fecha_pago: (proofActivo as any).payment_date || new Date().toISOString().slice(0, 10) } : {}) },
              }),
            });
          }
        }
      }
      setAviso(nuevoEstado === 'Verificado' ? '✅ ¡Pago verificado y acreditado!' : '❌ Comprobante marcado como rechazado.');
      await cargarTodo();
    } catch (err: any) {
      setError(err?.message || 'Error al procesar el pago.');
    } finally {
      setProcesando(false);
    }
  };

  const registrarPagoManual = async () => {
    const mail = manualEmail.toLowerCase().trim();
    const monto = Number(manualMonto || 0);
    if (!mail || monto <= 0) {
      setError('Selecciona una clienta e ingresa un monto válido.');
      return;
    }
    setProcesando(true);
    setError('');
    try {
      const token = await getToken();
      const headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` };
      let saldo = monto;
      for (const ped of pedidosShop) {
        if (saldo <= 0) break;
        if (String(ped.user_email || '').toLowerCase().trim() !== mail || ped.estado_confirmacion === 'Cancelado' || ped.estado_pago === 'Pagado') continue;
        const tot = Number(ped.total_pagar || 0);
        const prev = Number(ped.monto_abonado || 0);
        const falta = Math.max(0, tot - prev);
        if (falta <= 0) continue;
        const aplicar = Math.min(falta, saldo);
        saldo = Number((saldo - aplicar).toFixed(2));
        const nuevo = Number((prev + aplicar).toFixed(2));
        await fetch('/api/data/pedidos', {
          method: 'PATCH',
          headers,
          body: JSON.stringify({ filters: [['id', ped.id]], values: { monto_abonado: nuevo, estado_pago: nuevo >= tot - 0.01 ? 'Pagado' : 'Abonado' } }),
        });
      }
      for (const prod of productosGo) {
        if (saldo <= 0) break;
        const claims = prod?.claims_integrantes || {};
        for (const [slot, raw] of Object.entries(claims)) {
          if (saldo <= 0) break;
          let qty = 0;
          if (typeof raw === 'string' && raw.toLowerCase().trim() === mail) qty = 1;
          else if (raw && typeof raw === 'object' && Number((raw as any)[mail] || 0) > 0) qty = Number((raw as any)[mail]);
          if (qty <= 0) continue;
          const claimKey = `${prod.id}-${slot}`;
          const seg = seguimientos.find((s) => s.claim_key === claimKey && String(s.user_email || '').toLowerCase().trim() === mail);
          if (seg?.estado_confirmacion === 'Cancelado' || seg?.estado_pago === 'Pagado') continue;
          const tot = Number(prod.precio || 0) * qty;
          const prev = Number(seg?.monto_abonado || 0);
          const falta = Math.max(0, tot - prev);
          if (falta <= 0) continue;
          const aplicar = Math.min(falta, saldo);
          saldo = Number((saldo - aplicar).toFixed(2));
          const nuevo = Number((prev + aplicar).toFixed(2));
          await fetch('/api/data/seguimiento_claims', {
            method: 'POST',
            headers,
            body: JSON.stringify({
              action: 'upsert',
              records: [{ claim_key: claimKey, user_email: mail, monto_abonado: nuevo, estado_pago: nuevo >= tot - 0.01 ? 'Pagado' : 'Abonado' }],
            }),
          });
        }
      }
      setModalManual(false);
      setManualEmail('');
      setManualMonto('');
      setManualNota('');
      setAviso(`✅ Pago manual de $${monto.toFixed(2)} acreditado correctamente.`);
      await cargarTodo();
    } catch (err: any) {
      setError(err?.message || 'Error al registrar pago manual.');
    } finally {
      setProcesando(false);
    }
  };
  const subtotalSeleccionado = itemsDelProofActivo
    .filter((it) => itemsSeleccionados[it.key])
    .reduce((sum, it) => sum + Math.max(0, it.total - it.abonadoPrevio), 0);
  const pagoRecibidoNum = Math.max(0, Number(montoRecibidoInput || 0));
  const moraRecibidaNum = Math.max(0, Number(proofActivo?.late_fee || 0));
  const pagoPrincipalNum = Math.max(0, pagoRecibidoNum - moraRecibidaNum);
  const saldoPendienteCalc = Math.max(0, subtotalSeleccionado - pagoPrincipalNum);

  const perfilActivo = proofActivo ? obtenerPerfil(proofActivo.owner_email, proofActivo.payer_name) : null;
  const wspActivo = perfilActivo ? normalizarTelefonoEc(perfilActivo.telefono) : '';

  return (
    <div className="min-h-screen bg-[#fdf7fa] text-[#4f3d49] flex flex-col lg:flex-row">
      <aside className="w-full lg:w-60 shrink-0 border-b lg:border-b-0 lg:border-r border-[#EEE6EB] bg-white px-5 py-5 flex flex-col justify-between">
        <div>
          <div className="mb-6">
            <p className="font-serif text-xl font-black tracking-tight text-[#493843]">maison de hyune <span className="text-[#d685ad]">✦</span></p>
            <p className="text-[10px] font-black uppercase tracking-[.22em] text-[#b16d90]">admin</p>
          </div>
          <nav className="flex lg:flex-col gap-1.5 overflow-x-auto pb-1 lg:pb-0 text-xs font-extrabold">
            <Link href="/admin" className="flex items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-[#7a6773] hover:bg-[#F8F6F7] shrink-0">
              <span>🏠</span> Inicio
            </Link>
            <Link href="/admin/shop" className="flex items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-[#7a6773] hover:bg-[#F8F6F7] shrink-0">
              <span>🛍️</span> Tienda
            </Link>
            <Link href="/admin/gos" className="flex items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-[#7a6773] hover:bg-[#F8F6F7] shrink-0">
              <span>📦</span> GOs
            </Link>
            <div className="flex items-center gap-2.5 rounded-xl bg-[#faeaf2] px-3.5 py-2.5 text-[#a4567d] shrink-0">
              <span>💳</span> Pagos
            </div>
          </nav>
        </div>
        <div className="hidden lg:flex items-center gap-2.5 border-t border-[#f4e8ef] pt-4 text-xs">
          <span className="grid h-9 w-9 place-items-center rounded-full bg-[#F9EDF2] font-black text-[#a4567d]">MH</span>
          <div>
            <p className="font-black text-[#493843]">Admin</p>
            <p className="text-[10px] text-[#9a8793]">maison de hyune</p>
          </div>
        </div>
      </aside>

      <main className="flex-1 px-4 py-6 sm:px-7">
        <div className="mx-auto max-w-6xl space-y-5">
          <header className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-2xl font-black text-[#493843] sm:text-3xl">Pagos</h1>
              <p className="text-xs text-[#8f7b87]">Verifica y gestiona los comprobantes de Tienda y GOs</p>
            </div>
            <div className="flex gap-2">
              <button type="button" onClick={cargarTodo} disabled={cargando} className="rounded-xl border border-[#ebd8e3] bg-white px-3.5 py-2 text-xs font-extrabold text-[#8f7b87] hover:bg-[#F8F6F7]">
                {cargando ? 'Cargando…' : '↻ Actualizar'}
              </button>
              <button type="button" onClick={() => setModalManual(true)} className="rounded-xl bg-[#b85d8a] px-4 py-2 text-xs font-extrabold text-white shadow-sm hover:bg-[#a34d78]">
                + Registrar pago manual
              </button>
            </div>
          </header>

          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => setTabEstado('pendientes')} className={`rounded-full px-4 py-2 text-xs font-extrabold transition ${tabEstado === 'pendientes' ? 'bg-[#b85d8a] text-white shadow-sm' : 'bg-white border border-[#EEE6EB] text-[#7a6773]'}`}>
              Por verificar ({conteos.pendientes})
            </button>
            <button type="button" onClick={() => setTabEstado('verificados')} className={`rounded-full px-4 py-2 text-xs font-extrabold transition ${tabEstado === 'verificados' ? 'bg-[#b85d8a] text-white shadow-sm' : 'bg-white border border-[#EEE6EB] text-[#7a6773]'}`}>
              Verificados ({conteos.verificados})
            </button>
            <button type="button" onClick={() => setTabEstado('rechazados')} className={`rounded-full px-4 py-2 text-xs font-extrabold transition ${tabEstado === 'rechazados' ? 'bg-[#b85d8a] text-white shadow-sm' : 'bg-white border border-[#EEE6EB] text-[#7a6773]'}`}>
              Rechazados ({conteos.rechazados})
            </button>
            <button type="button" onClick={() => setTabEstado('todos')} className={`rounded-full px-4 py-2 text-xs font-extrabold transition ${tabEstado === 'todos' ? 'bg-[#b85d8a] text-white shadow-sm' : 'bg-white border border-[#EEE6EB] text-[#7a6773]'}`}>
              Todos ({conteos.todos})
            </button>
          </div>

          <div className="flex flex-wrap gap-2.5">
            <input
              type="text"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              placeholder="🔍 Buscar por cliente, GO o pedido..."
              className="flex-1 min-w-[220px] rounded-2xl border border-[#EEE6EB] bg-white px-4 py-2.5 text-xs outline-none focus:border-[#b85d8a]"
            />
            <select value={filtroTipo} onChange={(e) => setFiltroTipo(e.target.value as any)} className="rounded-2xl border border-[#EEE6EB] bg-white px-3.5 py-2.5 text-xs font-bold text-[#6e5b67]">
              <option value="TODOS">Todos los tipos</option>
              <option value="SHOP">Solo Tienda / Shop</option>
              <option value="GO">Solo Group Orders</option>
            </select>
            <select value={orden} onChange={(e) => setOrden(e.target.value as any)} className="rounded-2xl border border-[#EEE6EB] bg-white px-3.5 py-2.5 text-xs font-bold text-[#6e5b67]">
              <option value="recientes">Más recientes</option>
              <option value="antiguos">Más antiguos</option>
            </select>
          </div>

          {error && <div className="rounded-2xl border border-rose-200 bg-rose-50 p-3 text-xs font-bold text-rose-700">{error}</div>}
          {aviso && <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-3 text-xs font-bold text-emerald-800">{aviso}</div>}

          <div className="grid gap-5 lg:grid-cols-12 items-start">
            <div className="lg:col-span-5 space-y-2.5 max-h-[75vh] overflow-y-auto pr-1">
              {proofsFiltrados.length === 0 ? (
                <div className="rounded-3xl border border-[#EEE6EB] bg-white p-8 text-center text-xs text-[#9a8793]">
                  No hay comprobantes en esta vista.
                </div>
              ) : (
                proofsFiltrados.map((p) => {
                  const pf = obtenerPerfil(p.owner_email, p.payer_name);
                  const activo = proofActivo?.id === p.id;
                  const esDup = posiblesDuplicados.has(p.id);
                  const sc = String(p.scope || 'GO').toUpperCase();
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setSelectedId(p.id)}
                      className={`w-full text-left rounded-2xl border p-3.5 transition ${activo ? 'border-[#b85d8a] bg-[#FFF9FB] shadow-sm' : 'border-[#EEE6EB] bg-white hover:bg-[#FFFFFF]'}`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#F9EDF2] text-xs font-black text-[#a4567d]">{pf.iniciales}</span>
                          <div className="min-w-0">
                            <p className="text-xs font-black text-[#493843] truncate">{pf.nombre}</p>
                            <div className="mt-1 flex flex-wrap gap-1">
                              {(sc === 'SHOP' || sc === 'MIXTO') && <span className="rounded bg-pink-50 px-1.5 py-0.5 text-[9px] font-extrabold text-[#b34c80]">🛍️ Tienda</span>}
                              {(sc === 'GO' || sc === 'MIXTO') && <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[9px] font-extrabold text-[#528c72]">📦 GO</span>}
                              {esDup && <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[9px] font-extrabold text-amber-800">⚠️ Posible duplicado</span>}
                            </div>
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <p className="text-sm font-black text-[#493843]">${Number(p.amount || 0).toFixed(2)}</p>
                          <p className="text-[10px] text-[#9a8793]">
                            {p.created_at ? new Date(p.created_at).toLocaleString('es-EC', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : ''}
                          </p>
                          <span className={`mt-1 inline-block rounded-full px-2 py-0.5 text-[9px] font-extrabold ${esVerificado(p.status) ? 'bg-emerald-100 text-emerald-800' : esRechazado(p.status) ? 'bg-rose-100 text-rose-700' : 'bg-amber-100 text-amber-800'}`}>
                            {esVerificado(p.status) ? 'Verificado' : esRechazado(p.status) ? 'Rechazado' : 'Por verificar'}
                          </span>
                        </div>
                      </div>
                    </button>
                  );
                })
              )}
            </div>

            <div className="lg:col-span-7">
              {!proofActivo || !perfilActivo ? (
                <div className="rounded-3xl border border-[#EEE6EB] bg-white p-10 text-center text-xs text-[#9a8793]">
                  Selecciona un comprobante de la izquierda para revisarlo.
                </div>
              ) : (
                <div className="rounded-[28px] border border-[#eadce5] bg-white p-5 sm:p-6 shadow-[0_14px_40px_-30px_rgba(120,70,100,.35)] space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#f4e8ef] pb-4">
                    <div className="w-full flex items-center justify-between gap-2"><div><p className="text-[9px] font-black uppercase tracking-[.2em] text-[#b16d90]">Revisión de comprobante</p><p className="text-sm font-black text-[#493843]">Pago #{String(proofActivo.id).slice(-6)}</p></div><span className="rounded-full bg-[#FFF3DC] px-3 py-1 text-[10px] font-extrabold text-[#94651d]">{esVerificado(proofActivo.status) ? 'Verificado' : esRechazado(proofActivo.status) ? 'Rechazado' : 'Por verificar'}</span></div>
                    <div className="flex items-center gap-3">
                      <span className="grid h-11 w-11 place-items-center rounded-full bg-[#F9EDF2] text-sm font-black text-[#a4567d]">{perfilActivo.iniciales}</span>
                      <div>
                        <h2 className="text-base font-black text-[#493843]">{perfilActivo.nombre}</h2>
                        <p className="text-xs font-bold text-[#b16d90]">
                          {perfilActivo.ig || perfilActivo.mail} {perfilActivo.telefono ? `· ${perfilActivo.telefono}` : ''}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={cargandoFoto}
                      onClick={() => abrirFotoComprobante(proofActivo.id)}
                      className="rounded-xl border border-[#e7cddb] bg-[#FFF9FB] px-3.5 py-2 text-xs font-extrabold text-[#a4567d] hover:bg-[#fae8f1]"
                    >
                      {cargandoFoto ? 'Abriendo…' : '🖼️ Ver comprobante'}
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-rose-200 bg-rose-50 p-3 text-xs font-bold text-rose-900">
                    <span>{posiblesDuplicados.has(proofActivo.id) ? `⚠️ Posible duplicado por $${Number(proofActivo.amount || 0).toFixed(2)} el mismo día.` : '¿Necesitas retirar este comprobante?'}</span>
                    <button
                      type="button"
                      disabled={procesando}
                      onClick={() => eliminarComprobanteDuplicado(proofActivo.id)}
                      className="rounded-xl bg-rose-600 px-3 py-1.5 text-[11px] font-extrabold text-white hover:bg-rose-700 disabled:opacity-50"
                    >
                      🗑️ Eliminar comprobante
                    </button>
                  </div>

                                   <div className="flex flex-wrap items-center gap-2 text-[11px]">
                    <span className="rounded-full bg-[#F9EDF2] px-3 py-1 font-extrabold text-[#a4567d]">
                      💸 Transferencia: {(proofActivo as any).payment_date ? new Date(`${(proofActivo as any).payment_date}T00:00:00`).toLocaleDateString('es-EC', { day: '2-digit', month: 'short', year: 'numeric' }) : 'No indicada'}
                    </span>
                    {(proofActivo as any).reference && <span className="rounded-full bg-[#F3F0FA] px-3 py-1 font-extrabold text-[#78639A]">🔖 Ref: {(proofActivo as any).reference}</span>}
                    <span className="rounded-full bg-[#F9EDF2] px-3 py-1 font-extrabold text-[#a4567d]">
                      📅 Subido: {proofActivo.created_at ? new Date(proofActivo.created_at).toLocaleString('es-EC', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : 'Sin fecha'}
                    </span>
                    {Number((proofActivo as any).late_fee || 0) > 0 && <span className="rounded-full bg-amber-50 px-3 py-1 font-extrabold text-amber-800">⏳ Mora: ${Number((proofActivo as any).late_fee).toFixed(2)}</span>}
                    {(proofActivo as any).reviewed_at && (
                      <span className="rounded-full bg-emerald-50 px-3 py-1 font-extrabold text-emerald-700">
                        ✅ Revisado: {new Date((proofActivo as any).reviewed_at).toLocaleString('es-EC', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}
                      </span>
                    )}
                    <span className={`rounded-full px-3 py-1 font-extrabold ${saldoPendienteCalc <= 0.01 && subtotalSeleccionado > 0 ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>
                      {saldoPendienteCalc <= 0.01 && subtotalSeleccionado > 0 ? '✅ Pago completo' : '🟡 Abono parcial'}
                    </span>
                  </div>

                  {(proofActivo.go_title || (Array.isArray(proofActivo.items_detalle) && proofActivo.items_detalle.length > 0)) && (
                    <div className="rounded-2xl border border-[#f2e4ec] bg-[#FFFFFF] p-3.5 space-y-1.5">
                      <p className="text-[10px] font-black uppercase text-[#b16d90]">💬 Qué eligió la clienta al pagar</p>
                      {proofActivo.go_title && (
                        <p className="text-xs font-bold text-[#594653] whitespace-pre-line">{proofActivo.go_title}</p>
                      )}
                      {Array.isArray(proofActivo.items_detalle) && proofActivo.items_detalle.length > 0 && (
                        <ul className="pt-1 space-y-1 text-xs text-[#594653]">
                          {proofActivo.items_detalle.map((d: any, idx: number) => {
                            const nom = d.productoNombre || d.nombre || d.producto_nombre || 'Artículo';
                            const slotTxt = d.slot || d.integrante || '';
                            const goTxt = d.goTitulo || d.go_title || '';
                            const valNum = Number(d.monto ?? d.total ?? d.precio ?? 0);
                            return (
                              <li key={idx} className="flex items-center justify-between gap-2 rounded-xl bg-white border border-[#f2e4ec] px-2.5 py-1.5">
                                <span className="font-bold">
                                  • {nom} {slotTxt ? `(${slotTxt})` : ''} {goTxt ? `· ${goTxt}` : ''}
                                </span>
                                {valNum > 0 && <span className="font-black text-[#b34c80] shrink-0">${valNum.toFixed(2)}</span>}
                              </li>
                            );
                          })}
                        </ul>
                      )}
                    </div>
                  )}

                  <div className="grid gap-4 md:grid-cols-12">
                    <div className="md:col-span-7 space-y-2">
                      <p className="text-xs font-black text-[#493843]">🛍️ Items pendientes / pagando ({itemsDelProofActivo.length})</p>
                      {itemsDelProofActivo.length === 0 ? (
                        <p className="rounded-2xl border border-dashed border-[#EEE6EB] p-4 text-xs text-[#9a8793]">
                          No hay ítems pendientes abiertos para esta clienta.
                        </p>
                      ) : (
                        <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                          {[...itemsDelProofActivo]
                            .sort((a, b) => (itemsSeleccionados[b.key] ? 1 : 0) - (itemsSeleccionados[a.key] ? 1 : 0))
                            .map((it) => {

                            const marcado = Boolean(itemsSeleccionados[it.key]);
                            const falta = Math.max(0, it.total - it.abonadoPrevio);
                            return (
                              <label key={it.key} className={`flex items-center gap-2.5 rounded-2xl border p-2.5 cursor-pointer transition ${marcado ? 'border-[#b85d8a] bg-[#FFF9FB]' : 'border-[#EEE6EB] bg-white opacity-70'}`}>
                                <input
                                  type="checkbox"
                                  checked={marcado}
                                  onChange={(e) => setItemsSeleccionados((prev) => ({ ...prev, [it.key]: e.target.checked }))}
                                  className="h-4 w-4 accent-[#b85d8a]"
                                />
                                {it.imagenUrl ? (
                                  <img src={it.imagenUrl} alt="" className="h-10 w-10 rounded-xl object-contain border bg-white shrink-0" />
                                ) : (
                                  <span className="grid h-10 w-10 place-items-center rounded-xl bg-pink-50 text-sm shrink-0">{it.origen === 'SHOP' ? '🛍️' : '📦'}</span>
                                )}
                                <div className="min-w-0 flex-1">
                                  <p className="text-[9px] font-black uppercase text-[#b16d90] truncate">{it.tituloGrupo}</p>
                                  <p className="text-xs font-black text-[#493843] truncate">{it.nombre}</p>
                                  <p className="text-[10px] text-[#8f7b87]">{it.detalle} · x{it.cantidad}</p>
                                </div>
                                <span className="text-xs font-black text-[#493843] shrink-0">${falta.toFixed(2)}</span>
                              </label>
                            );
                          })}
                        </div>
                      )}
                    </div>
                    <div className="md:col-span-5 rounded-2xl border border-[#EEE6EB] bg-[#FFFFFF] p-4 space-y-3">
                      <p className="text-xs font-black text-[#493843]">🧾 Resumen de pago</p>
                      <div className="space-y-1.5 text-xs">
                        <div className="flex justify-between text-[#8f7b87]">
                          <span>Subtotal marcados</span>
                          <span className="font-bold text-[#493843]">${subtotalSeleccionado.toFixed(2)}</span>
                        </div>
                        <div className="flex justify-between text-amber-800">
                          <span>Mora incluida en el comprobante</span>
                          <span className="font-bold">${moraRecibidaNum.toFixed(2)}</span>
                        </div>
                        <div className="flex items-center justify-between gap-2 pt-1 border-t border-[#f2e4ec]">
                          <span className="font-extrabold text-[#528c72]">Total recibido ($)</span>
                          <input
                            type="number"
                            step="0.01"
                            value={montoRecibidoInput}
                            onChange={(e) => setMontoRecibidoInput(e.target.value)}
                            className="w-24 rounded-xl border border-[#d9c1ce] bg-white px-2.5 py-1 text-right text-xs font-black text-[#493843]"
                          />
                        </div>
                        <div className="flex justify-between text-[#528c72]">
                          <span>Aplicado a artículos</span>
                          <span className="font-bold">${pagoPrincipalNum.toFixed(2)}</span>
                        </div>
                        <div className="flex justify-between pt-1 border-t border-[#f2e4ec]">
                          <span className="font-bold text-amber-800">Saldo pendiente</span>
                          <span className="font-black text-amber-900">${saldoPendienteCalc.toFixed(2)}</span>
                        </div>
                      </div>

                      <div className="space-y-2 pt-2">
                        <button type="button" disabled={procesando} onClick={() => procesarVerificacion('Verificado')} className="w-full rounded-xl bg-[#b85d8a] py-2.5 text-xs font-black text-white shadow-sm hover:bg-[#a34d78] disabled:opacity-50">
                          {procesando ? 'Procesando…' : '✓ Verificar pago'}
                        </button>
                        <button type="button" disabled={procesando} onClick={() => procesarVerificacion('Rechazado')} className="w-full rounded-xl border border-[#e7cddb] bg-white py-2 text-xs font-extrabold text-rose-600 hover:bg-rose-50 disabled:opacity-50">
                          ✕ Rechazar
                        </button>
                        {wspActivo && (
                          <a
                            href={'https://wa.me/' + wspActivo + '?text=' + encodeURIComponent(`¡Holis, ${perfilActivo.nombre}! 🎀 Te confirmo de *hyuneatelier* que ya revisamos tu comprobante por $${pagoRecibidoNum.toFixed(2)} USD ✨`)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="block w-full rounded-xl bg-emerald-600 py-2 text-center text-xs font-extrabold text-white hover:bg-emerald-700"
                          >
                            💬 Avisar por WhatsApp
                          </a>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>

          {fotoModalUrl && (
            <div onClick={() => setFotoModalUrl(null)} className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
              <div onClick={(e) => e.stopPropagation()} className="relative max-h-[90vh] max-w-xl overflow-auto rounded-3xl bg-white p-3 shadow-2xl">
                <button type="button" onClick={() => setFotoModalUrl(null)} className="mb-2 rounded-full bg-zinc-900 px-3 py-1 text-xs font-bold text-white">
                  ✕ Cerrar foto
                </button>
                <img src={fotoModalUrl} alt="Comprobante" className="max-h-[78vh] w-auto rounded-2xl object-contain" />
              </div>
            </div>
          )}

          {modalManual && (
            <div onClick={() => setModalManual(false)} className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
              <div onClick={(e) => e.stopPropagation()} className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-lg font-black text-[#493843]">+ Registrar pago manual</h3>
                  <button type="button" onClick={() => setModalManual(false)} className="rounded-full bg-zinc-100 px-2.5 py-1 text-xs font-bold">✕</button>
                </div>
                <div className="space-y-3 text-xs">
                  <div>
                    <label className="font-bold text-[#7a6773]">Clienta / Joiner</label>
                    <select value={manualEmail} onChange={(e) => setManualEmail(e.target.value)} className="mt-1 w-full rounded-xl border border-[#EEE6EB] px-3 py-2.5 font-bold">
                      <option value="">Selecciona una clienta…</option>
                      {perfiles.map((pf, idx) => (
                        <option key={idx} value={pf.user_email}>{pf.nombre_completo || pf.user_email} ({pf.user_email})</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="font-bold text-[#7a6773]">Monto recibido ($ USD)</label>
                    <input type="number" step="0.01" value={manualMonto} onChange={(e) => setManualMonto(e.target.value)} placeholder="Ej. 15.00" className="mt-1 w-full rounded-xl border border-[#EEE6EB] px-3 py-2.5 font-bold" />
                  </div>
                  <div>
                    <label className="font-bold text-[#7a6773]">Nota opcional</label>
                    <input type="text" value={manualNota} onChange={(e) => setManualNota(e.target.value)} placeholder="Ej. Transferencia enviada por Instagram" className="mt-1 w-full rounded-xl border border-[#EEE6EB] px-3 py-2.5" />
                  </div>
                </div>
                <button type="button" disabled={procesando} onClick={registrarPagoManual} className="w-full rounded-xl bg-[#b85d8a] py-2.5 text-xs font-black text-white hover:bg-[#a34d78] disabled:opacity-50">
                  {procesando ? 'Guardando…' : '✅ Acreditar pago manual'}
                </button>
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
