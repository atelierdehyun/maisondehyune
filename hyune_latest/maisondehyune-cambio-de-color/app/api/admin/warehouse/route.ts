import { NextResponse } from 'next/server';
import { db, requireAdmin } from '@/lib/firebaseAdmin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const clean = (v: unknown, max = 300) => String(v ?? '').trim().slice(0, max);

export async function GET(request: Request) {
  try {
    await requireAdmin(request);
    const collection = db.collection('warehouse_receipts');
    const docs: FirebaseFirestore.QueryDocumentSnapshot[] = [];
    let cursor: FirebaseFirestore.QueryDocumentSnapshot | undefined;
    while (true) {
      let query: FirebaseFirestore.Query = collection.orderBy('received_at', 'desc').limit(400);
      if (cursor) query = query.startAfter(cursor);
      const page = await query.get();
      docs.push(...page.docs);
      if (page.size < 400) break;
      cursor = page.docs[page.docs.length - 1];
    }
    const now = new Date();
    const data = docs.map((doc) => {
      const row: any = doc.data();
      const received = new Date(row.received_at);
      const ageDays = Number.isNaN(received.getTime()) ? 0 : Math.max(0, Math.floor((now.getTime() - received.getTime()) / 86400000));
      const status = row.status === 'En almacén' && ageDays >= 30 ? 'Abandonado' : row.status;
      return { id: doc.id, ...row, status, age_days: ageDays, alert_level: ageDays >= 30 ? 'abandoned' : ageDays >= 28 ? 'urgent' : ageDays >= 25 ? 'warning' : ageDays >= 20 ? 'notice' : 'normal' };
    });
    return NextResponse.json({ data }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error: any) {
    const message = error?.message || 'ERROR';
    return NextResponse.json({ error: message }, { status: message === 'UNAUTHORIZED' ? 401 : 403 });
  }
}

export async function POST(request: Request) {
  try {
    const admin = await requireAdmin(request);
    const body = await request.json();
    const joinerEmail = clean(body.joinerEmail, 180).toLowerCase();
    const itemName = clean(body.itemName, 240);
    const orderId = clean(body.orderId, 120) || null;
    const claimKey = clean(body.claimKey, 180) || null;
    const source = ['GO', 'SHOP', 'EXTERNO'].includes(clean(body.source, 20).toUpperCase()) ? clean(body.source, 20).toUpperCase() : 'GO';
    const quantity = Math.max(1, Math.min(500, Math.floor(Number(body.quantity) || 1)));
    const receivedAt = body.receivedAt ? new Date(body.receivedAt) : new Date();
    if (!joinerEmail.includes('@') || !itemName || quantity > 100 || Number.isNaN(receivedAt.getTime()) || receivedAt.getTime() > Date.now() + 300000) {
      return NextResponse.json({ error: 'Completa un correo válido, artículo y fecha de recepción.' }, { status: 400 });
    }
    const profileSnap = await db.collection('perfiles_joiners').where('user_email', '==', joinerEmail).limit(1).get();
    if (profileSnap.empty) return NextResponse.json({ error: 'No encontramos el perfil de ese joiner.' }, { status: 404 });

    // A linked warehouse receipt must point to a real record owned by this joiner.
    if (source === 'SHOP') {
      if (!orderId) return NextResponse.json({ error: 'Para una recepción de Shop debes indicar el ID del pedido.' }, { status: 400 });
      let orderSnap = await db.collection('pedidos').doc(orderId).get();
      if (!orderSnap.exists) {
        const byId = await db.collection('pedidos').where('id', '==', Number.isFinite(Number(orderId)) ? Number(orderId) : orderId).limit(1).get();
        if (!byId.empty) orderSnap = byId.docs[0];
      }
      const order = orderSnap.exists ? orderSnap.data() as any : null;
      if (!order || String(order.user_email || '').toLowerCase().trim() !== joinerEmail || String(order.tipo_servicio || '').toUpperCase() !== 'SHOP') {
        return NextResponse.json({ error: 'El pedido de Shop no existe o no pertenece a este joiner.' }, { status: 409 });
      }
      if (['Cancelado', 'Cancelada', 'Anulado', 'Anulada'].includes(String(order.estado_confirmacion || order.estado_pago || '').trim())) {
        return NextResponse.json({ error: 'No puedes registrar una recepción para un pedido cancelado.' }, { status: 409 });
      }
      const orderLines = Array.isArray(order.items_detalle) ? order.items_detalle : [];
      const matchingLine = orderLines.find((line: any) => clean(line.product_name, 240).toLowerCase() === itemName.toLowerCase() && (!variantName || clean(line.variant_name, 160) === variantName));
      const ownedQuantity = matchingLine ? Math.max(0, Number(matchingLine.quantity) || 0) : orderLines.length ? 0 : Math.max(1, Number(order.cantidad || 1));
      if (quantity > ownedQuantity) return NextResponse.json({ error: matchingLine ? `La recepción supera las ${ownedQuantity} unidades de este artículo en el pedido.` : 'El artículo o variante no coincide con el detalle del pedido.' }, { status: 409 });
    } else if (source === 'GO') {
      if (!claimKey) return NextResponse.json({ error: 'Para una recepción de GO debes indicar el claim key.' }, { status: 400 });
      const claimSnap = await db.collection('seguimiento_claims').where('claim_key', '==', claimKey).where('user_email', '==', joinerEmail).limit(1).get();
      if (claimSnap.empty) return NextResponse.json({ error: 'El claim no existe o no pertenece a este joiner.' }, { status: 409 });
      const productId = claimKey.split('-')[0];
      const slot = claimKey.slice(productId.length + 1);
      const productSnap = await db.collection('productos').doc(productId).get();
      const product = productSnap.data() || {};
      if (clean(product.nombre_producto, 240).toLowerCase() !== itemName.toLowerCase()) return NextResponse.json({ error: 'El nombre del artículo no coincide con el producto reclamado.' }, { status: 409 });
      const claims = typeof product.claims_integrantes === 'string' ? JSON.parse(product.claims_integrantes || '{}') : (product.claims_integrantes || {});
      const raw = claims[slot];
      const ownedQuantity = typeof raw === 'string' ? (raw.toLowerCase().trim() === joinerEmail ? 1 : 0) : Number(raw?.[joinerEmail] || 0);
      if (quantity > ownedQuantity) return NextResponse.json({ error: `La recepción supera las ${ownedQuantity} unidades reclamadas por este joiner.` }, { status: 409 });
    } else if (orderId || claimKey) {
      return NextResponse.json({ error: 'Las recepciones externas no deben vincularse a pedidos o claims internos.' }, { status: 400 });
    }
    const now = new Date().toISOString();
    // One immutable receipt per physical unit. Deterministic IDs make retries
    // idempotent and prevent the same unit from being received twice.
    const variantName = clean(body.variantName, 160);
    const identity = source === 'SHOP' ? `shop-${orderId}-${itemName}-${variantName}` : source === 'GO' ? `go-${claimKey}-${itemName}` : `external-${clean(body.externalReference || itemName, 120)}`;
    const safeIdentity = Buffer.from(`${identity}|${joinerEmail}`).toString('base64url').slice(0, 150);
    const refs = Array.from({ length: quantity }, (_, index) => db.collection('warehouse_receipts').doc(`${safeIdentity}-${index + 1}`));
    const rows = refs.map((ref, index) => ({
      id: ref.id,
      joiner_email: joinerEmail,
      joiner_name: clean(body.joinerName || profileSnap.docs[0].data()?.nombre, 160),
      item_name: itemName,
      variant_name: variantName || null,
      order_id: orderId,
      claim_key: claimKey,
      source,
      quantity: 1,
      unit_index: index + 1,
      unit_total: quantity,
      unit_key: `${identity}-${index + 1}`,
      received_at: receivedAt.toISOString(),
      photo_url: clean(body.photoUrl, 1000) || null,
      notes: clean(body.notes, 1000) || null,
      status: 'En almacén',
      created_at: now,
      created_by: clean(admin.email, 180).toLowerCase(),
      updated_at: now,
    }));
    await db.runTransaction(async (tx) => {
      const existing = await tx.getAll(...refs);
      if (existing.some((snap) => snap.exists)) throw new Error('UNIT_ALREADY_RECEIVED');
      rows.forEach((row, index) => tx.create(refs[index], row));
      const log = db.collection('audit_log').doc();
      tx.create(log, { action: 'warehouse_receipt_created', entity: 'warehouse_receipts', entity_id: refs[0].id, actor: clean(admin.email, 180).toLowerCase(), joiner_email: joinerEmail, item_name: itemName, order_id: orderId, claim_key: claimKey, quantity, unit_ids: refs.map((ref) => ref.id), received_at: receivedAt.toISOString(), created_at: now });
      const notification = db.collection('notificaciones_joiners').doc();
      tx.create(notification, { user_email: joinerEmail, tipo: 'warehouse_received', titulo: 'Artículo recibido en almacén', mensaje: quantity === 1 ? `${itemName} fue registrado en el almacén de Hyuneatelier.` : `${quantity} unidades de ${itemName} fueron registradas en el almacén de Hyuneatelier.`, created_at: now, leida: false, entity_id: refs[0].id });
    });
    return NextResponse.json({ ok: true, data: rows, count: rows.length }, { status: 201 });
  } catch (error: any) {
    const message = error?.message || 'ERROR';
    return NextResponse.json({ error: message }, { status: message === 'UNAUTHORIZED' ? 401 : 403 });
  }
}

export async function PATCH(request: Request) {
  try {
    const admin = await requireAdmin(request);
    const body = await request.json();
    const id = clean(body.id, 120);
    const status = clean(body.status, 40);
    if (!id || !['En almacén', 'Despachado', 'Retirado', 'Abandonado'].includes(status)) {
      return NextResponse.json({ error: 'Estado o identificador inválido.' }, { status: 400 });
    }
    const ref = db.collection('warehouse_receipts').doc(id);
    const now = new Date();
    const nowIso = now.toISOString();
    const actor = clean(admin.email, 180).toLowerCase();
    let conflict = '';
    await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists) throw new Error('NOT_FOUND');
      const current: any = snap.data();
      const receivedAt = new Date(current.received_at);
      const age = Number.isNaN(receivedAt.getTime()) ? 0 : Math.max(0, Math.floor((now.getTime() - receivedAt.getTime()) / 86400000));
      const terminal = ['Abandonado', 'Despachado', 'Retirado'].includes(String(current.status));
      if (terminal && status !== current.status) {
        conflict = current.status === 'Abandonado'
          ? 'Este artículo está abandonado y no puede reactivarse ni despacharse.'
          : 'Este registro ya fue cerrado y no puede cambiarse a otro estado.';
        return;
      }
      if (age >= 30 && status !== 'Abandonado' && status !== current.status) {
        conflict = 'Este artículo alcanzó 30 días y está abandonado. No puede volver al flujo de envío.';
        return;
      }
      if (status === current.status) return;
      tx.update(ref, { status, updated_at: nowIso, updated_by: actor, ...(status === 'Abandonado' ? { abandoned_at: nowIso } : {}) });
      const log = db.collection('audit_log').doc();
      tx.create(log, { action: 'warehouse_receipt_status_changed', entity: 'warehouse_receipts', entity_id: id, actor, previous_status: current.status, status, created_at: nowIso });
    });
    if (conflict) return NextResponse.json({ error: conflict }, { status: 409 });
    return NextResponse.json({ ok: true, id, status });
  } catch (error: any) {
    const message = error?.message || 'ERROR';
    const status = message === 'UNAUTHORIZED' ? 401 : message === 'NOT_FOUND' ? 404 : message === 'UNIT_ALREADY_RECEIVED' ? 409 : 403;
    return NextResponse.json({ error: message === 'NOT_FOUND' ? 'Registro no encontrado.' : message === 'UNIT_ALREADY_RECEIVED' ? 'Una o más unidades de este pedido o claim ya fueron registradas en almacén.' : message }, { status });
  }
}
