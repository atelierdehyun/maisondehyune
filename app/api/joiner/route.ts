import { NextResponse } from 'next/server';
import { db, requireUser } from '@/lib/firebaseAdmin';
import type { JoinerProfile } from '@/lib/types';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const decoded = await requireUser(request);
    const email = (decoded.email || '').trim().toLowerCase();
    const userRef = db.collection('users').doc(decoded.uid);
    const snap = await userRef.get();

    const [newClaimsSnap, oldByCorreoSnap, oldByEmailSnap, oldByUidSnap] = await Promise.all([
      db.collection('claims').where('userId', '==', decoded.uid).get(),
      email
        ? db.collection('pedidos').where('correo_joiner', '==', email).get()
        : Promise.resolve({ docs: [] } as any),
      email
        ? db.collection('pedidos').where('email', '==', email).get()
        : Promise.resolve({ docs: [] } as any),
      db.collection('pedidos').where('usuario_uid', '==', decoded.uid).get(),
    ]);

    const seenIds = new Set<string>();
    const oldClaims: any[] = [];

    [...oldByCorreoSnap.docs, ...oldByEmailSnap.docs, ...oldByUidSnap.docs].forEach((d: any) => {
      if (seenIds.has(d.id)) return;
      seenIds.add(d.id);
      const p = d.data();
      oldClaims.push({
        id: d.id,
        userId: decoded.uid,
        joinerCode: String(p.codigo_joiner || 'JOINER'),
        joinerName: String(p.nombre_joiner || email),
        source: p.go_id ? 'go' : 'shop',
        goId: p.go_id ? String(p.go_id) : undefined,
        itemId: String(p.producto_id || d.id),
        itemTitle: String(p.producto_nombre || p.detalle_slot || 'Ítem'),
        itemImage: String(
          p.imagen_url ||
            'https://postimg.cc'
        ),
        totalPrice: Number(p.precio_total || 0),
        amountPaid: Number(p.abonado || 0),
        status: String(p.estado_pago || 'Pendiente de pago'),
        createdAt: String(p.created_at || new Date().toISOString()),
      });
    });

    const newClaims = newClaimsSnap.docs.map((d) => ({ id: d.id, ...d.data() }));

    return NextResponse.json(
      {
        profile: snap.exists ? (snap.data() as JoinerProfile) : null,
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
