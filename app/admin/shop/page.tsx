'use client';
import { useState, useEffect } from 'react';
import { supabase } from '../../supabase';
import { firebaseAuth } from '@/lib/firebaseClient';
import Link from 'next/link';

export const dynamic = 'force-dynamic';
const correoAdmin = 'liahwang1852@gmail.com';

type VarianteTienda = {
  nombre: string;
  stock: number;
  precio?: number;
  imagen?: string;
};

type ProductoTiendaAdmin = {
  id: number;
  nombre_producto: string;
  precio: number;
  stock: number;
  imagen_producto: string | null;
  descripcion: string | null;
  categoria?: string | null;
  variantes?: VarianteTienda[] | null;
  status?: string | null;
};

type PedidoTiendaAdmin = {
  id: number;
  user_email: string;
  producto_nombre?: string | null;
  detalles?: string | null;
  total_pagar: number;
  monto_abonado?: number | null;
  estado_confirmacion?: string | null;
  estado_pago?: string | null;
  estado_envio?: string | null;
  fecha_pago?: string | null;
  created_at?: string | null;
  imagen_producto?: string | null;
};

async function optimizarImagenParaSubida(file: File): Promise<File> {
  if (!file.type.startsWith('image/')) throw new Error('Selecciona un archivo de imagen.');
  if (file.type === 'image/gif') return file;
  let bitmap: ImageBitmap | null = null;
  try {
    if (typeof createImageBitmap !== 'function') return file;
    bitmap = await createImageBitmap(file);
    const maxDimension = 1600;
    const scale = Math.min(1, maxDimension / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    if (!context) return file;
    context.drawImage(bitmap, 0, 0, width, height);
    const convertir = (mimeType: string, quality: number) =>
      new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, mimeType, quality));
    const blobWebp = await convertir('image/webp', 0.82);
    if (blobWebp && blobWebp.type === 'image/webp') {
      const nombreBase = file.name.replace(/\.[^.]+$/, '') || 'imagen';
      return new File([blobWebp], `${nombreBase}.webp`, { type: 'image/webp', lastModified: Date.now() });
    }
    const blobJpeg = await convertir('image/jpeg', 0.86);
    if (blobJpeg && blobJpeg.type === 'image/jpeg') {
      const nombreBase = file.name.replace(/\.[^.]+$/, '') || 'imagen';
      return new File([blobJpeg], `${nombreBase}.jpg`, { type: 'image/jpeg', lastModified: Date.now() });
    }
    return file;
  } catch {
    return file;
  } finally {
    bitmap?.close();
  }
}

