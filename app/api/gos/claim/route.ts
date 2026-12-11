import { NextResponse } from 'next/server';
import { db, requireUser } from '@/lib/firebaseAdmin';
import type { ClaimPaymentStages, ClaimRecord, GroupOrder, JoinerProfile } from '@/lib/types';

export const dynamic = 'force-dynamic';

function parseObject(value: unknown): Record<string, any> {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    return { ...(value as Record<string, any>) };
  }
  if (typeof value === 'string' && value.trim()) {
    try {
      const parsed = JSON.parse(value);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed;
    } catch {
      // The legacy database contains a few JSON fields stored as strings.
    }
  }
  return {};
}

function idCandidates(value: string): Array<string | number> {
  const candidates: Array<string | number> = [value];
  const numeric = Number(value);
  if (value.trim() && Number.isFinite(numeric) && !candidates.includes(numeric)) {
    candidates.push(numeric);
  }
  return candidates;
}

function money(value: unknown): number {
  const parsed = Number(value || 0);
  return Number.isFinite(parsed) ? Math.round(parsed * 100) / 100 : 0;
}

function buildInitialClaimStages(go: GroupOrder, basePrice: number): ClaimPaymentStages | undefined {
  const ps = go.paymentStages;
  if (!ps) return undefined;

  const s1Amount = money(basePrice);
  const s2Enabled = Boolean(ps.stage2?.enabled);
  const s2Amount = s2Enabled ? money(ps.stage2?.amountPerItem ?? 0) : 0;
  const s3Enabled = Boolean(ps.stage3?.enabled);
  const s3Amount = s3Enabled ? money(ps.stage3?.amountPerItem ?? 0) : 0;

  return {
    stage1: {
      enabled: true,
      label: String(ps.stage1?.label || 'P1 - Inicial').trim(),
      amount: s1Amount,
      paid: 0,
      status: s1Amount > 0 ? 'Pendiente de pago' : 'Pagado completo',
    },
    stage2: {
      enabled: s2Enabled,
      label: String(ps.stage2?.label || 'P2 - Traída y Fees/Impuestos').trim(),
      amount: s2Amount,
      paid: 0,
      status: s2Enabled ? 'Pendiente de pago' : 'No habilitado',
    },
    stage3: {
      enabled: s3Enabled,
      label: String(ps.stage3?.label || 'P3 - Ruta EE. UU. -> Ecuador').trim(),
      amount: s3Amount,
      paid: 0,
      status: s3Enabled ? 'Pendiente de pago' : 'No habilitado',
    },
  };
}

