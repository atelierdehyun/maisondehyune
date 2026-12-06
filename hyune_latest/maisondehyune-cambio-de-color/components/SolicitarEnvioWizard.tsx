'use client';

import { useState } from 'react';
import { supabase } from '../app/supabase';

type ItemBodega = {
  idUnico: string;
  pedidoId?: any;
  origen: 'GO' | 'SHOP';
  goTitulo: string;
  productoNombre: string;
  imagenUrl: string | null;
  detalleSlot: string;
  estadoPago: string;
  estadoLogistica?: string;
};

type Props = {
  usuarioEmail: string;
  nombreInicial: string;
  instagramInicial: string;
  telefonoInicial: string;
  itemsEnBodega: ItemBodega[];
  todosLosItems: ItemBodega[];
  listaJoiners: Array<{ user_email: string; nombre_completo?: string; usuario_red?: string }>;
  onSuccess: () => Promise<void> | void;
};

const ZONAS_ENVIO = [
  { id: 'Quito ($3.50)', label: 'Quito', precio: 3.5 },
  { id: 'Provincias ($6.50)', label: 'Provincia', precio: 6.5 },
  { id: 'Selva o Galápagos ($7.50)', label: 'Selva', precio: 7.5 },
];

export default function SolicitarEnvioWizard({
  usuarioEmail,
  nombreInicial,
  instagramInicial,
  telefonoInicial,
  itemsEnBodega,
  todosLosItems,
  listaJoiners,
  onSuccess,
}: Props) {
  const [paso, setPaso] = useState<1 | 2 | 3>(1);
  const [filtroItems, setFiltroItems] = useState<'bodega' | 'todos'>('bodega');
  const [seleccionados, setSeleccionados] = useState<Record<string, boolean>>({});

  const [esCompartido, setEsCompartido] = useState(false);
  const [companeraInput, setCompaneraInput] = useState('');

  const [incluirExternos, setIncluirExternos] = useState(false);
  const [itemsExternos, setItemsExternos] = useState<string[]>(['']);
  const [fotoExternaUrl, setFotoExternaUrl] = useState('');
  const [subiendoFotoExt, setSubiendoFotoExt] = useState(false);

  const [joinerNombre, setJoinerNombre] = useState(nombreInicial || '');
  const [joinerTelefono, setJoinerTelefono] = useState(telefonoInicial || '');
  const [joinerInstagram, setJoinerInstagram] = useState(instagramInicial || '');

  const [destNombre, setDestNombre] = useState(nombreInicial || '');
  const [destTelefono, setDestTelefono] = useState(telefonoInicial || '');
  const [destCedula, setDestCedula] = useState('');
  const [destCiudad, setDestCiudad] = useState(ZONAS_ENVIO[0].label);
  const [destDireccion, setDestDireccion] = useState('');

  const [zonaSeleccionada, setZonaSeleccionada] = useState(ZONAS_ENVIO[0]);
  const [comprobanteEnvioFile, setComprobanteEnvioFile] = useState<File | null>(null);
  const [notasEntrega, setNotasEntrega] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [enviadoOk, setEnviadoOk] = useState(false);

  const listaVisible = filtroItems === 'bodega' ? itemsEnBodega : todosLosItems;
  const itemsElegidos = itemsEnBodega.filter((i) => seleccionados[i.idUnico]);
  const externosLimpios = incluirExternos ? itemsExternos.map((t) => t.trim()).filter(Boolean) : [];

  const resolverEmailCompanera = (txt: string) => {
    const limpio = txt.trim().toLowerCase();
    if (!limpio) return '';
    if (limpio.includes('@') && limpio.includes('.')) return limpio;
    const ig = limpio.replace(/^@/, '');
    const match = listaJoiners.find(
      (j) => String(j.usuario_red || '').toLowerCase().replace(/^@/, '').trim() === ig
    );
    return match?.user_email ? match.user_email.toLowerCase().trim() : '';
  };

  async function subirArchivoMedia(file: File, folder: string): Promise<string> {
    const { data: { session } } = await supabase.auth.getSession();
    const token = session?.access_token;
    if (!token) throw new Error('Inicia sesión nuevamente.');
    const fd = new FormData();
    fd.append('file', file);
    fd.append('folder', folder);
    const res = await fetch('/api/media/upload', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: fd,
    });
    const json = await res.json();
    if (!res.ok || !json?.secure_url) throw new Error(json?.error || 'No se pudo subir el archivo.');
    return String(json.secure_url);
  }
  async function handleConfirmarSolicitud() {
    if (!comprobanteEnvioFile) {
      alert('Adjunta el comprobante de pago del envío para continuar.');
      return;
    }
    setEnviando(true);
    try {
      const urlComprobanteEnvio = await subirArchivoMedia(comprobanteEnvioFile, 'comprobantes-envio');
      const emailComp = esCompartido ? resolverEmailCompanera(companeraInput) : '';

      const lineasWeb = itemsElegidos.map((i) => `• [${i.origen} · ${i.goTitulo}] ${i.productoNombre} (${i.detalleSlot})`);
      const lineasExt = externosLimpios.map((t) => `• [Compra fuera de la página] ${t}`);
      if (incluirExternos && fotoExternaUrl) {
        lineasExt.push(`• [Foto compra externa] ${fotoExternaUrl}`);
      }
      const resumenArticulos = [...lineasWeb, ...lineasExt].join('\n');

      const notasCompletas = [
        `Solicitante: ${joinerNombre} (${joinerInstagram || usuarioEmail}) · Tel: ${joinerTelefono}`,
        `Destinatario: ${destNombre} · CI: ${destCedula} · Tel: ${destTelefono}`,
        notasEntrega.trim() ? `Notas de entrega: ${notasEntrega.trim()}` : '',
        `Comprobante envío: ${urlComprobanteEnvio}`,
      ]
        .filter(Boolean)
        .join('\n');

      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token;
      if (!token) throw new Error('Inicia sesión nuevamente.');
      const warehouseLinks = itemsElegidos.map((item) => {
        if (item.origen === 'SHOP') return { source: 'SHOP', orderId: String(item.pedidoId || item.idUnico.replace(/^shop-/, '')) };
        const suffix = `-${usuarioEmail.toLowerCase().trim()}`;
        const claimKey = item.idUnico.endsWith(suffix) ? item.idUnico.slice(0, -suffix.length) : item.idUnico;
        return { source: 'GO', claimKey };
      });
      const response = await fetch('/api/shipping/request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          warehouse_links: warehouseLinks,
          companera_email: esCompartido ? emailComp : null,
          tipo_servicio: esCompartido ? 'COMPARTIDO' : 'CONSOLIDADO',
          nombre_completo: destNombre.trim(), instagram: joinerInstagram.replace('@', '').trim(),
          telefono: destTelefono.trim(), ciudad: destCiudad.trim(),
          direccion: `${destDireccion.trim()} (CI: ${destCedula.trim()})`,
          metodo_envio: zonaSeleccionada.id,
          comprobante_envio_url: urlComprobanteEnvio,
          notas_entrega: notasEntrega.trim(),
          articulos_incluidos: `${resumenArticulos}\n\n${notasCompletas}`,
        }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'No se pudo registrar la solicitud de envío.');

      setEnviadoOk(true);
      setSeleccionados({});
      setComprobanteEnvioFile(null);
      await onSuccess();
    } catch (err: any) {
      alert(err?.message || 'Error al registrar la solicitud de envío.');
    } finally {
      setEnviando(false);
    }
  }
  if (enviadoOk) {
    return (
      <div className="rounded-[26px] border border-[#CFE6D9] bg-[#F0FAF4] p-6 text-center space-y-3">
        <p className="text-3xl">🎀</p>
        <h3 className="text-base font-black text-[#435B4E]">¡Solicitud de envío enviada!</h3>
        <p className="text-xs text-[#5B7466]">
          {esCompartido
            ? 'Tu compañera recibirá la invitación en su escritorio para aceptarla. Luego Lia revisará el envío.'
            : 'Tu solicitud quedó en revisión en el panel de Hyuneatelier. Te avisaremos cuando sea aprobada.'}
        </p>
        <button
          type="button"
          onClick={() => { setEnviadoOk(false); setPaso(1); }}
          className="rounded-full bg-[#78A997] px-5 py-2.5 text-xs font-black text-white"
        >
          Hacer otra solicitud
        </button>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-[520px] rounded-[24px] border border-[#F0E3E9] bg-[#FFFCFD] p-3.5 sm:p-5 shadow-[0_8px_28px_rgba(119,69,91,0.07)] space-y-4">
      <div>
        <h2 className="text-center text-base font-black text-[#493744]">Solicitar envío</h2>
        <p className="text-center text-[10px] text-[#806B79]">Selecciona tus artículos y completa los datos de entrega.</p>
      </div>

      <div className="relative flex items-start justify-between px-3 pt-1">
        <div className="absolute left-[17%] right-[17%] top-[16px] h-px bg-[#E7D9E0]" />
        {[
          { n: 1, label: 'Artículos' },
          { n: 2, label: 'Dirección' },
          { n: 3, label: 'Confirmación' },
        ].map((st) => (
          <div key={st.n} className="relative z-10 flex w-1/3 flex-col items-center gap-1">
            <span className={`grid h-7 w-7 place-items-center rounded-full border text-[10px] font-black ${paso === st.n ? 'border-[#C96F96] bg-[#C96F96] text-white' : paso > st.n ? 'border-[#CFE6D9] bg-[#EAF5EC] text-[#548565]' : 'border-[#E7D9E0] bg-white text-[#967E8D]'}`}>
              {paso > st.n ? '✓' : st.n}
            </span>
            <span className={`text-[9px] font-semibold ${paso === st.n ? 'text-[#A94E78]' : 'text-[#806B79]'}`}>{st.label}</span>
          </div>
        ))}
      </div>
      {paso === 1 && (
        <div className="mx-auto w-full max-w-[460px] space-y-4 text-xs">
          <div className="space-y-2.5">
            <p className="font-black text-[#493744]">1. Selecciona los artículos a enviar</p>
            <div className="grid grid-cols-2 gap-2 rounded-full bg-[#F7F1F4] p-1">
              <button type="button" onClick={() => setFiltroItems('bodega')}
                className={`rounded-full py-2 text-xs font-extrabold transition ${filtroItems === 'bodega' ? 'bg-[#C96F96] text-white shadow-sm' : 'text-[#765B6B]'}`}>
                En bodega ({itemsEnBodega.length})
              </button>
              <button type="button" onClick={() => setFiltroItems('todos')}
                className={`rounded-full py-2 text-xs font-extrabold transition ${filtroItems === 'todos' ? 'bg-[#C96F96] text-white shadow-sm' : 'text-[#765B6B]'}`}>
                Todos ({todosLosItems.length})
              </button>
            </div>
            {listaVisible.length === 0 ? (
              <p className="rounded-xl border border-[#F0E5EA] bg-white p-4 text-center text-xs text-[#967E8D]">No hay artículos disponibles aquí.</p>
            ) : (
              <div className="space-y-1.5">
                {listaVisible.map((it) => {
                  const enBodega = itemsEnBodega.some((b) => b.idUnico === it.idUnico);
                  const marcado = Boolean(seleccionados[it.idUnico]);
                  return (
                    <label key={it.idUnico}
                      className={`flex min-h-[62px] items-center gap-2.5 rounded-xl border px-2.5 py-2 transition ${
                        !enBodega ? 'border-[#F0E8EC] bg-[#FAF8F9] opacity-55 cursor-not-allowed'
                        : marcado ? 'border-[#D982A7] bg-[#FFF5F8] cursor-pointer'
                        : 'border-[#F0E5EA] bg-white cursor-pointer'
                      }`}>
                      <input type="checkbox" disabled={!enBodega} checked={marcado}
                        onChange={(e) => setSeleccionados((prev) => ({ ...prev, [it.idUnico]: e.target.checked }))}
                        className="h-4 w-4 shrink-0 accent-[#C96F96]" />
                      {it.imagenUrl ? (
                        <img src={it.imagenUrl} alt="" className="h-10 w-10 shrink-0 rounded-lg border border-[#F0E5EA] bg-white object-contain" />
                      ) : (
                        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-[#F9EDF2]">{it.origen === 'SHOP' ? '🛍️' : '📦'}</span>
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[9px] font-black uppercase text-[#B9688D]">{it.origen} · {it.goTitulo}</p>
                        <p className="truncate text-[11px] font-extrabold text-[#493744]">{it.productoNombre}</p>
                        <p className="truncate text-[9px] text-[#806B79]">{it.detalleSlot}</p>
                      </div>
                      <span className={`shrink-0 rounded-full px-2 py-1 text-[9px] font-bold ${enBodega ? 'bg-[#EAF5EC] text-[#548565]' : 'bg-[#F1ECEF] text-[#8A7B84]'}`}>
                        {enBodega ? 'En bodega' : 'Pendiente'}
                      </span>
                    </label>
                  );
                })}
              </div>
            )}
          </div>

          {incluirExternos && (
            <div className="rounded-xl border border-[#F0E5EA] bg-white p-3 space-y-2">
              <p className="font-bold text-[#493744]">Compras realizadas fuera de la página</p>
              {itemsExternos.map((val, idx) => (
                <div key={idx} className="flex gap-1.5">
                  <input type="text" placeholder={`Artículo externo ${idx + 1}`} value={val}
                    onChange={(e) => setItemsExternos((prev) => prev.map((v, i) => i === idx ? e.target.value : v))}
                    className="min-w-0 flex-1 rounded-lg border border-[#EEE1E8] px-3 py-2" />
                  {idx === itemsExternos.length - 1 && <button type="button" onClick={() => setItemsExternos([...itemsExternos, ''])}
                    className="rounded-lg bg-[#C96F96] px-3 font-bold text-white">+</button>}
                </div>
              ))}
              <label className="block cursor-pointer text-[10px] font-bold text-[#B9688D]">
                <input type="file" accept="image/*" className="block w-full text-[10px]"
                  disabled={subiendoFotoExt}
                  onChange={async (e) => {
                    const f = e.target.files?.[0]; if (!f) return;
                    setSubiendoFotoExt(true);
                    try { setFotoExternaUrl(await subirArchivoMedia(f, 'envios-wsp')); }
                    catch (err: any) { alert(err?.message); }
                    finally { setSubiendoFotoExt(false); }
                  }} />
                {fotoExternaUrl ? '✓ Foto adjuntada' : 'Adjuntar foto de compra externa (opcional)'}
              </label>
            </div>
          )}
          <label className="flex items-center gap-2 text-[10px] font-semibold text-[#765B6B]">
            <input type="checkbox" checked={incluirExternos} onChange={(e) => setIncluirExternos(e.target.checked)} className="accent-[#C96F96]" />
            Añadir compras realizadas fuera de la página (IG / Google Form)
          </label>

          <div className="flex items-center justify-between rounded-xl bg-[#F9EDF2] px-3 py-2.5">
            <span className="font-bold text-[#493744]">Artículos seleccionados</span>
            <span className="font-black text-[#B9688D]">{itemsElegidos.length + externosLimpios.length}</span>
          </div>

          <section className="space-y-2">
            <p className="font-black text-[#493744]">2. Tipo de envío</p>
            <div className="grid grid-cols-2 gap-2">
              <button type="button" onClick={() => setEsCompartido(false)}
                className={`relative rounded-xl border p-3 text-left transition ${!esCompartido ? 'border-[#C96F96] bg-[#FFF4F8]' : 'border-[#EEE5EA] bg-white'}`}>
                <span className="block text-sm text-[#9D5577]">◇</span>
                <span className="block text-[11px] font-black text-[#493744]">Individual</span>
                <span className="block text-[9px] leading-tight text-[#806B79]">Recibe tus artículos en un solo paquete.</span>
                {!esCompartido && <span className="absolute right-2 top-2 text-[#C96F96]">✓</span>}
              </button>
              <button type="button" onClick={() => setEsCompartido(true)}
                className={`relative rounded-xl border p-3 text-left transition ${esCompartido ? 'border-[#C96F96] bg-[#FFF4F8]' : 'border-[#EEE5EA] bg-white'}`}>
                <span className="block text-sm text-[#9D5577]">♧</span>
                <span className="block text-[11px] font-black text-[#493744]">Compartido</span>
                <span className="block text-[9px] leading-tight text-[#806B79]">Comparte el envío con otra joiner.</span>
                {esCompartido && <span className="absolute right-2 top-2 text-[#C96F96]">✓</span>}
              </button>
            </div>
            {esCompartido && (
              <div className="rounded-xl border border-[#F0E5EA] bg-white p-3 space-y-1.5">
                <label className="font-bold text-[#B9688D]">Correo o @Instagram de tu compañera *</label>
                <input type="text" placeholder="@amiga_skz o amiga@gmail.com" value={companeraInput}
                  onChange={(e) => setCompaneraInput(e.target.value)}
                  className="w-full rounded-lg border border-[#EEE1E8] px-3 py-2.5" />
                <p className="text-[9px] text-[#806B79]">Tu compañera deberá aceptar la invitación desde su escritorio.</p>
              </div>
            )}
          </section>

          <section className="space-y-2">
            <p className="font-black text-[#493744]">3. Datos de envío</p>
            <div className="grid grid-cols-2 gap-2">
              <label className="min-w-0 space-y-1">
                <span className="text-[9px] font-bold text-[#765B6B]">Destinatario *</span>
                <input type="text" placeholder="Nombre completo" value={destNombre} onChange={(e) => setDestNombre(e.target.value)}
                  className="w-full min-w-0 rounded-lg border border-[#EADFE5] bg-white px-2.5 py-2.5 text-[10px]" />
              </label>
              <label className="min-w-0 space-y-1">
                <span className="text-[9px] font-bold text-[#765B6B]">Teléfono *</span>
                <input type="tel" placeholder="099..." value={destTelefono} onChange={(e) => setDestTelefono(e.target.value)}
                  className="w-full min-w-0 rounded-lg border border-[#EADFE5] bg-white px-2.5 py-2.5 text-[10px]" />
              </label>
              <label className="min-w-0 space-y-1">
                <span className="text-[9px] font-bold text-[#765B6B]">Ciudad / Zona *</span>
                <select value={zonaSeleccionada.id} onChange={(e) => { const zona = ZONAS_ENVIO.find((z) => z.id === e.target.value) || ZONAS_ENVIO[0]; setZonaSeleccionada(zona); setDestCiudad(zona.label); }}
                  className="w-full min-w-0 rounded-lg border border-[#EADFE5] bg-white px-2.5 py-2.5 text-[10px]">
                  {ZONAS_ENVIO.map((z) => <option key={z.id} value={z.id}>{z.label} (${z.precio.toFixed(2)})</option>)}
                </select>
              </label>
              <label className="min-w-0 space-y-1">
                <span className="text-[9px] font-bold text-[#765B6B]">Dirección completa *</span>
                <input type="text" placeholder="Calle, número, referencia" value={destDireccion} onChange={(e) => setDestDireccion(e.target.value)}
                  className="w-full min-w-0 rounded-lg border border-[#EADFE5] bg-white px-2.5 py-2.5 text-[10px]" />
              </label>
            </div>
            <label className="block space-y-1">
              <span className="text-[9px] font-bold text-[#765B6B]">Notas (opcional)</span>
              <textarea rows={2} placeholder="Ej. Entregar en recepción, coordinar por WhatsApp, etc."
                value={notasEntrega} onChange={(e) => setNotasEntrega(e.target.value)}
                className="w-full resize-none rounded-lg border border-[#EADFE5] bg-white px-3 py-2.5 text-[10px]" />
            </label>
          </section>

          <button type="button" onClick={() => {
            if (itemsElegidos.length === 0 && externosLimpios.length === 0) return alert('Selecciona al menos 1 artículo en bodega o agrega tus compras externas.');
            if (esCompartido && !resolverEmailCompanera(companeraInput)) return alert('Escribe el correo o @Instagram válido de tu compañera.');
            if (!destNombre.trim() || !destTelefono.trim() || !destCiudad.trim() || !destDireccion.trim()) return alert('Completa el destinatario, teléfono, ciudad y dirección.');
            setPaso(2);
          }} className="w-full rounded-full bg-gradient-to-r from-[#C96F96] to-[#A94E78] py-3.5 text-xs font-black text-white shadow-sm">
            Continuar <span aria-hidden="true">›</span>
          </button>
        </div>
      )}
      {paso === 2 && (
        <div className="mx-auto w-full max-w-[460px] space-y-4 text-xs">
          <section className="rounded-xl border border-[#F0E5EA] bg-white p-3.5 space-y-2.5">
            <p className="font-black text-[#493744]">Datos de quien solicita</p>
            <input type="text" placeholder="Nombre del joiner *" value={joinerNombre} onChange={(e) => setJoinerNombre(e.target.value)}
              className="w-full rounded-lg border border-[#EADFE5] px-3 py-2.5" />
            <div className="grid grid-cols-2 gap-2">
              <input type="tel" placeholder="Teléfono del joiner *" value={joinerTelefono} onChange={(e) => setJoinerTelefono(e.target.value)}
                className="min-w-0 rounded-lg border border-[#EADFE5] px-3 py-2.5" />
              <input type="text" placeholder="@Instagram *" value={joinerInstagram} onChange={(e) => setJoinerInstagram(e.target.value)}
                className="min-w-0 rounded-lg border border-[#EADFE5] px-3 py-2.5" />
            </div>
          </section>

          <section className="rounded-xl border border-[#F0E5EA] bg-white p-3.5 space-y-2.5">
            <p className="font-black text-[#493744]">Identificación del destinatario</p>
            <input type="text" placeholder="Cédula del destinatario *" value={destCedula} onChange={(e) => setDestCedula(e.target.value)}
              className="w-full rounded-lg border border-[#EADFE5] px-3 py-2.5" />
            <div className="space-y-1">
              <p className="font-bold text-[#493744]">Zona seleccionada</p>
              <p className="rounded-lg bg-[#F9EDF2] px-3 py-2.5 font-black text-[#A94E78]">{zonaSeleccionada.label} · ${zonaSeleccionada.precio.toFixed(2)}</p>
              <p className="text-[10px] text-[#806B79]">El costo del envío se paga por separado y debes adjuntar el comprobante.</p>
            </div>
          </section>

          <section className="rounded-xl border border-[#F0E5EA] bg-white p-3.5 space-y-2">
            <label className="block font-black text-[#493744]">Comprobante del envío *</label>
            <input type="file" accept="image/*,application/pdf" onChange={(e) => setComprobanteEnvioFile(e.target.files?.[0] || null)}
              className="w-full text-[10px]" />
            {comprobanteEnvioFile && <p className="text-[10px] font-bold text-emerald-700">✓ {comprobanteEnvioFile.name}</p>}
          </section>

          <div className="grid grid-cols-2 gap-2 pt-1">
            <button type="button" onClick={() => setPaso(1)} className="rounded-full border border-[#EEE6EB] py-3 font-extrabold text-[#806B79]">‹ Atrás</button>
            <button type="button" onClick={() => {
              if (!joinerNombre.trim() || !joinerTelefono.trim() || !joinerInstagram.trim()) return alert('Completa el nombre, teléfono e Instagram del joiner.');
              if (!destCedula.trim()) return alert('Completa la cédula del destinatario.');
              if (!comprobanteEnvioFile) return alert('Adjunta el comprobante de pago del envío.');
              setPaso(3);
            }} className="rounded-full bg-gradient-to-r from-[#C96F96] to-[#A94E78] py-3 font-black text-white shadow-sm">Continuar ›</button>
          </div>
        </div>
      )}
      {paso === 3 && (
        <div className="space-y-4 text-xs">
          <h3 className="text-sm font-black text-[#493744]">3. Revisa y confirma tu solicitud</h3>

          <div className="rounded-2xl border border-[#EEE6EB] bg-[#FFFFFF] p-3.5 space-y-1.5">
            <p className="font-black text-[#B9688D]">📦 Artículos a enviar ({itemsElegidos.length + externosLimpios.length})</p>
            {itemsElegidos.map((it) => (
              <p key={it.idUnico} className="text-[#493744]">• [{it.origen}] {it.productoNombre} ({it.detalleSlot})</p>
            ))}
            {externosLimpios.map((ext, idx) => (
              <p key={idx} className="text-[#435B4E]">• [Compra externa] {ext}</p>
            ))}
          </div>

          <div className="rounded-2xl border border-[#EEE6EB] bg-white p-3.5 space-y-1">
            <p className="font-black text-[#493744]">👤 Datos del joiner (solicitante)</p>
            <p className="text-[#806B79]">{joinerNombre} · {joinerTelefono} · {joinerInstagram || usuarioEmail}</p>
          </div>

          <div className="rounded-2xl border border-[#E4EDE7] bg-[#F6FBF8]/70 p-3.5 space-y-1">
            <p className="font-black text-[#435B4E]">📍 Datos del destinatario</p>
            <p className="text-[#435B4E]">{destNombre} · CI: {destCedula} · Tel: {destTelefono}</p>
            <p className="text-[#5B7466]">{destCiudad} — {destDireccion}</p>
          </div>

          <div className="flex items-center justify-between rounded-2xl border border-[#EEE6EB] bg-white p-3.5">
            <span className="font-black text-[#493744]">Zona y costo de envío ({zonaSeleccionada.label})</span>
            <span className="text-sm font-black text-[#B9688D]">${zonaSeleccionada.precio.toFixed(2)}</span>
          </div>

          <div className="rounded-2xl border border-[#EEE6EB] bg-white p-3.5 space-y-1">
            <p className="font-black text-[#493744]">🧾 Comprobante adjunto</p>
            <p className="text-[#57927E] font-bold">✓ {comprobanteEnvioFile?.name}</p>
            {notasEntrega.trim() && <p className="text-[#806B79] pt-1">Nota: {notasEntrega.trim()}</p>}
          </div>

          <p className="text-[11px] text-[#806B79]">
            ℹ️ Tu solicitud quedará en revisión en el sistema. No es necesario enviarla por WhatsApp.
          </p>

          <div className="grid grid-cols-2 gap-2 pt-1">
            <button type="button" onClick={() => setPaso(2)} className="rounded-full border border-[#EEE6EB] py-3 font-extrabold text-[#806B79]">
              ‹ Atrás
            </button>
            <button
              type="button"
              disabled={enviando}
              onClick={handleConfirmarSolicitud}
              className="rounded-full bg-[#D982A7] py-3 font-black text-white shadow-sm disabled:opacity-50"
            >
              {enviando ? 'Enviando…' : 'Enviar solicitud ♡'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
