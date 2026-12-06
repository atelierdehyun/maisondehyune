import { NextResponse } from 'next/server';
import { db, requireUser } from '@/lib/firebaseAdmin';
import type { ClaimRecord, GroupOrder, JoinerProfile } from '@/lib/types';

export async function POST(request: Request) {
  try {
    const decoded = await requireUser(request);
    const body = await request.json();
    const goId = String(body.goId || '').trim();
    const variantId = String(body.variantId || '').trim();

    if (!goId || !variantId) {
      return NextResponse.json({ error: 'Faltan datos del GO o ítem.' }, { status: 400 });
    }

    const userSnap = await db.collection('users').doc(decoded.uid).get();
    if (!userSnap.exists) {
      return NextResponse.json(
        { error: 'Completa tu registro en Mi Cuenta antes de hacer claim.' },
        { status: 404 }
      );
    }
    const profile = userSnap.data() as JoinerProfile;

    const goRef = db.collection('group_orders').doc(goId);
    const claimRef = db.collection('claims').doc();

    await db.runTransaction(async (tx) => {
      const goSnap = await tx.get(goRef);
      if (!goSnap.exists) throw new Error('GO_NOT_FOUND');

      const go = goSnap.data() as GroupOrder;
      if (go.status !== 'Abierto') throw new Error('GO_CLOSED');

      const idx = go.items.findIndex((it) => it.id === variantId);
      if (idx === -1) throw new Error('VARIANT_NOT_FOUND');

      const variant = go.items[idx];
      if ((variant.stock || 0) <= 0) throw new Error('OUT_OF_STOCK');

      const updatedItems = [...go.items];
      updatedItems[idx] = { ...variant, stock: variant.stock - 1 };
      tx.update(goRef, { items: updatedItems });

      const newClaim: ClaimRecord = {
        id: claimRef.id,
        userId: profile.uid,
        joinerCode: profile.joinerCode,
        joinerName: profile.name,
        source: 'go',
        goId: go.id,
        goTitle: go.title,
        itemId: variant.id,
        itemTitle: `${go.title} — ${variant.label}`,
        itemImage: variant.image || go.coverImage,
        totalPrice: variant.price,
        amountPaid: 0,
        status: 'Pendiente de pago',
        createdAt: new Date().toISOString(),
      };

      tx.set(claimRef, newClaim);
    });

    return NextResponse.json({ ok: true, claimId: claimRef.id }, { status: 201 });
  } catch (err: any) {
    const map: Record<string, [string, number]> = {
      GO_NOT_FOUND: ['Este Group Order no existe.', 404],
      GO_CLOSED: ['Este Group Order ya cerró sus claims.', 400],
      VARIANT_NOT_FOUND: ['Opción no encontrada.', 404],
      OUT_OF_STOCK: ['Este cupo acaba de agotarse.', 409],
      UNAUTHORIZED: ['Debes iniciar sesión para reclamar.', 401],
    };
    const [msg, code] = map[err?.message] || [err?.message || 'Error al hacer claim', 500];
    return NextResponse.json({ error: msg }, { status: code });
  }
}
