import { NextResponse } from 'next/server';
import { db, requireUser } from '@/lib/firebaseAdmin';
import { randomUUID } from 'crypto';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const norm = (v: unknown) => String(v ?? '').trim().toLowerCase();
const clean = (v: unknown) => String(v ?? '').trim();
const parseObject = (v: any) => {
  if (v && typeof v === 'object' && !Array.isArray(v)) return v;
  if (typeof v !== 'string') return {};
  try {
    const p = JSON.parse(v);
    return p && typeof p === 'object' && !Array.isArray(p) ? p : {};
  } catch {
    return {};
  }
};
const trackingId = (claimKey: string, email: string) =>
  `${claimKey}-${Buffer.from(email).toString('base64url')}`;

async function resolveRecipientByEmailOrCode(rawInput: string) {
  const cleaned = clean(rawInput);
  if (!cleaned) return null;

  if (cleaned.includes('@')) {
    const mail = norm(cleaned);
    const uSnap = await db.collection('users').where('email', '==', mail).limit(1).get();
    if (!uSnap.empty) {
      const d = uSnap.docs[0].data();
      return {
        uid: uSnap.docs[0].id,
        email: mail,
        name: clean(d.name || mail),
        joinerCode: clean(d.joinerCode || d.codigo_joiner || ''),
      };
    }
    const pSnap = await db.collection('perfiles_joiners').where('user_email', '==', mail).limit(1).get();
    if (!pSnap.empty) {
      const d = pSnap.docs[0].data();
      return {
        uid: '',
        email: mail,
        name: clean(d.nombre_completo || d.nombre || mail),
        joinerCode: clean(d.codigo || d.codigo_joiner || ''),
      };
    }
    return null;
  }

  const codeUpper = cleaned.toUpperCase();
  const uByCode = await db.collection('users').where('joinerCode', '==', codeUpper).limit(1).get();
  if (!uByCode.empty) {
    const d = uByCode.docs[0].data();
    return {
      uid: uByCode.docs[0].id,
      email: norm(d.email),
      name: clean(d.name || codeUpper),
      joinerCode: codeUpper,
    };
  }

  const pByCode = await db
    .collection('perfiles_joiners')
    .where('codigo', '==', codeUpper)
    .limit(1)
    .get();
  if (!pByCode.empty) {
    const d = pByCode.docs[0].data();
    return {
      uid: '',
      email: norm(d.user_email || d.correo),
      name: clean(d.nombre_completo || d.nombre || codeUpper),
      joinerCode: codeUpper,
    };
  }

  return null;
}

