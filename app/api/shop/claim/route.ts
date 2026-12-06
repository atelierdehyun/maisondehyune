import { NextResponse } from 'next/server';
import { db, requireUser, requireAdmin } from '@/lib/firebaseAdmin';
import type { ClaimRecord, JoinerProfile, ShopItem } from '@/lib/types';

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const itemId = String(body.itemId || '').trim();
    const fairMode = Boolean(body.fairMode);
    const fairBuyerName = String(body.fairBuyerName || '').trim();

    if (!itemId) {
      return NextResponse.json({ error: 'Ítem no especificado.' }, { status: 400 });
    }

    let buyerUid = 'FAIR_SALE';
    let buyerCode = 'FERIA';
    let buyerName = fairBuyerName || 'Cliente Feria';

    if (fairMode) {
      await requireAdmin(request);
    } else {
      const decoded = await requireUser(request);
      const userSnap = await db.collection('users').doc(decoded.uid).get();
      if (!userSnap.exists) {
        return NextResponse.json({ error: 'Completa tu perfil de Joiner primero.' }, { status: 404 });
      }
      const profile = userSnap.data() as JoinerProfile;
      buyerUid = profile.uid;
      buyerCode = profile.joinerCode;
      buyerName = profile.name;
    }

    const itemRef = db.collection('shop_items').doc(itemId);
    const claimRef = db.collection('claims').doc();

    await db.runTransaction(async (tx) => {
      const itemSnap = await tx.get(itemRef);
      if (!itemSnap.exists) {
        throw new Error('NOT_FOUND');
      }
      const item = itemSnap.data() as ShopItem;
      if ((item.stock || 0) <= 0) {
        throw new Error('OUT_OF_STOCK');
      }

      tx.update(itemRef, { stock: item.stock - 1 });

      const newClaim: ClaimRecord = {
        id: claimRef.id,
        userId: buyerUid,
        joinerCode: buyerCode,
        joinerName: buyerName,
        source: 'shop',
        itemId: item.id,
        itemTitle: `${item.group} — ${item.title}`,
        itemImage: item.image,
        totalPrice: item.price,
        amountPaid: fairMode ? item.price : 0,
        status: fairMode ? 'Enviado' : 'Pendiente de pago',
        createdAt: new Date().toISOString(), // Hora exacta para orden cronológico
      };

      tx.set(claimRef, newClaim);
    });

    return NextResponse.json({ ok: true, claimId: claimRef.id }, { status: 201 });
  } catch (err: any) {
    if (err?.message === 'OUT_OF_STOCK') {
      return NextResponse.json({ error: 'Este ítem acaba de agotarse.' }, { status: 409 });
    }
    const status =
      err?.message === 'UNAUTHORIZED' ? 401 : err?.message === 'FORBIDDEN' ? 403 : 500;
    return NextResponse.json({ error: err?.message || 'Error al procesar pedido' }, { status });
  }
}
