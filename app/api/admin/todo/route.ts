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
      oldTiendaSnap,
      oldProdSnap,
      newClaimsSnap,
      oldPedidosSnap,
      segClaimsSnap,
      newPaymentsSnap,
      newShipmentsSnap,
      oldSolicitudesSnap,
      usersSnap,
      perfilesSnap,
    ] = await Promise.all([
      db.collection('group_orders').get(),
      db.collection('gos').get(),
      db.collection('shop_items').get(),
      db.collection('tienda_productos').get(),
      db.collection('productos').get(),
      db.collection('claims').get(),
      db.collection('pedidos').get(),
      db.collection('seguimiento_claims').get(),
      db.collection('payments').get(),
      db.collection('shipments').get(),
      db.collection('solicitudes_envio').get(),
      db.collection('users').get(),
      db.collection('perfiles_joiners').get(),
    ]);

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

    const goIdByTitle = new Map<string, string>();
    const goImgById = new Map<string, string>();
    const oldGos = oldGosSnap.docs.map((d) => {
      const g = d.data();
      const realId = String(g.id || d.id);
      const titleClean = String(g.title || '').trim().toUpperCase();
      const cover = String(
        g.imagen_general ||
          'https://postimg.cc'
      );
      if (titleClean) goIdByTitle.set(titleClean, realId);
      goImgById.set(realId, cover);
      return {
        id: realId,
        group: String(g.group_name || g.grupo || 'K-POP'),
        title: String(g.title || 'Group Order'),
        coverImage: cover,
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
      if (g.coverImage) goImgById.set(d.id, String(g.coverImage));
      return { id: d.id, ...g };
    });

    const prodInfoById = new Map<string, any>();
    oldProdSnap.docs.forEach((d) => {
      const p = d.data();
      if (p.id !== undefined) prodInfoById.set(String(p.id), p);
    });

    const shopDocs = oldTiendaSnap.empty ? oldProdSnap.docs : oldTiendaSnap.docs;
    const oldShopItems = shopDocs
      .map((d) => d.data())
      .filter((p) => !p.go_id)
      .map((p, idx) => ({
        id: String(p.id || `shop_${idx}`),
        group: String(p.grupo || p.group_name || 'K-POP'),
        member: String(p.integrante || p.member || ''),
        category: String(p.categoria || 'Photocard'),
        isFanmade: Boolean(p.isFanmade),
        title: String(p.nombre_producto || p.title || 'Artículo'),
        price: Number(p.precio || p.price || 0),
        stock: Number(p.cantidad_disponible ?? p.stock ?? 0),
        image: String(
          p.imagen_producto ||
            p.image ||
            'https://postimg.cc'
        ),
      }));

    const newShopItems = newShopSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
    const allClaims: any[] = newClaimsSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
    const paymentsByReceiptKey = new Map<string, any>();

    oldPedidosSnap.docs.forEach((d) => {
      const p = d.data();
      if (String(p.estado_confirmacion || '').toLowerCase() === 'cancelado') return;

      const email = String(p.user_email || p.correo_joiner || '').trim().toLowerCase();
      const user = email ? usersByEmail.get(email) : null;
      const detalles = String(p.detalles || '');
      const nameMatch = detalles.match(/Nombre:\s*([^|]+)/i);
      const joinerName = user?.name || (nameMatch ? nameMatch[1].trim() : email || 'Joiner');

      const total = Number(p.total_pagar || p.precio_total || 0);
      const estadoPago = String(p.estado_pago || 'Pendiente de pago');
      const paid =
        estadoPago.toLowerCase() === 'pagado'
          ? total
          : Number(p.monto_abonado || p.abonado || 0);
      const claimId = String(p.id || d.id);

      allClaims.push({
        id: claimId,
        userId: user?.uid || String(p.usuario_uid || email),
        joinerCode: user?.joinerCode || email || 'JOINER',
        joinerName,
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

      // Agrupar pagos por URL de comprobante o por lote de verificación
      const compUrl = String(p.comprobante_url || '').trim();
      const isVerifying = estadoPago.toLowerCase().includes('verif');
      if (isVerifying || compUrl) {
        const receiptGroupKey = compUrl
          ? `url_${compUrl}`
          : `verif_${email}_${String(p.fecha_pago || 'lote')}`;

        if (!paymentsByReceiptKey.has(receiptGroupKey)) {
          const fileNameMatch = compUrl.split('/').pop()?.split('.')[0] || `PAGO-${claimId}`;
          paymentsByReceiptKey.set(receiptGroupKey, {
            id: `pay_${paymentsByReceiptKey.size + 1}`,
            receiptNumber: fileNameMatch.slice(-10).toUpperCase(),
            userId: user?.uid || email,
            joinerCode: user?.joinerCode || email || 'JOINER',
            joinerName,
            claimIds: [],
            amount: 0,
            isInstallment: false,
            payerName: joinerName,
            receiptImage: compUrl || String(p.imagen_producto || ''),
            notes: detalles,
            status: isVerifying ? 'Pendiente' : 'Aprobado',
            createdAt: String(p.fecha_pago || p.created_at || '2026-11-20'),
          });
        }
        const entry = paymentsByReceiptKey.get(receiptGroupKey);
        entry.claimIds.push(claimId);
        entry.amount = Number((entry.amount + (paid > 0 ? paid : total)).toFixed(2));
      }
    });

    segClaimsSnap.docs.forEach((d) => {
      const sc = d.data();
      if (String(sc.estado_confirmacion || '').toLowerCase() === 'cancelado') return;

      const email = String(sc.user_email || '').trim().toLowerCase();
      const user = email ? usersByEmail.get(email) : null;
      const prodId = String(sc.claim_key || '').split('-')[0];
      const prod = prodInfoById.get(prodId);

      const goTitleClean = String(sc.go_title || '').trim().toUpperCase();
      const matchedGoId =
        goIdByTitle.get(goTitleClean) || (prod?.go_id ? String(prod.go_id) : undefined);

      const unitPrice = Number(prod?.precio || sc.monto_abonado || 0);
      const estadoPago = String(sc.estado_pago || 'Sin pagar');
      const paid =
        estadoPago.toLowerCase() === 'pagado'
          ? unitPrice
          : Number(sc.monto_abonado || 0);

      const claimId = `sc_${d.id}`;
      const fullTitle = `${sc.go_title || ''} — ${sc.integrante || ''} (${sc.producto_nombre || ''})`.trim();
      const itemImg = String(
        prod?.imagen_producto ||
          (matchedGoId ? goImgById.get(matchedGoId) : '') ||
          'https://postimg.cc'
      );

      allClaims.push({
        id: claimId,
        userId: user?.uid || email,
        joinerCode: user?.joinerCode || email || 'JOINER',
        joinerName: user?.name || email || 'Joiner',
        source: 'go',
        goId: matchedGoId,
        itemId: prodId || d.id,
        itemTitle: fullTitle,
        itemImage: itemImg,
        totalPrice: unitPrice,
        amountPaid: paid,
        status: estadoPago,
        createdAt: String(sc.created_at || '2026-11-19'),
      });

      if (estadoPago.toLowerCase().includes('verif')) {
        const compUrl = String(sc.comprobante_url || '').trim();
        const receiptGroupKey = compUrl
          ? `url_${compUrl}`
          : `sc_verif_${email}_${String(sc.updated_at || '').slice(0, 13)}`;

        if (!paymentsByReceiptKey.has(receiptGroupKey)) {
          const refLabel = compUrl
            ? compUrl.split('/').pop()?.slice(-10).toUpperCase()
            : `GO-${String(user?.joinerCode || d.id).toUpperCase()}`;
          paymentsByReceiptKey.set(receiptGroupKey, {
            id: `pay_${paymentsByReceiptKey.size + 1}`,
            receiptNumber: refLabel || d.id,
            userId: user?.uid || email,
            joinerCode: user?.joinerCode || email || 'JOINER',
            joinerName: user?.name || email || 'Joiner',
            claimIds: [],
            amount: 0,
            isInstallment: false,
            payerName: user?.name || email || 'Joiner',
            receiptImage: compUrl || itemImg,
            notes: 'Comprobante de Group Order (agrupado por número de recibo)',
            status: 'Pendiente',
            createdAt: String(sc.updated_at || sc.created_at || '2026-11-19'),
          });
        }
        const entry = paymentsByReceiptKey.get(receiptGroupKey);
        entry.claimIds.push(claimId);
        entry.amount = Number((entry.amount + (paid > 0 ? paid : unitPrice)).toFixed(2));
      }
    });

    const newPayments = newPaymentsSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
    const mappedOldShipments = oldSolicitudesSnap.docs.map((d) => {
      const s = d.data();
      const email = String(s.user_email || '').trim().toLowerCase();
      const user = email ? usersByEmail.get(email) : null;
      const stRaw = String(s.estado_despacho || s.estado || 'Solicitado');

      return {
        id: String(s.id || d.id),
        userId: user?.uid || email,
        user_email: email,
        joinerCode: user?.joinerCode || email,
        joinerName: String(s.nombre_completo || user?.name || email || 'Joiner'),
        recipientName: String(s.nombre_completo || user?.name || ''),
        recipientPhone: String(s.telefono || user?.whatsapp || ''),
        instagram: String(s.instagram || ''),
        zone: String(s.ciudad || s.metodo_envio || 'Ecuador'),
        address: String(s.direccion || ''),
        shippingCost: Number(s.costo_envio || 0),
        detalles: String(s.articulos_incluidos || ''),
        notes: s.instagram ? `IG: @${String(s.instagram).replace('@', '')} · ${s.metodo_envio || ''}` : String(s.metodo_envio || ''),
        trackingCode: String(s.guia_rastreo || ''),
        status: stRaw === 'Pendiente' ? 'Solicitado' : stRaw,
        createdAt: String(s.created_at || '2026-11-16'),
      };
    });

    const allShipments = [
      ...newShipmentsSnap.docs.map((d) => ({ id: d.id, ...d.data() })),
      ...mappedOldShipments,
    ];

    return NextResponse.json(
      {
        gos: [...newGos, ...oldGos],
        shopItems: [...newShopItems, ...oldShopItems],
        claims: allClaims,
        payments: [...newPayments, ...Array.from(paymentsByReceiptKey.values())],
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
