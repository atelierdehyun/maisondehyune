import { NextResponse } from 'next/server';
import { FieldValue } from 'firebase-admin/firestore';
import { db, requireUser, requireAdmin } from '@/lib/firebaseAdmin';

type ClaimItem = {
  productId: number;
  integrante: string;
  cantidad: number;
  goTitulo?: string;
  productoNombre?: string;
};

export async function POST(request: Request) {
  try {
    const user = await requireUser(request);
    const body = (await request.json()) as {
      items?: ClaimItem[];
      profile?: Record<string, unknown>;
    };
    const items = body.items || [];
    if (!items.length || items.length > 30) {
      return NextResponse.json({ error: 'Carrito inválido.' }, { status: 400 });
    }
    for (const item of items) {
      if (
        !Number.isInteger(item.productId) ||
        !item.integrante?.trim() ||
        !Number.isInteger(item.cantidad) ||
        item.cantidad < 1 ||
        item.cantidad > 20
      ) {
        return NextResponse.json({ error: 'Hay un slot inválido.' }, { status: 400 });
      }
    }
    const email = (user.email || '').toLowerCase().trim();
    if (!email) {
      return NextResponse.json({ error: 'La cuenta no tiene correo verificado.' }, { status: 400 });
    }

    // Consolidate repeated lines for the same product/slot so stock and the
    // per-joiner tracking document always reflect the full claimed quantity.
    const byProduct = new Map<number, ClaimItem[]>();
    for (const item of items) {
      const rows = byProduct.get(item.productId) || [];
      const existing = rows.find((row) => row.integrante.trim() === item.integrante.trim());
      if (existing) existing.cantidad += item.cantidad;
      else rows.push({ ...item });
      byProduct.set(item.productId, rows);
    }

    await db.runTransaction(async (tx) => {
      const productRefs = [...byProduct.keys()].map((id) =>
        db.collection('productos').doc(String(id))
      );
      const snapshots = await tx.getAll(...productRefs);
      const goIds = [...new Set(snapshots.map((s) => Number(s.data()?.go_id)))];
      const goRefs = goIds.map((id) => db.collection('gos').doc(String(id)));
      const goSnapshots = await tx.getAll(...goRefs);
      const goMap = new Map(goSnapshots.map((g) => [Number(g.id), g.data() || {}]));
      const now = new Date().toISOString();

      for (let index = 0; index < snapshots.length; index++) {
        const snap = snapshots[index];
        if (!snap.exists) throw new Error('PRODUCT_NOT_FOUND');
        const product = snap.data() || {};
        const go = goMap.get(Number(product.go_id));
        if (!go || go.status !== 'OPEN') throw new Error('GO_CLOSED');

        const allowedSlots = String(product.lista_slots || '')
          .split(',')
          .map((slot: string) => slot.trim())
          .filter(Boolean);
        const parseMap = (value: unknown) => {
          if (value && typeof value === 'object' && !Array.isArray(value)) return structuredClone(value as Record<string, any>);
          if (typeof value === 'string') {
            try { const parsed = JSON.parse(value); if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed; } catch {}
          }
          return {};
        };
        const claims = parseMap(product.claims_integrantes) as Record<string, Record<string, number>>;
        const stock = parseMap(product.stock_slots) as Record<string, number>;

        for (const item of byProduct.get(Number(snap.id)) || []) {
          if (allowedSlots.length > 0 && !allowedSlots.includes(item.integrante)) {
            throw new Error('INVALID_SLOT');
          }
          const disponibleActual = Math.max(0, Number(stock[item.integrante] ?? 0));
          if (item.cantidad > disponibleActual) {
            throw new Error(`OUT_OF_STOCK:${item.integrante}`);
          }

          stock[item.integrante] = Math.max(0, disponibleActual - item.cantidad);
          const already = Number(claims[item.integrante]?.[email] || 0);
          claims[item.integrante] ||= {};
          claims[item.integrante][email] = already + item.cantidad;

          const claimId = `${snap.id}-${item.integrante}-${Buffer.from(email).toString('base64url')}`;
          tx.set(
            db.collection('seguimiento_claims').doc(claimId),
            {
              claim_key: `${snap.id}-${item.integrante}`,
              user_email: email,
              go_title: item.goTitulo || '',
              producto_nombre: item.productoNombre || product.nombre_producto || '',
              producto_id: Number(snap.id),
              cantidad: Number(claims[item.integrante][email] || 0),
              integrante: item.integrante,
              estado_confirmacion: 'Pendiente',
              estado_pago: 'Sin pagar',
              created_at: now,
            },
            { merge: true }
          );
        }

        const totalRestante = Object.values(stock).reduce(
          (acc, val) => acc + Math.max(0, Number(val || 0)),
          0
        );

        tx.update(snap.ref, {
          claims_integrantes: claims,
          stock_slots: stock,
          cantidad_disponible: totalRestante,
          updated_at: FieldValue.serverTimestamp(),
        });
      }

      if (body.profile && typeof body.profile === 'object') {
        const profile = body.profile as Record<string, unknown>;
        const safeProfile: Record<string, unknown> = {};
        for (const key of ['nombre', 'telefono', 'whatsapp', 'instagram', 'codigo_joiner']) {
          if (profile[key] !== undefined) safeProfile[key] = String(profile[key]).slice(0, 180);
        }
        tx.set(
          db.collection('perfiles_joiners').doc(encodeURIComponent(email)),
          { ...safeProfile, user_email: email, updated_at: now },
          { merge: true }
        );
      }
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'UNKNOWN';
    const status =
      message === 'UNAUTHORIZED'
        ? 401
        : message.startsWith('OUT_OF_STOCK:')
          ? 409
          : message === 'PRODUCT_NOT_FOUND'
            ? 404
            : message === 'GO_CLOSED'
              ? 409
              : 400;
    return NextResponse.json({ error: message }, { status });
  }
}
export async function DELETE(request: Request) {
  try {
    await requireAdmin(request);
    const body = (await request.json()) as {
      productId?: number;
      integrante?: string;
      email?: string;
    };
    const productId = Number(body.productId);
    const integrante = String(body.integrante || '').trim();
    const email = String(body.email || '').toLowerCase().trim();
    if (!Number.isInteger(productId) || !integrante || !email) {
      return NextResponse.json({ error: 'Datos de claim inválidos.' }, { status: 400 });
    }

    await db.runTransaction(async (tx) => {
      const productRef = db.collection('productos').doc(String(productId));
      const productSnap = await tx.get(productRef);
      if (!productSnap.exists) throw new Error('PRODUCT_NOT_FOUND');

      const product = productSnap.data() || {};
      const claims = structuredClone(
        (product.claims_integrantes || {}) as Record<string, Record<string, number>>
      );
      const stock = structuredClone(
        (product.stock_slots || {}) as Record<string, number>
      );

      let liberado = 0;
      if (claims[integrante] && claims[integrante][email]) {
        liberado = Number(claims[integrante][email] || 0);
        delete claims[integrante][email];
        if (Object.keys(claims[integrante]).length === 0) {
          delete claims[integrante];
        }
      }

      if (liberado > 0) {
        stock[integrante] = Math.max(0, Number(stock[integrante] ?? 0)) + liberado;
      }

      const totalRestante = Object.values(stock).reduce(
        (acc, val) => acc + Math.max(0, Number(val || 0)),
        0
      );

      tx.update(productRef, {
        claims_integrantes: claims,
        stock_slots: stock,
        cantidad_disponible: totalRestante,
        updated_at: FieldValue.serverTimestamp(),
      });

      const claimId = `${productId}-${integrante}-${Buffer.from(email).toString('base64url')}`;
      tx.delete(db.collection('seguimiento_claims').doc(claimId));
      const auditRef = db.collection('audit_log').doc();
      tx.create(auditRef, {
        action: 'ADMIN_CLAIM_REMOVED', entity: 'productos', entity_id: String(productId),
        actor_email: 'admin', affected_email: email, slot: integrante,
        quantity_released: liberado, created_at: new Date().toISOString(),
      });
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'UNKNOWN';
    const status =
      message === 'UNAUTHORIZED'
        ? 401
        : message === 'FORBIDDEN'
          ? 403
          : message === 'PRODUCT_NOT_FOUND'
            ? 404
            : 400;
    return NextResponse.json({ error: message }, { status });
  }
}