export async function GET(request: Request) {
  try {
    const user = await requireUser(request);
    const email = norm(user.email);
    if (!email) return NextResponse.json({ error: 'Cuenta sin correo.' }, { status: 400 });
    const [incoming, outgoing] = await Promise.all([
      db.collection('cesiones_pedidos').where('recipient_email', '==', email).get(),
      db.collection('cesiones_pedidos').where('requester_email', '==', email).get(),
    ]);
    const rows = new Map<string, any>();
    for (const snap of [...incoming.docs, ...outgoing.docs]) {
      rows.set(snap.id, { id: snap.id, ...snap.data() });
    }
    return NextResponse.json({
      data: [...rows.values()].sort((a, b) =>
        String(b.created_at || '').localeCompare(String(a.created_at || ''))
      ),
    });
  } catch (error: any) {
    return NextResponse.json({ error: error?.message || 'ERROR' }, { status: 401 });
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireUser(request);
    const email = norm(user.email);
    const body = await request.json();
    const now = new Date().toISOString();

    if (body.action === 'create') {
      const targetInput = clean(body.recipient_email || body.recipient_code || '');
      const item = body.item || {};
      const resolvedRecipient = await resolveRecipientByEmailOrCode(targetInput);

      if (!resolvedRecipient || !resolvedRecipient.email) {
        return NextResponse.json(
          { error: 'No encontramos ninguna joiner con ese código HYU o correo.' },
          { status: 404 }
        );
      }
      if (resolvedRecipient.email === email) {
        return NextResponse.json({ error: 'No puedes cederte un ítem a ti misma.' }, { status: 400 });
      }

      const recipient = resolvedRecipient.email;
      const origen = clean(item.origen || (String(item.source || '').toLowerCase() === 'shop' ? 'SHOP' : 'GO')).toUpperCase();
      let productId = '';
      let claimKey = '';
      let slot = clean(item.slot || item.member || '');
      let shopOrderId = '';

      if (origen === 'SHOP') {
        shopOrderId = clean(item.shop_order_id || String(item.idUnico || item.id || '').replace(/^shop-/, ''));
        const order = await db.collection('pedidos').doc(shopOrderId).get();
        const orderMail = norm(order.data()?.user_email || order.data()?.correo_joiner || order.data()?.email);
        if (!order.exists || orderMail !== email) {
          return NextResponse.json({ error: 'Ese pedido de tienda ya no está en tu cuenta.' }, { status: 409 });
        }
      } else if (origen === 'GO') {
        claimKey = clean(item.claim_key || item.idUnico || item.id || '');
        productId = claimKey.split('-')[0];
        if (!slot && claimKey.includes('-')) {
          slot = claimKey.slice(productId.length + 1);
        }
        if (!productId || !slot) {
          return NextResponse.json({ error: 'Faltan datos del artículo GO.' }, { status: 400 });
        }
        const product = await db.collection('productos').doc(productId).get();
        const rawClaims = parseObject(product.data()?.claims_integrantes);
        const slotValue = rawClaims[slot];
        const owns =
          typeof slotValue === 'string'
            ? norm(slotValue) === email
            : !!slotValue && Number(slotValue[email] || 0) > 0;
        if (!product.exists || !owns) {
          return NextResponse.json({ error: 'Ese claim ya no está a tu nombre.' }, { status: 409 });
        }
      } else {
        return NextResponse.json({ error: 'Tipo de artículo no válido.' }, { status: 400 });
      }

      const outgoing = await db.collection('cesiones_pedidos').where('requester_email', '==', email).get();
      const itemUniqueId = clean(item.idUnico || item.id || '');
      const duplicate = outgoing.docs.some((doc) => {
        const row = doc.data();
        return row.item_id === itemUniqueId && row.status === 'PENDIENTE';
      });
      if (duplicate) {
        return NextResponse.json(
          { error: 'Ya tienes una solicitud de cesión pendiente para este artículo.' },
          { status: 409 }
        );
      }

      const id = randomUUID();
      const record = {
        requester_email: email,
        requester_name: clean(user.name || email.split('@')[0]),
        recipient_email: recipient,
        recipient_name: resolvedRecipient.name,
        recipient_code: resolvedRecipient.joinerCode,
        origen,
        item_id: itemUniqueId,
        shop_order_id: shopOrderId || null,
        claim_key: claimKey || null,
        product_id: productId || null,
        slot: slot || null,
        product_name: clean(item.productoNombre || item.producto_nombre || item.itemTitle || 'Artículo').slice(0, 240),
        group_title: clean(item.goTitulo || item.goTitle || '').slice(0, 240),
        quantity: Math.max(1, Number(item.cantidad || item.quantity || 1)),
        total_price: Math.max(0, Number(item.totalPrice || item.precio_total || 0)),
        amount_paid: Math.max(0, Number(item.montoAbonado || item.amountPaid || 0)),
        payment_status: clean(item.estadoPago || item.status || 'Sin pagar'),
        status: 'PENDIENTE',
        created_at: now,
        updated_at: now,
      };
      await db.collection('cesiones_pedidos').doc(id).create(record);
      return NextResponse.json({ ok: true, data: { id, ...record } });
    }

    if (body.action === 'cancel') {
      const id = clean(body.id);
      if (!id) return NextResponse.json({ error: 'Solicitud no encontrada.' }, { status: 400 });
      const ref = db.collection('cesiones_pedidos').doc(id);
      const snap = await ref.get();
      if (!snap.exists) return NextResponse.json({ error: 'Solicitud no encontrada.' }, { status: 404 });
      const cesion = snap.data() || {};
      if (norm(cesion.requester_email) !== email) {
        return NextResponse.json({ error: 'No autorizado.' }, { status: 403 });
      }
      if (cesion.status !== 'PENDIENTE') {
        return NextResponse.json({ error: 'La solicitud ya fue respondida.' }, { status: 400 });
      }
      await ref.update({ status: 'CANCELADA', updated_at: now });
      return NextResponse.json({ ok: true });
    }

    if (body.action === 'respond') {
      const id = clean(body.id);
      const accept = body.accept === true;
      if (!id) return NextResponse.json({ error: 'Solicitud no encontrada.' }, { status: 400 });
      await db.runTransaction(async (tx) => {
        const ref = db.collection('cesiones_pedidos').doc(id);
        const snap = await tx.get(ref);
        if (!snap.exists) throw new Error('SOLICITUD_NO_ENCONTRADA');
        const cesion = snap.data() || {};
        if (norm(cesion.recipient_email) !== email) throw new Error('NO_AUTORIZADO');
        if (cesion.status !== 'PENDIENTE') throw new Error('SOLICITUD_YA_RESPONDIDA');
        if (!accept) {
          tx.update(ref, { status: 'RECHAZADA', responded_at: now, updated_at: now });
          return;
        }

        if (cesion.origen === 'SHOP') {
          const orderRef = db.collection('pedidos').doc(String(cesion.shop_order_id));
          const orderSnap = await tx.get(orderRef);
          const orderMail = norm(orderSnap.data()?.user_email || orderSnap.data()?.correo_joiner || orderSnap.data()?.email);
          if (!orderSnap.exists || orderMail !== norm(cesion.requester_email)) {
            throw new Error('PEDIDO_YA_CAMBIADO');
          }
          tx.update(orderRef, {
            user_email: email,
            correo_joiner: email,
            userId: user.uid,
            codigo_joiner: clean(cesion.recipient_code || ''),
            cedido_desde: norm(cesion.requester_email),
            cedido_en: now,
          });
        } else {
          const productRef = db.collection('productos').doc(String(cesion.product_id));
          const oldTrackRef = db
            .collection('seguimiento_claims')
            .doc(trackingId(String(cesion.claim_key), norm(cesion.requester_email)));
          const newTrackRef = db
            .collection('seguimiento_claims')
            .doc(trackingId(String(cesion.claim_key), email));
          const [productSnap, oldTrackSnap, newTrackSnap] = await Promise.all([
            tx.get(productRef),
            tx.get(oldTrackRef),
            tx.get(newTrackRef),
          ]);
          if (!productSnap.exists) throw new Error('ARTICULO_NO_ENCONTRADO');
          const claims = parseObject(productSnap.data()?.claims_integrantes);
          const slotData = claims[String(cesion.slot)];
          const from = norm(cesion.requester_email);
          const qty =
            typeof slotData === 'string'
              ? norm(slotData) === from
                ? 1
                : 0
              : Number(slotData?.[from] || 0);
          if (qty <= 0) throw new Error('CLAIM_YA_CAMBIADO');
          if (typeof slotData === 'string') {
            claims[String(cesion.slot)] = { [email]: qty };
          } else {
            const nextSlot = { ...slotData };
            delete nextSlot[from];
            nextSlot[email] = Number(nextSlot[email] || 0) + qty;
            claims[String(cesion.slot)] = nextSlot;
          }
          tx.update(productRef, { claims_integrantes: claims, updated_at: now });
          const oldTrack = oldTrackSnap.exists ? oldTrackSnap.data() || {} : {};
          const newTrack = newTrackSnap.exists ? newTrackSnap.data() || {} : {};
          const movedPaid = Math.max(0, Number(oldTrack.monto_abonado ?? cesion.amount_paid ?? 0));
          const existingPaid = Math.max(0, Number(newTrack.monto_abonado || 0));
          tx.set(
            oldTrackRef,
            { ...oldTrack, estado_confirmacion: 'Cancelado', cedido_a: email, updated_at: now },
            { merge: true }
          );
          tx.set(
            newTrackRef,
            {
              ...oldTrack,
              ...newTrack,
              claim_key: cesion.claim_key,
              user_email: email,
              codigo_joiner: clean(cesion.recipient_code || oldTrack.codigo_joiner || ''),
              integrante: cesion.slot,
              producto_nombre: cesion.product_name,
              monto_abonado: existingPaid + movedPaid,
              estado_pago: oldTrack.estado_pago || cesion.payment_status || 'Sin pagar',
              estado_confirmacion: 'Confirmado',
              cedido_desde: from,
              updated_at: now,
            },
            { merge: true }
          );
        }
        tx.update(ref, { status: 'ACEPTADA', responded_at: now, updated_at: now });
      });
      return NextResponse.json({ ok: true });
    }
    return NextResponse.json({ error: 'Acción no válida.' }, { status: 400 });
  } catch (error: any) {
    const message = error?.message || 'ERROR';
    const status = message === 'UNAUTHORIZED' ? 401 : message === 'NO_AUTORIZADO' ? 403 : 400;
    return NextResponse.json({ error: message }, { status });
  }
}
