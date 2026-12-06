import { NextResponse } from 'next/server';
import { db, requireUser } from '@/lib/firebaseAdmin';
import type { JoinerProfile } from '@/lib/types';

export async function GET(request: Request) {
  try {
    const decoded = await requireUser(request);
    const userRef = db.collection('users').doc(decoded.uid);
    const snap = await userRef.get();

    if (!snap.exists) {
      return NextResponse.json({ profile: null }, { status: 200 });
    }

    return NextResponse.json({ profile: snap.data() as JoinerProfile }, { status: 200 });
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
