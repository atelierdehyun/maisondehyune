import { NextResponse } from 'next/server';
import { db, requireUser, requireAdmin } from '@/lib/firebaseAdmin';
import type { ClaimRecord, JoinerProfile } from '@/lib/types';

export const dynamic = 'force-dynamic';

function asNumber(value: unknown, fallback = 0): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function getOptionLabel(raw: any): string {
  if (typeof raw === 'string') return raw.trim();
  return String(
    raw?.label ||
      raw?.name ||
      raw?.nombre ||
      raw?.option ||
      raw?.opcion ||
      raw?.title ||
      raw?.member ||
      ''
  ).trim();
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const itemId = String(body.itemId || '').trim();
    const fairMode = body.fairMode === true;
    const fairBuyerName = String(body.fairBuyerName || '').trim();
    const requestedOption = String(
      body.selectedOption || body.option || body.member || ''
    ).trim();
    const requestedQty = Math.max(1, Math.floor(asNumber(body.quantity, 1)));
    const overrideUnitPrice =
      body.unitPrice !== undefined && body.unitPrice !== null
        ? asNumber(body.unitPrice, -1)
        : -1;

    if (!itemId) {
      return NextResponse.json({ error: 'Ítem no especificado.' }, { status: 400 });
    }
    if (fairMode && !fairBuyerName) {
      return NextResponse.json(
        { error: 'Escribe el nombre del cliente de feria.' },
        { status: 400 }
      );
    }

    let buyerUid = 'FAIR_SALE';
    let buyerCode = 'FERIA';
    let buyerName = fairBuyerName || 'Cliente Feria';
    let buyerEmail = '';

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
      buyerEmail = String(profile.email || decoded.email || '').trim().toLowerCase();
    }

    const claimRef = db.collection('claims').doc();

    const result = await db.runTransaction(async (tx) => {
      let productRef: FirebaseFirestore.DocumentReference | null = null;
      let product: Record<string, any> | null = null;
      let source: 'shop_items' | 'tienda_productos' | 'productos' | null = null;

      for (const collectionName of ['shop_items', 'tienda_productos', 'productos'] as const) {
        const directRef = db.collection(collectionName).doc(itemId);
        const directSnap = await tx.get(directRef);

        if (directSnap.exists) {
          const candidate = directSnap.data() || {};
          const isShopProduct =
            collectionName !== 'productos' ||
            candidate.isShop === true ||
            candidate.is_shop === true ||
            !candidate.go_id;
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
          const isShopProduct =
            collectionName !== 'productos' ||
            candidate.isShop === true ||
            candidate.is_shop === true ||
            !candidate.go_id;
          if (!isShopProduct) continue;

          productRef = found.ref;
          product = candidate;
          source = collectionName;
          break;
        }

        if (productRef) break;
      }

      if (!productRef || !product || !source) throw new Error('NOT_FOUND');

      const stockField =
        source === 'shop_items' && product.stock !== undefined
          ? 'stock'
          : product.cantidad_disponible !== undefined
          ? 'cantidad_disponible'
          : 'stock';
      const currentStock = asNumber(product[stockField]);
      if (currentStock <= 0) throw new Error('OUT_OF_STOCK');
      if (requestedQty > currentStock) throw new Error('INSUFFICIENT_STOCK');

      const variantsField = Array.isArray(product.variantes)
        ? 'variantes'
        : Array.isArray(product.variants)
        ? 'variants'
        : Array.isArray(product.options)
        ? 'options'
        : null;

      const rawVariants: any[] = variantsField ? [...product[variantsField]] : [];
      const group = String(
        product.group || product.grupo || product.group_name || 'K-POP'
      ).trim();
      const title = String(product.title || product.nombre_producto || 'Producto').trim();
      const defaultMember = String(product.member || product.integrante || '').trim();
      const chosenOption = requestedOption || defaultMember || title;

      let matchedVariantIndex = -1;
      let matchedVariant: Record<string, any> | null = null;

      if (rawVariants.length > 0 && chosenOption) {
        const targetNorm = chosenOption.replace(/^\[[^\]]+\]\s*/, '').toLowerCase();
        matchedVariantIndex = rawVariants.findIndex(
          (v) => getOptionLabel(v).toLowerCase() === targetNorm
        );
        if (matchedVariantIndex >= 0 && typeof rawVariants[matchedVariantIndex] === 'object') {
          matchedVariant = { ...rawVariants[matchedVariantIndex] };
          const varStock = asNumber(
            matchedVariant.stock ?? matchedVariant.cantidad_disponible,
            0
          );
          if (varStock <= 0) throw new Error('OPTION_OUT_OF_STOCK');
          if (requestedQty > varStock) throw new Error('INSUFFICIENT_STOCK');
        }
      }

      const rawUnitPrice =
        overrideUnitPrice >= 0
          ? overrideUnitPrice
          : matchedVariant && matchedVariant.precio !== undefined
          ? matchedVariant.precio
          : matchedVariant && matchedVariant.price !== undefined
          ? matchedVariant.price
          : product.price ?? product.precio;

      const price = asNumber(rawUnitPrice, -1);
      if (price < 0) throw new Error('INVALID_PRICE');

      const image = String(
        matchedVariant?.imagen ||
          matchedVariant?.image ||
          product.image ||
          product.imagen_producto ||
          product.imagen_url ||
          ''
      ).trim();
      const stableItemId = String(product.id ?? productRef.id);
      const now = new Date().toISOString();
      const totalOrderPrice = Math.round(price * requestedQty * 100) / 100;

      const currentFeriaStock = Math.max(
        0,
        asNumber(product.stock_feria ?? product.feria_stock, 0)
      );

      const productUpdate: Record<string, any> = {
        [stockField]: Math.max(0, currentStock - requestedQty),
        ...(fairMode && product.stock_feria !== undefined
          ? { stock_feria: Math.max(0, currentFeriaStock - requestedQty) }
          : {}),
        updated_at: now,
      };

      if (variantsField && matchedVariantIndex >= 0 && matchedVariant) {
        const currentVarStock = asNumber(
          matchedVariant.stock ?? matchedVariant.cantidad_disponible,
          0
        );
        const nextVarStock = Math.max(0, currentVarStock - requestedQty);
        if ('stock' in matchedVariant || !('cantidad_disponible' in matchedVariant)) {
          matchedVariant.stock = nextVarStock;
        }
        if ('cantidad_disponible' in matchedVariant) {
          matchedVariant.cantidad_disponible = nextVarStock;
        }
        if (fairMode && matchedVariant.stock_feria !== undefined) {
          const currentVarFeria = Math.max(
            0,
            asNumber(matchedVariant.stock_feria, 0)
          );
          matchedVariant.stock_feria = Math.max(0, currentVarFeria - requestedQty);
        }
        rawVariants[matchedVariantIndex] = matchedVariant;
        productUpdate[variantsField] = rawVariants;
      }

      const newClaim: ClaimRecord & Record<string, any> = {
        id: claimRef.id,
        userId: buyerUid,
        uid: buyerUid,
        email: buyerEmail,
        userEmail: buyerEmail,
        joinerCode: buyerCode,
        joinerName: buyerName,
        source: fairMode ? 'feria' : 'shop',
        itemId: stableItemId,
        itemDocId: productRef.id,
        itemCollection: source,
        variantName: matchedVariantIndex >= 0 ? chosenOption : '',
        variantIndex: matchedVariantIndex,
        member: chosenOption,
        option: chosenOption,
        quantity: requestedQty,
        itemTitle:
          requestedQty > 1
            ? `${group} — ${title} (${chosenOption}) x${requestedQty}`
            : `${group} — ${title} (${chosenOption})`,
        itemImage: image,
        totalPrice: totalOrderPrice,
        amountPaid: fairMode ? totalOrderPrice : 0,
        status: fairMode ? 'Enviado' : 'Pendiente de pago',
        createdAt: now,
      };

      tx.update(productRef, productUpdate);
      tx.create(claimRef, newClaim);

      return {
        claimId: claimRef.id,
        remainingStock: Math.max(0, currentStock - requestedQty),
        itemTitle: newClaim.itemTitle,
      };
    });

    return NextResponse.json({ ok: true, ...result }, { status: 201 });
  } catch (err: any) {
    const code = String(err?.message || '');
    const errors: Record<string, { message: string; status: number }> = {
      UNAUTHORIZED: { message: 'Inicia sesión para reclamar este producto.', status: 401 },
      FORBIDDEN: { message: 'No tienes permiso para realizar esta acción.', status: 403 },
      NOT_FOUND: {
        message: 'No encontramos este producto. Actualiza la tienda e inténtalo otra vez.',
        status: 404,
      },
      OUT_OF_STOCK: { message: 'Este producto acaba de agotarse.', status: 409 },
      OPTION_OUT_OF_STOCK: { message: 'Esta opción acaba de agotarse.', status: 409 },
      INSUFFICIENT_STOCK: {
        message: 'No hay suficiente stock disponible para la cantidad solicitada.',
        status: 409,
      },
      INVALID_PRICE: {
        message: 'El precio de este producto necesita revisión administrativa.',
        status: 409,
      },
    };
    const mapped = errors[code];
    return NextResponse.json(
      { error: mapped?.message || 'No se pudo procesar el reclamo. Inténtalo nuevamente.' },
      { status: mapped?.status || 500 }
    );
  }
}
