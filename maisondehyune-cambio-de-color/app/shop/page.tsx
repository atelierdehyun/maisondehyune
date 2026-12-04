'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { firebaseAuth } from '@/lib/firebaseClient';

type Variant = { nombre: string; precio?: number; stock?: number; integrante?: string; imagen?: string };
type Product = {
  id: string | number; nombre_producto?: string; descripcion?: string; grupo?: string;
  categoria?: string; era?: string; precio?: number; cantidad_disponible?: number;
  imagen_producto?: string; fotos_extra?: string[]; variantes?: Variant[]; estado_pago?: string;
};
type CartLine = { product: Product; variantName: string; quantity: number };

const money = (n: number) => `$${Number(n || 0).toFixed(2)}`;

export default function PublicShopPage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('TODOS');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const response = await fetch('/api/public/shop', { cache: 'no-store' });
      const json = await response.json();
      if (!response.ok) throw new Error(json.error || 'No se pudo cargar la tienda.');
      setProducts(Array.isArray(json.data) ? json.data : []);
    } catch (e: any) { setError(e.message || 'Error al cargar la tienda.'); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const categories = useMemo(() => ['TODOS', ...Array.from(new Set(products.map(p => p.categoria || p.grupo || 'Otros')))], [products]);
  const visible = useMemo(() => products.filter(p => {
    const text = `${p.nombre_producto || ''} ${p.grupo || ''} ${p.era || ''} ${p.descripcion || ''}`.toLowerCase();
    const cat = p.categoria || p.grupo || 'Otros';
    return text.includes(search.toLowerCase()) && (category === 'TODOS' || cat === category);
  }), [products, search, category]);
  const add = (product: Product, variantName = '') => {
    setCart(prev => {
      const key = `${product.id}::${variantName}`;
      const found = prev.find(x => `${x.product.id}::${x.variantName}` === key);
      if (found) return prev.map(x => `${x.product.id}::${x.variantName}` === key ? { ...x, quantity: x.quantity + 1 } : x);
      return [...prev, { product, variantName, quantity: 1 }];
    });
    setNotice('Artículo agregado a tu carrito.');
  };
  const changeQty = (index: number, delta: number) => setCart(prev => prev.map((x,i) => i === index ? { ...x, quantity: Math.max(1, x.quantity + delta) } : x));
  const total = cart.reduce((sum, line) => {
    const variant = line.product.variantes?.find(v => v.nombre === line.variantName);
    return sum + Number(variant?.precio ?? line.product.precio ?? 0) * line.quantity;
  }, 0);
  const checkout = async () => {
    setBusy(true); setNotice('');
    try {
      await firebaseAuth.authStateReady();
      const user = firebaseAuth.currentUser;
      if (!user) { setNotice('Inicia sesión como joiner para confirmar tu compra. Tu carrito seguirá aquí.'); return; }
      const token = await user.getIdToken();
      const response = await fetch('/api/shop/order', {
        method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ items: cart.map(x => ({ productId: x.product.id, variantName: x.variantName, quantity: x.quantity })) }),
      });
      const json = await response.json();
      if (!response.ok) throw new Error(json.error || 'No se pudo registrar el pedido.');
      setCart([]); setNotice(`¡Pedido registrado! Total: ${money(json.total)}. Puedes revisar tu compra en Mi cuenta.`);
    } catch (e: any) { setNotice(e.message || 'No se pudo completar la compra.'); }
    finally { setBusy(false); }
  };

  return <div className="mx-auto max-w-6xl px-4 py-6 pb-28 text-[#594653]">
    <header className="mb-6 rounded-3xl border border-[#eee6eb] bg-white p-5 shadow-sm sm:flex sm:items-center sm:justify-between">
      <div><p className="text-[10px] font-black uppercase tracking-[.22em] text-[#b9688d]">HYUNEATELIER · SHOP</p><h1 className="mt-1 text-3xl font-black text-[#493744]">Tienda <span className="text-[#c47b9c]">♡</span></h1><p className="mt-1 text-sm text-[#8b7883]">Explora los artículos disponibles y agrégalos a tu carrito.</p></div>
      <div className="mt-4 flex flex-wrap gap-2 sm:mt-0"><Link href="/" className="rounded-xl border px-4 py-2 text-sm font-bold">Inicio</Link><Link href="/mi-escritorio" className="rounded-xl border border-[#efcbd9] bg-[#fff7fa] px-4 py-2 text-sm font-bold text-[#a44e78]">Mi cuenta</Link><Link href="/admin/shop" className="rounded-xl border px-4 py-2 text-sm font-bold">Administrar ↗</Link></div>
    </header>
    <div className="mb-5 flex flex-col gap-3 sm:flex-row"><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Buscar productos…" className="min-w-0 flex-1 rounded-2xl border border-[#eee6eb] bg-white px-4 py-3 text-sm outline-none focus:border-[#c47b9c]"/><select value={category} onChange={e=>setCategory(e.target.value)} className="rounded-2xl border border-[#eee6eb] bg-white px-4 py-3 text-sm">{categories.map(c=><option key={c}>{c}</option>)}</select></div>
    {notice && <p role="status" className="mb-4 rounded-2xl border border-[#efdce6] bg-[#fff8fb] p-3 text-sm">{notice}</p>}
    {error && <p className="mb-4 rounded-2xl bg-rose-50 p-4 text-sm text-rose-700">{error} <button onClick={load} className="ml-2 font-bold underline">Reintentar</button></p>}
    {loading ? <p className="py-16 text-center text-sm text-[#8b7883]">Cargando catálogo…</p> : visible.length === 0 ? <p className="rounded-3xl border border-dashed p-12 text-center text-sm text-[#8b7883]">No hay productos que coincidan con tu búsqueda.</p> : <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">{visible.map(product => {
      const variants = Array.isArray(product.variantes) ? product.variantes : [];
      const image = product.imagen_producto || product.fotos_extra?.[0] || variants.find(v=>v.imagen)?.imagen;
      const stock = variants.length ? variants.reduce((n,v)=>n+Number(v.stock||0),0) : Number(product.cantidad_disponible||0);
      return <article key={product.id} className="overflow-hidden rounded-3xl border border-[#eee6eb] bg-white shadow-sm">
        <div className="aspect-square bg-[#faf7f9]">{image ? <img src={image} alt={product.nombre_producto || 'Producto'} className="h-full w-full object-contain" onError={e=>{e.currentTarget.style.opacity='0';}}/> : <div className="grid h-full place-items-center text-4xl">🛍️</div>}</div>
        <div className="space-y-2 p-3"><p className="text-[9px] font-black uppercase tracking-wide text-[#b9688d]">{product.grupo || product.categoria || 'Hyuneatelier'}</p><h2 className="line-clamp-2 min-h-10 text-sm font-black text-[#493744]">{product.nombre_producto || 'Artículo'}</h2>{product.descripcion && <p className="line-clamp-2 text-[11px] text-[#8b7883]">{product.descripcion}</p>}
          {variants.length ? <div className="space-y-1">{variants.map(v=><button key={v.nombre} disabled={Number(v.stock||0)<=0} onClick={()=>add(product,v.nombre)} className="flex w-full items-center justify-between rounded-xl border border-[#f0e4ea] px-2 py-2 text-left text-[11px] disabled:opacity-40"><span>{v.nombre} · {money(Number(v.precio ?? product.precio ?? 0))}</span><span className="font-bold">{Number(v.stock||0)>0?'+ Agregar':'Agotado'}</span></button>)}</div> : <><p className="text-base font-black">{money(Number(product.precio||0))}</p><button disabled={stock<=0} onClick={()=>add(product)} className="w-full rounded-xl bg-[#a9567f] px-3 py-2.5 text-xs font-black text-white disabled:bg-zinc-300">{stock>0?'Agregar al carrito':'Agotado'}</button></>}
          {variants.length>0 && <p className="text-[10px] text-[#8b7883]">Selecciona una variante para agregarla.</p>}
        </div>
      </article>;
    })}</div>}
    <aside className="fixed inset-x-3 bottom-3 z-40 mx-auto max-w-3xl rounded-3xl border border-[#eadce5] bg-white/95 p-3 shadow-xl backdrop-blur"><div className="flex items-center justify-between gap-3"><div className="min-w-0"><p className="text-sm font-black text-[#493744]">Tu carrito · {cart.reduce((n,x)=>n+x.quantity,0)} artículos</p><p className="text-xs text-[#8b7883]">Total estimado: {money(total)}</p></div><button disabled={!cart.length || busy} onClick={checkout} className="shrink-0 rounded-xl bg-[#a9567f] px-4 py-3 text-xs font-black text-white disabled:opacity-40">{busy?'Procesando…':'Confirmar pedido'}</button></div>{cart.length>0 && <div className="mt-2 flex max-h-24 flex-wrap gap-2 overflow-auto">{cart.map((x,i)=><div key={`${x.product.id}-${x.variantName}`} className="flex items-center gap-2 rounded-xl bg-[#faf5f8] px-2 py-1 text-[10px]"><span className="max-w-36 truncate">{x.product.nombre_producto} {x.variantName}</span><button onClick={()=>changeQty(i,-1)} aria-label="Restar">−</button><b>{x.quantity}</b><button onClick={()=>changeQty(i,1)} aria-label="Sumar">+</button><button onClick={()=>setCart(prev=>prev.filter((_,j)=>j!==i))} aria-label="Quitar">×</button></div>)}</div>}</aside>
  </div>;
}
