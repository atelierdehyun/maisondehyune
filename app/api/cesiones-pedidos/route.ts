import { NextResponse } from 'next/server';
import { db, requireUser } from '@/lib/firebaseAdmin';
import { randomUUID } from 'crypto';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const norm = (v: unknown) => String(v ?? '').trim().toLowerCase();
const clean = (v: unknown) => String(v ?? '').trim();

const parseObject = (v: any): Record<string, any> => {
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

    const [uSnap, pUserEmailSnap, pCorreoSnap] = await Promise.all([
      db.collection('users').where('email', '==', mail).limit(1).get(),
      db.collection('perfiles_joiners').where('user_email', '==', mail).limit(1).get(),
      db.collection('perfiles_joiners').where('correo', '==', mail).limit(1).get(),
    ]);

    if (!uSnap.empty) {
      const d = uSnap.docs[0].data() || {};
      return {
        uid: uSnap.docs[0].id,
        email: mail,
        name: clean(d.name || d.nombre || mail),
        joinerCode: clean(d.joinerCode || d.codigo_joiner || d.codigo || ''),
      };
    }

    const pDoc = !pUserEmailSnap.empty
      ? pUserEmailSnap.docs[0]
      : !pCorreoSnap.empty
      ? pCorreoSnap.docs[0]
      : null;

    if (pDoc) {
      const d = pDoc.data() || {};
      return {
        uid: clean(d.uid || ''),
        email: mail,
        name: clean(d.nombre_completo || d.nombre || d.name || mail),
        joinerCode: clean(d.codigo || d.codigo_joiner || d.joinerCode || ''),
      };
    }

    return null;
  }

  const codeUpper = cleaned.toUpperCase();
  const [uByCode, pByCode, pByCodigoJoiner] = await Promise.all([
    db.collection('users').where('joinerCode', '==', codeUpper).limit(1).get(),
    db.collection('perfiles_joiners').where('codigo', '==', codeUpper).limit(1).get(),
    db.collection('perfiles_joiners').where('codigo_joiner', '==', codeUpper).limit(1).get(),
  ]);

  if (!uByCode.empty) {
    const d = uByCode.docs[0].data() || {};
    const em = norm(d.email || d.correo || d.user_email);
    if (!em) return null;
    return {
      uid: uByCode.docs[0].id,
      email: em,
      name: clean(d.name || d.nombre || codeUpper),
      joinerCode: codeUpper,
    };
  }

  const pCodeDoc = !pByCode.empty
    ? pByCode.docs[0]
    : !pByCodigoJoiner.empty
    ? pByCodigoJoiner.docs[0]
    : null;

  if (pCodeDoc) {
    const d = pCodeDoc.data() || {};
    const em = norm(d.user_email || d.correo || d.email);
    if (!em) return null;
    return {
      uid: clean(d.uid || ''),
      email: em,
      name: clean(d.nombre_completo || d.nombre || d.name || codeUpper),
      joinerCode: codeUpper,
    };
  }

  return null;
}

