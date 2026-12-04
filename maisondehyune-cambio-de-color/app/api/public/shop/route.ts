import { NextResponse } from 'next/server';
import { db } from '@/lib/firebaseAdmin';

export const revalidate = 30;

/** Public, read-only catalog. Writes remain restricted to the admin routes. */
export async function GET() {
  try {
    const snap = await db.collection('tienda_productos').limit(500).get();
    const products = snap.docs.map((doc) => ({ id: doc.id, ...doc.data() }))
      .filter((p: any) => !['oculto', 'hidden', 'borrador'].includes(String(p.estado || '').toLowerCase()));
    return NextResponse.json({ data: products }, {
      headers: { 'Cache-Control': 'public, s-maxage=30, stale-while-revalidate=60' },
    });
  } catch (error) {
    console.error('GET /api/public/shop', error);
    return NextResponse.json({ error: 'No se pudo cargar la tienda.' }, { status: 503 });
  }
}
