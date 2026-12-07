import { NextResponse } from 'next/server';
import { db, requireAdmin } from '@/lib/firebaseAdmin';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    await requireAdmin(request);

    const [
      newGosSnap,
      oldGosSnap,
      newShopSnap,
      tiendaSnap,
      prodSnap,
      newClaimsSnap,
      oldPedidosSnap,
      paymentsSnap,
      newShipSnap,
      oldShipSnap,
      usersSnap,
      oldProfilesSnap,
    ] = await Promise.all([
      db.collection('group_orders').get(),
      db.collection('gos').get(),
      db.collection('shop_items').get(),
      db.collection('tienda_productos').get(),
      db.collection('productos').get(),
      db.collection('claims').get(),
      db.collection('pedidos').get(),
      db.collection('payments').get(),
      db.collection('shipments').get(),
      db.collection('solicitudes_envio').get(),
      db.collection('users').get(),
      db.collection('perfiles_joiners').get(),
    ]);

    const oldGos = oldGosSnap.docs.map((d) => {
      const data = d.data();
      return {
        id: String(data.id || d.id),
        group: String(data.group_name || 'K-POP'),
        title: String(data.title || 'Group Order'),
        coverImage: String(data.imagen_general || ''),
        description: String(data.descripcion || ''),
        status: data.status === 'OPEN' ? 'Abierto' : String(data.estado_logistica || data.status || 'Abierto'),
        deadline: String(data.due_date || new Date().toISOString()),
        items: [],
        updates: data.updates || [],
        createdAt: String(data.created_at || new Date().toISOString()),
      };
    });

    const oldShop = [
      ...tiendaSnap.docs.map((d) => ({ docId: d.id, ...d.data() })),
      ...prodSnap.docs.map((d) => ({ docId: d.id, ...d.data() })).filter((p: any) => p.isShop || !p.go_id),
    ].map((p: any) => ({
      id: String(p.id || p.docId),
      group: String(p.grupo || 'K-POP'),
      member: String(p.integrante || ''),
      category: p.tipo_pc || 'Photocard',
      title: String(p.nombre_producto || 'Producto'),
      price: Number(p.precio || 0),
      stock: Number(p.cantidad_disponible ?? 0),
      image: String(p.imagen_producto || ''),
      createdAt: String(p.created_at || new Date().toISOString()),
    }));

    const oldClaims = oldPedidosSnap.docs.map((d) => {
      const p = d.data();
      return {
        id: d.id,
        userId: String(p.usuario_uid || p.correo_joiner || ''),
        joinerCode: String(p.codigo_joiner || 'MIGRADO'),
        joinerName: String(p.nombre_joiner || p.correo_joiner || 'Joiner'),
        source: p.go_id ? 'go' : 'shop',
        goId: p.go_id ? String(p.go_id) : undefined,
        itemId: String(p.producto_id || d.id),
        itemTitle: String(p.producto_nombre || p.detalle_slot || 'Ítem'),
        itemImage: String(p.imagen_url || 'https://postimg.cc'),
        totalPrice: Number(p.precio_total || 0),
        amountPaid: Number(p.abonado || 0),
        status: String(p.estado_pago || 'Pendiente de pago'),
        createdAt: String(p.created_at || new Date().toISOString()),
      };
    });

    const newUsers = usersSnap.docs.map((d) => d.data());
    const knownEmails = new Set(newUsers.map((u: any) => (u.email || '').toLowerCase()));
    const oldUsers = oldProfilesSnap.docs
      .map((d) => d.data())
      .filter((p: any) => !knownEmails.has((p.correo || p.email || '').toLowerCase()))
      .map((p: any, i: number) => ({
        uid: String(p.uid || p.correo || `old_${i}`),
        joinerCode: String(p.codigo || `MIG-${i + 1}`),
        name: String(p.nombre || p.correo || 'Joiner'),
        email: String(p.correo || p.email || ''),
        whatsapp: String(p.telefono || p.whatsapp || ''),
        role: 'joiner',
        totalSpent: 0,
        lateFees: 0,
        wishlist: [],
        createdAt: new Date().toISOString(),
      }));

    return NextResponse.json({
      gos: [...newGosSnap.docs.map((d) => ({ id: d.id, ...d.data() })), ...oldGos],
      shopItems: [...newShopSnap.docs.map((d) => ({ id: d.id, ...d.data() })), ...oldShop],
      claims: [...newClaimsSnap.docs.map((d) => ({ id: d.id, ...d.data() })), ...oldClaims],
      payments: paymentsSnap.docs.map((d) => ({ id: d.id, ...d.data() })),
      shipments: [
        ...newShipSnap.docs.map((d) => ({ id: d.id, ...d.data() })),
        ...oldShipSnap.docs.map((d) => ({ id: d.id, ...d.data() })),
      ],
      users: [...newUsers, ...oldUsers],
    });
  } catch (err: any) {
    const status = err?.message === 'FORBIDDEN' ? 403 : 401;
    return NextResponse.json({ error: err?.message || 'No autorizado' }, { status });
  }
}