export async function POST(request: Request) {
  try {
    const decoded = await requireUser(request);
    const body = await request.json();
    const goId = String(body.goId || '').trim();
    const variantId = String(body.variantId || body.itemId || '').trim();

    if (!goId || !variantId) {
      return NextResponse.json({ error: 'Faltan datos del GO o ítem.' }, { status: 400 });
    }

    const email = String(decoded.email || '').trim().toLowerCase();
    if (!email) {
      return NextResponse.json({ error: 'Tu cuenta debe tener un correo asociado para reclamar.' }, { status: 400 });
    }

    const userSnap = await db.collection('users').doc(decoded.uid).get();
    const profile = (userSnap.exists ? userSnap.data() : {}) as Partial<JoinerProfile>;
    const joinerName = String(profile.name || (decoded as any).name || email).trim();
    const joinerCode = String(profile.joinerCode || (profile as any).codigo_joiner || (profile as any).codigo || email).trim();

    // Sistema nuevo: group_orders + claims.
    const newGoRef = db.collection('group_orders').doc(goId);
    const newGoSnap = await newGoRef.get();
    if (newGoSnap.exists) {
      const claimRef = db.collection('claims').doc();

      await db.runTransaction(async (tx) => {
        const goSnap = await tx.get(newGoRef);
        if (!goSnap.exists) throw new Error('GO_NOT_FOUND');

        const go = goSnap.data() as GroupOrder;
        if (go.status !== 'Abierto') throw new Error('GO_CLOSED');

        const items = Array.isArray(go.items) ? go.items : [];
        const idx = items.findIndex((item) => String(item.id) === variantId);
        if (idx === -1) throw new Error('VARIANT_NOT_FOUND');

        const variant = items[idx];
        const available = Number(variant.stock || 0);
        if (available <= 0) throw new Error('OUT_OF_STOCK');

        const updatedItems = [...items];
        updatedItems[idx] = { ...variant, stock: available - 1 };
        tx.update(newGoRef, { items: updatedItems });

        const unitPrice = money(variant.price);
        const paymentStages = buildInitialClaimStages(go, unitPrice);
        const stagesTotal = paymentStages
          ? money(
              paymentStages.stage1.amount +
                paymentStages.stage2.amount +
                paymentStages.stage3.amount
            )
          : unitPrice;

        const newClaim: ClaimRecord = {
          id: claimRef.id,
          userId: decoded.uid,
          joinerCode,
          joinerName,
          source: 'go',
          goId,
          goTitle: String(go.title || (go as any).titulo || 'Group Order'),
          itemId: variant.id,
          itemTitle: `${String(go.title || (go as any).titulo || 'Group Order')} — ${variant.label}`,
          itemImage: variant.image || go.coverImage || (go as any).cover_image || '',
          totalPrice: stagesTotal,
          amountPaid: 0,
          ...(paymentStages ? { paymentStages } : {}),
          status: 'Pendiente de pago',
          createdAt: new Date().toISOString(),
        };

        tx.create(claimRef, newClaim);
      });

      return NextResponse.json({ ok: true, claimId: claimRef.id, source: 'group_orders' }, { status: 201 });
    }

    // Sistema histórico: gos + productos + seguimiento_claims.
    const separator = variantId.lastIndexOf('_');
    const hasSlotIndex = separator > 0 && /^\d+$/.test(variantId.slice(separator + 1));
    const productDocId = hasSlotIndex ? variantId.slice(0, separator) : variantId;
    const slotIndex = hasSlotIndex ? Number(variantId.slice(separator + 1)) : -1;
    const productRef = db.collection('productos').doc(productDocId);
    const trackingId = (slot: string, productId: string) => `${productId}-${slot}-${Buffer.from(email).toString('base64url')}`;

    const legacyResult = await db.runTransaction(async (tx) => {
      const productSnap = await tx.get(productRef);
      if (!productSnap.exists) throw new Error('PRODUCT_NOT_FOUND');
      const product = productSnap.data() || {};

      if (String(product.go_id ?? '') !== goId) throw new Error('PRODUCT_GO_MISMATCH');

      const goRef = db.collection('gos').doc(String(product.go_id));
      const goSnap = await tx.get(goRef);
      let goData: Record<string, any> = goSnap.exists ? (goSnap.data() || {}) : {};
      if (!goSnap.exists) {
        const goIdString = String(product.go_id);
        const goIdValues = idCandidates(goIdString);
        const goQuery = db.collection('gos').where('id', 'in', goIdValues).limit(1);
        const goQuerySnap = await tx.get(goQuery);
        if (goQuerySnap.empty) throw new Error('GO_NOT_FOUND');
        goData = goQuerySnap.docs[0].data() || {};
      }

      const rawStatus = String(goData.status || '').trim().toLowerCase();
      const logisticsStatus = String(goData.estado_logistica || '').trim().toLowerCase();
      const closedStatuses = ['closed', 'cerrado', 'cancelado', 'cancelled', 'finalizado'];
      if ((rawStatus && !['open', 'abierto'].includes(rawStatus)) || (!rawStatus && closedStatuses.includes(logisticsStatus))) {
        throw new Error('GO_CLOSED');
      }

      const stockSlots = parseObject(product.stock_slots);
      const slotNames = Object.keys(stockSlots);
      let slot = '';
      let available = 0;

      if (hasSlotIndex) {
        slot = slotNames[slotIndex] || '';
        if (!slot) throw new Error('VARIANT_NOT_FOUND');
        available = Number(stockSlots[slot] || 0);
      } else {
        slot = String(product.nombre_producto || 'General').trim() || 'General';
        available = Number(product.cantidad_disponible ?? 0);
      }

      if (!Number.isSafeInteger(available) || available < 0) throw new Error('INVALID_STOCK');

      const allowedSlots = String(product.lista_slots || '')
        .split(',')
        .map((value: string) => value.trim())
        .filter(Boolean);
      if (hasSlotIndex && allowedSlots.length && !allowedSlots.includes(slot)) {
        throw new Error('INVALID_SLOT');
      }

      const claims = parseObject(product.claims_integrantes);
      const existingRaw = claims[slot];
      const currentUsers: Record<string, number> = {};
      if (typeof existingRaw === 'string' && existingRaw.trim()) {
        currentUsers[existingRaw.trim().toLowerCase()] = 1;
      } else if (existingRaw && typeof existingRaw === 'object' && !Array.isArray(existingRaw)) {
        for (const [mail, quantity] of Object.entries(existingRaw)) {
          const normalized = mail.trim().toLowerCase();
          const qty = Number(quantity || 0);
          if (normalized && Number.isSafeInteger(qty) && qty > 0) currentUsers[normalized] = qty;
        }
      }

      const totalClaimedForSlot = Object.values(currentUsers).reduce(
        (sum, quantity) => sum + Math.max(0, Number(quantity || 0)),
        0
      );
      const remainingBeforeClaim = Math.max(0, available - totalClaimedForSlot);
      if (remainingBeforeClaim <= 0) throw new Error('OUT_OF_STOCK');

      const stableProductId = String(product.id ?? productDocId);
      const previousTrackingRef = db.collection('seguimiento_claims').doc(trackingId(slot, stableProductId));
      const previousTrackingSnap = await tx.get(previousTrackingRef);
      const previousTracking = previousTrackingSnap.exists ? (previousTrackingSnap.data() || {}) : {};
      const previousQuantity = Number(currentUsers[email] || 0);
      const nextQuantity = previousQuantity + 1;
      const previousPaid = money(previousTracking.monto_abonado);
      const unitPrice = money(product.precio);
      const totalForUser = money(unitPrice * nextQuantity);
      const nextPaymentStatus = previousPaid + 0.005 >= totalForUser
        ? 'Pagado'
        : previousPaid > 0 ? 'Abonado' : 'Sin pagar';

      currentUsers[email] = nextQuantity;
      claims[slot] = currentUsers;

      const remainingStock = remainingBeforeClaim - 1;
      const now = new Date().toISOString();

      tx.update(productRef, {
        claims_integrantes: claims,
        updated_at: now,
      });

      tx.set(previousTrackingRef, {
        claim_key: `${stableProductId}-${slot}`,
        user_email: email,
        go_title: String(goData.title || goData.title_go || ''),
        producto_nombre: String(product.nombre_producto || ''),
        producto_id: Number(product.id ?? productDocId),
        cantidad: nextQuantity,
        integrante: slot,
        estado_confirmacion: previousTracking.estado_confirmacion || 'Pendiente',
        estado_pago: nextPaymentStatus,
        monto_abonado: previousPaid,
        created_at: previousTracking.created_at || now,
        updated_at: now,
      }, { merge: true });

      return {
        claimId: previousTrackingRef.id,
        remainingStock,
        slot,
        quantity: nextQuantity,
      };
    });

    return NextResponse.json({ ok: true, ...legacyResult, source: 'legacy' }, { status: 201 });
  } catch (err: any) {
    const map: Record<string, [string, number]> = {
      GO_NOT_FOUND: ['Este Group Order no existe.', 404],
      GO_CLOSED: ['Este Group Order ya cerró sus claims.', 400],
      VARIANT_NOT_FOUND: ['Opción no encontrada.', 404],
      PRODUCT_NOT_FOUND: ['No encontramos el producto de este GO.', 404],
      PRODUCT_GO_MISMATCH: ['El artículo no pertenece a este Group Order.', 400],
      INVALID_SLOT: ['El slot seleccionado no pertenece a este producto.', 400],
      OUT_OF_STOCK: ['Este cupo acaba de agotarse.', 409],
      INVALID_STOCK: ['El stock de este artículo necesita revisión administrativa.', 409],
      UNAUTHORIZED: ['Debes iniciar sesión para reclamar.', 401],
    };
    const [message, status] = map[err?.message] || [err?.message || 'Error al hacer claim', 500];
    return NextResponse.json({ error: message }, { status });
  }
}
