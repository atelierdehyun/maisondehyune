'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { firebaseAuth } from '@/lib/firebaseClient';

type Variant = { nombre: string; integrante?: string | null; precio: number; stock: number; imagen?: string | null };
type Product = {
  id: number | string; nombre_producto: string; descripcion?: string; grupo?: string;
  categoria?: string; era?: string; precio: number; imagen_producto?: string | null;
  fotos_extra?: string[]; variantes?: Variant[]; cantidad_disponible: number; disponible: boolean;
};
type CartLine = { product: Product; variantName: string; quantity: number };

export default function PublicShopPage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('TODOS');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [name, setName] = useState('');
  const [instagram, setInstagram] = useState('');
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const checkoutRequestId = useRef<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const response = await fetch('/api/public/shop', { cache: 'no-store' });
      const json = await response.json();
      if (!response.ok) throw new Error(json.error || 'No se pudo cargar la tienda.');
      setProducts(Array.isArray(json.data) ? json.data : []);
    } catch (e: any) { setError(e.message || 'Error al cargar productos.'); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const categories = useMemo(() => ['TODOS', ...Array.from(new Set(products.map(p => p.categoria || p.grupo || 'OTROS').filter(Boolean)))], [products]);
  const visible = useMemo(() => products.filter(p => {
    const text = `${p.nombre_producto} ${p.grupo || ''} ${p.categoria || ''} ${p.era || ''}`.toLowerCase();
    return text.includes(search.toLowerCase()) && (category === 'TODOS' || (p.categoria || p.grupo || 'OTROS') === category);
  }), [products, search, category]);
  const total = cart.reduce((sum, line) => {
    const v = line.product.variantes?.find(x => x.nombre === line.variantName);
    return sum + Number(v?.precio ?? line.product.precio) * line.quantity;
  }, 0);

  function add(product: Product, variantName = '') {
    checkoutRequestId.current = null;
    setCart(prev => {
      const key = `${product.id}|${variantName}`;
      const found = prev.find(x => `${x.product.id}|${x.variantName}` === key);
      if (found) return prev.map(x => `${x.product.id}|${x.variantName}` === key ? { ...x, quantity: x.quantity + 1 } : x);
      return [...prev, { product, variantName, quantity: 1 }];
    });
    setNotice('Artículo agregado a tu carrito.');
    setTimeout(() => setNotice(''), 2500);
  }
  function changeQty(index: number, qty: number) {
    checkoutRequestId.current = null;
    setCart(prev => qty <= 0 ? prev.filter((_, i) => i !== index) : prev.map((x, i) => i === index ? { ...x, quantity: Math.min(30, qty) } : x));
  }
  async function submitOrder() {
    setSending(true); setError(''); setNotice('');
    try {
      await firebaseAuth.authStateReady();
      const user = firebaseAuth.currentUser;
      if (!user) { setError('Inicia sesión como joiner para confirmar tu pedido. Puedes seguir viendo la tienda sin iniciar sesión.'); return; }
      const token = await user.getIdToken();
      if (!checkoutRequestId.current) checkoutRequestId.current = crypto.randomUUID().replace(/-/g, '');
      const response = await fetch('/api/shop/order', {
        method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ requestId: checkoutRequestId.current, name, instagram, items: cart.map(x => ({ productId: x.product.id, variantName: x.variantName, quantity: x.quantity })) }),
      });
      const json = await response.json();
      if (!response.ok) throw new Error(json.error || 'No se pudo registrar tu pedido.');
      checkoutRequestId.current = null;
      setCart([]); setCheckoutOpen(false); setNotice(`¡Pedido registrado! Total: $${Number(json.total || total).toFixed(2)} USD. Revisa Mi escritorio para ver el pedido.`);
    } catch (e: any) { setError(e.message || 'No se pudo completar el pedido.'); }
    finally { setSending(false); }
  }

  return <main className="min-h-screen bg-white pb-28 text-[#493843]">
    <header className="sticky top-0 z-30 border-b border-[#eee5eb] bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-4">
        <Link href="/" className="font-serif text-2xl font-black">Hyuneatelier <span className="text-[#c47b9d]">♡</span></Link>
        <div className="flex items-center gap-2"><Link href="/mi-escritorio" className="rounded-full border border-[#eadce5] px-3 py-2 text-xs font-bold">Mi escritorio</Link><button onClick={() => setCheckoutOpen(true)} className="rounded-full bg-[#b86b91] px-4 py-2 text-xs font-extrabold text-white">Carrito ({cart.reduce((n,x)=>n+x.quantity,0)})</button></div>
      </div>
    </header>
    <div className="mx-auto max-w-6xl px-4 py-8">
      <div className="mb-7 rounded-[28px] border border-[#eee5eb] bg-[#fffafd] p-6 sm:p-8"><p className="text-[10px] font-black uppercase tracking-[.25em] text-[#b16d90]">Hyuneatelier · Shop</p><h1 className="mt-2 font-serif text-3xl font-black sm:text-4xl">Encuentra tus favoritos</h1><p className="mt-2 max-w-xl text-sm text-[#887581]">Photocards, álbumes y merch disponible. Explora el catálogo y agrega tus artículos al carrito.</p></div>
      <div className="mb-6 flex flex-col gap-3 sm:flex-row"><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Buscar producto, grupo o era…" className="min-w-0 flex-1 rounded-2xl border border-[#e9dfe5] px-4 py-3 text-sm outline-none focus:border-[#bd7396]"/><select value={category} onChange={e=>setCategory(e.target.value)} className="rounded-2xl border border-[#e9dfe5] bg-white px-4 py-3 text-sm font-bold"><option value="TODOS">Todas las categorías</option>{categories.slice(1).map(c=><option key={c}>{c}</option>)}</select></div>
      {notice && <div className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm font-bold text-emerald-800">{notice}</div>}{error && <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm font-bold text-rose-800">{error}</div>}
      {loading ? <p className="py-16 text-center text-sm text-[#907d88]">Cargando catálogo…</p> : visible.length === 0 ? <p className="py-16 text-center text-sm text-[#907d88]">No hay productos disponibles en esta categoría.</p> : <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 sm:gap-5">{visible.map(p=><article key={p.id} className="overflow-hidden rounded-3xl border border-[#eee5eb] bg-white shadow-sm"><div className="aspect-[4/5] bg-[#faf7f9]">{p.imagen_producto ? <img src={p.imagen_producto} alt={p.nombre_producto} className="h-full w-full object-cover" onError={e=>{e.currentTarget.style.display='none'}}/> : <div className="grid h-full place-items-center text-4xl">🛍️</div>}</div><div className="space-y-2 p-3 sm:p-4"><p className="text-[9px] font-black uppercase tracking-wide text-[#b16d90]">{p.grupo || p.categoria || 'Hyuneatelier'}</p><h2 className="line-clamp-2 min-h-10 text-sm font-extrabold">{p.nombre_producto}</h2>{p.descripcion && <p className="line-clamp-2 text-[11px] text-[#907d88]">{p.descripcion}</p>}<p className="text-base font-black">${Number(p.precio || p.variantes?.[0]?.precio || 0).toFixed(2)}</p>{p.variantes?.length ? <div className="space-y-1">{p.variantes.map(v=><button key={v.nombre} disabled={v.stock<=0} onClick={()=>add(p,v.nombre)} className="flex w-full items-center justify-between rounded-xl border border-[#eadce5] px-2.5 py-2 text-[10px] font-bold disabled:opacity-40"><span>{v.nombre}{v.integrante?` · ${v.integrante}`:''}</span><span>{v.stock>0?'Agregar +':'Agotado'}</span></button>)}</div> : <button onClick={()=>add(p)} className="w-full rounded-xl bg-[#b86b91] px-3 py-2.5 text-xs font-extrabold text-white">Agregar al carrito</button>}</div></article>)}</div>}
    </div>
    {checkoutOpen && <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-0 sm:items-center sm:p-4"><section className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-white p-5 shadow-2xl sm:rounded-3xl"><div className="mb-4 flex items-center justify-between"><h2 className="text-xl font-black">Tu carrito</h2><button onClick={()=>setCheckoutOpen(false)} className="rounded-full bg-[#f8f1f5] px-3 py-1.5 text-xs font-bold">Cerrar</button></div>{cart.length===0?<p className="py-8 text-center text-sm text-[#907d88]">Tu carrito está vacío.</p>:<div className="space-y-3">{cart.map((x,i)=><div key={`${x.product.id}-${x.variantName}`} className="flex items-center justify-between gap-3 rounded-2xl border border-[#eee5eb] p-3"><div className="min-w-0"><p className="text-sm font-bold">{x.product.nombre_producto}</p><p className="text-xs text-[#907d88]">{x.variantName || 'Producto'} · ${Number(x.product.variantes?.find(v=>v.nombre===x.variantName)?.precio ?? x.product.precio).toFixed(2)}</p></div><div className="flex items-center gap-2"><button onClick={()=>changeQty(i,x.quantity-1)} className="h-8 w-8 rounded-full border">−</button><b>{x.quantity}</b><button onClick={()=>changeQty(i,x.quantity+1)} className="h-8 w-8 rounded-full border">+</button></div></div>)}<p className="border-t pt-3 text-right text-lg font-black">Total: ${total.toFixed(2)} USD</p><input value={name} onChange={e=>setName(e.target.value)} placeholder="Tu nombre" className="w-full rounded-xl border px-3 py-2.5 text-sm"/><input value={instagram} onChange={e=>setInstagram(e.target.value)} placeholder="Tu Instagram (opcional)" className="w-full rounded-xl border px-3 py-2.5 text-sm"/><button disabled={sending||!name.trim()} onClick={submitOrder} className="w-full rounded-xl bg-[#b86b91] px-4 py-3 text-sm font-extrabold text-white disabled:opacity-50">{sending?'Registrando…':'Confirmar pedido'}</button></div>}</section></div>}
  </main>;
}
