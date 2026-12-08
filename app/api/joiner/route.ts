import { NextResponse } from 'next/server';
import { db, requireUser } from '@/lib/firebaseAdmin';
import type { JoinerProfile } from '@/lib/types';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const decoded = await requireUser(request);
    const { searchParams } = new URL(request.url);
    const povUid = searchParams.get('povUid');
    const isAdminUser = (decoded.email || '').toLowerCase() === 'liahwang1852@gmail.com';

    let targetUid = decoded.uid;
    let email = (decoded.email || '').trim().toLowerCase();

    if (isAdminUser && povUid) {
      targetUid = povUid;
      const targetUserSnap = await db.collection('users').doc(povUid).get();
      if (targetUserSnap.exists && targetUserSnap.data()?.email) {
        email = String(targetUserSnap.data()?.email).trim().toLowerCase();
      } else {
        const perfilSnap = await db.collection('perfiles_joiners').doc(povUid).get();
        if (perfilSnap.exists) {
          const pd = perfilSnap.data();
          email = String(pd?.correo || pd?.email || '').trim().toLowerCase();
        } else if (povUid.includes('@')) {
          email = povUid.trim().toLowerCase();
        }
      }
    }

    const userRef = db.collection('users').doc(targetUid);
    const [
      snap,
      newClaimsSnap,
      allPedidosSnap,
      segClaimsSnap,
      prodSnap,
      gosSnap,
    ] = await Promise.all([
      userRef.get(),
      db.collection('claims').where('userId', '==', targetUid).get(),
      db.collection('pedidos').get(),
      db.collection('seguimiento_claims').get(),
      db.collection('productos').get(),
      db.collection('gos').get(),
    ]);

    // Mapas de fotos reales de productos y GOs
    const prodById = new Map<string, any>();
    prodSnap.docs.forEach((d) => {
      const p = d.data();
      if (p.id !== undefined) prodById.set(String(p.id), p);
    });

    const goByTitle = new Map<string, any>();
    gosSnap.docs.forEach((d) => {
      const g = d.data();
      const t = String(g.title || '').trim().toUpperCase();
      if (t) goByTitle.set(t, g);
    });

    const oldClaims: any[] = [];

    // 1. Pedidos de Shop y GOs en colección 'pedidos' (comparación sin importar mayúsculas)
    allPedidosSnap.docs.forEach((d) => {
      const p = d.data();
      if (String(p.estado_confirmacion || '').toLowerCase() === 'cancelado') return;
      const pedEmail = String(p.user_email || p.correo_joiner || '').trim().toLowerCase();
      const matchesUser =
        (email && pedEmail === email) || String(p.usuario_uid || '') === targetUid;
      if (!matchesUser) return;

      const total = Number(p.total_pagar || p.precio_total || 0);
      const estadoPago = String(p.estado_pago || 'Pendiente de pago');
      const paid =
        estadoPago.toLowerCase() === 'pagado'
          ? total
          : Number(p.monto_abonado || p.abonado || 0);

      oldClaims.push({
        id: String(p.id || d.id),
        userId: targetUid,
        joinerCode: String(p.codigo_joiner || 'JOINER'),
        joinerName: email,
        source: String(p.tipo_servicio || '').toUpperCase() === 'GO' ? 'go' : 'shop',
        goId: p.go_id ? String(p.go_id) : undefined,
        itemId: String(p.producto_id || d.id),
        itemTitle: String(p.producto_nombre || 'Artículo'),
        itemImage: String(
          p.imagen_producto ||
            'https://postimg.cc'
        ),
        totalPrice: total,
        amountPaid: paid,
        status:
          p.estado_envio && p.estado_envio !== 'Pendiente'
            ? String(p.estado_envio)
            : estadoPago,
        createdAt: String(p.fecha_pago || p.created_at || '2026-11-01'),
      });
    });

    // 2. Claims de GOs en 'seguimiento_claims' con su foto real de producto/GO
    segClaimsSnap.docs.forEach((d) => {
      const sc = d.data();
      if (String(sc.estado_confirmacion || '').toLowerCase() === 'cancelado') return;
      const scEmail = String(sc.user_email || '').trim().toLowerCase();
      if (!email || scEmail !== email) return;

      const prodId = String(sc.claim_key || '').split('-')[0];
      const prod = prodById.get(prodId);
      const goTitleClean = String(sc.go_title || '').trim().toUpperCase();
      const goObj = goByTitle.get(goTitleClean);

      const unitPrice = Number(prod?.precio || sc.monto_abonado || 0);
      const estadoPago = String(sc.estado_pago || 'Sin pagar');
      const paid =
        estadoPago.toLowerCase() === 'pagado'
          ? unitPrice
          : Number(sc.monto_abonado || 0);

      const realImg = String(
        prod?.imagen_producto ||
          goObj?.imagen_general ||
          'https://postimg.cc'
      );

      oldClaims.push({
        id: `sc_${d.id}`,
        userId: targetUid,
        joinerCode: 'JOINER',
        joinerName: email,
        source: 'go',
        goId: goObj?.id ? String(goObj.id) : prod?.go_id ? String(prod.go_id) : undefined,
        itemId: prodId || d.id,
        itemTitle: `${sc.go_title || ''} — ${sc.integrante || ''} (${sc.producto_nombre || ''})`.trim(),
        itemImage: realImg,
        totalPrice: unitPrice,
        amountPaid: paid,
        status: estadoPago,
        createdAt: String(sc.created_at || '2026-11-19'),
      });
    });

    const newClaims = newClaimsSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
    const fallbackProfile =
      !snap.exists && isAdminUser && povUid
        ? {
            uid: targetUid,
            joinerCode: 'JOINER',
            name: email || targetUid,
            email,
            whatsapp: '',
            role: 'joiner',
            totalSpent: 0,
            lateFees: 0,
            wishlist: [],
            createdAt: new Date().toISOString(),
          }
        : null;

    return NextResponse.json(
      {
        profile: snap.exists ? (snap.data() as JoinerProfile) : fallbackProfile,
        claims: [...newClaims, ...oldClaims],
      },
      { status: 200 }
    );
  } catch (err: any) {
    const status = err?.message === 'UNAUTHORIZED' ? 401 : 500;
    return NextResponse.json({ error: err?.message || 'Error interno' }, { status });
  }
}
export async function POST(request: Request) {
  try {
    const decoded = await requireUser(request);
    const body = await request.json();
    const name = String(body.name || decoded.name || '').trim();
    const whatsapp = String(body.whatsapp || '').trim();
    const email = (decoded.email || '').trim().toLowerCase();

    if (!name || !whatsapp) {
      return NextResponse.json(
        { error: 'Nombre y número de WhatsApp son obligatorios.' },
        { status: 400 }
      );
    }

    const userRef = db.collection('users').doc(decoded.uid);
    const counterRef = db.collection('counters').doc('joiners');

    const profile = await db.runTransaction(async (tx) => {
      const existing = await tx.get(userRef);
      if (existing.exists) {
        const current = existing.data() as JoinerProfile;
        const updated: JoinerProfile = {
          ...current,
          name,
          whatsapp,
          role: email === 'liahwang1852@gmail.com' ? 'admin' : current.role,
        };
        tx.set(userRef, updated, { merge: true });
        return updated;
      }

      const counterSnap = await tx.get(counterRef);
      const nextNumber = (counterSnap.exists ? counterSnap.data()?.lastNumber || 0 : 0) + 1;
      const joinerCode = `HYU-${String(nextNumber).padStart(3, '0')}`;

      const newProfile: JoinerProfile = {
        uid: decoded.uid,
        joinerCode,
        name,
        email,
        whatsapp,
        role: email === 'liahwang1852@gmail.com' ? 'admin' : 'joiner',
        totalSpent: 0,
        lateFees: 0,
        wishlist: [],
        createdAt: new Date().toISOString(),
      };

      tx.set(counterRef, { lastNumber: nextNumber }, { merge: true });
      tx.set(userRef, newProfile);
      return newProfile;
    });

    return NextResponse.json({ profile }, { status: 200 });
  } catch (err: any) {
    const status = err?.message === 'UNAUTHORIZED' ? 401 : 500;
    return NextResponse.json({ error: err?.message || 'Error al guardar perfil' }, { status });
  }
}
