import { NextResponse } from 'next/server';
import { db } from '@/lib/firebaseAdmin';

export const revalidate = 30;

// Public catalog: deliberately returns only fields needed by the storefront.
export async function GET() {
  try {
    const snap = await db.collection('tienda_productos').get();
    const products = snap.docs.map((doc) => {
      const p = doc.data() as Record<string, any>;
      let variants: any[] = Array.isArray(p.variantes) ? p.variantes : [];
      if (typeof p.variantes === 'string') { try { const parsed = JSON.parse(p.variantes); if (Array.isArray(parsed)) variants = parsed; } catch { variants = []; } }
      let extraPhotos: string[] = Array.isArray(p.fotos_extra) ? p.fotos_extra : [];
      if (typeof p.fotos_extra === 'string') { try { const parsed = JSON.parse(p.fotos_extra); if (Array.isArray(parsed)) extraPhotos = parsed; } catch { extraPhotos = []; } }
      const available = variants.length
        ? variants.reduce((sum: number, v: any) => sum + Math.max(0, Number(v.stock || 0)), 0)
        : Math.max(0, Number(p.cantidad_disponible || 0));
      return {
        id: p.id ?? doc.id,
        nombre_producto: String(p.nombre_producto || 'Producto'),
        descripcion: String(p.descripcion || ''),
        grupo: String(p.grupo || ''),
        categoria: String(p.categoria || ''),
        era: String(p.era || ''),
        precio: Number(p.precio || 0),
        imagen_producto: p.imagen_producto || null,
        fotos_extra: extraPhotos,
        variantes: variants.map((v: any) => ({
          nombre: String(v.nombre || ''),
          integrante: v.integrante || null,
          precio: Number(v.precio ?? p.precio ?? 0),
          stock: Math.max(0, Number(v.stock || 0)),
          imagen: v.imagen || null,
        })),
        cantidad_disponible: available,
        disponible: available > 0,
      };
    }).filter((p) => p.disponible);
    return NextResponse.json({ data: products }, {
      headers: { 'Cache-Control': 'public, s-maxage=30, stale-while-revalidate=60' },
    });
  } catch (error) {
    console.error('GET /api/public/shop', error);
    return NextResponse.json({ error: 'No se pudo cargar la tienda.' }, { status: 503 });
  }
}
