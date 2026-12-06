'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { firebaseAuth } from '@/lib/firebaseClient';
import AdminShell from '@/components/AdminShell';

type Receipt = { id: string; joiner_email: string; joiner_name?: string; item_name: string; order_id?: string | null; claim_key?: string | null; source: string; quantity: number; received_at: string; photo_url?: string | null; notes?: string | null; status: string };
const input = 'w-full rounded-xl border border-[#eadfe6] bg-white px-3 py-2.5 text-sm text-[#493744] outline-none focus:border-[#d98bad]';
const daysOld = (date: string) => Math.max(0, Math.floor((Date.now() - new Date(date).getTime()) / 86400000));
const ageStatus = (r: Receipt) => r.status !== 'En almacén' ? r.status : daysOld(r.received_at) >= 30 ? 'Abandonado' : daysOld(r.received_at) >= 28 ? 'Día 28 · urgente' : daysOld(r.received_at) >= 25 ? 'Día 25 · alerta' : daysOld(r.received_at) >= 20 ? 'Día 20 · aviso' : 'En plazo';

export default function AdminAlmacenPage() {
  const [rows, setRows] = useState<Receipt[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [joinerEmail, setJoinerEmail] = useState('');
  const [itemName, setItemName] = useState('');
  const [orderId, setOrderId] = useState('');
  const [claimKey, setClaimKey] = useState('');
  const [source, setSource] = useState('GO');
  const [quantity, setQuantity] = useState('1');
  const [receivedAt, setReceivedAt] = useState(new Date().toISOString().slice(0, 10));
  const [photoUrl, setPhotoUrl] = useState('');
  const [notes, setNotes] = useState('');
  const [filter, setFilter] = useState('Todos');

  const token = useCallback(async () => { await firebaseAuth.authStateReady(); return firebaseAuth.currentUser?.getIdToken(); }, []);
  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const t = await token(); if (!t) throw new Error('Inicia sesión como administradora.');
      const res = await fetch('/api/admin/warehouse', { headers: { Authorization: `Bearer ${t}` }, cache: 'no-store' });
      const json = await res.json(); if (!res.ok) throw new Error(json.error || 'No se pudo cargar el almacén.');
      const list: Receipt[] = json.data || [];
      setRows(list);
    } catch (e: any) { setError(e.message || 'Error al cargar.'); }
    finally { setLoading(false); }
  }, [token]);
  useEffect(() => { load(); }, [load]);

  const counts = useMemo(() => ({ total: rows.filter(r => r.status === 'En almacén').length, d20: rows.filter(r => r.status === 'En almacén' && daysOld(r.received_at) >= 20 && daysOld(r.received_at) < 25).length, d25: rows.filter(r => r.status === 'En almacén' && daysOld(r.received_at) >= 25 && daysOld(r.received_at) < 28).length, d28: rows.filter(r => r.status === 'En almacén' && daysOld(r.received_at) >= 28 && daysOld(r.received_at) < 30).length, expired: rows.filter(r => r.status === 'Abandonado').length }), [rows]);
  const visible = rows.filter(r => filter === 'Todos' || (filter === 'En almacén' ? r.status === 'En almacén' : filter === 'Alertas' ? r.status === 'En almacén' && daysOld(r.received_at) >= 20 : r.status === filter));

  async function addReceipt(e: React.FormEvent) {
    e.preventDefault(); setSaving(true); setError('');
    try {
      const t = await token(); if (!t) throw new Error('Inicia sesión como administradora.');
      const res = await fetch('/api/admin/warehouse', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${t}` }, body: JSON.stringify({ joinerEmail, itemName, orderId, claimKey, source, quantity, receivedAt: new Date(`${receivedAt}T12:00:00`).toISOString(), photoUrl, notes }) });
      const json = await res.json(); if (!res.ok) throw new Error(json.error || 'No se pudo guardar la recepción.');
      setRows(current => [json.data, ...current]); setJoinerEmail(''); setItemName(''); setOrderId(''); setClaimKey(''); setQuantity('1'); setPhotoUrl(''); setNotes('');
    } catch (e: any) { setError(e.message || 'Error al guardar.'); }
    finally { setSaving(false); }
  }
  async function setStatus(id: string, status: string) {
    const t = await token(); if (!t) return;
    const res = await fetch('/api/admin/warehouse', { method: 'PATCH', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${t}` }, body: JSON.stringify({ id, status }) });
    const json = await res.json(); if (!res.ok) { setError(json.error || 'No se pudo actualizar.'); return; }
    setRows(current => current.map(r => r.id === id ? { ...r, status } : r));
  }

  return <AdminShell><div className="mx-auto max-w-6xl space-y-5">
    <header className="flex flex-wrap items-center justify-between gap-3"><div><p className="text-[10px] font-black uppercase tracking-[.22em] text-[#c17d9e]">HYUNEATELIER · OPERACIONES</p><h1 className="mt-1 text-2xl font-black text-[#493744]">Almacén</h1><p className="text-sm text-[#8d7684]">Recepciones, permanencia y alertas de 20, 25, 28 y 30 días</p></div><button onClick={load} className="rounded-full border border-[#eadfe6] bg-white px-4 py-2 text-sm font-bold text-[#8b647a]">↻ Actualizar</button></header>
    <section className="grid grid-cols-2 gap-3 sm:grid-cols-5">{[{label:'En almacén',value:counts.total},{label:'Aviso · día 20',value:counts.d20},{label:'Alerta · día 25',value:counts.d25},{label:'Urgente · día 28',value:counts.d28},{label:'Abandonados',value:counts.expired}].map((x,i)=><div key={x.label} className="rounded-2xl border border-[#eee5eb] bg-white p-4"><p className="text-xs text-[#907c89]">{x.label}</p><p className="mt-1 text-2xl font-black text-[#493744]">{x.value}</p></div>)}</section>
    <section className="rounded-3xl border border-[#eee5eb] bg-white p-4 sm:p-5"><h2 className="text-lg font-black text-[#493744]">＋ Registrar llegada física</h2><p className="mb-4 text-xs text-[#907c89]">El contador de 30 días comienza desde esta fecha, registrada por administración.</p>
      <form onSubmit={addReceipt} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3"><label className="text-xs font-bold text-[#765e6d]">Correo del joiner<input required type="email" value={joinerEmail} onChange={e=>setJoinerEmail(e.target.value)} className={`${input} mt-1`} placeholder="correo@ejemplo.com"/></label><label className="text-xs font-bold text-[#765e6d]">Artículo / descripción<input required value={itemName} onChange={e=>setItemName(e.target.value)} className={`${input} mt-1`} placeholder="Album, photocard, merch…"/></label><label className="text-xs font-bold text-[#765e6d]">ID del pedido {source === 'SHOP' ? '(obligatorio)' : '(no aplica)'}<input required={source === 'SHOP'} disabled={source !== 'SHOP'} value={orderId} onChange={e=>setOrderId(e.target.value)} className={`${input} mt-1`} placeholder="ID exacto de Shop"/></label><label className="text-xs font-bold text-[#765e6d]">Claim key {source === 'GO' ? '(obligatorio)' : '(no aplica)'}<input required={source === 'GO'} disabled={source !== 'GO'} value={claimKey} onChange={e=>setClaimKey(e.target.value)} className={`${input} mt-1`} placeholder="ID-producto-integrante"/></label><label className="text-xs font-bold text-[#765e6d]">Procedencia<select value={source} onChange={e=>{setSource(e.target.value);setOrderId('');setClaimKey('')}} className={`${input} mt-1`}><option value="GO">GO</option><option value="SHOP">Shop</option><option value="EXTERNO">Externo</option></select></label><label className="text-xs font-bold text-[#765e6d]">Cantidad<input type="number" min="1" max="500" value={quantity} onChange={e=>setQuantity(e.target.value)} className={`${input} mt-1`}/></label><label className="text-xs font-bold text-[#765e6d]">Fecha de recepción<input type="date" required value={receivedAt} onChange={e=>setReceivedAt(e.target.value)} className={`${input} mt-1`}/></label><label className="text-xs font-bold text-[#765e6d]">URL de foto (opcional)<input type="url" value={photoUrl} onChange={e=>setPhotoUrl(e.target.value)} className={`${input} mt-1`} placeholder="https://…"/></label><label className="text-xs font-bold text-[#765e6d] sm:col-span-2">Notas<input value={notes} onChange={e=>setNotes(e.target.value)} className={`${input} mt-1`} placeholder="Caja, tracking, observaciones…"/></label><div className="flex items-end"><button disabled={saving} className="w-full rounded-xl bg-[#d98bad] px-4 py-3 text-sm font-extrabold text-white disabled:opacity-60">{saving?'Guardando…':'Registrar recepción'}</button></div></form>
    </section>
    {error && <p role="alert" className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
    <section className="overflow-hidden rounded-3xl border border-[#eee5eb] bg-white"><div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#f1eaf0] p-4"><h2 className="font-black text-[#493744]">Registro de almacén</h2><select value={filter} onChange={e=>setFilter(e.target.value)} className="rounded-full border border-[#eadfe6] bg-white px-3 py-2 text-xs font-bold text-[#765e6d]"><option>Todos</option><option>En almacén</option><option>Alertas</option><option>Despachado</option><option>Retirado</option><option>Abandonado</option></select></div>
      {loading ? <p className="p-8 text-center text-sm text-[#907c89]">Cargando registros…</p> : visible.length === 0 ? <p className="p-8 text-center text-sm text-[#907c89]">Todavía no hay recepciones registradas en esta vista.</p> : <div className="divide-y divide-[#f1eaf0]">{visible.map(r=>{const age=daysOld(r.received_at);const status=ageStatus(r);const warning=age>=28&&r.status==='En almacén';return <article key={r.id} className="grid gap-3 p-4 sm:grid-cols-[1fr_auto] sm:items-center"><div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><h3 className="font-extrabold text-[#493744]">{r.item_name}</h3><span className={`rounded-full px-2.5 py-1 text-[10px] font-black ${warning?'bg-rose-100 text-rose-700':age>=20&&r.status==='En almacén'?'bg-amber-100 text-amber-800':'bg-[#eaf6ef] text-[#47785e]'}`}>{status}</span></div><p className="mt-1 text-xs text-[#907c89]">{r.joiner_name || r.joiner_email} · {r.source} · {r.quantity} u.</p>{(r.order_id || r.claim_key) && <p className="mt-1 break-all text-[11px] text-[#9a8290]">{r.order_id ? `Pedido: ${r.order_id}` : ''}{r.order_id && r.claim_key ? ' · ' : ''}{r.claim_key ? `Claim: ${r.claim_key}` : ''}</p>}<p className="mt-1 text-xs text-[#907c89]">Recibido: {new Date(r.received_at).toLocaleDateString('es-EC')} · {age} día(s) en almacén</p>{r.notes&&<p className="mt-1 text-xs text-[#765e6d]">{r.notes}</p>}{r.photo_url&&<a className="mt-1 inline-block text-xs font-bold text-[#b66f91] underline" href={r.photo_url} target="_blank" rel="noreferrer">Ver foto de recepción</a>}</div><div className="flex flex-wrap gap-2">{r.status==='En almacén'&&<><button onClick={()=>setStatus(r.id,'Despachado')} className="rounded-full bg-[#eaf6ef] px-3 py-2 text-xs font-bold text-[#47785e]">Despachado</button><button onClick={()=>setStatus(r.id,'Retirado')} className="rounded-full bg-[#f4effb] px-3 py-2 text-xs font-bold text-[#725b9a]">Retirado</button></>}</div></article>})}</div>}
    </section>
    <p className="text-center text-[11px] text-[#a38f9c]">Los registros de recepción se guardan en Firestore. El estado de abandono se activa al alcanzar 30 días sin despacho o retiro.</p>
  </div></AdminShell>;
}
