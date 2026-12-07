import { NextResponse } from 'next/server';
import { db, requireAdmin } from '@/lib/firebaseAdmin';

export const dynamic = 'force-dynamic';

export async function GET(
  _request: Request,
  { params }: { params: { id: string } }
) {
  try {
    const id = String(params.id || '').trim();

    const newGoSnap = await db.collection('group_orders').doc(id).get();
    if (newGoSnap.exists) {
      const claimsSnap = await db.collection('claims').where('goId', '==', id).get();
      return NextResponse.json({
        go: { id: newGoSnap.id, ...newGoSnap.data() },
        claims: claimsSnap.docs.map((d) => ({ id: d.id, ...d.data() })),
      });
    }

    let goDoc: any = null;
    const byIdSnap = await db.collection('gos').doc(id).get();
    if (byIdSnap.exists) {
      goDoc = { docId: byIdSnap.id, ...byIdSnap.data() };
    } else {
      const querySnap = await db
        .collection('gos')
        .where('id', 'in', [id, Number(id)])
        .limit(1)
        .get();
      if (!querySnap.empty) {
        goDoc = { docId: querySnap.docs[0].id, ...querySnap.docs[0].data() };
      }
    }

    if (!goDoc) {
      return NextResponse.json({ error: 'Group Order no encontrado' }, { status: 404 });
    }

    const prodSnap = await db
      .collection('productos')
      .where('go_id', 'in', [id, Number(id)])
      .get();

    const variants: any[] = [];
    const productIds: any[] = [];

    prodSnap.docs.forEach((d) => {
      const p = d.data();
      if (p.id !== undefined) {
        productIds.push(String(p.id), Number(p.id));
      }
      if (p.stock_slots && typeof p.stock_slots === 'object') {
        Object.entries(p.stock_slots).forEach(([slotName, qty], idx) => {
          variants.push({
            id: `${d.id}_${idx}`,
            label: `${slotName} (${p.nombre_producto})`,
            price: Number(p.precio || 0),
            stock: Number(qty || 0),
            image: p.imagen_producto || goDoc.imagen_general || '',
          });
        });
      } else {
        variants.push({
          id: String(p.id || d.id),
          label: String(p.nombre_producto || 'Opción'),
          price: Number(p.precio || 0),
          stock: Number(p.cantidad_disponible ?? 0),
          image: p.imagen_producto || goDoc.imagen_general || '',
        });
      }
    });

    // Buscar pedidos de este GO (por go_id, producto_id o coincidencia de título)
    const [newClaimsSnap, allPedidosSnap, profilesSnap] = await Promise.all([
      db.collection('claims').where('goId', '==', id).get(),
      db.collection('pedidos').get(),
      db.collection('perfiles_joiners').get(),
    ]);

    const profileByEmail = new Map<string, any>();
    profilesSnap.docs.forEach((d) => {
      const u = d.data();
      const em = String(u.correo || u.email || u.user_email || '').toLowerCase();
      if (em) profileByEmail.set(em, u);
    });

    const goTitleUpper = String(goDoc.title || '').toUpperCase();
    const oldClaims: any[] = [];

    allPedidosSnap.docs.forEach((d) => {
      const ped = d.data();
      const matchesGoId = String(ped.go_id || '') === id;
      const matchesProdId =
        ped.producto_id !== undefined && productIds.includes(ped.producto_id);
      const matchesTitle =
        String(ped.tipo_servicio || '').toUpperCase() === 'GO' &&
        goTitleUpper.length > 4 &&
        String(ped.producto_nombre || '').toUpperCase().includes(goTitleUpper);

      if (!matchesGoId && !matchesProdId && !matchesTitle) return;

      const email = String(ped.user_email || ped.correo_joiner || '').trim().toLowerCase();
      const prof = profileByEmail.get(email);
      const detalles = String(ped.detalles || '');
      const nameMatch = detalles.match(/Nombre:\s*([^|]+)/i);
      const realName = prof?.nombre || (nameMatch ? nameMatch[1].trim() : email || 'Joiner');

      const total = Number(ped.total_pagar || ped.precio_total || 0);
      const estadoPago = String(ped.estado_pago || 'Pendiente de pago');
      const paid =
        estadoPago.toLowerCase() === 'pagado'
          ? total
          : Number(ped.monto_abonado || ped.abonado || 0);

      oldClaims.push({
        id: String(ped.id || d.id),
        userId: String(ped.usuario_uid || email),
        joinerCode: String(prof?.codigo || email),
        joinerName: realName,
        source: 'go',
        goId: id,
        itemTitle: String(ped.producto_nombre || 'Ítem'),
        totalPrice: total,
        amountPaid: paid,
        status: estadoPago,
        createdAt: String(ped.fecha_pago || ped.created_at || '2026-11-01'),
      });
    });

    const formattedGo = {
      id,
      group: String(goDoc.group_name || goDoc.grupo || 'K-POP'),
      title: String(goDoc.title || 'Group Order'),
      coverImage: String(
        goDoc.imagen_general ||
          'https://postimg.cc'
      ),
      description: String(goDoc.descripcion || 'Preorden oficial desde Corea.'),
      status:
        goDoc.status === 'OPEN' || goDoc.status === 'Abierto'
          ? 'Abierto'
          : String(goDoc.estado_logistica || goDoc.status || 'Abierto'),
      deadline: String(goDoc.due_date || goDoc.deadline || new Date().toISOString()),
      items: variants,
      updates: Array.isArray(goDoc.updates) ? goDoc.updates : [],
      createdAt: String(goDoc.created_at || new Date().toISOString()),
    };

    return NextResponse.json({
      go: formattedGo,
      claims: [
        ...newClaimsSnap.docs.map((d) => ({ id: d.id, ...d.data() })),
        ...oldClaims,
      ],
    });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Error interno' }, { status: 500 });
  }
}

export async function POST(
  request: Request,
  { params }: { params: { id: string } }
) {
  try {
    await requireAdmin(request);
    const id = String(params.id || '').trim();
    const body = await request.json();

    const newEntry = {
      id: Date.now().toString(),
      text: String(body.text || '').trim(),
      image: body.image ? String(body.image).trim() : '',
      createdAt: new Date().toISOString(),
    };

    const newRef = db.collection('group_orders').doc(id);
    const newSnap = await newRef.get();
    if (newSnap.exists) {
      const current = newSnap.data()?.updates || [];
      await newRef.update({ updates: [...current, newEntry] });
      return NextResponse.json({ ok: true });
    }

    const oldSnap = await db
      .collection('gos')
      .where('id', 'in', [id, Number(id)])
      .limit(1)
      .get();
    if (!oldSnap.empty) {
      const docRef = oldSnap.docs[0].ref;
      const current = oldSnap.docs[0].data()?.updates || [];
      await docRef.update({ updates: [...current, newEntry] });
    }

    return NextResponse.json({ ok: true });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'No autorizado' }, { status: 403 });
  }
}
