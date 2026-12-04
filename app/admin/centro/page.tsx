'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import AdminShell from '@/components/AdminShell';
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



   const [seleccionadosBorrar, setSeleccionadosBorrar] = useState<Record<string, boolean>>({});
  const idsMarcadosBorrar = Object.keys(seleccionadosBorrar).filter((k) => seleccionadosBorrar[k]);

  const eliminarComprobanteEnServidor = async (proofId: string, token: string) => {
    const res = await fetch('/api/proofs?id=' + encodeURIComponent(proofId), {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
      cache: 'no-store',
    });
    const payload = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(payload?.error || payload?.message || `No se pudo eliminar el comprobante ${proofId} (HTTP ${res.status}).`);
    }
    if (payload?.success === false || payload?.deleted === false) {
      throw new Error(payload?.error || payload?.message || `El servidor no confirmó la eliminación de ${proofId}.`);
    }
    return payload;
  };

  const borrarComprobantesMarcados = async () => {
    const ids = [...idsMarcadosBorrar];
    if (ids.length === 0) return;
    if (!window.confirm(`¿Eliminar definitivamente ${ids.length} comprobante(s) seleccionado(s)?`)) return;
    setProcesando(true);
    setError('');
    setAviso('');
    try {
      const token = await getToken();
      const eliminados: string[] = [];
      const fallidos: { id: string; error: string }[] = [];

      for (const pid of ids) {
        try {
          await eliminarComprobanteEnServidor(pid, token);
          eliminados.push(pid);
        } catch (err: any) {
          fallidos.push({ id: pid, error: err?.message || 'Error desconocido' });
        }
      }

      if (eliminados.length > 0) {
        setProofs((actuales) => actuales.filter((p) => !eliminados.includes(p.id)));
        setSeleccionadosBorrar((actuales) => {
          const next = { ...actuales };
          eliminados.forEach((id) => delete next[id]);
          return next;
        });
        if (selectedId && eliminados.includes(selectedId)) {
          setSelectedId(null);
          setVistaMovilDetalle(false);
        }
      }

      await cargarTodo();

      if (fallidos.length > 0) {
        const detalle = fallidos.map((x) => `${x.id}: ${x.error}`).join(' · ');
        setError(`Se eliminaron ${eliminados.length} de ${ids.length}. No se pudieron eliminar ${fallidos.length}: ${detalle}`);
      } else {
        setSeleccionadosBorrar({});
        setSelectedId(null);
        setVistaMovilDetalle(false);
        setAviso(`🗑️ ${eliminados.length} comprobante(s) eliminado(s) correctamente.`);
      }
    } catch (err: any) {
      setError(err?.message || 'No se pudieron eliminar los comprobantes.');
    } finally {
      setProcesando(false);
    }
  };

  const eliminarComprobanteDuplicado = async (proofId: string) => {
    if (!window.confirm('¿Eliminar este comprobante duplicado definitivamente?')) return;
    setProcesando(true);
    setError('');
    setAviso('');
    try {
      const token = await getToken();
      await eliminarComprobanteEnServidor(proofId, token);
      setProofs((actuales) => actuales.filter((p) => p.id !== proofId));
      if (selectedId === proofId) {
        setSelectedId(null);
        setVistaMovilDetalle(false);
      }
      await cargarTodo();
      setAviso('🗑️ Comprobante duplicado eliminado correctamente.');
    } catch (err: any) {
      setError(err?.message || 'No se pudo eliminar el duplicado.');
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
        let saldoDisponible = Math.max(0, Number(montoRecibidoInput || proofActivo.amount || 0));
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
                records: [{ claim_key: it.claimKey, user_email: it.userEmail, monto_abonado: nuevoAbonado, estado_pago: pagadoCompleto ? 'Pagado' : nuevoAbonado > 0 ? 'Abonado' : 'Sin pagar' }],
              }),
            });
          } else if (it.origen === 'SHOP' && it.pedidoId !== undefined) {
            await fetch('/api/data/pedidos', {
              method: 'PATCH',
              headers,
              body: JSON.stringify({
                filters: [['id', it.pedidoId]],
                values: { monto_abonado: nuevoAbonado, estado_pago: pagadoCompleto ? 'Pagado' : nuevoAbonado > 0 ? 'Abonado' : 'Sin pagar' },
              }),
            });
          }
        }
      }
          setProofs((prev) => prev.map((p) => (p.id === proofActivo.id ? { ...p, status: nuevoEstado } : p)));
    setSelectedId(null);
    setVistaMovilDetalle(false);
    setAviso(
      nuevoEstado === 'Verificado'
        ? '✅ ¡Pago verificado! Pasó a la pestaña "Aprobados".'
        : '❌ Comprobante rechazado. Pasó a la pestaña "Rechazados".'
    );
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
  const saldoPendienteCalc = Math.max(0, subtotalSeleccionado - pagoRecibidoNum);

  const perfilActivo = proofActivo ? obtenerPerfil(proofActivo.owner_email, proofActivo.payer_name) : null;
  const wspActivo = perfilActivo ? normalizarTelefonoEc(perfilActivo.telefono) : '';

    const [vistaMovilDetalle, setVistaMovilDetalle] = useState(false);
  const [tabMovilModal, setTabMovilModal] = useState<'detalle' | 'comprobante'>('detalle');
  const [previewUrlActivo, setPreviewUrlActivo] = useState<string | null>(null);

