import { NextResponse } from 'next/server';
import { db, requireAdmin } from '@/lib/firebaseAdmin';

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
    await requireAdmin(request);

    const body = await request.json();
    const claimId = String(body.claimId || body.id || '').trim();
    const restoreStock = body.restoreStock === true;
    const zeroVariant = body.zeroVariant === true;

    if (!claimId) {
      return NextResponse.json({ error: 'ID de claim no especificado.' }, { status: 400 });
    }

    const claimRef = db.collection('claims').doc(claimId);

    const outcome = await db.runTransaction(async (tx) => {
      const claimSnap = await tx.get(claimRef);
      if (!claimSnap.exists) {
        throw new Error('CLAIM_NOT_FOUND');
      }

      const claimData = claimSnap.data() || {};
      const qty = Math.max(1, Math.floor(asNumber(claimData.quantity, 1)));
      const itemId = String(claimData.itemId || body.itemId || '').trim();
      const preferredCollection = String(claimData.itemCollection || '').trim();
      const preferredDocId = String(claimData.itemDocId || '').trim();
      const variantName = String(
        claimData.variantName || claimData.option || claimData.member || ''
      ).trim();
      const variantIndexHint = asNumber(claimData.variantIndex, -1);

      let productRef: FirebaseFirestore.DocumentReference | null = null;
      let product: Record<string, any> | null = null;
      let source: 'shop_items' | 'tienda_productos' | 'productos' | null = null;

      const collectionsToCheck: Array<'shop_items' | 'tienda_productos' | 'productos'> = [
        'shop_items',
        'tienda_productos',
        'productos',
      ];
      if (
        preferredCollection === 'shop_items' ||
        preferredCollection === 'tienda_productos' ||
        preferredCollection === 'productos'
      ) {
        collectionsToCheck.unshift(preferredCollection);
      }

      const uniqueCollections = Array.from(new Set(collectionsToCheck));

      for (const collectionName of uniqueCollections) {
        const docIdsToTry = Array.from(
          new Set([preferredDocId, itemId].filter(Boolean))
        );

        for (const docIdCandidate of docIdsToTry) {
          const snap = await tx.get(db.collection(collectionName).doc(docIdCandidate));
          if (snap.exists) {
            productRef = snap.ref;
            product = snap.data() || {};
            source = collectionName;
            break;
          }
        }
        if (productRef) break;

        if (itemId) {
          const idCandidates: Array<string | number> = [itemId];
          const numId = Number(itemId);
          if (Number.isFinite(numId) && String(numId) !== itemId) {
            idCandidates.push(numId);
          }

          for (const candidateId of idCandidates) {
            const qSnap = await tx.get(
              db.collection(collectionName).where('id', '==', candidateId).limit(1)
            );
            if (!qSnap.empty) {
              const found = qSnap.docs[0];
              productRef = found.ref;
              product = found.data() || {};
              source = collectionName;
              break;
            }
          }
        }
        if (productRef) break;
      }

      if (productRef && product && source) {
        const stockField =
          source === 'shop_items' && product.stock !== undefined
            ? 'stock'
            : product.cantidad_disponible !== undefined
            ? 'cantidad_disponible'
            : 'stock';
        const currentStock = Math.max(0, asNumber(product[stockField], 0));
        const now = new Date().toISOString();

        const variantsField = Array.isArray(product.variantes)
          ? 'variantes'
          : Array.isArray(product.variants)
          ? 'variants'
          : Array.isArray(product.options)
          ? 'options'
          : null;

        const productUpdate: Record<string, any> = {
          updated_at: now,
        };

        if (restoreStock) {
          productUpdate[stockField] = currentStock + qty;
        }

        if (variantsField && Array.isArray(product[variantsField])) {
          const list = [...product[variantsField]];
          let idx =
            variantIndexHint >= 0 && variantIndexHint < list.length
              ? variantIndexHint
              : -1;

          if (idx < 0 && variantName) {
            idx = list.findIndex(
              (v) => getOptionLabel(v).toLowerCase() === variantName.toLowerCase()
            );
          }

          if (idx >= 0 && typeof list[idx] === 'object' && list[idx] !== null) {
            const vObj = { ...list[idx] };
            const currentVarStock = Math.max(
              0,
              asNumber(vObj.stock ?? vObj.cantidad_disponible, 0)
            );

            let nextVarStock = currentVarStock;
            if (restoreStock) {
              nextVarStock = currentVarStock + qty;
            } else if (zeroVariant) {
              nextVarStock = 0;
            }

            if ('stock' in vObj || !('cantidad_disponible' in vObj)) {
              vObj.stock = nextVarStock;
            }
            if ('cantidad_disponible' in vObj) {
              vObj.cantidad_disponible = nextVarStock;
            }
            list[idx] = vObj;
            productUpdate[variantsField] = list;
          }
        }

        tx.update(productRef, productUpdate);
      }

      tx.delete(claimRef);

      return {
        claimId,
        restoreStock,
        zeroVariant,
      };
    });

    return NextResponse.json({ ok: true, ...outcome }, { status: 200 });
  } catch (err: any) {
    const code = String(err?.message || '');
    if (code === 'UNAUTHORIZED') {
      return NextResponse.json({ error: 'Inicia sesión como administrador.' }, { status: 401 });
    }
    if (code === 'FORBIDDEN') {
      return NextResponse.json({ error: 'Solo el administrador puede cancelar claims.' }, { status: 403 });
    }
    if (code === 'CLAIM_NOT_FOUND') {
      return NextResponse.json({ error: 'El claim ya no existe.' }, { status: 404 });
    }
    return NextResponse.json(
      { error: err?.message || 'No se pudo cancelar el claim.' },
      { status: 500 }
    );
  }
}
