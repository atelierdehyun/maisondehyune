'use client';

import { useCallback, useEffect, useState } from 'react';
import { firebaseAuth } from '@/lib/firebaseClient';
import AdminShell from '@/components/AdminShell';

const ESTADOS_FLUJO = [
  { id: 'Por revisar', desc: 'Solicitud recibida.' },
  { id: 'Pago verificado', desc: 'Comprobante aprobado.' },
  { id: 'Preparando', desc: 'Reuniendo y empacando artículos.' },
  { id: 'Despachado', desc: 'Envío entregado a Servientrega.' },
];

export default function AdminEnviosPage() {
  const [solicitudes, setSolicitudes] = useState<any[]>([]);
  const [perfiles, setPerfiles] = useState<any[]>([]);
  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState(false);

  const [tab, setTab] = useState<'TODAS' | 'POR_REVISAR' | 'PREPARANDO' | 'DESPACHADOS'>('TODAS');
  const [zonaFiltro, setZonaFiltro] = useState<'TODAS' | 'Quito' | 'Provincia' | 'Selva'>('TODAS');
  const [busqueda, setBusqueda] = useState('');

  const [activoId, setActivoId] = useState<any>(null);
  const [verDetalleMovil, setVerDetalleMovil] = useState(false);
  const [modalEstado, setModalEstado] = useState(false);
  const [modalDespacho, setModalDespacho] = useState(false);

  const [estadoTemp, setEstadoTemp] = useState('Por revisar');
  const [guiaInput, setGuiaInput] = useState('');
  const [fechaDespachoInput, setFechaDespachoInput] = useState('');
  const [obsDespachoInput, setObsDespachoInput] = useState('');

  const cargarEnvios = useCallback(async () => {
    setCargando(true);
    try {
      await firebaseAuth.authStateReady();
      const token = await firebaseAuth.currentUser?.getIdToken();
      if (!token) return;
      const headers = { Authorization: `Bearer ${token}` };
      const [rEnv, rPerf] = await Promise.all([
        fetch('/api/data/solicitudes_envio', { headers, cache: 'no-store' }),
        fetch('/api/data/perfiles_joiners', { headers, cache: 'no-store' }),
      ]);
      const lista = (await rEnv.json().catch(() => ({})))?.data || [];
      const perfs = (await rPerf.json().catch(() => ({})))?.data || [];
      lista.sort((a: any, b: any) => Number(b.id || 0) - Number(a.id || 0));
      setSolicitudes(lista);
      setPerfiles(perfs);
      if (!activoId && lista.at(0)) {
        setActivoId(lista.at(0).id);
      }
    } finally {
      setCargando(false);
    }
  }, [activoId]);

  useEffect(() => {
    cargarEnvios();
  }, []);

  const normalizarEstado = (raw?: string) => {
    const s = String(raw || 'Por revisar').toLowerCase();
    if (s.includes('enviad') || s.includes('despach') || s.includes('entreg')) return 'Despachado';
    if (s.includes('prepar') || s.includes('proceso')) return 'Preparando';
    if (s.includes('verific') || s.includes('aprobad')) return 'Pago verificado';
    if (s.includes('rechaz')) return 'Rechazado';
    return 'Por revisar';
  };

  const parsearSolicitud = (sol: any) => {
    const raw = String(sol?.articulos_incluidos || '');
    const lineas = raw.split('\n').map((l) => l.trim()).filter(Boolean);
    const items: Array<{ canal: string; titulo: string; detalle: string }> = [];
    const urls: string[] = [];
    let notasExtra: string[] = [];

    lineas.forEach((l) => {
      const mUrl = l.match(/https?:\/\/[^\s]+/g);
      if (mUrl) urls.push(...mUrl);
      if (l.startsWith('•')) {
        const sinPunto = l.replace(/^•\s*/, '');
        const isShop = sinPunto.toLowerCase().includes('tienda') || sinPunto.toLowerCase().includes('shop');
        const isExt = sinPunto.toLowerCase().includes('fuera de la página');
        const limpio = sinPunto.replace(/^\[[^\]]+\]\s*/, '');
        items.push({
          canal: isExt ? 'Externo' : isShop ? 'Shop' : 'GO',
          titulo: limpio,
          detalle: isExt ? 'IG / Form' : isShop ? 'Shop · 1 u.' : 'GO · 1 u.',
        });
      } else if (!l.startsWith('http')) {
        notasExtra.push(l);
      }
    });

    const met = String(sol?.metodo_envio || '');
    const zona = met.toLowerCase().includes('quito')
      ? 'Quito'
      : met.toLowerCase().includes('selva') || met.toLowerCase().includes('galápagos')
      ? 'Selva'
      : 'Provincia';

    return { items, urls, notasExtra, zona };
  };
  async function guardarCambiosSolicitud(sol: any, nuevoEst: string, conDespacho = false) {
    setGuardando(true);
    try {
      await firebaseAuth.authStateReady();
      const token = await firebaseAuth.currentUser?.getIdToken();
      if (!token) return;
      const values: Record<string, any> = { estado_despacho: nuevoEst };
      if (conDespacho) {
        if (guiaInput.trim()) values.guia_envio = guiaInput.trim();
        if (fechaDespachoInput) values.fecha_despacho = fechaDespachoInput;
        if (obsDespachoInput.trim()) values.observaciones_despacho = obsDespachoInput.trim();
      }
      await fetch('/api/data/solicitudes_envio', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ filters: [['id', sol.id]], values }),
      });
      setModalEstado(false);
      setModalDespacho(false);
      await cargarEnvios();
    } finally {
      setGuardando(false);
    }
  }

  const porRevisarCount = solicitudes.filter((s) => ['Por revisar', 'Pago verificado'].includes(normalizarEstado(s.estado_despacho))).length;
  const preparandoCount = solicitudes.filter((s) => normalizarEstado(s.estado_despacho) === 'Preparando').length;
  const despachadosCount = solicitudes.filter((s) => normalizarEstado(s.estado_despacho) === 'Despachado').length;

  const filtrados = solicitudes.filter((s) => {
    const est = normalizarEstado(s.estado_despacho);
    if (tab === 'POR_REVISAR' && !['Por revisar', 'Pago verificado'].includes(est)) return false;
    if (tab === 'PREPARANDO' && est !== 'Preparando') return false;
    if (tab === 'DESPACHADOS' && est !== 'Despachado') return false;

    const info = parsearSolicitud(s);
    if (zonaFiltro !== 'TODAS' && info.zona !== zonaFiltro) return false;

    if (busqueda.trim()) {
      const q = busqueda.toLowerCase();
      const code = `env-${String(s.id).padStart(3, '0')}`;
      return (
        code.includes(q) ||
        String(s.nombre_completo || '').toLowerCase().includes(q) ||
        String(s.user_email || '').toLowerCase().includes(q) ||
        String(s.instagram || '').toLowerCase().includes(q) ||
        String(s.ciudad || '').toLowerCase().includes(q)
      );
    }
    return true;
  });

  const activo = solicitudes.find((s) => s.id === activoId) || filtrados.at(0) || null;
  const infoActivo = activo ? parsearSolicitud(activo) : { items: [], urls: [], notasExtra: [], zona: 'Quito' };
  const estadoActivo = activo ? normalizarEstado(activo.estado_despacho) : 'Por revisar';
  const perfilJoiner = activo
    ? perfiles.find((p) => String(p.user_email || '').toLowerCase().trim() === String(activo.user_email || '').toLowerCase().trim())
    : null;
  const telLimpio = activo ? String(activo.telefono || perfilJoiner?.telefono || '').replace(/\D/g, '') : '';
  const wspLink = telLimpio
    ? `https://wa.me/${telLimpio.startsWith('593') ? telLimpio : '593' + telLimpio.replace(/^0/, '')}`
    : '';

  const badgeEstilo = (est: string) => {
    if (est === 'Despachado') return 'bg-[#E5F4EC] text-[#3F7F63]';
    if (est === 'Preparando') return 'bg-[#ECE9FB] text-[#614DA3]';
    if (est === 'Pago verificado') return 'bg-[#F9EDF2] text-[#B85D8A]';
    if (est === 'Rechazado') return 'bg-rose-100 text-rose-700';
    return 'bg-[#FFF3DC] text-[#A86F19]';
  };

  return (
    <AdminShell enviosPendientes={porRevisarCount}>
      <div className="mx-auto max-w-6xl space-y-4">
        <header className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <span className="grid h-10 w-10 place-items-center rounded-2xl bg-[#F9EDF2] text-lg text-[#B85D8A]">🚚</span>
            <div>
              <h1 className="text-xl sm:text-2xl font-black text-[#493744]">Envíos</h1>
              <p className="text-xs text-[#8d7684]">Centro de envíos nacionales</p>
            </div>
          </div>
          <button
            type="button"
            onClick={cargarEnvios}
            className="rounded-full border border-[#EEE6EB] bg-white px-3.5 py-2 text-xs font-extrabold text-[#8B647A]"
          >
            ↻ Actualizar
          </button>
        </header>

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 items-start">
          {/* Columna izquierda: Lista limpia estilo ENV-014 */}
          <aside className={`space-y-3 lg:col-span-5 ${verDetalleMovil ? 'hidden lg:block' : 'block'}`}>
            <input
              type="text"
              placeholder="🔍 Buscar por #, usuario o nombre…"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              className="w-full rounded-full border border-[#EEE6EB] bg-white px-4 py-2.5 text-xs font-bold shadow-sm"
            />

            <div className="flex gap-1.5 overflow-x-auto pb-1">
              {[
                { id: 'TODAS', label: `Todas (${solicitudes.length})` },
                { id: 'POR_REVISAR', label: `Por revisar (${porRevisarCount})` },
                { id: 'PREPARANDO', label: `Preparación (${preparandoCount})` },
                { id: 'DESPACHADOS', label: `Despachados (${despachadosCount})` },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id as any)}
                  className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-extrabold transition ${
                    tab === t.id ? 'bg-[#9E5278] text-white shadow-sm' : 'bg-white border border-[#EEE6EB] text-[#7B6673]'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div className="flex gap-1.5">
              {(['TODAS', 'Quito', 'Provincia', 'Selva'] as const).map((z) => (
                <button
                  key={z}
                  type="button"
                  onClick={() => setZonaFiltro(z)}
                  className={`rounded-full px-3 py-1 text-[11px] font-bold ${
                    zonaFiltro === z ? 'bg-[#F9EDF2] text-[#9E5278] border border-[#E5B8CE]' : 'bg-white text-[#967E8D] border border-[#F4E8EF]'
                  }`}
                >
                  {z === 'TODAS' ? 'Todas las zonas' : z}
                </button>
              ))}
            </div>

            {cargando ? (
              <p className="py-8 text-center text-xs text-[#9a8793]">Cargando envíos…</p>
            ) : filtrados.length === 0 ? (
              <div className="rounded-3xl border border-[#EEE6EB] bg-white p-8 text-center text-xs text-[#9a8793]">
                No hay envíos en esta vista.
              </div>
            ) : (
              <div className="divide-y divide-[#F4E8EF] rounded-[26px] border border-[#EEE6EB] bg-white shadow-sm overflow-hidden">
                {filtrados.map((sol) => {
                  const inf = parsearSolicitud(sol);
                  const est = normalizarEstado(sol.estado_despacho);
                  const sel = activo?.id === sol.id;
                  const igTxt = sol.instagram
                    ? `@${String(sol.instagram).replace(/^@/, '')}`
                    : String(sol.nombre_completo || sol.user_email || 'Joiner');

                  return (
                    <button
                      key={sol.id}
                      type="button"
                      onClick={() => {
                        setActivoId(sol.id);
                        setVerDetalleMovil(true);
                      }}
                      className={`w-full flex items-center justify-between gap-3 px-4 py-3.5 text-left transition ${
                        sel ? 'bg-[#F9EDF2]/55' : 'hover:bg-[#FFFFFF]'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-[#F9EDF2] text-base text-[#B85D8A]">
                          📦
                        </span>
                        <div className="min-w-0">
                          <p className="text-xs font-black text-[#493744]">
                            ENV-{String(sol.id).padStart(3, '0')}
                          </p>
                          <p className="truncate text-xs font-bold text-[#6F5B68]">{igTxt}</p>
                          <p className="text-[11px] text-[#967E8D]">
                            {inf.items.length || 1} artículo(s) · {inf.zona}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className={`rounded-full px-2.5 py-1 text-[10px] font-extrabold ${badgeEstilo(est)}`}>
                          {est}
                        </span>
                        <span className="text-sm text-[#B9688D] font-bold">›</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </aside>
          {/* Columna derecha: Ficha de detalle estilo ENV-014 */}
          <section className={`lg:col-span-7 ${verDetalleMovil ? 'block' : 'hidden lg:block'}`}>
            {!activo ? (
              <div className="rounded-[28px] border border-[#EEE6EB] bg-white p-10 text-center text-xs text-[#9a8793]">
                Selecciona un envío de la lista para ver su detalle.
              </div>
            ) : (
              <div className="rounded-[28px] border border-[#EEE6EB] bg-white p-4 sm:p-6 shadow-sm space-y-4">
                <div className="flex items-center justify-between gap-2 border-b border-[#F4E8EF] pb-3.5">
                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => setVerDetalleMovil(false)}
                      className="lg:hidden grid h-8 w-8 place-items-center rounded-full bg-[#F9EDF2] text-[#B85D8A] font-black"
                    >
                      ‹
                    </button>
                    <span className="grid h-10 w-10 place-items-center rounded-2xl bg-[#F9EDF2] text-lg text-[#B85D8A]">📦</span>
                    <div>
                      <div className="flex items-center gap-2">
                        <h2 className="text-base sm:text-lg font-black text-[#493744]">
                          ENV-{String(activo.id).padStart(3, '0')}
                        </h2>
                        <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${badgeEstilo(estadoActivo)}`}>
                          {estadoActivo}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#967E8D]">
                        Zona: {infoActivo.zona} · Envío: ${Number(activo.costo_envio || 0).toFixed(2)} USD
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setEstadoTemp(estadoActivo);
                      setModalEstado(true);
                    }}
                    className="rounded-full border border-[#EADDE5] bg-[#FFF9FB] px-3 py-1.5 text-[11px] font-extrabold text-[#9E5278]"
                  >
                    Actualizar estado
                  </button>
                </div>

                {/* Información del Joiner */}
                <div className="rounded-2xl border border-[#F4E8EF] bg-[#FFFFFF] p-3.5 space-y-2">
                  <p className="text-[11px] font-black text-[#806B79]">Información del Joiner</p>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-[#F9EDF2] text-xs font-black text-[#B85D8A]">
                        {String(activo.nombre_completo || activo.user_email || 'JN').slice(0, 2).toUpperCase()}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-xs font-black text-[#493744]">
                          {activo.instagram ? `@${String(activo.instagram).replace(/^@/, '')}` : activo.nombre_completo}
                        </p>
                        <p className="truncate text-[11px] text-[#806B79]">
                          {activo.nombre_completo || activo.user_email}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {activo.instagram && (
                        <a
                          href={`https://instagram.com{String(activo.instagram).replace(/^@/, '')}`}
                          target="_blank"
                          rel="noreferrer"
                          className="grid h-9 w-9 place-items-center rounded-full border border-[#EEE6EB] bg-white text-sm"
                          title="Instagram"
                        >
                          📷
                        </a>
                      )}
                      {wspLink && (
                        <a
                          href={wspLink}
                          target="_blank"
                          rel="noreferrer"
                          className="grid h-9 w-9 place-items-center rounded-full bg-[#E8F6EF] text-sm text-[#468A6E]"
                          title="WhatsApp"
                        >
                          💬
                        </a>
                      )}
                    </div>
                  </div>
                </div>

                {/* Destinatario */}
                <div className="rounded-2xl border border-[#F4E8EF] bg-[#FFFFFF] p-3.5 space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <p className="text-[11px] font-black text-[#806B79]">Destinatario</p>
                    <button
                      type="button"
                      onClick={() =>
                        navigator.clipboard?.writeText(
                          `${activo.nombre_completo} | Tel: ${activo.telefono} | ${activo.ciudad} - ${activo.direccion}`
                        )
                      }
                      className="text-[11px] font-extrabold text-[#9E5278] underline"
                    >
                      Copiar datos
                    </button>
                  </div>
                  <div className="space-y-1.5 text-[#493744]">
                    <p className="font-bold">👤 {activo.nombre_completo || 'Sin nombre'}</p>
                    <p className="font-bold">📞 {activo.telefono || 'Sin teléfono'}</p>
                    <p className="font-black">📍 {activo.ciudad}</p>
                    <p className="text-[11px] text-[#6F5B68] pl-5">{activo.direccion}</p>
                  </div>
                  {activo.guia_envio && (
                    <div className="mt-2 rounded-xl bg-[#E8F6EF] px-3 py-2 text-[11px] font-black text-[#3F7F63]">
                      🚚 Guía Servientrega: {activo.guia_envio}
                    </div>
                  )}
                </div>
                {/* Artículos a enviar ordenados */}
                <div className="rounded-2xl border border-[#F4E8EF] bg-[#FFFFFF] p-3.5 space-y-2.5">
                  <p className="text-xs font-black text-[#493744]">
                    Artículos a enviar ({infoActivo.items.length || 1})
                  </p>
                  {infoActivo.items.length === 0 ? (
                    <p className="text-xs text-[#6F5B68] whitespace-pre-line">{activo.articulos_incluidos}</p>
                  ) : (
                    <div className="divide-y divide-[#F4E8EF] rounded-2xl border border-[#EEE6EB] bg-white">
                      {infoActivo.items.map((it, idx) => (
                        <div key={idx} className="flex items-center gap-3 p-3 text-xs">
                          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#F9EDF2] text-base">
                            {it.canal === 'Shop' ? '🛍️' : it.canal === 'Externo' ? '✨' : '🧸'}
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="font-black text-[#493744] leading-snug">{it.titulo}</p>
                            <p className="text-[11px] text-[#967E8D]">{it.detalle}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {infoActivo.urls.length > 0 && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      {infoActivo.urls.map((u, idx) => (
                        <a
                          key={idx}
                          href={u}
                          target="_blank"
                          rel="noreferrer"
                          className="rounded-xl bg-[#F9EDF2] px-3 py-2 text-[11px] font-extrabold text-[#9E5278]"
                        >
                          🧾 Ver comprobante adjunto {idx + 1} ↗
                        </a>
                      ))}
                    </div>
                  )}
                </div>

                {/* Botones de acción abajo (como en foto 2) */}
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-1">
                  <button
                    type="button"
                    disabled={guardando}
                    onClick={() => guardarCambiosSolicitud(activo, 'Rechazado')}
                    className="rounded-full border border-[#EADDE5] bg-[#FFF9FB] py-3 text-xs font-black text-[#9E5278]"
                  >
                    Rechazar
                  </button>
                  <button
                    type="button"
                    disabled={guardando}
                    onClick={() => guardarCambiosSolicitud(activo, 'Pago verificado')}
                    className="rounded-full bg-[#9E5278] py-3 text-xs font-black text-white shadow-sm"
                  >
                    Aprobar pago
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setGuiaInput(String(activo.guia_envio || ''));
                      setFechaDespachoInput(new Date().toISOString().slice(0, 10));
                      setObsDespachoInput(String(activo.observaciones_despacho || ''));
                      setModalDespacho(true);
                    }}
                    className="col-span-2 sm:col-span-1 rounded-full bg-[#57927E] py-3 text-xs font-black text-white shadow-sm"
                  >
                    🚚 Registrar despacho
                  </button>
                </div>
              </div>
            )}
          </section>
        </div>
      </div>

      {/* Modal 1: Actualizar estado (4 pasos como en foto 3 izquierda) */}
      {modalEstado && activo && (
        <div onClick={() => setModalEstado(false)} className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div onClick={(e) => e.stopPropagation()} className="w-full max-w-sm rounded-[28px] bg-white p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-black text-[#493744]">Actualizar estado</h3>
              <button type="button" onClick={() => setModalEstado(false)} className="text-xs font-bold text-[#967E8D]">✕</button>
            </div>
            <div className="space-y-2.5">
              {ESTADOS_FLUJO.map((st) => {
                const marcado = estadoTemp === st.id;
                return (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => setEstadoTemp(st.id)}
                    className={`w-full flex items-start gap-3 rounded-2xl border p-3 text-left transition ${
                      marcado ? 'border-[#9E5278] bg-[#F9EDF2]/50' : 'border-[#EEE6EB] bg-white'
                    }`}
                  >
                    <span className={`mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full text-[11px] font-black ${marcado ? 'bg-[#9E5278] text-white' : 'border border-[#D9C1CE] text-transparent'}`}>
                      ✓
                    </span>
                    <div>
                      <p className="text-xs font-black text-[#493744]">{st.id}</p>
                      <p className="text-[11px] text-[#806B79]">{st.desc}</p>
                    </div>
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              disabled={guardando}
              onClick={() => guardarCambiosSolicitud(activo, estadoTemp)}
              className="w-full rounded-full bg-[#9E5278] py-3 text-xs font-black text-white"
            >
              {guardando ? 'Guardando…' : 'Guardar cambios'}
            </button>
          </div>
        </div>
      )}

      {/* Modal 2: Registrar despacho Servientrega (como en foto 3 centro) */}
      {modalDespacho && activo && (
        <div onClick={() => setModalDespacho(false)} className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div onClick={(e) => e.stopPropagation()} className="w-full max-w-sm rounded-[28px] bg-white p-5 shadow-2xl space-y-3.5 text-xs">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-black text-[#493744]">🚚 Registrar despacho</h3>
              <button type="button" onClick={() => setModalDespacho(false)} className="text-xs font-bold text-[#967E8D]">✕</button>
            </div>
            <p className="text-center text-[11px] text-[#806B79]">Completa la información del envío en Servientrega.</p>
            <div>
              <label className="font-black text-[#493744]">Número de guía *</label>
              <input
                type="text"
                placeholder="Ej. 1234567890"
                value={guiaInput}
                onChange={(e) => setGuiaInput(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#EEE6EB] px-3 py-2.5 font-bold"
              />
            </div>
            <div>
              <label className="font-black text-[#493744]">Fecha de despacho *</label>
              <input
                type="date"
                value={fechaDespachoInput}
                onChange={(e) => setFechaDespachoInput(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#EEE6EB] px-3 py-2.5 font-bold"
              />
            </div>
            <div>
              <label className="font-black text-[#493744]">Observaciones (opcional)</label>
              <input
                type="text"
                placeholder="Ej. Entregado en agencia principal."
                value={obsDespachoInput}
                onChange={(e) => setObsDespachoInput(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#EEE6EB] px-3 py-2.5"
              />
            </div>
            <button
              type="button"
              disabled={guardando}
              onClick={() => guardarCambiosSolicitud(activo, 'Despachado', true)}
              className="w-full rounded-full bg-[#9E5278] py-3 text-xs font-black text-white"
            >
              {guardando ? 'Registrando…' : 'Registrar envío'}
            </button>
          </div>
        </div>
      )}
    </AdminShell>
  );
}