useEffect(() => {
  if (!proofActivo?.id) {
    setPreviewUrlActivo(null);
    return;
  }
  let vivo = true;
  setPreviewUrlActivo(null);
  (async () => {
    try {
      const token = await getToken();
      const res = await fetch('/api/proofs?id=' + encodeURIComponent(proofActivo.id), {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      });
      const json = await res.json().catch(() => ({}));
      if (vivo && json?.url) setPreviewUrlActivo(json.url);
    } catch {}
  })();
  return () => { vivo = false; };
}, [proofActivo?.id, getToken]);


  const parseMetaProof = (goTitle?: string | null) => {
    const raw = String(goTitle || '');
    const fecha = raw.match(/Fecha pago:\s*([^|]+)/i)?.[1]?.trim() || '';
    const ref = raw.match(/Ref:\s*([^|]+)/i)?.[1]?.trim() || '';
    const titular = raw.match(/Titular:\s*([^|]+)/i)?.[1]?.trim() || '';
    return { fecha, ref, titular, raw };
  };

  const metaActivo = proofActivo ? parseMetaProof(proofActivo.go_title) : { fecha: '', ref: '', titular: '', raw: '' };

  return (
    <AdminShell pagosPendientes={conteos.pendientes}>
      <div className="mx-auto max-w-7xl space-y-4">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-black text-[#493744]">💳 Pagos y Comprobantes</h1>
            <p className="text-xs text-[#8d7684]">Verifica transferencias, abonos parciales y recibos.</p>
          </div>
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => setModalManual(true)} className="rounded-full bg-[#B85D8A] px-4 py-2 text-xs font-black text-white shadow-sm">
              + Pago manual
            </button>
            <button type="button" onClick={cargarTodo} disabled={cargando} className="rounded-full border border-[#F0DFE8] bg-white px-3.5 py-2 text-xs font-black text-[#8B647A]">
              {cargando ? '…' : '↻'}
            </button>
          </div>
        </header>

        {aviso && <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-3 text-xs font-bold text-emerald-800">{aviso}</div>}
        {error && <div className="rounded-2xl border border-rose-200 bg-rose-50 p-3 text-xs font-bold text-rose-700">{error}</div>}

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {[
            { id: 'pendientes', label: 'Por verificar', count: conteos.pendientes, color: 'text-[#B4781E]' },
            { id: 'verificados', label: 'Aprobados', count: conteos.verificados, color: 'text-[#468A6E]' },
            { id: 'rechazados', label: 'Rechazados', count: conteos.rechazados, color: 'text-[#C45882]' },
            { id: 'todos', label: 'Todos', count: conteos.todos, color: 'text-[#493744]' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => { setTabEstado(t.id as any); setVistaMovilDetalle(false); }}
              className={`rounded-2xl border p-3 text-left transition ${
                tabEstado === t.id ? 'border-[#D982A7] bg-[#FCEAF2]/60 shadow-sm' : 'border-[#F0DFE8] bg-white'
              }`}
            >
              <p className="text-[11px] font-bold text-[#806B79]">{t.label}</p>
              <p className={`mt-0.5 text-xl font-black ${t.color}`}>{t.count}</p>
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 items-start">
          <aside className={`space-y-3 lg:col-span-4 ${vistaMovilDetalle ? 'hidden lg:block' : 'block'}`}>
            <div className="flex gap-1.5">
              {(['TODOS', 'SHOP', 'GO'] as const).map((tp) => (
                <button
                  key={tp}
                  type="button"
                  onClick={() => setFiltroTipo(tp)}
                  className={`flex-1 rounded-full py-1.5 text-xs font-extrabold ${
                    filtroTipo === tp ? 'bg-[#B85D8A] text-white' : 'bg-white border border-[#F0DFE8] text-[#7B6673]'
                  }`}
                >
                  {tp === 'TODOS' ? 'Todos' : tp === 'SHOP' ? '🛍️ Shop' : '🧸 GOs'}
                </button>
              ))}
            </div>

                   <input
         type="text"
         placeholder="🔍 Buscar joiner, @ig o ref…"
         value={busqueda}
         onChange={(e) => setBusqueda(e.target.value)}
         className="w-full rounded-2xl border border-[#F0DFE8] bg-white px-3.5 py-2.5 text-xs font-bold"
       />

       {proofsFiltrados.length > 0 && (
         <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#F0DFE8] bg-[#FFF9FC] px-3 py-2 text-[11px]">
           <button
             type="button"
             onClick={() => {
               const todosMarcados = proofsFiltrados.every((x) => seleccionadosBorrar[x.id]);
               if (todosMarcados) {
                 setSeleccionadosBorrar({});
               } else {
                 const next: Record<string, boolean> = {};
                 proofsFiltrados.forEach((x) => { next[x.id] = true; });
                 setSeleccionadosBorrar(next);
               }
             }}
             className="font-extrabold text-[#8B647A] underline"
           >
             {proofsFiltrados.every((x) => seleccionadosBorrar[x.id]) ? 'Desmarcar todos' : `☑️ Seleccionar todos (${proofsFiltrados.length})`}
           </button>
           {idsMarcadosBorrar.length > 0 && (
             <button
               type="button"
               disabled={procesando}
               onClick={borrarComprobantesMarcados}
               className="rounded-xl bg-rose-600 px-3 py-1 font-black text-white shadow-sm"
             >
               🗑️ Borrar ({idsMarcadosBorrar.length})
             </button>
           )}
         </div>
       )}


            {cargando ? (
              <p className="py-8 text-center text-xs text-[#9a8793]">Cargando comprobantes…</p>
            ) : proofsFiltrados.length === 0 ? (
              <div className="rounded-3xl border border-[#F0DFE8] bg-white p-8 text-center text-xs text-[#9a8793]">
                Sin comprobantes en esta sección.
              </div>
            ) : (
              <div className="space-y-2">
                {proofsFiltrados.map((p) => {
                  const pf = obtenerPerfil(p.owner_email, p.payer_name);
                  const activo = proofActivo?.id === p.id;
                  const dup = posiblesDuplicados.has(p.id);
                  const pend = esPendiente(p.status);
                  const verif = esVerificado(p.status);

                  return (
                    <div
                      key={p.id}
                      onClick={() => { setSelectedId(p.id); setVistaMovilDetalle(true); setTabMovilModal('detalle'); }}
                      className={`cursor-pointer rounded-2xl border p-3.5 transition ${
                        activo ? 'border-[#B85D8A] bg-[#FCEAF2]/55 shadow-sm' : 'border-[#F0DFE8] bg-white hover:border-[#D982A7]'
                      }`}
                    >
                                       <div className="flex items-center justify-between gap-2">
                   <div className="flex items-center gap-2.5 min-w-0">
                     <input
                       type="checkbox"
                       checked={Boolean(seleccionadosBorrar[p.id])}
                       onClick={(e) => e.stopPropagation()}
                       onChange={(e) => setSeleccionadosBorrar((prev) => ({ ...prev, [p.id]: e.target.checked }))}
                       className="h-4 w-4 shrink-0 accent-[#B85D8A]"
                     />
                     <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-[#FCEAF2] text-xs font-black text-[#B9688D]">
                       {pf.iniciales}
                     </span>

                          <div className="min-w-0">
                            <p className="truncate text-xs font-black text-[#493744]">{pf.nombre}</p>
                            <p className="truncate text-[10px] text-[#806B79]">#PAY-{String(p.id).slice(-4)} · {String(p.created_at || '').slice(0, 10)}</p>
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <p className="text-sm font-black text-[#493744]">${Number(p.amount || 0).toFixed(2)}</p>
                          <span className={`inline-block rounded-full px-2 py-0.5 text-[9px] font-extrabold ${verif ? 'bg-[#E8F6EF] text-[#468A6E]' : pend ? 'bg-[#FFF6E0] text-[#B4781E]' : 'bg-rose-100 text-rose-700'}`}>
                            {verif ? 'Aprobado' : pend ? 'Por verificar' : 'Rechazado'}
                          </span>
                        </div>
                      </div>
                      {dup && (
                        <div className="mt-2 flex items-center justify-between border-t border-amber-200 pt-1.5 text-[10px]">
                          <span className="font-black text-amber-800">⚠️ Posible duplicado</span>
                          <button type="button" onClick={(e) => { e.stopPropagation(); eliminarComprobanteDuplicado(p.id); }} className="rounded-lg bg-rose-600 px-2 py-0.5 font-black text-white">
                            🗑️ Borrar
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </aside>
          <section className={`lg:col-span-8 ${vistaMovilDetalle ? 'block' : 'hidden lg:block'}`}>
            {!proofActivo || !perfilActivo ? (
              <div className="rounded-3xl border border-[#F0DFE8] bg-white p-10 text-center text-xs text-[#9a8793]">
                Selecciona un pago de la lista para ver sus detalles.
              </div>
            ) : (
              <div className="rounded-[28px] border border-[#F0DFE8] bg-white p-4 sm:p-6 shadow-sm space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#F4E6EE] pb-3.5">
                  <div className="flex items-center gap-2">
                    <button type="button" onClick={() => setVistaMovilDetalle(false)} className="lg:hidden grid h-8 w-8 place-items-center rounded-full bg-[#FCEAF2] text-[#B9688D] font-black">
                      ‹
                    </button>
                    <div>
                      <div className="flex items-center gap-2">
                        <h2 className="text-base sm:text-lg font-black text-[#493744]">Pago #PAY-{String(proofActivo.id).slice(-4)}</h2>
                        <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${esVerificado(proofActivo.status) ? 'bg-[#E8F6EF] text-[#468A6E]' : esPendiente(proofActivo.status) ? 'bg-[#FFF6E0] text-[#B4781E]' : 'bg-rose-100 text-rose-700'}`}>
                          {esVerificado(proofActivo.status) ? 'Aprobado' : esPendiente(proofActivo.status) ? 'Por verificar' : 'Rechazado'}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#806B79]">Solicitado: {String(proofActivo.created_at || '').replace('T', ' ').slice(0, 16)}</p>
                    </div>
                  </div>
                               <div className="flex items-center gap-2">
               {(() => {
                 const pedTel = pedidosShop.find((x) => String(x.user_email || '').toLowerCase().trim() === perfilActivo.mail && x.telefono)?.telefono;
                 const telFinal = normalizarTelefonoEc(perfilActivo.telefono || pedTel);
                 const msgWsp = encodeURIComponent(`¡Holis, ${perfilActivo.nombre}! 🎀 Te escribo de Hyuneatelier sobre tu comprobante por $${Number(proofActivo.amount || 0).toFixed(2)} USD ✨`);
                 const hrefWsp = telFinal
                   ? `https://whatsapp.com{telFinal}&text=${msgWsp}`
                   : `https://whatsapp.com{msgWsp}`;
                 return (
                   <a href={hrefWsp} target="_blank" rel="noreferrer" className="rounded-full bg-[#E8F6EF] px-3 py-1.5 text-[11px] font-extrabold text-[#468A6E]">
                     💬 WhatsApp
                   </a>
                 );
               })()}
               <Link href={`/admin/joiners?email=${encodeURIComponent(perfilActivo.mail)}`} className="rounded-full border border-[#F0DFE8] bg-[#FFF9FC] px-3 py-1.5 text-[11px] font-extrabold text-[#493744]">
                 👤 Historial del joiner
               </Link>
             </div>


                <div className="grid grid-cols-2 gap-2 lg:hidden">
                  <button type="button" onClick={() => setTabMovilModal('detalle')} className={`rounded-full py-2 text-xs font-black ${tabMovilModal === 'detalle' ? 'bg-[#B85D8A] text-white' : 'bg-[#FFF5F8] text-[#806B79]'}`}>
                    Detalle
                  </button>
                  <button type="button" onClick={() => { setTabMovilModal('comprobante'); abrirFotoComprobante(proofActivo.id); }} className={`rounded-full py-2 text-xs font-black ${tabMovilModal === 'comprobante' ? 'bg-[#B85D8A] text-white' : 'bg-[#FFF5F8] text-[#806B79]'}`}>
                    Comprobante
                  </button>
                </div>

                             <div className="grid gap-4 lg:grid-cols-12 items-start">
               <div className={`space-y-3 rounded-2xl border border-[#F4E6EE] bg-[#FFF9FC] p-4 text-xs lg:col-span-4 ${tabMovilModal === 'comprobante' ? 'hidden lg:block' : 'block'}`}>
                 <p className="text-sm font-black text-[#493744]">Datos del pago</p>
                 <div className="space-y-2.5 text-xs">
                   <div className="flex items-start gap-2.5">
                     <span className="mt-0.5 text-[#967E8D]">👤</span>
                     <div><p className="text-[10px] text-[#967E8D]">Joiner</p><p className="font-black text-[#493744]">{perfilActivo.nombre}</p></div>
                   </div>
                   {perfilActivo.ig && (
                     <div className="flex items-start gap-2.5">
                       <span className="mt-0.5 text-[#967E8D]">📷</span>
                       <div><p className="text-[10px] text-[#967E8D]">Instagram</p><p className="font-bold text-[#B9688D]">{perfilActivo.ig}</p></div>
                     </div>
                   )}
                   {metaActivo.fecha && (
                     <div className="flex items-start gap-2.5">
                       <span className="mt-0.5 text-[#967E8D]">📅</span>
                       <div><p className="text-[10px] text-[#967E8D]">Fecha del pago</p><p className="font-bold">{metaActivo.fecha}</p></div>
                     </div>
                   )}
                   <div className="flex items-start gap-2.5">
                     <span className="mt-0.5 text-[#967E8D]">🪪</span>
                     <div><p className="text-[10px] text-[#967E8D]">Titular de la transferencia</p><p className="font-bold">{metaActivo.titular || proofActivo.payer_name || perfilActivo.nombre}</p></div>
                   </div>
                   {metaActivo.ref && (
                     <div className="flex items-start gap-2.5">
                       <span className="mt-0.5 text-[#967E8D]">🧾</span>
                       <div><p className="text-[10px] text-[#967E8D]">N.° de comprobante</p><p className="font-black text-[#493744]">{metaActivo.ref}</p></div>
                     </div>
                   )}
                   <div className="flex items-start gap-2.5">
                     <span className="mt-0.5 text-[#967E8D]">💲</span>
                     <div><p className="text-[10px] text-[#967E8D]">Total del comprobante</p><p className="text-sm font-black text-[#493744]">${Number(proofActivo.amount || 0).toFixed(2)}</p></div>
                   </div>
                 </div>
               </div>

               <div className={`space-y-2.5 rounded-2xl border border-[#F4E6EE] bg-[#FFF9FC] p-4 text-xs lg:col-span-3 ${tabMovilModal === 'detalle' ? 'hidden lg:block' : 'block'}`}>
                 <p className="text-sm font-black text-[#493744]">Comprobante</p>
                 <div className="relative overflow-hidden rounded-2xl border border-[#EADDE5] bg-white min-h-[190px] flex items-center justify-center">
                   {previewUrlActivo ? (
                     <>
                       <img
                         src={previewUrlActivo}
                         alt="Comprobante"
                         onClick={() => setFotoModalUrl(previewUrlActivo)}
                         className="max-h-56 w-full cursor-pointer object-contain"
                       />
                       <button
                         type="button"
                         onClick={() => setFotoModalUrl(previewUrlActivo)}
                         className="absolute right-2 top-2 grid h-7 w-7 place-items-center rounded-lg bg-white/90 text-xs font-black text-[#493744] shadow"
                       >
                         ↗
                       </button>
                     </>
                   ) : (
                     <button
                       type="button"
                       onClick={() => abrirFotoComprobante(proofActivo.id)}
                       className="px-3 py-2 text-[11px] font-bold text-[#967E8D]"
                     >
                       Cargando imagen…
                     </button>
                   )}
                 </div>
                 {previewUrlActivo && (
                   <a
                     href={previewUrlActivo}
                     download
                     target="_blank"
                     rel="noreferrer"
                     className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#EADDE5] bg-white py-2 text-xs font-extrabold text-[#493744] hover:bg-[#FCEAF2]/50"
                   >
                     ⬇ Descargar
                   </a>
                 )}
               </div>

                                 <div className={`space-y-3 rounded-2xl border border-[#F4E6EE] bg-[#FFF9FC] p-4 text-xs lg:col-span-5 ${tabMovilModal === 'comprobante' ? 'hidden lg:block' : 'block'}`}>
                    <div className="grid grid-cols-12 items-center text-[11px] font-bold text-[#806B79] border-b border-[#EADDE5] pb-2">
                      <span className="col-span-6 text-sm font-black text-[#493744]">Artículos ({itemsDelProofActivo.length})</span>
                      <span className="col-span-2 text-right">Total</span>
                      <span className="col-span-2 text-right">Abono</span>
                      <span className="col-span-2 text-right">Saldo</span>
                    </div>

                    {(() => {
                      let bolsa = pagoRecibidoNum;
                      return (
                        <div className="space-y-2.5 max-h-60 overflow-y-auto pr-1">
                          {itemsDelProofActivo.map((it) => {
                            const marcado = Boolean(itemsSeleccionados[it.key]);
                            const faltaAntes = Math.max(0, it.total - it.abonadoPrevio);
                            const abonoHoy = marcado ? Math.min(faltaAntes, bolsa) : 0;
                            if (marcado) bolsa = Math.max(0, Number((bolsa - abonoHoy).toFixed(2)));
                            const saldoDespues = Math.max(0, faltaAntes - abonoHoy);

                            return (
                              <label key={it.key} className={`grid grid-cols-12 items-center gap-1.5 rounded-xl border p-2 cursor-pointer ${marcado ? 'border-[#D982A7] bg-white' : 'border-[#F0DFE8] bg-white/60 opacity-60'}`}>
                                <div className="col-span-6 flex items-center gap-2 min-w-0">
                                  <input
                                    type="checkbox"
                                    checked={marcado}
                                    onChange={(e) => setItemsSeleccionados((prev) => ({ ...prev, [it.key]: e.target.checked }))}
                                    className="h-3.5 w-3.5 shrink-0 accent-[#B85D8A]"
                                  />
                                  {it.imagenUrl && <img src={it.imagenUrl} alt="" className="h-9 w-9 rounded-lg object-contain border bg-white shrink-0" />}
                                  <div className="min-w-0">
                                    <span className={`inline-block rounded px-1.5 py-0.2 text-[8px] font-black ${it.origen === 'SHOP' ? 'bg-[#F2EEFC] text-[#6F58A8]' : 'bg-[#FCEAF2] text-[#B9688D]'}`}>
                                      {it.origen} · {it.tituloGrupo}
                                    </span>
                                    <p className="truncate text-[11px] font-black text-[#493744]">{it.nombre}</p>
                                  </div>
                                </div>
                                <span className="col-span-2 text-right text-[11px] font-bold text-[#806B79]">${it.total.toFixed(2)}</span>
                                <span className="col-span-2 text-right text-[11px] font-black text-[#468A6E]">${abonoHoy.toFixed(2)}</span>
                                <span className="col-span-2 text-right text-[11px] font-black text-[#B4781E]">${saldoDespues.toFixed(2)}</span>
                              </label>
                            );
                          })}
                        </div>
                      );
                    })()}

                    <div className="flex items-center justify-between gap-2 border-t border-[#EADDE5] pt-2.5 text-xs">
                      <span className="font-bold text-[#468A6E]">Pago recibido ($):</span>
                      <input
                        type="number"
                        step="0.01"
                        value={montoRecibidoInput}
                        onChange={(e) => setMontoRecibidoInput(e.target.value)}
                        className="w-24 rounded-lg border border-[#9BC2B0] bg-white px-2 py-1 text-right font-black text-[#3B5E4E]"
                      />
                    </div>

                    <div className="flex items-center justify-between rounded-xl bg-[#FCEAF2] px-3.5 py-2.5">
                      <span className="text-xs font-black text-[#493744]">Total del comprobante</span>
                      <span className="text-base font-black text-[#B85D8A]">${pagoRecibidoNum.toFixed(2)}</span>
                    </div>
                  </div>
                </div>



                {metaActivo.raw && (
                  <div className="rounded-2xl border border-[#F4E6EE] bg-[#FFF9FC] p-3 text-xs">
                    <p className="text-[10px] font-black uppercase text-[#967E8D]">💬 Nota / Referencia de la joiner</p>
                    <p className="mt-0.5 text-[#493744]">{metaActivo.raw}</p>
                  </div>
                )}

                <div className="flex flex-wrap justify-end gap-2.5 pt-1">
                  <button type="button" disabled={procesando} onClick={() => procesarVerificacion('Rechazado')} className="flex-1 sm:flex-none rounded-full border border-rose-200 bg-white px-5 py-3 text-xs font-black text-rose-600 hover:bg-rose-50 disabled:opacity-50">
                    ✕ Rechazar
                  </button>
                  <button type="button" disabled={procesando} onClick={() => procesarVerificacion('Verificado')} className="flex-1 sm:flex-none rounded-full bg-[#57927E] px-6 py-3 text-xs font-black text-white shadow-sm hover:bg-[#497E6B] disabled:opacity-50">
                    {procesando ? 'Procesando…' : '✓ Aprobar y registrar pago'}
                  </button>
                </div>
              </div>
            )}
          </section>
        </div>
      </div>

      {fotoModalUrl && (
        <div onClick={() => setFotoModalUrl(null)} className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div onClick={(e) => e.stopPropagation()} className="w-full max-w-lg rounded-3xl bg-white p-4 space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-xs font-black text-[#493744]">Comprobante de pago</p>
              <div className="flex gap-2">
                <a href={fotoModalUrl} download target="_blank" rel="noreferrer" className="rounded-xl bg-[#FCEAF2] px-3 py-1.5 text-xs font-black text-[#B9688D]">⬇ Descargar</a>
                <button type="button" onClick={() => setFotoModalUrl(null)} className="rounded-xl bg-zinc-100 px-3 py-1.5 text-xs font-bold">✕</button>
              </div>
            </div>
            <img src={fotoModalUrl} alt="Comprobante" className="max-h-[75vh] w-full rounded-2xl object-contain border" />
          </div>
        </div>
      )}

      {modalManual && (
        <div onClick={() => setModalManual(false)} className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div onClick={(e) => e.stopPropagation()} className="w-full max-w-md rounded-3xl bg-white p-5 space-y-3 text-xs">
            <h3 className="text-base font-black text-[#493744]">+ Registrar pago manual</h3>
            <select value={manualEmail} onChange={(e) => setManualEmail(e.target.value)} className="w-full rounded-xl border border-[#eedce6] px-3 py-2.5 font-bold">
              <option value="">Selecciona una clienta…</option>
              {perfiles.map((pf, idx) => (
                <option key={idx} value={pf.user_email}>{pf.nombre_completo || pf.user_email} ({pf.user_email})</option>
              ))}
            </select>
            <input type="number" step="0.01" placeholder="Monto USD *" value={manualMonto} onChange={(e) => setManualMonto(e.target.value)} className="w-full rounded-xl border px-3 py-2.5 font-bold" />
            <input type="text" placeholder="Nota opcional" value={manualNota} onChange={(e) => setManualNota(e.target.value)} className="w-full rounded-xl border px-3 py-2.5" />
            <div className="flex gap-2 pt-1">
              <button type="button" onClick={() => setModalManual(false)} className="flex-1 rounded-full border py-2.5 font-bold">Cancelar</button>
              <button type="button" disabled={procesando} onClick={registrarPagoManual} className="flex-1 rounded-full bg-[#B85D8A] py-2.5 font-black text-white">
                {procesando ? 'Guardando…' : '✅ Acreditar pago'}
              </button>
            </div>
          </div>
        </div>
      )}
    </AdminShell>
  );
}