export default function AdminShopPage() {
  const [usuarioEmail, setUsuarioEmail] = useState('');
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'productos' | 'nuevo' | 'pedidos'>('productos');

  const [productos, setProductos] = useState<ProductoTiendaAdmin[]>([]);
  const [pedidos, setPedidos] = useState<PedidoTiendaAdmin[]>([]);
  const [perfiles, setPerfiles] = useState<any[]>([]);
  const [comprobantes, setComprobantes] = useState<any[]>([]);

  const [busquedaProd, setBusquedaProd] = useState('');
  const [subiendoImagen, setSubiendoImagen] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [fotosRotas, setFotosRotas] = useState<Record<string, boolean>>({});

  // Nuevo producto
  const [nuevoNombre, setNuevoNombre] = useState('');
  const [nuevoPrecio, setNuevoPrecio] = useState('');
  const [nuevoStock, setNuevoStock] = useState('1');
  const [nuevaCategoria, setNuevaCategoria] = useState('Merch / Álbumes');
  const [nuevaDesc, setNuevaDesc] = useState('');
  const [nuevaImagen, setNuevaImagen] = useState('');
  const [nuevasVariantes, setNuevasVariantes] = useState<VarianteTienda[]>([]);
  const [varTempNombre, setVarTempNombre] = useState('');
  const [varTempStock, setVarTempStock] = useState('1');
  const [varTempPrecio, setVarTempPrecio] = useState('');
  const [varTempImagen, setVarTempImagen] = useState('');

  // Edición de producto
  const [editId, setEditId] = useState<number | null>(null);
  const [editNombre, setEditNombre] = useState('');
  const [editPrecio, setEditPrecio] = useState('');
  const [editStock, setEditStock] = useState('0');
  const [editCategoria, setEditCategoria] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editImagen, setEditImagen] = useState('');
  const [editVariantes, setEditVariantes] = useState<VarianteTienda[]>([]);

  // Pedido manual WhatsApp
  const [mostrarManual, setMostrarManual] = useState(false);
  const [manualProdId, setManualProdId] = useState('');
  const [manualVariante, setManualVariante] = useState('');
  const [manualCantidad, setManualCantidad] = useState('1');
  const [manualEmail, setManualEmail] = useState('');
  const [busquedaJoiner, setBusquedaJoiner] = useState('');
  const [nuevoClienteNombre, setNuevoClienteNombre] = useState('');
  const [nuevoClienteTel, setNuevoClienteTel] = useState('');

  const marcarFotoRota = (key: string) => {
    setFotosRotas((prev) => (prev[key] ? prev : { ...prev, [key]: true }));
  };

  async function cargarDatos() {
    setLoading(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (user?.email && user.email.toLowerCase() === correoAdmin.toLowerCase()) {
        setUsuarioEmail(user.email);
        const [{ data: prodsData }, { data: pedsData }, { data: perfsData }] = await Promise.all([
          supabase.from('tienda_productos').select('*').order('id', { ascending: false }),
          supabase.from('pedidos').select('*').order('id', { ascending: false }),
          supabase.from('perfiles_joiners').select('*'),
        ]);
        if (Array.isArray(prodsData)) setProductos(prodsData);
        if (Array.isArray(pedsData)) setPedidos(pedsData);
        if (Array.isArray(perfsData)) setPerfiles(perfsData);

        try {
          await firebaseAuth.authStateReady();
          const token = await firebaseAuth.currentUser?.getIdToken();
          if (token) {
            const res = await fetch('/api/admin/operations?collections=comprobantes_pago&limit=200', {
              headers: { Authorization: `Bearer ${token}` },
              cache: 'no-store',
            });
            const json = await res.json();
            if (res.ok && Array.isArray(json?.data?.comprobantes_pago)) {
              setComprobantes(json.data.comprobantes_pago);
            }
          }
        } catch {}
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    cargarDatos();
  }, []);

  async function subirImagenCloudinary(
    e: React.ChangeEvent<HTMLInputElement>,
    destino: 'nuevo' | 'nuevo-var' | 'edit' | 'edit-var',
    varIdx?: number
  ) {
    const input = e.currentTarget;
    const file = Array.from(input.files || []).at(0);
    if (!file) return;
    setSubiendoImagen(true);
    try {
      await firebaseAuth.authStateReady();
      const token = await firebaseAuth.currentUser?.getIdToken();
      if (!token) throw new Error('Tu sesión ha expirado.');

      const optimizada = await optimizarImagenParaSubida(file);
      const formData = new FormData();
      formData.append('file', optimizada);
      formData.append('folder', 'tienda');

      const res = await fetch('/api/media/upload', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: formData,
      });
      const data = await res.json();
      if (!res.ok || !data?.secure_url) {
        throw new Error(data?.error || 'No se pudo subir la imagen.');
      }

      const url = String(data.secure_url);
      if (destino === 'nuevo') setNuevaImagen(url);
      else if (destino === 'nuevo-var') setVarTempImagen(url);
      else if (destino === 'edit') setEditImagen(url);
      else if (destino === 'edit-var' && typeof varIdx === 'number') {
        setEditVariantes((prev) => prev.map((v, i) => (i === varIdx ? { ...v, imagen: url } : v)));
      }
      alert('✅ Imagen subida correctamente.');
    } catch (err: any) {
      alert('Error al subir imagen: ' + (err?.message || 'Error inesperado.'));
    } finally {
      setSubiendoImagen(false);
      input.value = '';
    }
  }

  function agregarVarianteANuevo() {
    if (!varTempNombre.trim()) return alert('Escribe el nombre de la variante.');
    const stockNum = Math.max(0, Number(varTempStock || 0));
    const precioNum = varTempPrecio.trim() ? Number(varTempPrecio) : undefined;
    setNuevasVariantes((prev) => [
      ...prev,
      {
        nombre: varTempNombre.trim(),
        stock: stockNum,
        ...(precioNum !== undefined && !isNaN(precioNum) ? { precio: precioNum } : {}),
        ...(varTempImagen ? { imagen: varTempImagen } : {}),
      },
    ]);
    setVarTempNombre('');
    setVarTempStock('1');
    setVarTempPrecio('');
    setVarTempImagen('');
  }

  async function handleCrearProducto(e: React.FormEvent) {
    e.preventDefault();
    if (!nuevoNombre.trim() || !nuevoPrecio) return alert('Completa nombre y precio.');
    setGuardando(true);
    try {
      const stockTotal =
        nuevasVariantes.length > 0
          ? nuevasVariantes.reduce((acc, v) => acc + Number(v.stock || 0), 0)
          : Math.max(0, Number(nuevoStock || 0));

      const { error } = await supabase.from('tienda_productos').insert([
        {
          nombre_producto: nuevoNombre.trim().toUpperCase(),
          precio: Number(nuevoPrecio),
          stock: stockTotal,
          categoria: nuevaCategoria.trim() || 'General',
          descripcion: nuevaDesc.trim() || null,
          imagen_producto: nuevaImagen || null,
          variantes: nuevasVariantes.length > 0 ? nuevasVariantes : null,
          status: 'OPEN',
        },
      ]);
      if (error) throw new Error(error.message);

      alert('✅ ¡Producto publicado en la Tienda!');
      setNuevoNombre('');
      setNuevoPrecio('');
      setNuevoStock('1');
      setNuevaDesc('');
      setNuevaImagen('');
      setNuevasVariantes([]);
      setTab('productos');
      await cargarDatos();
    } catch (err: any) {
      alert('No se pudo publicar: ' + (err?.message || 'Error desconocido.'));
    } finally {
      setGuardando(false);
    }
  }

  function iniciarEdicion(prod: ProductoTiendaAdmin) {
    setEditId(prod.id);
    setEditNombre(prod.nombre_producto);
    setEditPrecio(String(prod.precio));
    setEditStock(String(prod.stock ?? 0));
    setEditCategoria(prod.categoria || '');
    setEditDesc(prod.descripcion || '');
    setEditImagen(prod.imagen_producto || '');
    setEditVariantes(Array.isArray(prod.variantes) ? prod.variantes.map((v) => ({ ...v })) : []);
  }

  async function guardarEdicion(prodId: number) {
    const precioNum = Number(editPrecio);
    if (!editNombre.trim() || isNaN(precioNum) || precioNum < 0) {
      return alert('Revisa el nombre y el precio.');
    }
    setGuardando(true);
    try {
      await firebaseAuth.authStateReady();
      const token = await firebaseAuth.currentUser?.getIdToken();
      if (!token) throw new Error('Tu sesión ha expirado.');

      const variantesLimpias = editVariantes
        .filter((v) => v.nombre.trim())
        .map((v) => ({
          nombre: v.nombre.trim(),
          stock: Math.max(0, Number(v.stock || 0)),
          ...(v.precio !== undefined && v.precio !== null && !isNaN(Number(v.precio))
            ? { precio: Number(v.precio) }
            : {}),
          ...(v.imagen ? { imagen: v.imagen } : {}),
        }));

      const stockCalculado =
        variantesLimpias.length > 0
          ? variantesLimpias.reduce((s, v) => s + v.stock, 0)
          : Math.max(0, Number(editStock || 0));

      const res = await fetch('/api/data/tienda_productos', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          filters: [['id', prodId]],
          values: {
            nombre_producto: editNombre.trim().toUpperCase(),
            precio: precioNum,
            stock: stockCalculado,
            categoria: editCategoria.trim() || 'General',
            descripcion: editDesc.trim() || null,
            imagen_producto: editImagen || null,
            variantes: variantesLimpias.length > 0 ? variantesLimpias : null,
          },
        }),
      });
      if (!res.ok) throw new Error('No se pudo actualizar el producto.');

      setEditId(null);
      alert('✅ Producto actualizado.');
      await cargarDatos();
    } catch (err: any) {
      alert('Error al guardar: ' + (err?.message || 'Error inesperado.'));
    } finally {
      setGuardando(false);
    }
  }

  async function toggleVisibilidadProducto(prod: ProductoTiendaAdmin) {
    const nuevoStatus = prod.status === 'HIDDEN' ? 'OPEN' : 'HIDDEN';
    await supabase.from('tienda_productos').update({ status: nuevoStatus }).eq('id', prod.id);
    setProductos((prev) => prev.map((p) => (p.id === prod.id ? { ...p, status: nuevoStatus } : p)));
  }

  async function eliminarProducto(prodId: number) {
    if (!confirm('⚠️ ¿Eliminar este producto de la tienda?')) return;
    await supabase.from('tienda_productos').delete().eq('id', prodId);
    await cargarDatos();
  }

  async function registrarPedidoManual(e: React.FormEvent) {
    e.preventDefault();
    const prod = productos.find((p) => String(p.id) === manualProdId);
    if (!prod) return alert('Selecciona un producto.');
    const cant = Math.max(1, Number(manualCantidad || 1));

    let emailFinal = manualEmail.toLowerCase().trim();
    if (!emailFinal && nuevoClienteNombre.trim() && nuevoClienteTel.trim()) {
      const telLimpio = nuevoClienteTel.replace(/\D/g, '');
      if (telLimpio.length < 7) return alert('Ingresa un número de teléfono válido.');
      const existente = perfiles.find((pf) =>
        String(pf.telefono || '').replace(/\D/g, '').endsWith(telLimpio.slice(-9))
      );
      if (existente?.user_email) {
        emailFinal = String(existente.user_email).toLowerCase().trim();
      } else {
        emailFinal = `wsp-${telLimpio}@hyuneatelier.local`;
        const perfilNuevo = {
          user_email: emailFinal,
          nombre_completo: nuevoClienteNombre.trim(),
          telefono: nuevoClienteTel.trim(),
        };
        await supabase.from('perfiles_joiners').upsert(perfilNuevo, { onConflict: 'user_email' });
        setPerfiles((prev) => [...prev, perfilNuevo]);
      }
    }

    if (!emailFinal) return alert('Selecciona una clienta o escribe su Nombre y Teléfono.');

    setGuardando(true);
    try {
      const vars = Array.isArray(prod.variantes) ? [...prod.variantes] : [];
      const varObj = vars.find((v) => v.nombre === manualVariante);
      const precioUnit = varObj?.precio !== undefined ? Number(varObj.precio) : Number(prod.precio || 0);
      const total = precioUnit * cant;
      const detalleTexto = `${cant}x ${prod.nombre_producto}${manualVariante ? ` [${manualVariante}]` : ''}`;

      const { error } = await supabase.from('pedidos').insert([
        {
          user_email: emailFinal,
          producto_nombre: prod.nombre_producto,
          detalles: detalleTexto,
          total_pagar: total,
          monto_abonado: 0,
          estado_confirmacion: 'Confirmado',
          estado_pago: 'Sin pagar',
          estado_envio: 'En bodega',
          imagen_producto: varObj?.imagen || prod.imagen_producto || null,
        },
      ]);
      if (error) throw new Error(error.message);

      if (vars.length > 0 && manualVariante) {
        const varsActualizadas = vars.map((v) =>
          v.nombre === manualVariante ? { ...v, stock: Math.max(0, Number(v.stock || 0) - cant) } : v
        );
        const nuevoStockTotal = varsActualizadas.reduce((s, v) => s + Number(v.stock || 0), 0);
        await supabase
          .from('tienda_productos')
          .update({ variantes: varsActualizadas, stock: nuevoStockTotal })
          .eq('id', prod.id);
      } else {
        await supabase
          .from('tienda_productos')
          .update({ stock: Math.max(0, Number(prod.stock || 0) - cant) })
          .eq('id', prod.id);
      }

      alert('✅ Pedido de tienda registrado.');
      setMostrarManual(false);
      setManualProdId('');
      setManualVariante('');
      setManualCantidad('1');
      setManualEmail('');
      setNuevoClienteNombre('');
      setNuevoClienteTel('');
      await cargarDatos();
    } catch (err: any) {
      alert('No se pudo registrar el pedido: ' + (err?.message || 'Error inesperado.'));
    } finally {
      setGuardando(false);
    }
  }

  async function actualizarPedidoShop(pedId: number, cambios: Partial<PedidoTiendaAdmin>) {
    await supabase.from('pedidos').update(cambios).eq('id', pedId);
    setPedidos((prev) => prev.map((p) => (p.id === pedId ? { ...p, ...cambios } : p)));
  }

  async function eliminarPedidoShop(pedId: number) {
    if (!confirm('⚠️ ¿Eliminar este pedido de la tienda?')) return;
    await supabase.from('pedidos').delete().eq('id', pedId);
    setPedidos((prev) => prev.filter((p) => p.id !== pedId));
  }

  async function verArchivoComprobante(proofId: string) {
    try {
      await firebaseAuth.authStateReady();
      const token = await firebaseAuth.currentUser?.getIdToken();
      if (!token) throw new Error('Inicia sesión nuevamente.');
      const res = await fetch(`/api/proofs?id=${encodeURIComponent(proofId)}`, {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      });
      const json = await res.json();
      if (!res.ok || !json?.url) throw new Error(json?.error || 'No se pudo abrir el comprobante.');
      window.open(json.url, '_blank', 'noopener,noreferrer');
    } catch (err: any) {
      alert(err?.message || 'No se pudo abrir el comprobante.');
    }
  }

  async function revisarComprobante(proofId: string, status: 'Verificado' | 'Rechazado') {
    try {
      await firebaseAuth.authStateReady();
      const token = await firebaseAuth.currentUser?.getIdToken();
      if (!token) throw new Error('Inicia sesión nuevamente.');
      const res = await fetch('/api/proofs', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ id: proofId, status }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || 'Error al actualizar.');
      setComprobantes((prev) => prev.map((c) => (c.id === proofId ? { ...c, status } : c)));
      await cargarDatos();
    } catch (err: any) {
      alert(err?.message || 'No se pudo revisar el comprobante.');
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-[#fff8fb] flex items-center justify-center text-sm font-bold text-pink-700">
        🛍️ Cargando inventario de Tienda...
      </div>
    );
  }

  if (usuarioEmail.toLowerCase() !== correoAdmin.toLowerCase()) {
    return (
      <div className="min-h-screen bg-[#fff8fb] flex items-center justify-center p-6">
        <div className="w-full max-w-md rounded-3xl border border-pink-100 bg-white p-8 text-center shadow-sm">
          <div className="text-4xl mb-3">🔒</div>
          <h1 className="text-xl font-black text-zinc-900">Área privada</h1>
          <Link href="/mi-escritorio" className="inline-flex mt-5 rounded-xl bg-pink-600 px-5 py-2.5 text-xs font-bold text-white">
            Volver a Mi escritorio
          </Link>
        </div>
      </div>
    );
  }

  const productosFiltrados = productos.filter((p) =>
    !busquedaProd.trim() ||
    p.nombre_producto.toLowerCase().includes(busquedaProd.toLowerCase().trim()) ||
    String(p.categoria || '').toLowerCase().includes(busquedaProd.toLowerCase().trim())
  );

  const prodManualObj = productos.find((p) => String(p.id) === manualProdId);
  const variantesManual = Array.isArray(prodManualObj?.variantes) ? prodManualObj.variantes : [];

  return (
    <div className="min-h-screen bg-[linear-gradient(135deg,#fff4f8_0%,#f7f5ff_45%,#f1fbf7_100%)] font-sans text-[#514653] pb-16">
      <header className="sticky top-0 z-30 border-b border-[#f4dce8] bg-white/95 backdrop-blur px-3 sm:px-6 py-2.5">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Link href="/admin" className="rounded-xl bg-pink-100 px-2.5 py-1.5 text-xs font-black text-pink-800">
              👑 Admin
            </Link>
            <span className="text-xs font-black text-zinc-800">Gestión de Tienda / Shop</span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <Link href="/shop" className="rounded-xl border border-indigo-200 bg-indigo-50 px-2.5 py-1.5 text-[11px] font-extrabold text-indigo-700">
              🛍️ Ver Tienda
            </Link>
            <Link href="/admin/gos" className="rounded-xl border border-pink-200 bg-pink-50 px-2.5 py-1.5 text-[11px] font-extrabold text-pink-700">
              🧸 GOs
            </Link>
            <Link href="/admin/centro" className="rounded-xl border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-[11px] font-extrabold text-emerald-700">
              💳 Pagos
            </Link>
          </div>
        </div>
        <div className="mx-auto max-w-6xl grid grid-cols-3 gap-1.5 mt-2.5">
          <button
            type="button"
            onClick={() => setTab('productos')}
            className={`py-2 px-2 rounded-xl text-xs font-black transition ${tab === 'productos' ? 'bg-indigo-600 text-white' : 'bg-indigo-50 text-indigo-800'}`}
          >
            📦 Catálogo ({productos.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('nuevo')}
            className={`py-2 px-2 rounded-xl text-xs font-black transition ${tab === 'nuevo' ? 'bg-indigo-600 text-white' : 'bg-indigo-50 text-indigo-800'}`}
          >
            ✨ Nuevo Producto
          </button>
          <button
            type="button"
            onClick={() => setTab('pedidos')}
            className={`py-2 px-2 rounded-xl text-xs font-black transition ${tab === 'pedidos' ? 'bg-indigo-600 text-white' : 'bg-indigo-50 text-indigo-800'}`}
          >
            🧾 Pedidos ({pedidos.length})
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-3 sm:px-6 pt-4 space-y-5">
        {tab === 'productos' && (
          <section className="space-y-4">
            <div className="rounded-3xl border border-[#e6e1f8] bg-white p-4 flex flex-wrap items-center justify-between gap-3">
              <input
                type="text"
                placeholder="🔍 Buscar producto o categoría..."
                value={busquedaProd}
                onChange={(e) => setBusquedaProd(e.target.value)}
                className="border border-zinc-200 rounded-xl px-3.5 py-2.5 text-xs flex-1 min-w-[220px] bg-[#fcfbff]"
              />
              <button
                type="button"
                onClick={() => setTab('nuevo')}
                className="rounded-xl bg-indigo-600 text-white px-4 py-2.5 text-xs font-extrabold"
              >
                + Publicar artículo
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {productosFiltrados.map((prod) => {
                const fotoKey = `shop-prod-${prod.id}`;
                const vars = Array.isArray(prod.variantes) ? prod.variantes : [];
                return (
                  <div key={prod.id} className="rounded-3xl border border-[#e6e1f8] bg-white p-4 space-y-3 shadow-xs">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        {prod.imagen_producto && !fotosRotas[fotoKey] ? (
                          <img
                            src={prod.imagen_producto}
                            alt=""
                            onError={() => marcarFotoRota(fotoKey)}
                            className="w-16 h-16 rounded-2xl object-contain border bg-[#fcfbff] p-1 shrink-0"
                          />
                        ) : (
                          <div className="w-16 h-16 rounded-2xl bg-indigo-50 border flex items-center justify-center text-2xl shrink-0">
                            🛍️
                          </div>
                        )}
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-700">
                              {prod.categoria || 'General'}
                            </span>
                            {prod.status === 'HIDDEN' && (
                              <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-zinc-200 text-zinc-700">
                                Oculto
                              </span>
                            )}
                          </div>
                          <h2 className="text-sm font-black text-zinc-900 mt-1 break-words">{prod.nombre_producto}</h2>
                          <p className="text-xs font-extrabold text-indigo-600">
                            ${Number(prod.precio).toFixed(2)} USD · Stock: {prod.stock}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-col gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => (editId === prod.id ? setEditId(null) : iniciarEdicion(prod))}
                          className="rounded-xl bg-indigo-50 px-2.5 py-1.5 text-[11px] font-extrabold text-indigo-700"
                        >
                          {editId === prod.id ? 'Cerrar' : '✏️ Editar'}
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleVisibilidadProducto(prod)}
                          className="rounded-xl bg-zinc-100 px-2.5 py-1.5 text-[11px] font-extrabold text-zinc-700"
                        >
                          {prod.status === 'HIDDEN' ? '🟢 Mostrar' : '🙈 Ocultar'}
                        </button>
                        <button
                          type="button"
                          onClick={() => eliminarProducto(prod.id)}
                          className="rounded-xl bg-rose-50 px-2.5 py-1.5 text-[11px] font-extrabold text-rose-600"
                        >
                          🗑️ Borrar
                        </button>
                      </div>
                    </div>

                    {vars.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {vars.map((v, idx) => (
                          <span
                            key={idx}
                            className="text-[11px] font-bold bg-[#f8f7ff] border border-indigo-100 rounded-xl px-2.5 py-1 text-zinc-700"
                          >
                            {v.nombre}: <strong>{v.stock}</strong>
                            {v.precio !== undefined ? ` ($${Number(v.precio).toFixed(2)})` : ''}
                          </span>
                        ))}
                      </div>
                    )}

                    {editId === prod.id && (
                      <div className="rounded-2xl border-2 border-indigo-300 bg-indigo-50/60 p-3.5 space-y-2.5">
                        <div className="flex items-center gap-3 bg-white p-2 rounded-xl border">
                          {editImagen ? (
                            <img src={editImagen} alt="" className="w-12 h-12 rounded-lg object-contain border" />
                          ) : (
                            <div className="w-12 h-12 rounded-lg border border-dashed flex items-center justify-center">📸</div>
                          )}
                          <label className="flex-1 text-[11px] font-bold text-indigo-700 cursor-pointer">
                            <span>{subiendoImagen ? 'Subiendo foto...' : '📤 Cambiar foto principal'}</span>
                            <input
                              type="file"
                              accept="image/*"
                              onChange={(e) => subirImagenCloudinary(e, 'edit')}
                              className="block w-full text-[10px] mt-1"
                            />
                          </label>
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                          <input
                            type="text"
                            value={editNombre}
                            onChange={(e) => setEditNombre(e.target.value)}
                            placeholder="Nombre"
                            className="col-span-2 border rounded-xl px-3 py-1.5 text-xs font-bold bg-white"
                          />
                          <input
                            type="number"
                            step="0.01"
                            value={editPrecio}
                            onChange={(e) => setEditPrecio(e.target.value)}
                            placeholder="Precio"
                            className="border rounded-xl px-3 py-1.5 text-xs font-bold bg-white"
                          />
                          <input
                            type="number"
                            min="0"
                            value={editStock}
                            onChange={(e) => setEditStock(e.target.value)}
                            placeholder="Stock"
                            disabled={editVariantes.length > 0}
                            className="border rounded-xl px-3 py-1.5 text-xs font-bold bg-white disabled:opacity-50"
                          />
                          <input
                            type="text"
                            value={editCategoria}
                            onChange={(e) => setEditCategoria(e.target.value)}
                            placeholder="Categoría"
                            className="col-span-2 border rounded-xl px-3 py-1.5 text-xs bg-white"
                          />
                        </div>

                        <textarea
                          rows={2}
                          value={editDesc}
                          onChange={(e) => setEditDesc(e.target.value)}
                          placeholder="Descripción"
                          className="w-full border rounded-xl px-3 py-1.5 text-xs bg-white"
                        />

                        <div className="space-y-2 border-t border-indigo-200 pt-2">
                          <div className="flex justify-between items-center">
                            <span className="text-[11px] font-black text-indigo-900">Variantes / Opciones</span>
                            <button
                              type="button"
                              onClick={() => setEditVariantes((prev) => [...prev, { nombre: '', stock: 1 }])}
                              className="text-[11px] font-extrabold text-indigo-700 underline"
                            >
                              + Añadir variante
                            </button>
                          </div>
                          {editVariantes.map((v, vIdx) => (
                            <div key={vIdx} className="grid grid-cols-12 gap-1.5 items-center bg-white p-2 rounded-xl border">
                              <input
                                type="text"
                                placeholder="Opción"
                                value={v.nombre}
                                onChange={(e) =>
                                  setEditVariantes((prev) =>
                                    prev.map((item, i) => (i === vIdx ? { ...item, nombre: e.target.value } : item))
                                  )
                                }
                                className="col-span-5 border rounded-lg px-2 py-1 text-xs font-bold"
                              />
                              <input
                                type="number"
                                min="0"
                                placeholder="Stock"
                                value={v.stock}
                                onChange={(e) =>
                                  setEditVariantes((prev) =>
                                    prev.map((item, i) =>
                                      i === vIdx ? { ...item, stock: Number(e.target.value) } : item
                                    )
                                  )
                                }
                                className="col-span-3 border rounded-lg px-2 py-1 text-xs text-center font-black"
                              />
                              <input
                                type="number"
                                step="0.01"
                                placeholder="$"
                                value={v.precio ?? ''}
                                onChange={(e) =>
                                  setEditVariantes((prev) =>
                                    prev.map((item, i) =>
                                      i === vIdx
                                        ? {
                                            ...item,
                                            precio: e.target.value === '' ? undefined : Number(e.target.value),
                                          }
                                        : item
                                    )
                                  )
                                }
                                className="col-span-3 border rounded-lg px-2 py-1 text-xs text-center"
                              />
                              <button
                                type="button"
                                onClick={() => setEditVariantes((prev) => prev.filter((_, i) => i !== vIdx))}
                                className="col-span-1 text-rose-500 font-black text-xs"
                              >
                                ✕
                              </button>
                            </div>
                          ))}
                        </div>

                        <button
                          type="button"
                          disabled={guardando || subiendoImagen}
                          onClick={() => guardarEdicion(prod.id)}
                          className="w-full rounded-xl bg-emerald-600 text-white py-2 text-xs font-extrabold"
                        >
                          💾 Guardar cambios
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {tab === 'nuevo' && (
          <form onSubmit={handleCrearProducto} className="max-w-2xl mx-auto rounded-3xl border border-[#e6e1f8] bg-white p-6 space-y-4 shadow-xs">
            <h1 className="text-lg font-black text-zinc-900">✨ Publicar nuevo artículo en Tienda</h1>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                placeholder="Nombre del producto *"
                value={nuevoNombre}
                onChange={(e) => setNuevoNombre(e.target.value)}
                className="sm:col-span-2 border rounded-xl px-3.5 py-2.5 text-xs font-bold"
                required
              />
              <input
                type="number"
                step="0.01"
                placeholder="Precio base USD *"
                value={nuevoPrecio}
                onChange={(e) => setNuevoPrecio(e.target.value)}
                className="border rounded-xl px-3.5 py-2.5 text-xs font-bold"
                required
              />
              <input
                type="number"
                min="0"
                placeholder="Stock disponible *"
                value={nuevoStock}
                onChange={(e) => setNuevoStock(e.target.value)}
                disabled={nuevasVariantes.length > 0}
                className="border rounded-xl px-3.5 py-2.5 text-xs font-bold disabled:opacity-50"
                required
              />
              <input
                type="text"
                placeholder="Categoría (ej: Photocards, Álbumes, Merch)"
                value={nuevaCategoria}
                onChange={(e) => setNuevaCategoria(e.target.value)}
                className="sm:col-span-2 border rounded-xl px-3.5 py-2.5 text-xs"
              />
            </div>

            <textarea
              rows={3}
              placeholder="Descripción del producto, estado, incluye POB, etc."
              value={nuevaDesc}
              onChange={(e) => setNuevaDesc(e.target.value)}
              className="w-full border rounded-xl px-3.5 py-2.5 text-xs"
            />

            <div className="rounded-2xl border border-dashed border-indigo-200 bg-[#faf9ff] p-3.5 space-y-2">
              <p className="text-xs font-extrabold text-indigo-900">📸 Foto principal del artículo</p>
              <input type="file" accept="image/*" onChange={(e) => subirImagenCloudinary(e, 'nuevo')} className="text-xs w-full" />
              {nuevaImagen && <img src={nuevaImagen} alt="" className="h-28 rounded-xl border object-contain bg-white p-1" />}
            </div>

            <div className="rounded-2xl border border-indigo-100 bg-[#f8f7ff] p-4 space-y-3">
              <p className="text-xs font-black text-indigo-900">🎨 Variantes opcionales (integrantes, versiones, colores)</p>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                <input
                  type="text"
                  placeholder="Ej: Hyunjin / Ver A"
                  value={varTempNombre}
                  onChange={(e) => setVarTempNombre(e.target.value)}
                  className="sm:col-span-2 border rounded-xl px-3 py-2 text-xs bg-white"
                />
                <input
                  type="number"
                  min="0"
                  placeholder="Stock"
                  value={varTempStock}
                  onChange={(e) => setVarTempStock(e.target.value)}
                  className="border rounded-xl px-3 py-2 text-xs bg-white"
                />
                <input
                  type="number"
                  step="0.01"
                  placeholder="Precio (opcional)"
                  value={varTempPrecio}
                  onChange={(e) => setVarTempPrecio(e.target.value)}
                  className="border rounded-xl px-3 py-2 text-xs bg-white"
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <input type="file" accept="image/*" onChange={(e) => subirImagenCloudinary(e, 'nuevo-var')} className="text-[11px]" />
                <button
                  type="button"
                  onClick={agregarVarianteANuevo}
                  className="rounded-xl bg-indigo-100 px-3.5 py-2 text-xs font-extrabold text-indigo-800"
                >
                  + Agregar variante
                </button>
              </div>

              {nuevasVariantes.length > 0 && (
                <div className="space-y-1.5 pt-2 border-t border-indigo-200">
                  {nuevasVariantes.map((v, idx) => (
                    <div key={idx} className="flex items-center justify-between bg-white border rounded-xl px-3 py-1.5 text-xs">
                      <span>
                        <strong>{v.nombre}</strong> · Stock: {v.stock}
                        {v.precio !== undefined ? ` · $${v.precio.toFixed(2)}` : ''}
                      </span>
                      <button
                        type="button"
                        onClick={() => setNuevasVariantes((prev) => prev.filter((_, i) => i !== idx))}
                        className="text-rose-500 font-black"
                      >
                        ✕
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <button
              type="submit"
              disabled={guardando || subiendoImagen}
              className="w-full rounded-xl bg-indigo-600 text-white py-3 text-xs font-extrabold"
            >
              {subiendoImagen ? 'Subiendo imagen...' : guardando ? 'Publicando...' : '🛍️ Publicar en la Tienda'}
            </button>
          </form>
        )}

        {tab === 'pedidos' && (
          <section className="space-y-4">
            <div className="flex justify-between items-center">
              <h2 className="text-base font-black text-zinc-900">🧾 Pedidos de Tienda ({pedidos.length})</h2>
              <button
                type="button"
                onClick={() => setMostrarManual(!mostrarManual)}
                className="rounded-xl bg-emerald-600 text-white px-3.5 py-2 text-xs font-extrabold"
              >
                + Venta WhatsApp
              </button>
            </div>

            {mostrarManual && (
              <form onSubmit={registrarPedidoManual} className="rounded-3xl border border-emerald-200 bg-emerald-50/70 p-4 space-y-3">
                <p className="text-xs font-black text-emerald-900">➕ Registrar venta directa por WhatsApp</p>
                <select
                  value={manualProdId}
                  onChange={(e) => {
                    setManualProdId(e.target.value);
                    setManualVariante('');
                  }}
                  className="w-full border rounded-xl px-3 py-2 text-xs bg-white font-bold"
                  required
                >
                  <option value="">1. Selecciona producto...</option>
                  {productos.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.nombre_producto} (${Number(p.precio).toFixed(2)})
                    </option>
                  ))}
                </select>

                {variantesManual.length > 0 && (
                  <select
                    value={manualVariante}
                    onChange={(e) => setManualVariante(e.target.value)}
                    className="w-full border rounded-xl px-3 py-2 text-xs bg-white font-bold"
                    required
                  >
                    <option value="">2. Selecciona variante...</option>
                    {variantesManual.map((v, i) => (
                      <option key={i} value={v.nombre}>
                        {v.nombre} (Stock: {v.stock})
                      </option>
                    ))}
                  </select>
                )}

                <div className="rounded-xl border border-emerald-200 bg-white p-3 space-y-2">
                  <input
                    type="text"
                    placeholder="🔍 Buscar clienta por nombre o teléfono..."
                    value={busquedaJoiner}
                    onChange={(e) => setBusquedaJoiner(e.target.value)}
                    className="w-full border rounded-xl px-3 py-2 text-xs"
                  />
                  <select
                    value={manualEmail}
                    onChange={(e) => {
                      setManualEmail(e.target.value);
                      if (e.target.value) {
                        setNuevoClienteNombre('');
                        setNuevoClienteTel('');
                      }
                    }}
                    className="w-full border rounded-xl px-3 py-2 text-xs font-bold bg-white"
                  >
                    <option value="">— Elegir clienta registrada —</option>
                    {perfiles
                      .filter((pf) => {
                        const q = busquedaJoiner.toLowerCase().trim();
                        if (!q) return true;
                        return (
                          String(pf.nombre_completo || '').toLowerCase().includes(q) ||
                          String(pf.telefono || '').toLowerCase().includes(q)
                        );
                      })
                      .map((pf) => (
                        <option key={pf.user_email} value={pf.user_email}>
                          {pf.nombre_completo || pf.user_email} {pf.telefono ? `— 📱 ${pf.telefono}` : ''}
                        </option>
                      ))}
                  </select>

                  {!manualEmail && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-dashed">
                      <input
                        type="text"
                        placeholder="Nombre y Apellido *"
                        value={nuevoClienteNombre}
                        onChange={(e) => setNuevoClienteNombre(e.target.value)}
                        className="border rounded-xl px-3 py-2 text-xs"
                      />
                      <input
                        type="tel"
                        placeholder="Teléfono WhatsApp *"
                        value={nuevoClienteTel}
                        onChange={(e) => setNuevoClienteTel(e.target.value)}
                        className="border rounded-xl px-3 py-2 text-xs"
                      />
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold">Cantidad:</span>
                  <input
                    type="number"
                    min="1"
                    value={manualCantidad}
                    onChange={(e) => setManualCantidad(e.target.value)}
                    className="w-24 border rounded-xl px-3 py-2 text-xs bg-white font-black"
                  />
                </div>

                <button
                  type="submit"
                  disabled={guardando}
                  className="w-full rounded-xl bg-emerald-600 text-white py-2.5 text-xs font-extrabold"
                >
                  {guardando ? 'Guardando...' : '💾 Guardar venta en Tienda'}
                </button>
              </form>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {pedidos.map((ped) => {
                const correo = String(ped.user_email || '').toLowerCase().trim();
                const perfil = perfiles.find((pf) => String(pf.user_email || '').toLowerCase().trim() === correo);
                const nombre = perfil?.nombre_completo || correo.split('@').at(0) || correo;
                const tel = perfil?.telefono || '';
                const soloDigitos = String(tel).replace(/\D/g, '');
                const numWsp = soloDigitos.startsWith('0')
                  ? '593' + soloDigitos.slice(1)
                  : soloDigitos.startsWith('593')
                  ? soloDigitos
                  : soloDigitos
                  ? '593' + soloDigitos
                  : '';

                const proofsCliente = comprobantes.filter(
                  (c) => String(c.owner_email || '').toLowerCase().trim() === correo
                );

                return (
                  <div key={ped.id} className="rounded-3xl border border-[#e6e1f8] bg-white p-4 space-y-3 shadow-xs">
                    <div className="flex justify-between items-start gap-2 border-b pb-2.5">
                      <div>
                        <h3 className="text-sm font-black text-zinc-900">{nombre}</h3>
                        {tel && (
                          <div className="flex items-center gap-1.5 mt-0.5">
                            <span className="text-[11px] font-extrabold text-emerald-700">📱 {tel}</span>
                            {numWsp && (
                              <a
                                href={`https://wa.me/${numWsp}?text=${encodeURIComponent(`¡Holis, ${nombre}! 🎀 Te escribo de *hyuneatelier* sobre tu compra en Tienda (${ped.detalles || ped.producto_nombre}) ✨`)}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="rounded-lg bg-emerald-600 px-2 py-0.5 text-[10px] font-extrabold text-white"
                              >
                                💬 WhatsApp
                              </a>
                            )}
                          </div>
                        )}
                      </div>
                      <div className="text-right">
                        <p className="text-sm font-black text-indigo-600">${Number(ped.total_pagar || 0).toFixed(2)}</p>
                        <span
                          className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full ${
                            ped.estado_pago === 'Pagado'
                              ? 'bg-emerald-100 text-emerald-700'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {ped.estado_pago || 'Sin pagar'}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5 bg-[#fcfbff] border rounded-2xl p-2.5">
                      {ped.imagen_producto && (
                        <img src={ped.imagen_producto} alt="" className="w-12 h-12 rounded-xl object-contain border bg-white shrink-0" />
                      )}
                      <div className="text-xs">
                        <p className="font-black text-zinc-900">{ped.detalles || ped.producto_nombre}</p>
                        <p className="text-[11px] text-zinc-500">Estado: {ped.estado_envio || 'En bodega'}</p>
                      </div>
                    </div>

                    {proofsCliente.length > 0 && (
                      <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-2.5 space-y-1.5">
                        <p className="text-[10px] font-black uppercase text-amber-900">💳 Comprobantes ({proofsCliente.length})</p>
                        {proofsCliente.map((pr) => (
                          <div key={pr.id} className="flex items-center justify-between gap-2 bg-white border rounded-lg p-2 text-[11px]">
                            <span>
                              <strong>${Number(pr.amount || 0).toFixed(2)}</strong> · {pr.status}
                            </span>
                            <div className="flex gap-1">
                              <button
                                type="button"
                                onClick={() => verArchivoComprobante(pr.id)}
                                className="rounded bg-zinc-100 px-2 py-0.5 font-bold"
                              >
                                👁️ Ver
                              </button>
                              {pr.status !== 'Verificado' && (
                                <button
                                  type="button"
                                  onClick={() => revisarComprobante(pr.id, 'Verificado')}
                                  className="rounded bg-emerald-600 text-white px-2 py-0.5 font-bold"
                                >
                                  ✅
                                </button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="grid grid-cols-2 gap-2">
                      <select
                        value={ped.estado_pago || 'Sin pagar'}
                        onChange={(e) =>
                          actualizarPedidoShop(ped.id, {
                            estado_pago: e.target.value,
                            monto_abonado: e.target.value === 'Pagado' ? Number(ped.total_pagar || 0) : 0,
                          })
                        }
                        className="border rounded-xl px-2.5 py-1.5 text-xs font-bold bg-white"
                      >
                        <option value="Sin pagar">⏳ Sin pagar</option>
                        <option value="Abonado">💵 Abonado</option>
                        <option value="Pagado">✅ Pagado</option>
                      </select>

                      <select
                        value={ped.estado_envio || 'En bodega'}
                        onChange={(e) => actualizarPedidoShop(ped.id, { estado_envio: e.target.value })}
                        className="border rounded-xl px-2.5 py-1.5 text-xs font-bold bg-white"
                      >
                        <option value="En bodega">📦 En bodega</option>
                        <option value="Listo para envío">🎀 Listo para envío</option>
                        <option value="Enviado">🚚 Enviado</option>
                        <option value="Entregado">✨ Entregado</option>
                      </select>
                    </div>

                    <button
                      type="button"
                      onClick={() => eliminarPedidoShop(ped.id)}
                      className="w-full py-1.5 rounded-xl bg-zinc-100 hover:bg-rose-600 hover:text-white text-zinc-500 text-[11px] font-bold"
                    >
                      🗑️ Eliminar pedido
                    </button>
                  </div>
                );
              })}
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
