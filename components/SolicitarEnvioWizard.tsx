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
  const [destCiudad, setDestCiudad] = useState('');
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

      const { error } = await supabase.from('solicitudes_envio').insert([
        {
          user_email: usuarioEmail,
          companera_email: esCompartido ? emailComp : null,
          tipo_servicio: esCompartido ? 'COMPARTIDO' : 'CONSOLIDADO',
          // Campos históricos conservados para compatibilidad con el panel actual.
          nombre_completo: destNombre.trim(),
          instagram: joinerInstagram.replace('@', '').trim(),
          telefono: destTelefono.trim(),
          ciudad: destCiudad.trim(),
          direccion: `${destDireccion.trim()} (CI: ${destCedula.trim()})`,
          metodo_envio: zonaSeleccionada.id,
          costo_envio: zonaSeleccionada.precio,
          // Datos estructurados para revisión administrativa y futuras etiquetas.
          solicitante_nombre: joinerNombre.trim(),
          solicitante_telefono: joinerTelefono.trim(),
          solicitante_instagram: joinerInstagram.replace('@', '').trim(),
          destinatario_nombre: destNombre.trim(),
          destinatario_telefono: destTelefono.trim(),
          destinatario_cedula: destCedula.trim(),
          direccion_exacta: destDireccion.trim(),
          zona_envio: zonaSeleccionada.label,
          comprobante_envio_url: urlComprobanteEnvio,
          notas_entrega: notasEntrega.trim(),
          articulos_incluidos: `${resumenArticulos}\n\n${notasCompletas}`,
          estado_despacho: esCompartido ? 'Esperando aceptación de compañera' : 'Pendiente',
        },
      ]);

      if (error) throw new Error(error.message);

      for (const it of itemsElegidos) {
        if (it.origen === 'SHOP' && it.idUnico.startsWith('shop-')) {
          const idPed = Number(it.idUnico.replace('shop-', ''));
          await supabase.from('pedidos').update({ estado_envio: 'Envío solicitado' }).eq('id', idPed);
        }
      }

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
    <div className="rounded-[26px] border border-[#E4EDE7] bg-white p-4 sm:p-6 shadow-sm space-y-5">
      <div>
        <h2 className="text-lg font-black text-[#493744]">📦 Solicitar envío</h2>
        <p className="text-xs text-[#806B79]">Envía los artículos de tu bodega a Ecuador.</p>
      </div>

      <div className="grid grid-cols-3 gap-2">
        {[
          { n: 1, label: 'Artículos' },
          { n: 2, label: 'Datos' },
          { n: 3, label: 'Confirmación' },
        ].map((st) => (
          <div
            key={st.n}
            className={`flex flex-col items-center rounded-2xl py-2 text-center border ${
              paso === st.n
                ? 'border-[#D982A7] bg-[#FCEAF2] text-[#B9688D]'
                : paso > st.n
                ? 'border-[#CFE6D9] bg-[#F0FAF4] text-[#57927E]'
                : 'border-[#F0DFE8] bg-[#FFF9FC] text-[#967E8D]'
            }`}
          >
            <span className="text-xs font-black">{paso > st.n ? '✓' : st.n}</span>
            <span className="text-[10px] font-extrabold">{st.label}</span>
          </div>
        ))}
      </div>
      {paso === 1 && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setEsCompartido(false)}
              className={`rounded-2xl py-2.5 text-xs font-extrabold border ${!esCompartido ? 'bg-[#78A997] text-white border-[#78A997]' : 'bg-[#FFF9FC] text-[#5B7466] border-[#E4EDE7]'}`}
            >
              🚚 Envío individual
            </button>
            <button
              type="button"
              onClick={() => setEsCompartido(true)}
              className={`rounded-2xl py-2.5 text-xs font-extrabold border ${esCompartido ? 'bg-[#D982A7] text-white border-[#D982A7]' : 'bg-[#FFF9FC] text-[#94798A] border-[#F0DFE8]'}`}
            >
              🤝 Envío compartido
            </button>
          </div>

          {esCompartido && (
            <div className="rounded-2xl border border-[#F0D7E4] bg-[#FCEAF2]/60 p-3.5 space-y-1.5">
              <label className="text-[11px] font-black text-[#B9688D]">Correo o @instagram de tu compañera *</label>
              <input
                type="text"
                placeholder="Ej. @amiga_skz o amiga@gmail.com"
                value={companeraInput}
                onChange={(e) => setCompaneraInput(e.target.value)}
                className="w-full rounded-xl border border-[#EBC9D9] bg-white px-3 py-2.5 text-xs font-bold"
              />
              <p className="text-[10px] text-[#806B79]">Ella deberá aceptar la invitación desde su escritorio.</p>
            </div>
          )}

          <div className="space-y-2.5">
            <p className="text-xs font-black text-[#493744]">1. Selecciona los artículos a enviar</p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setFiltroItems('bodega')}
                className={`rounded-full py-2 text-xs font-extrabold ${filtroItems === 'bodega' ? 'bg-[#D982A7] text-white' : 'bg-[#FFF5F8] text-[#94798A]'}`}
              >
                En bodega ({itemsEnBodega.length})
              </button>
              <button
                type="button"
                onClick={() => setFiltroItems('todos')}
                className={`rounded-full py-2 text-xs font-extrabold ${filtroItems === 'todos' ? 'bg-[#D982A7] text-white' : 'bg-[#FFF5F8] text-[#94798A]'}`}
              >
                Todos ({todosLosItems.length})
              </button>
            </div>

            {listaVisible.length === 0 ? (
              <p className="rounded-2xl bg-[#FFF9FC] p-4 text-center text-xs text-[#967E8D]">No hay artículos disponibles aquí.</p>
            ) : (
              <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                {listaVisible.map((it) => {
                  const enBodega = itemsEnBodega.some((b) => b.idUnico === it.idUnico);
                  const marcado = Boolean(seleccionados[it.idUnico]);
                  return (
                    <label
                      key={it.idUnico}
                      className={`flex items-center gap-3 rounded-2xl border p-3 text-xs ${
                        !enBodega
                          ? 'border-[#F0DFE8] bg-zinc-50/70 opacity-60 cursor-not-allowed'
                          : marcado
                          ? 'border-[#D982A7] bg-[#FCEAF2]/50 cursor-pointer'
                          : 'border-[#F0DFE8] bg-white cursor-pointer'
                      }`}
                    >
                      <input
                        type="checkbox"
                        disabled={!enBodega}
                        checked={marcado}
                        onChange={(e) => setSeleccionados((prev) => ({ ...prev, [it.idUnico]: e.target.checked }))}
                        className="h-4 w-4 accent-[#D982A7]"
                      />
                      {it.imagenUrl ? (
                        <img src={it.imagenUrl} alt="" className="h-11 w-11 rounded-xl object-contain border bg-white shrink-0" />
                      ) : (
                        <span className="grid h-11 w-11 place-items-center rounded-xl bg-[#FCEAF2] text-base shrink-0">
                          {it.origen === 'SHOP' ? '🛍️' : '📦'}
                        </span>
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="text-[10px] font-black uppercase text-[#B9688D] truncate">{it.origen} · {it.goTitulo}</p>
                        <p className="font-black text-[#493744] truncate">{it.productoNombre}</p>
                        <p className="text-[10px] text-[#806B79]">{it.detalleSlot} {!enBodega ? '· Aún no llega a bodega' : ''}</p>
                      </div>
                    </label>
                  );
                })}
              </div>
            )}
          </div>
          <div className="rounded-2xl border border-[#DCEBE3] bg-[#F6FBF8] p-3.5 space-y-2">
            <label className="flex items-center gap-2 text-xs font-black text-[#435B4E] cursor-pointer">
              <input
                type="checkbox"
                checked={incluirExternos}
                onChange={(e) => setIncluirExternos(e.target.checked)}
                className="h-4 w-4 accent-[#78A997]"
              />
              <span>☑️ Compras realizadas fuera de la página (IG / Google Form)</span>
            </label>
            {incluirExternos && (
              <div className="space-y-2 pt-1">
                {itemsExternos.map((val, idx) => (
                  <div key={idx} className="flex gap-1.5">
                    <input
                      type="text"
                      placeholder={`Artículo externo ${idx + 1} (ej. PC Sunoo IG / Google Form)`}
                      value={val}
                      onChange={(e) => setItemsExternos((prev) => prev.map((v, i) => (i === idx ? e.target.value : v)))}
                      className="flex-1 rounded-xl border border-[#D4E6DC] bg-white px-3 py-2 text-xs"
                    />
                    {idx === itemsExternos.length - 1 && (
                      <button type="button" onClick={() => setItemsExternos([...itemsExternos, ''])} className="rounded-xl bg-[#78A997] px-3 py-2 text-xs font-black text-white">+</button>
                    )}
                  </div>
                ))}
                <label className="flex cursor-pointer items-center justify-center rounded-xl border border-dashed border-[#9BC2B0] bg-white px-3 py-2 text-xs font-bold text-[#4C7A65]">
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    disabled={subiendoFotoExt}
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      setSubiendoFotoExt(true);
                      try { setFotoExternaUrl(await subirArchivoMedia(f, 'envios-wsp')); } catch (err: any) { alert(err?.message); } finally { setSubiendoFotoExt(false); }
                    }}
                  />
                  {subiendoFotoExt ? 'Subiendo foto…' : '📸 Adjuntar foto de compras externas (opcional)'}
                </label>
                {fotoExternaUrl && <p className="text-[11px] font-bold text-emerald-700">✅ Foto adjuntada</p>}
              </div>
            )}
          </div>

          <div className="flex items-center justify-between rounded-2xl bg-[#FCEAF2] px-4 py-3 text-xs">
            <span className="font-bold text-[#493744]">Artículos seleccionados</span>
            <span className="font-black text-[#B9688D]">{itemsElegidos.length + externosLimpios.length} artículos</span>
          </div>

          <button
            type="button"
            onClick={() => {
              if (itemsElegidos.length === 0 && externosLimpios.length === 0) {
                return alert('Selecciona al menos 1 artículo en bodega o agrega tus compras fuera de la página.');
              }
              if (esCompartido && !resolverEmailCompanera(companeraInput)) {
                return alert('Escribe el correo o @instagram válido de tu compañera.');
              }
              setPaso(2);
            }}
            className="w-full rounded-full bg-[#D982A7] py-3.5 text-xs font-black text-white shadow-sm"
          >
            Continuar ›
          </button>
        </div>
      )}
      {paso === 2 && (
        <div className="space-y-4 text-xs">
          <div className="rounded-2xl border border-[#F0DFE8] bg-[#FFF9FC] p-3.5 space-y-2.5">
            <p className="font-black text-[#493744]">2. Datos del joiner (quien solicita)</p>
            <input type="text" placeholder="Nombre del joiner *" value={joinerNombre} onChange={(e) => setJoinerNombre(e.target.value)} className="w-full rounded-xl border border-[#EADDE5] bg-white px-3 py-2.5" />
            <div className="grid grid-cols-2 gap-2">
              <input type="tel" placeholder="Teléfono del joiner *" value={joinerTelefono} onChange={(e) => setJoinerTelefono(e.target.value)} className="rounded-xl border border-[#EADDE5] bg-white px-3 py-2.5" />
              <input type="text" placeholder="@instagram *" value={joinerInstagram} onChange={(e) => setJoinerInstagram(e.target.value)} className="rounded-xl border border-[#EADDE5] bg-white px-3 py-2.5" />
            </div>
          </div>

          <div className="rounded-2xl border border-[#E4EDE7] bg-[#F6FBF8]/70 p-3.5 space-y-2.5">
            <div>
              <p className="font-black text-[#435B4E]">3. Datos de la persona que recibirá el envío</p>
              <p className="text-[10px] text-[#6B8276]">Puede ser el mismo joiner u otra persona (por ejemplo, un familiar o tutor).</p>
            </div>
            <input type="text" placeholder="Nombre del destinatario *" value={destNombre} onChange={(e) => setDestNombre(e.target.value)} className="w-full rounded-xl border border-[#D4E6DC] bg-white px-3 py-2.5" />
            <div className="grid grid-cols-2 gap-2">
              <input type="tel" placeholder="Teléfono destinatario *" value={destTelefono} onChange={(e) => setDestTelefono(e.target.value)} className="rounded-xl border border-[#D4E6DC] bg-white px-3 py-2.5" />
              <input type="text" placeholder="Cédula *" value={destCedula} onChange={(e) => setDestCedula(e.target.value)} className="rounded-xl border border-[#D4E6DC] bg-white px-3 py-2.5" />
            </div>
            <input type="text" placeholder="Ciudad / Provincia *" value={destCiudad} onChange={(e) => setDestCiudad(e.target.value)} className="w-full rounded-xl border border-[#D4E6DC] bg-white px-3 py-2.5" />
            <input type="text" placeholder="Dirección exacta o agencia Servientrega *" value={destDireccion} onChange={(e) => setDestDireccion(e.target.value)} className="w-full rounded-xl border border-[#D4E6DC] bg-white px-3 py-2.5" />
          </div>

          <div className="space-y-2">
            <p className="font-black text-[#493744]">Zona de envío *</p>
            <div className="grid grid-cols-3 gap-2">
              {ZONAS_ENVIO.map((z) => {
                const activo = zonaSeleccionada.id === z.id;
                return (
                  <button
                    key={z.id}
                    type="button"
                    onClick={() => setZonaSeleccionada(z)}
                    className={`rounded-2xl border p-3 text-center transition ${
                      activo ? 'border-[#78A997] bg-[#F0FAF4] text-[#435B4E] shadow-sm' : 'border-[#F0DFE8] bg-white text-[#806B79]'
                    }`}
                  >
                    <p className="font-extrabold">{z.label}</p>
                    <p className="mt-0.5 text-sm font-black">${z.precio.toFixed(2)}</p>
                  </button>
                );
              })}
            </div>
            <p className="text-[10px] text-[#806B79]">ℹ️ El costo del envío se paga por separado y debe adjuntarse su comprobante.</p>
          </div>

          <div className="rounded-2xl border border-[#F0DFE8] bg-[#FFF9FC] p-3.5 space-y-1.5">
            <label className="font-black text-[#493744] block">Comprobante del envío *</label>
            <input
              type="file"
              accept="image/*,application/pdf"
              onChange={(e) => setComprobanteEnvioFile(e.target.files?.[0] || null)}
              className="w-full text-[11px]"
            />
            {comprobanteEnvioFile && <p className="text-[11px] font-bold text-emerald-700">✓ {comprobanteEnvioFile.name}</p>}
          </div>

          <div>
            <label className="font-bold text-[#806B79]">Notas de entrega (opcional)</label>
            <input
              type="text"
              placeholder="Ej. Entregar después de las 17h, dejar en recepción, etc."
              value={notasEntrega}
              onChange={(e) => setNotasEntrega(e.target.value)}
              className="mt-1 w-full rounded-xl border border-[#EADDE5] px-3 py-2.5"
            />
          </div>

          <div className="grid grid-cols-2 gap-2 pt-1">
            <button type="button" onClick={() => setPaso(1)} className="rounded-full border border-[#EADDE5] py-3 font-extrabold text-[#806B79]">
              ‹ Atrás
            </button>
            <button
              type="button"
              onClick={() => {
                if (!joinerNombre.trim() || !joinerTelefono.trim() || !joinerInstagram.trim()) return alert('Completa el nombre, teléfono e Instagram del joiner.');
                if (!destNombre.trim() || !destTelefono.trim() || !destCedula.trim() || !destCiudad.trim() || !destDireccion.trim()) {
                  return alert('Completa todos los datos del destinatario (incluida la cédula).');
                }
                if (!comprobanteEnvioFile) return alert('Adjunta el comprobante de pago del envío.');
                setPaso(3);
              }}
              className="rounded-full bg-[#D982A7] py-3 font-black text-white shadow-sm"
            >
              Continuar ›
            </button>
          </div>
        </div>
      )}
      {paso === 3 && (
        <div className="space-y-4 text-xs">
          <h3 className="text-sm font-black text-[#493744]">3. Revisa y confirma tu solicitud</h3>

          <div className="rounded-2xl border border-[#F0DFE8] bg-[#FFF9FC] p-3.5 space-y-1.5">
            <p className="font-black text-[#B9688D]">📦 Artículos a enviar ({itemsElegidos.length + externosLimpios.length})</p>
            {itemsElegidos.map((it) => (
              <p key={it.idUnico} className="text-[#493744]">• [{it.origen}] {it.productoNombre} ({it.detalleSlot})</p>
            ))}
            {externosLimpios.map((ext, idx) => (
              <p key={idx} className="text-[#435B4E]">• [Compra externa] {ext}</p>
            ))}
          </div>

          <div className="rounded-2xl border border-[#F0DFE8] bg-white p-3.5 space-y-1">
            <p className="font-black text-[#493744]">👤 Datos del joiner (solicitante)</p>
            <p className="text-[#806B79]">{joinerNombre} · {joinerTelefono} · {joinerInstagram || usuarioEmail}</p>
          </div>

          <div className="rounded-2xl border border-[#E4EDE7] bg-[#F6FBF8]/70 p-3.5 space-y-1">
            <p className="font-black text-[#435B4E]">📍 Datos del destinatario</p>
            <p className="text-[#435B4E]">{destNombre} · CI: {destCedula} · Tel: {destTelefono}</p>
            <p className="text-[#5B7466]">{destCiudad} — {destDireccion}</p>
          </div>

          <div className="flex items-center justify-between rounded-2xl border border-[#F0DFE8] bg-white p-3.5">
            <span className="font-black text-[#493744]">Zona y costo de envío ({zonaSeleccionada.label})</span>
            <span className="text-sm font-black text-[#B9688D]">${zonaSeleccionada.precio.toFixed(2)}</span>
          </div>

          <div className="rounded-2xl border border-[#F0DFE8] bg-white p-3.5 space-y-1">
            <p className="font-black text-[#493744]">🧾 Comprobante adjunto</p>
            <p className="text-[#57927E] font-bold">✓ {comprobanteEnvioFile?.name}</p>
            {notasEntrega.trim() && <p className="text-[#806B79] pt-1">Nota: {notasEntrega.trim()}</p>}
          </div>

          <p className="text-[11px] text-[#806B79]">
            ℹ️ Tu solicitud quedará en revisión en el sistema. No es necesario enviarla por WhatsApp.
          </p>

          <div className="grid grid-cols-2 gap-2 pt-1">
            <button type="button" onClick={() => setPaso(2)} className="rounded-full border border-[#EADDE5] py-3 font-extrabold text-[#806B79]">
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
