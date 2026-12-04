'use client';

import { useEffect, useState } from 'react'; import Link from 'next/link';
import { firebaseAuth } from '@/lib/firebaseClient';

type Props = {
  producto: any | null;
  onClose: () => void;
  onUpdated?: () => Promise<void> | void;
};

export default function ShopCompradoresModal({ producto, onClose, onUpdated }: Props) {
  const [pedidosProd, setPedidosProd] = useState<any[]>([]);
  const [perfilesMap, setPerfilesMap] = useState<Record<string, any>>({});
  const [cargando, setCargando] = useState(false);
  const [borrandoId, setBorrandoId] = useState<string | number | null>(null);

  useEffect(() => {
    if (!producto) return;
    let vivo = true;
    (async () => {
      setCargando(true);
      try {
        await firebaseAuth.authStateReady();
        const token = await firebaseAuth.currentUser?.getIdToken();
        if (!token) return;
        const headers = { Authorization: `Bearer ${token}` };
        const [rPeds, rPerfs] = await Promise.all([
          fetch('/api/data/pedidos', { headers, cache: 'no-store' }),
          fetch('/api/data/perfiles_joiners', { headers, cache: 'no-store' }),
        ]);
        const allPeds = (await rPeds.json().catch(() => ({})))?.data || [];
        const allPerfs = (await rPerfs.json().catch(() => ({})))?.data || [];
        if (!vivo) return;

        const mapP: Record<string, any> = {};
        allPerfs.forEach((pf: any) => {
          if (pf?.user_email) mapP[String(pf.user_email).toLowerCase().trim()] = pf;
        });
        setPerfilesMap(mapP);

        const nomTarget = String(producto.nombre_producto || '').trim().toLowerCase();
        const filtrados = allPeds.filter((ped: any) => {
          if (ped.estado_confirmacion === 'Cancelado') return false;
          const rawNom = String(ped.producto_nombre || ped.detalles || '').replace(/^\d+x\s*/i, '');
          const baseNom = rawNom.split('[').at(0)?.split('(').at(0)?.trim().toLowerCase() || '';
          return baseNom === nomTarget || rawNom.toLowerCase().includes(nomTarget);
        });
        filtrados.sort((a: any, b: any) => Number(b.id || 0) - Number(a.id || 0));
        setPedidosProd(filtrados);
      } finally {
        if (vivo) setCargando(false);
      }
    })();
    return () => {
      vivo = false;
    };
  }, [producto]);

  if (!producto) return null;

  const conteoPorEmail: Record<string, number> = {};
  pedidosProd.forEach((p) => {
    const m = String(p.user_email || '').toLowerCase().trim();
    conteoPorEmail[m] = (conteoPorEmail[m] || 0) + 1;
  });

  const pagadosCount = pedidosProd.filter((p) => p.estado_pago === 'Pagado').length;

  const formatearHora = (raw: any) => {
  if (!raw) return 'Pedido registrado';
  const secs = raw?._seconds ?? raw?.seconds;
  const d = typeof secs === 'number' ? new Date(secs * 1000) : new Date(raw);
  if (Number.isNaN(d.getTime())) return 'Pedido registrado';
  return d.toLocaleString('es-EC', {
    timeZone: 'America/Guayaquil',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
};


  async function borrarPedidoDuplicado(ped: any) {
    if (!confirm('¿Eliminar este pedido duplicado y devolver +1 al stock del producto?')) return;
    setBorrandoId(ped.id);
    try {
      await firebaseAuth.authStateReady();
      const token = await firebaseAuth.currentUser?.getIdToken();
      if (!token) return;
      const headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` };

      await fetch('/api/data/pedidos', {
        method: 'DELETE',
        headers,
        body: JSON.stringify({ filters: [['id', ped.id]] }),
      });

      const nuevoStock = Number(producto.stock || 0) + 1;
      await fetch('/api/data/tienda_productos', {
        method: 'PATCH',
        headers,
        body: JSON.stringify({
          filters: [['id', producto.id]],
          values: { stock: nuevoStock, agotado: false },
        }),
      });

      setPedidosProd((prev) => prev.filter((x) => x.id !== ped.id));
      if (onUpdated) await onUpdated();
    } finally {
      setBorrandoId(null);
    }
  }
  return (
    <div onClick={onClose} className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 overflow-y-auto">
      <div onClick={(e) => e.stopPropagation()} className="w-full max-w-md rounded-[30px] bg-white p-5 shadow-2xl space-y-4 my-6 text-[#493744]">
        <div className="flex items-center justify-between">
          <button type="button" onClick={onClose} className="flex items-center gap-1.5 text-xs font-black text-[#806B79]">
            <span className="grid h-7 w-7 place-items-center rounded-full bg-[#F9EDF2] text-[#B9688D]">‹</span>
            Volver
          </button>
          <span className={`rounded-full px-3 py-1 text-[10px] font-black ${Number(producto.stock || 0) > 0 ? 'bg-[#E8F6EF] text-[#468A6E]' : 'bg-[#FFF1F5] text-[#C45882]'}`}>
            {Number(producto.stock || 0) > 0 ? 'Disponible' : 'Agotado'}
          </span>
        </div>

        <div className="flex items-center gap-3.5">
          {producto.imagen_producto && (
            <img src={producto.imagen_producto} alt="" className="h-20 w-20 rounded-2xl object-contain border border-[#EEE6EB] bg-white shrink-0" />
          )}
          <div className="min-w-0">
            <div className="flex flex-wrap gap-1.5">
              {producto.grupo && <span className="rounded-full bg-[#F9EDF2] px-2.5 py-0.5 text-[10px] font-black text-[#B9688D]">{producto.grupo}</span>}
              {producto.integrante && <span className="rounded-full bg-[#F2EEFC] px-2.5 py-0.5 text-[10px] font-black text-[#6F58A8]">{producto.integrante}</span>}
            </div>
            <h3 className="mt-1 text-base font-black truncate">{producto.nombre_producto}</h3>
            <p className="text-sm font-black text-[#B9688D]">${Number(producto.precio || 0).toFixed(2)} USD</p>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2 rounded-2xl border border-[#EEE6EB] bg-[#FFFFFF] p-3 text-center">
          <div>
            <p className="text-[10px] text-[#967E8D]">Stock</p>
            <p className="text-base font-black">{Number(producto.stock || 0)}</p>
          </div>
          <div>
            <p className="text-[10px] text-[#967E8D]">Compradores</p>
            <p className="text-base font-black">{pedidosProd.length}</p>
          </div>
          <div>
            <p className="text-[10px] text-[#967E8D]">Pagados</p>
            <p className="text-base font-black text-[#57927E]">{pagadosCount}/{pedidosProd.length}</p>
          </div>
        </div>

        <div className="space-y-2">
          <p className="text-xs font-black">👥 Compradores ({pedidosProd.length})</p>
          {cargando ? (
            <p className="py-4 text-center text-xs text-[#967E8D]">Cargando compradores…</p>
          ) : pedidosProd.length === 0 ? (
            <p className="rounded-2xl bg-[#FFFFFF] p-4 text-center text-xs text-[#967E8D]">Nadie ha comprado este artículo aún.</p>
          ) : (
            <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
              {pedidosProd.map((ped) => {
                const mail = String(ped.user_email || '').toLowerCase().trim();
                const perf = perfilesMap[mail];
                const nombre = perf?.nombre_completo || mail.split('@').at(0) || 'Joiner';
                const esDuplicado = (conteoPorEmail[mail] || 0) > 1;
                return (
                  <div key={ped.id} className={`rounded-2xl border p-3 text-xs space-y-1.5 ${esDuplicado ? 'border-amber-300 bg-amber-50/70' : 'border-[#EEE6EB] bg-white'}`}>
                    <div className="flex items-center justify-between gap-2">
                                          <Link
                      href={`/admin/joiners?email=${encodeURIComponent(mail)}`}
                      onClick={onClose}
                      className="flex items-center gap-2 min-w-0 flex-1 hover:opacity-80"
                    >
                      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[#F9EDF2] text-[11px] font-black text-[#B9688D]">
                        {nombre.slice(0, 2).toUpperCase()}
                      </span>
                      <div className="min-w-0">
                        <p className="font-black truncate text-[#493744] underline decoration-[#EBC9D9]">
                          {nombre} ›
                        </p>
                        <p className="text-[10px] text-[#806B79] truncate">🕒 {formatearHora(ped.created_at || ped.fecha_pedido)}</p>
                      </div>
                    </Link>

                      <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${ped.estado_pago === 'Pagado' ? 'bg-[#E8F6EF] text-[#468A6E]' : 'bg-[#FFF6E0] text-[#B4781E]'}`}>
                        {ped.estado_pago || 'Sin pagar'}
                      </span>
                    </div>

                    {esDuplicado && (
                      <div className="flex items-center justify-between gap-2 border-t border-amber-200 pt-1.5">
                        <span className="text-[10px] font-black text-amber-800">⚠️ Posible pedido duplicado</span>
                        <button
                          type="button"
                          disabled={borrandoId === ped.id}
                          onClick={() => borrarPedidoDuplicado(ped)}
                          className="rounded-lg bg-rose-600 px-2.5 py-1 text-[10px] font-black text-white"
                        >
                          {borrandoId === ped.id ? 'Borrando…' : '🗑️ Borrar duplicado'}
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
