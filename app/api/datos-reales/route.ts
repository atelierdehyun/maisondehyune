import { NextResponse } from 'next/server';
import { db } from '@/lib/firebaseAdmin';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const [gosSnap, prodSnap, tiendaSnap, newGosSnap, newShopSnap] = await Promise.all([
      db.collection('gos').get(),
      db.collection('productos').get(),
      db.collection('tienda_productos').get(),
      db.collection('group_orders').get(),
      db.collection('shop_items').get(),
    ]);

    const gosMigrados = gosSnap.docs.map((d) => {
      const data = d.data();
      return {
        id: String(data.id || d.id),
        group: String(data.group_name || data.grupo || 'K-POP'),
        title: String(data.title || data.titulo || 'Group Order'),
        coverImage: String(
          data.imagen_general ||
            data.image ||
            'https://postimg.cc'
        ),
        description: String(data.descripcion || data.description || 'Preorden oficial desde Corea.'),
        status:
          data.status === 'OPEN' || data.status === 'Abierto'
            ? 'Abierto'
            : String(data.estado_logistica || data.status || 'Abierto'),
        deadline: String(data.due_date || data.deadline || new Date().toISOString()),
        items: [],
        updates: [],
        createdAt: String(data.created_at || new Date().toISOString()),
      };
    });

    const gosNuevos = newGosSnap.docs.map((d) => ({ id: d.id, ...d.data() }));

    // Unir productos de tienda_productos y productos marcados como tienda
    const tiendaMigrados = [
      ...tiendaSnap.docs.map((d) => ({ docId: d.id, ...d.data() })),
      ...prodSnap.docs
        .map((d) => ({ docId: d.id, ...d.data() }))
        .filter((p: any) => p.isShop || p.is_shop || !p.go_id),
    ].map((p: any) => ({
      id: String(p.id || p.docId),
      group: String(p.grupo || p.group_name || 'K-POP'),
      member: String(p.integrante || p.member || ''),
      category: (p.tipo_pc || p.categoria || 'Photocard') as any,
      title: String(p.nombre_producto || p.title || 'Producto'),
      price: Number(p.precio || p.price || 0),
      stock: Number(p.cantidad_disponible ?? p.stock ?? 0),
      image: String(
        p.imagen_producto ||
          p.imagen_url ||
          'https://postimg.cc'
      ),
      createdAt: String(p.created_at || new Date().toISOString()),
    }));

    const shopNuevos = newShopSnap.docs.map((d) => ({ id: d.id, ...d.data() }));

    return NextResponse.json(
      {
        gos: [...gosNuevos, ...gosMigrados],
        shopItems: [...shopNuevos, ...tiendaMigrados],
      },
      { status: 200 }
    );
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Error al leer datos' }, { status: 500 });
  }
}