function recordBelongsToUser(
  data: Record<string, any> | undefined,
  uid: string,
  email: string
): boolean {
  if (!data) return false;
  const recUid = clean(data.userId || data.uid);
  const recEmails = [
    norm(data.email),
    norm(data.userEmail),
    norm(data.user_email),
    norm(data.correo_joiner),
    norm(data.correo),
  ].filter(Boolean);

  if (uid && recUid && recUid === uid) return true;
  if (email && recEmails.includes(email)) return true;
  return false;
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
    const uid = clean(user.uid);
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
        return NextResponse.json(
          { error: 'No puedes cederte un ítem a ti misma.' },
          { status: 400 }
        );
      }

      const recipient = resolvedRecipient.email;
      const itemUniqueId = clean(item.idUnico || item.id || '');
      const origen = clean(
        item.origen || (String(item.source || '').toLowerCase() === 'shop' ? 'SHOP' : 'GO')
      ).toUpperCase();

      let productId = '';
      let claimKey = '';
      let slot = clean(item.slot || item.member || '');
      let shopOrderId = '';
      let claimDocId = '';

      if (origen === 'SHOP') {
        const rawOrderId = clean(
          item.shop_order_id || itemUniqueId.replace(/^shop-/, '')
        );
        shopOrderId = rawOrderId;

        const orderSnap = rawOrderId
          ? await db.collection('pedidos').doc(rawOrderId).get()
          : null;
        const ownsPedido = orderSnap?.exists && recordBelongsToUser(orderSnap.data(), uid, email);

        const claimDocIdCandidate = itemUniqueId.startsWith('shop-')
          ? itemUniqueId
          : rawOrderId
          ? `shop-${rawOrderId}`
          : '';
        const claimSnapById = claimDocIdCandidate
          ? await db.collection('claims').doc(claimDocIdCandidate).get()
          : null;
        const claimSnapByRaw = itemUniqueId
          ? await db.collection('claims').doc(itemUniqueId).get()
          : null;

        const matchedClaimSnap =
          claimSnapById?.exists && recordBelongsToUser(claimSnapById.data(), uid, email)
            ? claimSnapById
            : claimSnapByRaw?.exists && recordBelongsToUser(claimSnapByRaw.data(), uid, email)
            ? claimSnapByRaw
            : null;

        if (!ownsPedido && !matchedClaimSnap) {
          return NextResponse.json(
            { error: 'Ese pedido de tienda ya no está en tu cuenta.' },
            { status: 409 }
          );
        }

        if (matchedClaimSnap) {
          claimDocId = matchedClaimSnap.id;
        }
      } else if (origen === 'GO') {
        claimKey = clean(item.claim_key || itemUniqueId);
        productId = claimKey.split('-')[0];
        if (!slot && claimKey.includes('-')) {
          slot = claimKey.slice(productId.length + 1);
        }

        const claimSnap = claimKey
          ? await db.collection('claims').doc(claimKey).get()
          : null;
        const ownsNewClaim =
          claimSnap?.exists && recordBelongsToUser(claimSnap.data(), uid, email);

        let ownsLegacyProduct = false;
        if (productId && slot) {
          const productSnap = await db.collection('productos').doc(productId).get();
          if (productSnap.exists) {
            const rawClaims = parseObject(productSnap.data()?.claims_integrantes);
            const slotValue = rawClaims[slot];
            ownsLegacyProduct =
              typeof slotValue === 'string'
                ? norm(slotValue) === email
                : !!slotValue && Number(slotValue[email] || 0) > 0;
          }
        }

        if (!ownsNewClaim && !ownsLegacyProduct) {
          return NextResponse.json(
            { error: 'Ese claim ya no está a tu nombre.' },
            { status: 409 }
          );
        }

        if (ownsNewClaim && claimSnap) {
          claimDocId = claimSnap.id;
        }
      } else {
        return NextResponse.json({ error: 'Tipo de artículo no válido.' }, { status: 400 });
      }

      const outgoing = await db
        .collection('cesiones_pedidos')
        .where('requester_email', '==', email)
        .get();

      const duplicate = outgoing.docs.some((doc) => {
        const row = doc.data() || {};
        return (
          (row.item_id === itemUniqueId ||
            (claimDocId && row.claim_doc_id === claimDocId)) &&
          row.status === 'PENDIENTE'
        );
      });

      if (duplicate) {
        return NextResponse.json(
          { error: 'Ya tienes una solicitud de cesión pendiente para este artículo.' },
          { status: 409 }
        );
      }

      const id = randomUUID();
      const record = {
        requester_uid: uid,
        requester_email: email,
        requester_name: clean(user.name || email.split('@')[0]),
        recipient_uid: resolvedRecipient.uid || null,
        recipient_email: recipient,
        recipient_name: resolvedRecipient.name,
        recipient_code: resolvedRecipient.joinerCode,
        origen,
        item_id: itemUniqueId,
        claim_doc_id: claimDocId || null,
        shop_order_id: shopOrderId || null,
        claim_key: claimKey || null,
        product_id: productId || null,
        slot: slot || null,
        product_name: clean(
          item.productoNombre || item.producto_nombre || item.itemTitle || 'Artículo'
        ).slice(0, 240),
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
      if (!snap.exists) {
        return NextResponse.json({ error: 'Solicitud no encontrada.' }, { status: 404 });
      }
      const cesion = snap.data() || {};
      if (norm(cesion.requester_email) !== email && clean(cesion.requester_uid) !== uid) {
        return NextResponse.json({ error: 'No autorizado.' }, { status: 403 });
      }
      if (cesion.status !== 'PENDIENTE') {
        return NextResponse.json(
          { error: 'La solicitud ya fue respondida.' },
          { status: 400 }
        );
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

        const isRecipient =
          norm(cesion.recipient_email) === email ||
          (uid && clean(cesion.recipient_uid) === uid);
        if (!isRecipient) throw new Error('NO_AUTORIZADO');
        if (cesion.status !== 'PENDIENTE') throw new Error('SOLICITUD_YA_RESPONDIDA');

        if (!accept) {
          tx.update(ref, { status: 'RECHAZADA', responded_at: now, updated_at: now });
          return;
        }

        const fromEmail = norm(cesion.requester_email);
        const fromUid = clean(cesion.requester_uid);
        const nextCode = clean(cesion.recipient_code || '');

        if (cesion.origen === 'SHOP') {
          const orderRef = cesion.shop_order_id
            ? db.collection('pedidos').doc(String(cesion.shop_order_id))
            : null;
          const claimRef = cesion.claim_doc_id
            ? db.collection('claims').doc(String(cesion.claim_doc_id))
            : null;

          const [orderSnap, claimSnap] = await Promise.all([
            orderRef ? tx.get(orderRef) : Promise.resolve(null),
            claimRef ? tx.get(claimRef) : Promise.resolve(null),
          ]);

          const validOrder =
            orderSnap?.exists && recordBelongsToUser(orderSnap.data(), fromUid, fromEmail);
          const validClaim =
            claimSnap?.exists && recordBelongsToUser(claimSnap.data(), fromUid, fromEmail);

          if (!validOrder && !validClaim) {
            throw new Error('PEDIDO_YA_CAMBIADO');
          }

          if (validOrder && orderRef) {
            tx.update(orderRef, {
              user_email: email,
              correo_joiner: email,
              email,
              userId: uid,
              uid,
              ...(nextCode ? { codigo_joiner: nextCode, joinerCode: nextCode } : {}),
              cedido_desde: fromEmail,
              cedido_en: now,
            });
          }

          if (validClaim && claimRef) {
            tx.update(claimRef, {
              email,
              userEmail: email,
              user_email: email,
              userId: uid,
              uid,
              ...(nextCode ? { joinerCode: nextCode, codigo_joiner: nextCode } : {}),
              cedido_desde: fromEmail,
              cedido_en: now,
            });
          }
        } else {
          const claimRef = cesion.claim_doc_id
            ? db.collection('claims').doc(String(cesion.claim_doc_id))
            : cesion.claim_key
            ? db.collection('claims').doc(String(cesion.claim_key))
            : null;
          const claimSnap = claimRef ? await tx.get(claimRef) : null;
          const validClaim =
            claimSnap?.exists && recordBelongsToUser(claimSnap.data(), fromUid, fromEmail);

          const productRef = cesion.product_id
            ? db.collection('productos').doc(String(cesion.product_id))
            : null;
          const productSnap = productRef ? await tx.get(productRef) : null;

          let validProductSlot = false;
          if (productSnap?.exists && cesion.slot) {
            const claims = parseObject(productSnap.data()?.claims_integrantes);
            const slotData = claims[String(cesion.slot)];
            const qty =
              typeof slotData === 'string'
                ? norm(slotData) === fromEmail
                  ? 1
                  : 0
                : Number(slotData?.[fromEmail] || 0);

            if (qty > 0 && productRef) {
              validProductSlot = true;
              if (typeof slotData === 'string') {
                claims[String(cesion.slot)] = { [email]: qty };
              } else {
                const nextSlot = { ...slotData };
                delete nextSlot[fromEmail];
                nextSlot[email] = Number(nextSlot[email] || 0) + qty;
                claims[String(cesion.slot)] = nextSlot;
              }
              tx.update(productRef, { claims_integrantes: claims, updated_at: now });
            }
          }

          if (!validClaim && !validProductSlot) {
            throw new Error('CLAIM_YA_CAMBIADO');
          }

          if (validClaim && claimRef) {
            tx.update(claimRef, {
              email,
              userEmail: email,
              user_email: email,
              userId: uid,
              uid,
              ...(nextCode ? { joinerCode: nextCode, codigo_joiner: nextCode } : {}),
              cedido_desde: fromEmail,
              cedido_en: now,
            });
          }

          if (cesion.claim_key) {
            const oldTrackRef = db
              .collection('seguimiento_claims')
              .doc(trackingId(String(cesion.claim_key), fromEmail));
            const newTrackRef = db
              .collection('seguimiento_claims')
              .doc(trackingId(String(cesion.claim_key), email));
            const [oldTrackSnap, newTrackSnap] = await Promise.all([
              tx.get(oldTrackRef),
              tx.get(newTrackRef),
            ]);

            if (oldTrackSnap.exists || newTrackSnap.exists) {
              const oldTrack = oldTrackSnap.exists ? oldTrackSnap.data() || {} : {};
              const newTrack = newTrackSnap.exists ? newTrackSnap.data() || {} : {};
              const movedPaid = Math.max(
                0,
                Number(oldTrack.monto_abonado ?? cesion.amount_paid ?? 0)
              );
              const existingPaid = Math.max(0, Number(newTrack.monto_abonado || 0));

              if (oldTrackSnap.exists) {
                tx.set(
                  oldTrackRef,
                  {
                    ...oldTrack,
                    estado_confirmacion: 'Cancelado',
                    cedido_a: email,
                    updated_at: now,
                  },
                  { merge: true }
                );
              }

              tx.set(
                newTrackRef,
                {
                  ...oldTrack,
                  ...newTrack,
                  claim_key: cesion.claim_key,
                  user_email: email,
                  codigo_joiner: nextCode || oldTrack.codigo_joiner || '',
                  integrante: cesion.slot,
                  producto_nombre: cesion.product_name,
                  monto_abonado: existingPaid + movedPaid,
                  estado_pago: oldTrack.estado_pago || cesion.payment_status || 'Sin pagar',
                  estado_confirmacion: 'Confirmado',
                  cedido_desde: fromEmail,
                  updated_at: now,
                },
                { merge: true }
              );
            }
          }
        }

        tx.update(ref, { status: 'ACEPTADA', responded_at: now, updated_at: now });
      });

      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ error: 'Acción no válida.' }, { status: 400 });
  } catch (error: any) {
    const message = error?.message || 'ERROR';
    const status =
      message === 'UNAUTHORIZED' ? 401 : message === 'NO_AUTORIZADO' ? 403 : 400;
    return NextResponse.json({ error: message }, { status });
  }
}
