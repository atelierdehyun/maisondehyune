import { NextResponse } from 'next/server';
import { db } from '@/lib/firebaseAdmin';

export const dynamic = 'force-dynamic';

function firstText(...values: unknown[]): string {
  for (const value of values) {
    const text = String(value ?? '').trim();
    if (text) return text;
  }
  return '';
}

function parseObject(value: unknown): Record<string, any> {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    return value as Record<string, any>;
  }
  if (typeof value === 'string' && value.trim()) {
    try {
      const parsed = JSON.parse(value);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed;
    } catch {}
  }
  return {};
}

function normalizeStatus(value: unknown): string {
  const status = String(value || '').trim();
  if (status.toUpperCase() === 'OPEN' || status.toLowerCase() === 'abierto') return 'Abierto';
  if (status.toUpperCase() === 'CLOSED' || status.toLowerCase() === 'cerrado') return 'Cerrado';
  return status || 'Abierto';
}

export async function GET() {
  try {
    const [gosSnap, prodSnap, tiendaSnap, newGosSnap, newShopSnap] = await Promise.all([
      db.collection('gos').get(),
      db.collection('productos').get(),
      db.collection('tienda_productos').get(),
      db.collection('group_orders').get(),
      db.collection('shop_items').get(),
    ]);

    const legacyProducts = prodSnap.docs.map((doc) => ({
      docId: doc.id,
      ...doc.data(),
    })) as Array<Record<string, any>>;

    const gosMigrados = gosSnap.docs.map((doc) => {
      const data = doc.data();
      const goId = String(data.id ?? doc.id);
      const goProducts = legacyProducts.filter((product) =>
        String(product.go_id ?? '') === goId
      );
      const title = firstText(data.title, data.titulo, data.nombre, data.go_name, 'Group Order');
      const coverImage = firstText(
        data.imagen_general,
        data.coverImage,
        data.cover_image,
        data.image,
        data.imagen,
        data.image_url
      );

      return {
        id: goId,
        group: firstText(data.group, data.group_name, data.grupo, data.grupo_nombre, 'K-POP'),
        title,
        coverImage,
        description: firstText(data.descripcion, data.description, 'Preorden oficial desde Corea.'),
        status: normalizeStatus(data.status || data.estado_logistica || data.estado),
        deadline: firstText(data.due_date, data.deadline, data.fecha_cierre),
        items: goProducts.map((product) => {
          const slots = parseObject(product.stock_slots);
          const stock = Object.keys(slots).length
            ? Object.values(slots).reduce((sum: number, value: any) => sum + Math.max(0, Number(value || 0)), 0)
            : Number(product.cantidad_disponible ?? product.stock ?? 0);
          return {
            id: String(product.id ?? product.docId),
            label: firstText(product.nombre_producto, product.title, 'Artículo del GO'),
            price: Number(product.precio ?? product.price ?? 0),
            stock: Number.isFinite(stock) ? stock : 0,
            image: firstText(product.imagen_producto, product.image, coverImage),
          };
        }),
        updates: Array.isArray(data.updates) ? data.updates : [],
        createdAt: firstText(data.created_at, data.createdAt),
      };
    });

    const gosNuevos = newGosSnap.docs.map((doc) => {
      const data = doc.data();
      const coverImage = firstText(
        data.coverImage,
        data.cover_image,
        data.imagen_general,
        data.image,
        data.image_url
      );
      const items = Array.isArray(data.items) ? data.items.map((item: any) => ({
        ...item,
        id: String(item.id ?? ''),
        label: firstText(item.label, item.name, item.title, 'Artículo'),
        price: Number(item.price ?? item.precio ?? 0),
        stock: Number(item.stock ?? item.cantidad_disponible ?? 0),
        image: firstText(item.image, item.imagen, coverImage),
      })) : [];

      return {
        ...data,
        id: doc.id,
        group: firstText(data.group, data.group_name, data.grupo, 'K-POP'),
        title: firstText(data.title, data.titulo, data.nombre, 'Group Order'),
        coverImage,
        description: firstText(data.description, data.descripcion, 'Preorden oficial desde Corea.'),
        status: normalizeStatus(data.status || data.estado),
        deadline: firstText(data.deadline, data.due_date, data.fecha_cierre),
        items,
        updates: Array.isArray(data.updates) ? data.updates : [],
        createdAt: firstText(data.createdAt, data.created_at),
      };
    });

    const tiendaMigrados = [
      ...tiendaSnap.docs.map((doc) => ({ docId: doc.id, ...doc.data() })),
      ...legacyProducts.filter((product) => product.isShop || product.is_shop || !product.go_id),
    ].map((product: any) => ({
      id: String(product.id ?? product.docId),
      group: firstText(product.grupo, product.group_name, product.group, 'K-POP'),
      member: firstText(product.integrante, product.member),
      category: firstText(product.tipo_pc, product.categoria, product.category, 'Photocard'),
      title: firstText(product.nombre_producto, product.title, 'Producto'),
      price: Number(product.precio ?? product.price ?? 0),
      stock: Number(product.cantidad_disponible ?? product.stock ?? 0),
      image: firstText(product.imagen_producto, product.imagen_url, product.image),
      createdAt: firstText(product.created_at, product.createdAt),
    }));

    const shopNuevos = newShopSnap.docs.map((doc) => {
      const data = doc.data();
      return {
        ...data,
        id: doc.id,
        group: firstText(data.group, data.grupo, data.group_name, 'K-POP'),
        member: firstText(data.member, data.integrante),
        category: firstText(data.category, data.categoria, 'Photocard'),
        title: firstText(data.title, data.nombre_producto, 'Producto'),
        price: Number(data.price ?? data.precio ?? 0),
        stock: Number(data.stock ?? data.cantidad_disponible ?? 0),
        image: firstText(data.image, data.imagen_producto, data.imagen_url),
      };
    });

    return NextResponse.json(
      {
        gos: [...gosNuevos, ...gosMigrados],
        shopItems: [...shopNuevos, ...tiendaMigrados],
      },
      { status: 200, headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || 'Error al leer datos' },
      { status: 500 }
    );
  }
}
