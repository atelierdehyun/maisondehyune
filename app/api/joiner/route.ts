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

    const newUsers = usersSnap.docs.map((d) => d.data());
    const knownEmails = new Set(newUsers.map((u: any) => (u.email || '').toLowerCase()));
    const oldUsers = oldProfilesSnap.docs
      .map((d) => d.data())
      .filter((p: any) => !knownEmails.has((p.correo || p.email || '').toLowerCase()))
      .map((p: any, i: number) => ({
        uid: String(p.uid || p.correo || p.email || `old_${i}`),
        joinerCode: String(p.codigo || `HYU-M${String(i + 1).padStart(2, '0')}`),
        name: String(p.nombre || p.correo || p.email || 'Joiner'),
        email: String(p.correo || p.email || ''),
        whatsapp: String(p.telefono || p.whatsapp || ''),
        role: 'joiner',
        totalSpent: 0,
        lateFees: 0,
        wishlist: [],
        createdAt: new Date().toISOString(),
      }));

    const allUsers = [...newUsers, ...oldUsers];
    const userByEmail = new Map<string, any>();
    allUsers.forEach((u: any) => {
      if (u.email) userByEmail.set(u.email.toLowerCase(), u);
    });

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
      const email = String(p.user_email || p.correo_joiner || '').trim().toLowerCase();
      const matchedUser = userByEmail.get(email);
      const detalles = String(p.detalles || '');
      const nameMatch = detalles.match(/Nombre:\s*([^|]+)/i);
      const realName = matchedUser?.name || (nameMatch ? nameMatch[1].trim() : email || 'Joiner');

      const total = Number(p.total_pagar || p.precio_total || 0);
      const estadoPago = String(p.estado_pago || 'Pendiente de pago');
      const paid =
        estadoPago.toLowerCase() === 'pagado'
          ? total
          : Number(p.monto_abonado || p.abonado || 0);

      return {
        id: String(p.id || d.id),
        userId: matchedUser?.uid || email,
        joinerCode: matchedUser?.joinerCode || email,
        joinerName: realName,
        source: String(p.tipo_servicio || '').toUpperCase() === 'GO' ? 'go' : 'shop',
        goId: p.go_id ? String(p.go_id) : undefined,
        itemId: String(p.producto_id || d.id),
        itemTitle: String(p.producto_nombre || 'Ítem'),
        itemImage: String(
          p.imagen_producto ||
            'https://postimg.cc'
        ),
        totalPrice: total,
        amountPaid: paid,
        status: estadoPago,
        createdAt: String(p.fecha_pago || p.created_at || '2026-11-01'),
      };
    });

    return NextResponse.json({
      gos: [...newGosSnap.docs.map((d) => ({ id: d.id, ...d.data() })), ...oldGos],
      shopItems: [...newShopSnap.docs.map((d) => ({ id: d.id, ...d.data() })), ...oldShop],
      claims: [...newClaimsSnap.docs.map((d) => ({ id: d.id, ...d.data() })), ...oldClaims],
      payments: paymentsSnap.docs.map((d) => ({ id: d.id, ...d.data() })),
      shipments: [
        ...newShipSnap.docs.map((d) => ({ id: d.id, ...d.data() })),
        ...oldShipSnap.docs.map((d) => ({ id: d.id, ...d.data() })),
      ],
      users: allUsers,
    });
  } catch (err: any) {
    const status = err?.message === 'FORBIDDEN' ? 403 : 401;
    return NextResponse.json({ error: err?.message || 'No autorizado' }, { status });
  }
}
