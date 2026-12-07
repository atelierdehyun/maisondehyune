import { NextResponse } from 'next/server';
import { db, requireUser } from '@/lib/firebaseAdmin';
import type { JoinerProfile } from '@/lib/types';

export const dynamic = 'force-dynamic';

function mapOldPedido(d: any, fallbackUid: string, fallbackEmail: string) {
  const p = d.data();
  const total = Number(p.total_pagar || p.precio_total || 0);
  const estadoPago = String(p.estado_pago || 'Pendiente de pago');
  const paid =
    estadoPago.toLowerCase() === 'pagado'
      ? total
      : Number(p.monto_abonado || p.abonado || 0);

  const detalles = String(p.detalles || '');
  const nameMatch = detalles.match(/Nombre:\s*([^|]+)/i);
  const extractedName = nameMatch ? nameMatch[1].trim() : fallbackEmail;

  return {
    id: String(p.id || d.id),
    userId: String(p.usuario_uid || fallbackUid),
    joinerCode: String(p.codigo_joiner || 'JOINER'),
    joinerName: String(p.nombre_joiner || extractedName),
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
    status:
      p.estado_envio && p.estado_envio !== 'Pendiente'
        ? String(p.estado_envio)
        : estadoPago,
    createdAt: String(p.fecha_pago || p.created_at || '2026-11-01'),
  };
}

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
      } else if (povUid.includes('@')) {
        email = povUid.trim().toLowerCase();
      }
    }

    const userRef = db.collection('users').doc(targetUid);
    const snap = await userRef.get();

    const [
      newClaimsSnap,
      oldByUserEmailSnap,
      oldByCorreoSnap,
      oldByUidSnap,
      segClaimsSnap,
    ] = await Promise.all([
      db.collection('claims').where('userId', '==', targetUid).get(),
      email
        ? db.collection('pedidos').where('user_email', '==', email).get()
        : Promise.resolve({ docs: [] } as any),
      email
        ? db.collection('pedidos').where('correo_joiner', '==', email).get()
        : Promise.resolve({ docs: [] } as any),
      db.collection('pedidos').where('usuario_uid', '==', targetUid).get(),
      email
        ? db.collection('seguimiento_claims').where('user_email', '==', email).get()
        : Promise.resolve({ docs: [] } as any),
    ]);

    const seenIds = new Set<string>();
    const oldClaims: any[] = [];

    [
      ...oldByUserEmailSnap.docs,
      ...oldByCorreoSnap.docs,
      ...oldByUidSnap.docs,
    ].forEach((d: any) => {
      if (seenIds.has(d.id)) return;
      seenIds.add(d.id);
      oldClaims.push(mapOldPedido(d, targetUid, email));
    });

    segClaimsSnap.docs.forEach((d: any) => {
      const sc = d.data();
      if (String(sc.estado_confirmacion || '').toLowerCase() === 'cancelado') return;
      oldClaims.push({
        id: `sc_${d.id}`,
        userId: targetUid,
        joinerCode: 'JOINER',
        joinerName: email,
        source: 'go',
        itemId: String(sc.claim_key || d.id),
        itemTitle: `${sc.go_title || ''} — ${sc.integrante || ''} (${sc.producto_nombre || ''})`,
        itemImage: 'https://postimg.cc',
        totalPrice: Number(sc.monto_abonado || 0),
        amountPaid:
          String(sc.estado_pago || '').toLowerCase() === 'pagado'
            ? Number(sc.monto_abonado || 0)
            : 0,
        status: String(sc.estado_pago || 'Sin pagar'),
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
