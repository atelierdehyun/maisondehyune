import { NextResponse } from 'next/server';
import { db, requireUser, requireAdmin } from '@/lib/firebaseAdmin';
import type { ClaimRecord, JoinerProfile } from '@/lib/types';

export const dynamic = 'force-dynamic';

function asNumber(value: unknown, fallback = 0): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const itemId = String(body.itemId || '').trim();
    const fairMode = body.fairMode === true;
    const fairBuyerName = String(body.fairBuyerName || '').trim();

    if (!itemId) {
      return NextResponse.json({ error: 'Ítem no especificado.' }, { status: 400 });
    }
    if (fairMode && !fairBuyerName) {
      return NextResponse.json({ error: 'Escribe el nombre del cliente de feria.' }, { status: 400 });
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
        return NextResponse.json(
          { error: 'Completa tu perfil de Joiner primero.' },
          { status: 404 }
        );
      }
      const profile = userSnap.data() as JoinerProfile;
      buyerUid = decoded.uid;
      buyerCode = String(profile.joinerCode || 'HYU');
      buyerName = String(profile.name || decoded.email || 'Joiner');
    }

    const claimRef = db.collection('claims').doc();

    const result = await db.runTransaction(async (tx) => {
      let productRef: FirebaseFirestore.DocumentReference | null = null;
      let product: Record<string, any> | null = null;
      let source: 'shop_items' | 'tienda_productos' | 'productos' | null = null;

      // La tienda pública combina estas tres colecciones. Resolver el mismo ID
      // contra las tres evita que un producto visible quede sin poder reclamarse.
      for (const collectionName of ['shop_items', 'tienda_productos', 'productos'] as const) {
        const directRef = db.collection(collectionName).doc(itemId);
        const directSnap = await tx.get(directRef);

        if (directSnap.exists) {
          const candidate = directSnap.data() || {};
          const isShopProduct = collectionName !== 'productos' ||
            candidate.isShop === true || candidate.is_shop === true || !candidate.go_id;
          if (isShopProduct) {
            productRef = directSnap.ref;
            product = candidate;
            source = collectionName;
            break;
          }
        }

        const idCandidates: Array<string | number> = [itemId];
        const numericId = Number(itemId);
        if (itemId && Number.isFinite(numericId) && String(numericId) !== itemId) {
          idCandidates.push(numericId);
        }

        for (const candidateId of idCandidates) {
          const querySnap = await tx.get(
            db.collection(collectionName).where('id', '==', candidateId).limit(1)
          );
          if (querySnap.empty) continue;

          const found = querySnap.docs[0];
          const candidate = found.data() || {};
          const isShopProduct = collectionName !== 'productos' ||
            candidate.isShop === true || candidate.is_shop === true || !candidate.go_id;
          if (!isShopProduct) continue;

          productRef = found.ref;
          product = candidate;
          source = collectionName;
          break;
        }

        if (productRef) break;
      }

      if (!productRef || !product || !source) throw new Error('NOT_FOUND');

      const stockField = source === 'shop_items' && product.stock !== undefined
        ? 'stock'
        : product.cantidad_disponible !== undefined
          ? 'cantidad_disponible'
          : 'stock';
      const currentStock = asNumber(product[stockField]);
      if (currentStock <= 0) throw new Error('OUT_OF_STOCK');

      const price = asNumber(product.price ?? product.precio, -1);
      if (price < 0) throw new Error('INVALID_PRICE');

      const group = String(product.group || product.grupo || product.group_name || 'K-POP').trim();
      const title = String(product.title || product.nombre_producto || 'Producto').trim();
      const member = String(product.member || product.integrante || '').trim();
      const image = String(
        product.image || product.imagen_producto || product.imagen_url || ''
      ).trim();
      const stableItemId = String(product.id ?? productRef.id);
      const now = new Date().toISOString();

      const newClaim: ClaimRecord = {
        id: claimRef.id,
        userId: buyerUid,
        joinerCode: buyerCode,
        joinerName: buyerName,
        source: 'shop',
        itemId: stableItemId,
        itemTitle: `${group} — ${member ? `${member} · ` : ''}${title}`,
        itemImage: image,
        totalPrice: Math.round(price * 100) / 100,
        amountPaid: fairMode ? Math.round(price * 100) / 100 : 0,
        status: fairMode ? 'Enviado' : 'Pendiente de pago',
        createdAt: now,
      };

      tx.update(productRef, {
        [stockField]: currentStock - 1,
        updated_at: now,
      });
      tx.create(claimRef, newClaim);

      return {
        claimId: claimRef.id,
        remainingStock: currentStock - 1,
        itemTitle: newClaim.itemTitle,
      };
    });

    return NextResponse.json({ ok: true, ...result }, { status: 201 });
  } catch (err: any) {
    const code = String(err?.message || '');
    const errors: Record<string, { message: string; status: number }> = {
      UNAUTHORIZED: { message: 'Inicia sesión para reclamar este producto.', status: 401 },
      FORBIDDEN: { message: 'No tienes permiso para realizar esta acción.', status: 403 },
      NOT_FOUND: { message: 'No encontramos este producto. Actualiza la tienda e inténtalo otra vez.', status: 404 },
      OUT_OF_STOCK: { message: 'Este producto acaba de agotarse.', status: 409 },
      INVALID_PRICE: { message: 'El precio de este producto necesita revisión administrativa.', status: 409 },
    };
    const mapped = errors[code];
    return NextResponse.json(
      { error: mapped?.message || 'No se pudo procesar el reclamo. Inténtalo nuevamente.' },
      { status: mapped?.status || 500 }
    );
  }
}
