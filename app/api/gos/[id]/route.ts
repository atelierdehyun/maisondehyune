import { NextResponse } from 'next/server';
import { adminAuth, db, requireAdmin } from '@/lib/firebaseAdmin';

export const dynamic = 'force-dynamic';

export async function GET(
  request: Request,
  { params }: { params: { id: string } }
) {
  try {
    const id = String(params.id || '').trim();
    const authorization = request.headers.get('authorization') || '';
    const bearer = authorization.match(/^Bearer (.+)$/i);
    const authUser = bearer ? await adminAuth.verifyIdToken(bearer[1]) : null;
    const viewerEmail = String(authUser?.email || '').trim().toLowerCase();
    const isAdmin = viewerEmail === 'liahwang1852@gmail.com';

    const newGoSnap = await db.collection('group_orders').doc(id).get();
    if (newGoSnap.exists) {
      const goData = newGoSnap.data() || {};
      const claimsSnap = await db.collection('claims').where('goId', '==', id).get();
      const allClaims = claimsSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
      const viewerUid = String(authUser?.uid || '');
      const isMember = allClaims.some((claim: any) => {
        const claimUid = String(claim.userId || claim.uid || '');
        const claimEmail = String(claim.email || claim.userEmail || '').trim().toLowerCase();
        const claimCode = String(claim.joinerCode || '').trim().toLowerCase();
        return (viewerUid && claimUid === viewerUid) ||
          (viewerEmail && (claimEmail === viewerEmail || claimCode === viewerEmail));
      });
      const canViewPrivateRoom = isAdmin || isMember;
      const { updates = [], ...publicGoData } = goData;
      return NextResponse.json({
        go: {
          ...publicGoData,
          id: newGoSnap.id,
          updates: canViewPrivateRoom && Array.isArray(updates) ? updates : [],
        },
        claims: canViewPrivateRoom ? allClaims : [],
        isMember: canViewPrivateRoom,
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
    const prodPriceById = new Map<string, number>();

    prodSnap.docs.forEach((d) => {
      const p = d.data();
      if (p.id !== undefined) {
        prodPriceById.set(String(p.id), Number(p.precio || 0));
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
          label: String(p.nombre_producto || 'OpciÃ³n'),
          price: Number(p.precio || 0),
          stock: Number(p.cantidad_disponible ?? 0),
          image: p.imagen_producto || goDoc.imagen_general || '',
        });
      }
    });
    const [newClaimsSnap, segClaimsSnap, profilesSnap, usersSnap] = await Promise.all([
      db.collection('claims').where('goId', '==', id).get(),
      db.collection('seguimiento_claims').get(),
      db.collection('perfiles_joiners').get(),
      db.collection('users').get(),
    ]);

    const profileByEmail = new Map<string, any>();
    profilesSnap.docs.forEach((d) => {
      const u = d.data();
      const em = String(u.correo || u.email || u.user_email || '').toLowerCase();
      if (em) profileByEmail.set(em, u);
    });
    usersSnap.docs.forEach((d) => {
      const u = d.data();
      const em = String(u.email || '').toLowerCase();
      if (em) profileByEmail.set(em, { ...profileByEmail.get(em), ...u });
    });

    const goTitleClean = String(goDoc.title || '').trim().toUpperCase();
    const migratedClaims: any[] = [];

    segClaimsSnap.docs.forEach((d) => {
      const sc = d.data();
      if (String(sc.estado_confirmacion || '').toLowerCase() === 'cancelado') return;

      const scGoTitle = String(sc.go_title || '').trim().toUpperCase();
      const claimProdId = String(sc.claim_key || '').split('-')[0];
      const matchesTitle = scGoTitle === goTitleClean;
      const matchesProd = prodPriceById.has(claimProdId);

      if (!matchesTitle && !matchesProd) return;

      const email = String(sc.user_email || '').trim().toLowerCase();
      const prof = profileByEmail.get(email);
      const unitPrice = prodPriceById.get(claimProdId) || Number(sc.monto_abonado || 0);
      const estadoPago = String(sc.estado_pago || 'Sin pagar');
      const paid =
        estadoPago.toLowerCase() === 'pagado'
          ? unitPrice
          : Number(sc.monto_abonado || 0);

      migratedClaims.push({
        id: d.id,
        userId: String(prof?.uid || email),
        joinerCode: String(prof?.joinerCode || prof?.codigo || email),
        joinerName: String(prof?.name || prof?.nombre || email || 'Joiner'),
        source: 'go',
        goId: id,
        itemTitle: `${sc.integrante || ''} â ${sc.producto_nombre || ''}`.trim(),
        totalPrice: unitPrice,
        amountPaid: paid,
        status: estadoPago,
        createdAt: String(sc.created_at || '2026-11-19'),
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

    const allClaims = [
      ...newClaimsSnap.docs.map((d) => ({ id: d.id, ...d.data() })),
      ...migratedClaims,
    ];
    const viewerUid = String(authUser?.uid || '');
    const isMember = allClaims.some((claim: any) => {
      const claimUid = String(claim.userId || claim.uid || '');
      const claimEmail = String(claim.email || claim.userEmail || '').trim().toLowerCase();
      const claimCode = String(claim.joinerCode || '').trim().toLowerCase();
      return (viewerUid && claimUid === viewerUid) ||
        (viewerEmail && (claimEmail === viewerEmail || claimCode === viewerEmail));
    });
    const canViewPrivateRoom = isAdmin || isMember;

    return NextResponse.json({
      go: {
        ...formattedGo,
        updates: canViewPrivateRoom ? formattedGo.updates : [],
      },
      claims: canViewPrivateRoom ? allClaims : [],
      isMember: canViewPrivateRoom,
    });
  } catch (err: any) {
    const message = String(err?.message || 'Error interno');
    const status = message.includes('Firebase ID token') || message.includes('Decoding Firebase') ? 401 : 500;
    return NextResponse.json({ error: status === 401 ? 'La sesiÃ³n no es vÃ¡lida. Vuelve a iniciar sesiÃ³n.' : message }, { status });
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
