'use client';

import { useCallback, useEffect, useState } from 'react';
import { firebaseAuth } from '@/lib/firebaseClient';
import AdminShell from '@/components/AdminShell';

export default function AdminEnviosPage() {
  const [solicitudes, setSolicitudes] = useState<any[]>([]);
  const [cargando, setCargando] = useState(true);
  const [tab, setTab] = useState<'PENDIENTES' | 'PROCESO' | 'ENVIADOS' | 'TODOS'>('PENDIENTES');
  const [busqueda, setBusqueda] = useState('');
  const [guias, setGuias] = useState<Record<string, string>>({});
  const [guardandoId, setGuardandoId] = useState<string | number | null>(null);

  const cargarEnvios = useCallback(async () => {
    setCargando(true);
    try {
      await firebaseAuth.authStateReady();
      const token = await firebaseAuth.currentUser?.getIdToken();
      if (!token) return;
      const res = await fetch('/api/data/solicitudes_envio', {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      });
      const json = await res.json().catch(() => ({}));
      const lista = Array.isArray(json?.data) ? json.data : [];
      lista.sort((a: any, b: any) => Number(b.id || 0) - Number(a.id || 0));
      setSolicitudes(lista);
      const mapGuias: Record<string, string> = {};
      lista.forEach((s: any) => {
        if (s?.guia_envio) mapGuias[String(s.id)] = String(s.guia_envio);
      });
      setGuias(mapGuias);
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    cargarEnvios();
  }, [cargarEnvios]);

  async function actualizarEstado(sol: any, nuevoEstado: string) {
    setGuardandoId(sol.id);
    try {
      await firebaseAuth.authStateReady();
      const token = await firebaseAuth.currentUser?.getIdToken();
      if (!token) return;
      const guiaTxt = (guias[String(sol.id)] || '').trim();
      await fetch('/api/data/solicitudes_envio', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          filters: [['id', sol.id]],
          values: {
            estado_despacho: nuevoEstado,
            ...(guiaTxt ? { guia_envio: guiaTxt } : {}),
          },
        }),
      });
      await cargarEnvios();
    } finally {
      setGuardandoId(null);
    }
  }

  const pendientes = solicitudes.filter((s) =>
    ['pendiente', 'esperando aceptación de compañera'].includes(String(s.estado_despacho || 'Pendiente').toLowerCase())
  );
  const enProceso = solicitudes.filter((s) => String(s.estado_despacho || '').toLowerCase() === 'en proceso');
  const enviados = solicitudes.filter((s) => ['enviado', 'entregado'].includes(String(s.estado_despacho || '').toLowerCase()));

  const baseLista =
    tab === 'PENDIENTES' ? pendientes : tab === 'PROCESO' ? enProceso : tab === 'ENVIADOS' ? enviados : solicitudes;

  const filtrados = baseLista.filter((s) => {
    if (!busqueda.trim()) return true;
    const q = busqueda.toLowerCase();
    return (
      String(s.nombre_completo || '').toLowerCase().includes(q) ||
      String(s.user_email || '').toLowerCase().includes(q) ||
      String(s.instagram || '').toLowerCase().includes(q) ||
      String(s.ciudad || '').toLowerCase().includes(q)
    );
  });
  return (
    <AdminShell enviosPendientes={pendientes.length}>
      <div className="space-y-5">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-black text-[#493744]">🚚 Envíos</h1>
            <p className="text-xs text-[#8d7684]">Solicitudes consolidadas, compartidas y seguimiento de paquetes.</p>
          </div>
          <button
            type="button"
            onClick={cargarEnvios}
            className="rounded-2xl border border-[#f0dce7] bg-white px-4 py-2 text-xs font-black text-[#a4567d]"
          >
            ↻ Actualizar
          </button>
        </header>

        <div className="flex flex-wrap gap-2">
          {[
            { id: 'PENDIENTES', label: `Pendientes (${pendientes.length})` },
            { id: 'PROCESO', label: `En proceso (${enProceso.length})` },
            { id: 'ENVIADOS', label: `Enviados (${enviados.length})` },
            { id: 'TODOS', label: `Todos (${solicitudes.length})` },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as any)}
              className={`rounded-full px-4 py-2 text-xs font-extrabold transition ${
                tab === t.id ? 'bg-[#B85D8A] text-white shadow-sm' : 'bg-white border border-[#F0DFE8] text-[#7B6673]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <input
          type="text"
          placeholder="🔍 Buscar por joiner, @instagram o ciudad…"
          value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
          className="w-full rounded-2xl border border-[#F0DFE8] bg-white px-4 py-3 text-xs font-bold"
        />

        {cargando ? (
          <p className="py-10 text-center text-xs font-bold text-[#9a8793]">Cargando solicitudes de envío…</p>
        ) : filtrados.length === 0 ? (
          <div className="rounded-3xl border border-[#F0DFE8] bg-white p-10 text-center text-xs text-[#9a8793]">
            No hay solicitudes en esta categoría.
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {filtrados.map((sol) => {
              const texto = String(sol.articulos_incluidos || '');
              const matchUrl = texto.match(/https?:\/\/[^\s]+/g) || [];
              const estado = String(sol.estado_despacho || 'Pendiente');

              return (
                <article key={sol.id} className="rounded-[28px] border border-[#F0DFE8] bg-white p-5 shadow-sm space-y-3 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="rounded-full bg-[#FCEAF2] px-2.5 py-0.5 text-[10px] font-black text-[#B9688D]">
                        #ENV-{sol.id} · {sol.tipo_servicio || 'INDIVIDUAL'}
                      </span>
                      <h2 className="mt-1.5 text-sm font-black text-[#493744]">
                        {sol.nombre_completo || sol.user_email} {sol.instagram ? `(@${sol.instagram})` : ''}
                      </h2>
                      <p className="text-[11px] text-[#806B79]">
                        📞 {sol.telefono} · {sol.metodo_envio} (${Number(sol.costo_envio || 0).toFixed(2)})
                      </p>
                    </div>
                    <span
                      className={`shrink-0 rounded-full px-3 py-1 text-[10px] font-extrabold ${
                        estado === 'Enviado'
                          ? 'bg-emerald-100 text-emerald-800'
                          : estado === 'En proceso'
                          ? 'bg-purple-100 text-purple-800'
                          : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {estado}
                    </span>
                  </div>

                  <div className="rounded-2xl border border-[#E4EDE7] bg-[#F6FBF8] p-3 text-[11px] text-[#435B4E]">
                    <p className="font-black">📍 {sol.ciudad} — {sol.direccion}</p>
                    <button
                      type="button"
                      onClick={() => navigator.clipboard?.writeText(`${sol.nombre_completo} | ${sol.telefono} | ${sol.ciudad} - ${sol.direccion}`)}
                      className="mt-1 text-[10px] font-extrabold text-[#57927E] underline"
                    >
                      Copiar datos de entrega
                    </button>
                  </div>

                  <div className="rounded-2xl border border-[#F4E6EE] bg-[#FFF9FC] p-3 space-y-1">
                    <p className="text-[10px] font-black uppercase text-[#B9688D]">📦 Artículos y detalles</p>
                    <p className="whitespace-pre-line text-[11px] text-[#594653]">{texto}</p>
                    {matchUrl.length > 0 && (
                      <div className="flex flex-wrap gap-2 pt-1.5">
                        {matchUrl.map((u, idx) => (
                          <a
                            key={idx}
                            href={u}
                            target="_blank"
                            rel="noreferrer"
                            className="rounded-xl bg-[#FCEAF2] px-3 py-1.5 text-[11px] font-extrabold text-[#B9688D]"
                          >
                            🧾 Ver adjunto {idx + 1} ↗
                          </a>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <input
                      type="text"
                      placeholder="Guía Servientrega…"
                      value={guias[String(sol.id)] ?? ''}
                      onChange={(e) => setGuias((prev) => ({ ...prev, [String(sol.id)]: e.target.value }))}
                      className="min-w-0 flex-1 rounded-xl border border-[#EADDE5] px-3 py-2 text-xs"
                    />
                    {estado !== 'En proceso' && estado !== 'Enviado' && (
                      <button
                        type="button"
                        disabled={guardandoId === sol.id}
                        onClick={() => actualizarEstado(sol, 'En proceso')}
                        className="rounded-xl border border-purple-200 bg-purple-50 px-3 py-2 font-extrabold text-purple-800"
                      >
                        En proceso
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={guardandoId === sol.id}
                      onClick={() => actualizarEstado(sol, 'Enviado')}
                      className="rounded-xl bg-[#57927E] px-3.5 py-2 font-extrabold text-white"
                    >
                      ✓ Enviado
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </AdminShell>
  );
}
