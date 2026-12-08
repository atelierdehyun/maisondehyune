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
      oldProdSnap,
      newClaimsSnap,
      oldPedidosSnap,
      segClaimsSnap,
      newPaymentsSnap,
      oldPagosSnap,
      newShipmentsSnap,
      oldEnviosSnap,
      usersSnap,
      perfilesSnap,
    ] = await Promise.all([
      db.collection('group_orders').get(),
      db.collection('gos').get(),
      db.collection('shop_items').get(),
      db.collection('productos').get(),
      db.collection('claims').get(),
      db.collection('pedidos').get(),
      db.collection('seguimiento_claims').get(),
      db.collection('payments').get(),
      db.collection('pagos').get(),
      db.collection('shipments').get(),
      db.collection('envios').get(),
      db.collection('users').get(),
      db.collection('perfiles_joiners').get(),
    ]);

    // 1. Unificar Usuarios y Perfiles de Joiners por correo
    const usersByEmail = new Map<string, any>();
    perfilesSnap.docs.forEach((d, idx) => {
      const p = d.data();
      const email = String(p.correo || p.email || p.user_email || '').trim().toLowerCase();
      const key = email || d.id;
      usersByEmail.set(key, {
        uid: String(p.usuario_uid || d.id),
        joinerCode: String(p.codigo || `HYU-${String(idx + 1).padStart(3, '0')}`),
        name: String(p.nombre || p.name || email || 'Joiner'),
        email,
        whatsapp: String(p.whatsapp || p.telefono || ''),
        role: email === 'liahwang1852@gmail.com' ? 'admin' : 'joiner',
        totalSpent: Number(p.total_gastado || 0),
        lateFees: Number(p.recargos || 0),
        wishlist: [],
        createdAt: String(p.created_at || '2026-11-01'),
      });
    });

    usersSnap.docs.forEach((d) => {
      const u = d.data();
      const email = String(u.email || '').trim().toLowerCase();
      const existing = email ? usersByEmail.get(email) : null;
      const merged = {
        ...(existing || {}),
        ...u,
        uid: d.id,
        email: email || existing?.email || '',
      };
      usersByEmail.set(email || d.id, merged);
    });

    const allUsers = Array.from(usersByEmail.values());

    // 2. Unificar Group Orders y mapa por título / ID
    const goIdByTitle = new Map<string, string>();
    const oldGos = oldGosSnap.docs.map((d) => {
      const g = d.data();
      const realId = String(g.id || d.id);
      const titleClean = String(g.title || '').trim().toUpperCase();
      if (titleClean) goIdByTitle.set(titleClean, realId);
      return {
        id: realId,
        group: String(g.group_name || g.grupo || 'K-POP'),
        title: String(g.title || 'Group Order'),
        coverImage: String(
          g.imagen_general ||
            'https://postimg.cc'
        ),
        description: String(g.descripcion || ''),
        status:
          g.status === 'OPEN' || g.status === 'Abierto'
            ? 'Abierto'
            : String(g.estado_logistica || g.status || 'Abierto'),
        deadline: String(g.due_date || g.deadline || new Date().toISOString()),
        items: [],
        updates: Array.isArray(g.updates) ? g.updates : [],
        createdAt: String(g.created_at || '2026-11-01'),
      };
    });

    const newGos = newGosSnap.docs.map((d) => {
      const g = d.data();
      const titleClean = String(g.title || '').trim().toUpperCase();
      if (titleClean) goIdByTitle.set(titleClean, d.id);
      return { id: d.id, ...g };
    });

    // 3. Productos (precios y catálogo Shop)
    const prodInfoById = new Map<string, any>();
    const oldShopItems: any[] = [];

    oldProdSnap.docs.forEach((d) => {
      const p = d.data();
      if (p.id !== undefined) {
        prodInfoById.set(String(p.id), p);
      }
      if (!p.go_id) {
        oldShopItems.push({
          id: String(p.id || d.id),
          group: String(p.grupo || p.group_name || 'K-POP'),
          member: String(p.integrante || p.member || ''),
          category: String(p.categoria || 'Photocard'),
          isFanmade: Boolean(p.isFanmade),
          title: String(p.nombre_producto || 'Artículo'),
          price: Number(p.precio || 0),
          stock: Number(p.cantidad_disponible ?? 0),
          image: String(
            p.imagen_producto ||
              'https://postimg.cc'
          ),
        });
      }
    });

    const newShopItems = newShopSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
    // 4. Unificar Claims (nuevos + pedidos + seguimiento_claims)
    const allClaims: any[] = newClaimsSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
    const autoVerifyingPayments: any[] = [];

    oldPedidosSnap.docs.forEach((d) => {
      const p = d.data();
      const email = String(p.user_email || p.correo_joiner || '').trim().toLowerCase();
      const user = email ? usersByEmail.get(email) : null;
      const total = Number(p.total_pagar || p.precio_total || 0);
      const estadoPago = String(p.estado_pago || 'Pendiente de pago');
      const paid =
        estadoPago.toLowerCase() === 'pagado'
          ? total
          : Number(p.monto_abonado || p.abonado || 0);

      allClaims.push({
        id: String(p.id || d.id),
        userId: user?.uid || String(p.usuario_uid || email),
        joinerCode: user?.joinerCode || email || 'JOINER',
        joinerName: user?.name || email || 'Joiner',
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
      });
    });

    segClaimsSnap.docs.forEach((d) => {
      const sc = d.data();
      if (String(sc.estado_confirmacion || '').toLowerCase() === 'cancelado') return;

      const email = String(sc.user_email || '').trim().toLowerCase();
      const user = email ? usersByEmail.get(email) : null;
      const prodId = String(sc.claim_key || '').split('-')[0];
      const prod = prodInfoById.get(prodId);

      const goTitleClean = String(sc.go_title || '').trim().toUpperCase();
      const matchedGoId = goIdByTitle.get(goTitleClean) || (prod?.go_id ? String(prod.go_id) : undefined);

      const unitPrice = Number(prod?.precio || sc.monto_abonado || 0);
      const estadoPago = String(sc.estado_pago || 'Sin pagar');
      const paid =
        estadoPago.toLowerCase() === 'pagado'
          ? unitPrice
          : Number(sc.monto_abonado || 0);

      const claimId = `sc_${d.id}`;
      const fullTitle = `${sc.go_title || ''} — ${sc.integrante || ''} (${sc.producto_nombre || ''})`.trim();

      allClaims.push({
        id: claimId,
        userId: user?.uid || email,
        joinerCode: user?.joinerCode || email || 'JOINER',
        joinerName: user?.name || email || 'Joiner',
        source: 'go',
        goId: matchedGoId,
        itemId: prodId || d.id,
        itemTitle: fullTitle,
        itemImage: String(
          prod?.imagen_producto ||
            'https://postimg.cc'
        ),
        totalPrice: unitPrice,
        amountPaid: paid,
        status: estadoPago,
        createdAt: String(sc.created_at || '2026-11-19'),
      });

      // Si está en "Verificando", mostrarlo automáticamente en Comprobar Pagos
      if (estadoPago.toLowerCase() === 'verificando') {
        autoVerifyingPayments.push({
          id: `verify_${d.id}`,
          receiptNumber: String(sc.claim_key || d.id).toUpperCase(),
          userId: user?.uid || email,
          joinerCode: user?.joinerCode || email || 'JOINER',
          joinerName: user?.name || email || 'Joiner',
          claimIds: [claimId],
          amount: Number(sc.monto_abonado || unitPrice || 0),
          isInstallment: Number(sc.monto_abonado || 0) < unitPrice,
          payerName: user?.name || email || 'Joiner',
          receiptImage: String(
            sc.comprobante_url ||
              prod?.imagen_producto ||
              'https://postimg.cc'
          ),
          notes: `Pago en verificación de ${fullTitle}`,
          status: 'Pendiente',
          createdAt: String(sc.updated_at || sc.created_at || '2026-11-19'),
        });
      }
    });

    // 5. Unificar Pagos (nuevos + pagos migrados + items en "Verificando")
    const newPayments = newPaymentsSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
    const oldPayments = oldPagosSnap.docs.map((d) => {
      const pg = d.data();
      const email = String(pg.user_email || pg.correo || '').trim().toLowerCase();
      const user = email ? usersByEmail.get(email) : null;
      return {
        id: d.id,
        receiptNumber: String(pg.numero_comprobante || pg.comprobante || d.id),
        userId: user?.uid || String(pg.usuario_uid || email),
        joinerCode: user?.joinerCode || email || 'JOINER',
        joinerName: user?.name || pg.titular || email || 'Joiner',
        claimIds: Array.isArray(pg.claim_ids) ? pg.claim_ids : [],
        amount: Number(pg.monto || pg.amount || 0),
        isInstallment: Boolean(pg.es_abono),
        payerName: String(pg.titular || user?.name || 'Joiner'),
        receiptImage: String(pg.imagen_comprobante || pg.comprobante_url || ''),
        notes: String(pg.notas || ''),
        status:
          String(pg.estado || '').toLowerCase() === 'aprobado'
            ? 'Aprobado'
            : String(pg.estado || '').toLowerCase() === 'rechazado'
            ? 'Rechazado'
            : 'Pendiente',
        createdAt: String(pg.created_at || '2026-11-19'),
      };
    });

    // 6. Envíos
    const allShipments = [
      ...newShipmentsSnap.docs.map((d) => ({ id: d.id, ...d.data() })),
      ...oldEnviosSnap.docs.map((d) => ({ id: d.id, ...d.data() })),
    ];

    return NextResponse.json(
      {
        gos: [...newGos, ...oldGos],
        shopItems: [...newShopItems, ...oldShopItems],
        claims: allClaims,
        payments: [...newPayments, ...oldPayments, ...autoVerifyingPayments],
        shipments: allShipments,
        users: allUsers,
      },
      { status: 200 }
    );
  } catch (err: any) {
    const status = err?.message === 'FORBIDDEN' ? 403 : 500;
    return NextResponse.json({ error: err?.message || 'Error interno' }, { status });
  }
}
