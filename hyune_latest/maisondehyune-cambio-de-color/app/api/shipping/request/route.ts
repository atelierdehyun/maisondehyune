import { NextResponse } from 'next/server';
import { db, requireUser } from '@/lib/firebaseAdmin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const clean = (v: unknown, max = 500) => String(v ?? '').trim().slice(0, max);
const fees: Record<string, number> = { 'Quito ($3.50)': 3.5, 'Provincias ($6.50)': 6.5, 'Selva o Galápagos ($7.50)': 7.5 };

export async function POST(request: Request) {
  try {
    const user = await requireUser(request);
    const email = clean(user.email, 180).toLowerCase();
    const body = await request.json();
    const zone = clean(body.metodo_envio, 80);
    const companion = clean(body.companera_email, 180).toLowerCase();
    const shared = body.tipo_servicio === 'COMPARTIDO';
    const links = Array.isArray(body.warehouse_links) ? body.warehouse_links : [];
    if (!email.includes('@') || !(zone in fees) || (shared && (!companion.includes('@') || companion === email))) {
      return NextResponse.json({ error: 'Datos de envío inválidos.' }, { status: 400 });
    }
    if (!links.length || links.length > 100) return NextResponse.json({ error: 'Selecciona artículos internos registrados en almacén.' }, { status: 400 });
    const companionProfile = shared ? await db.collection('perfiles_joiners').where('user_email', '==', companion).limit(1).get() : null;
    if (shared && companionProfile?.empty) return NextResponse.json({ error: 'La compañera no tiene una cuenta joiner válida.' }, { status: 404 });

    const requestRef = db.collection('solicitudes_envio').doc();
    const now = new Date().toISOString();
    const uniqueLinks = Array.from(new Map(links.map((x: any) => [`${clean(x.source, 10)}:${clean(x.orderId || x.claimKey, 180)}`, x])).values()) as any[];
    const receiptRefs: FirebaseFirestore.DocumentReference[] = [];
    const receiptData: any[] = [];
    for (const link of uniqueLinks) {
      const source = clean(link.source, 10).toUpperCase();
      const token = source === 'SHOP' ? clean(link.orderId, 120) : clean(link.claimKey, 180);
      if (!['SHOP', 'GO'].includes(source) || !token) return NextResponse.json({ error: 'Referencia de artículo inválida.' }, { status: 400 });
      const query = source === 'SHOP'
        ? db.collection('warehouse_receipts').where('joiner_email', '==', email).where('order_id', '==', token)
        : db.collection('warehouse_receipts').where('joiner_email', '==', email).where('claim_key', '==', token);
      const snap = await query.get();
      if (snap.empty) return NextResponse.json({ error: `No encontramos la recepción en almacén de ${token}. Pide a administración que registre su llegada.` }, { status: 409 });
      snap.docs.forEach((doc) => { receiptRefs.push(doc.ref); receiptData.push(doc.data()); });
    }
    if (receiptRefs.length > 200) return NextResponse.json({ error: 'La selección supera el límite permitido.' }, { status: 400 });

    await db.runTransaction(async (tx) => {
      const fresh = await tx.getAll(...receiptRefs);
      for (const snap of fresh) {
        if (!snap.exists) throw new Error('RECEIPT_NOT_FOUND');
        const row: any = snap.data();
        if (String(row.joiner_email).toLowerCase() !== email) throw new Error('RECEIPT_NOT_OWNED');
        if (row.status !== 'En almacén') throw new Error(row.status === 'Abandonado' ? 'RECEIPT_ABANDONED' : 'RECEIPT_UNAVAILABLE');
        if (row.shipping_request_id) throw new Error('RECEIPT_ALREADY_RESERVED');
        const age = Math.floor((Date.now() - new Date(row.received_at).getTime()) / 86400000);
        if (!Number.isFinite(age) || age >= 30) throw new Error('RECEIPT_ABANDONED');
      }
      const requestData = {
        user_email: email, companera_email: shared ? companion : null,
        tipo_servicio: shared ? 'COMPARTIDO' : 'CONSOLIDADO',
        nombre_completo: clean(body.nombre_completo, 180), instagram: clean(body.instagram, 100),
        telefono: clean(body.telefono, 80), ciudad: clean(body.ciudad, 120), direccion: clean(body.direccion, 500),
        metodo_envio: zone, costo_envio: fees[zone], tarifa_aplicada: fees[zone],
        zona_envio: zone.split(' ')[0], comprobante_envio_url: clean(body.comprobante_envio_url, 1000),
        notas_entrega: clean(body.notas_entrega, 1000), articulos_incluidos: clean(body.articulos_incluidos, 5000),
        warehouse_receipt_ids: fresh.map((snap) => snap.id),
        estado_despacho: shared ? 'Esperando aceptación de compañera' : 'Por revisar',
        estado_pago: 'Pendiente', created_at: now, updated_at: now,
      };
      tx.create(requestRef, requestData);
      fresh.forEach((snap) => tx.update(snap.ref, { shipping_request_id: requestRef.id, shipping_status: shared ? 'Esperando aceptación' : 'Solicitado', updated_at: now }));
      const notification = db.collection('notificaciones_joiners').doc();
      if (shared) tx.create(notification, { user_email: companion, tipo: 'shipping_invitation', titulo: 'Invitación a envío compartido', mensaje: `${clean(body.nombre_completo, 100)} te invitó a compartir un envío.`, entity_id: requestRef.id, created_at: now, leida: false });
      else tx.create(notification, { user_email: email, tipo: 'shipping_requested', titulo: 'Solicitud de envío recibida', mensaje: 'Tu solicitud de envío quedó pendiente de revisión.', entity_id: requestRef.id, created_at: now, leida: false });
      const audit = db.collection('audit_log').doc();
      tx.create(audit, { action: 'shipping_request_created', entity: 'solicitudes_envio', entity_id: requestRef.id, actor: email, warehouse_receipt_ids: fresh.map((snap) => snap.id), created_at: now });
    });
    return NextResponse.json({ ok: true, id: requestRef.id, fee: fees[zone] }, { status: 201 });
  } catch (error: any) {
    const message = error?.message || 'ERROR';
    const status = message === 'UNAUTHORIZED' ? 401 : ['RECEIPT_ABANDONED', 'RECEIPT_ALREADY_RESERVED', 'RECEIPT_UNAVAILABLE'].includes(message) ? 409 : 400;
    const friendly: Record<string, string> = { RECEIPT_ABANDONED: 'Uno de los artículos alcanzó 30 días y está abandonado. No se puede enviar.', RECEIPT_ALREADY_RESERVED: 'Uno de los artículos ya está incluido en otra solicitud de envío.', RECEIPT_UNAVAILABLE: 'Uno de los artículos ya no está disponible en almacén.', RECEIPT_NOT_OWNED: 'Uno de los artículos no pertenece a tu cuenta.' };
    return NextResponse.json({ error: friendly[message] || message }, { status });
  }
}

export async function PATCH(request: Request) {
  try {
    const user = await requireUser(request);
    const email = clean(user.email, 180).toLowerCase();
    const body = await request.json();
    const id = clean(body.id, 150);
    const decision = clean(body.decision, 20).toUpperCase();
    if (!id || !['ACCEPT', 'REJECT'].includes(decision)) return NextResponse.json({ error: 'Solicitud inválida.' }, { status: 400 });
    const requestRef = db.collection('solicitudes_envio').doc(id);
    const now = new Date().toISOString();
    await db.runTransaction(async (tx) => {
      const snap = await tx.get(requestRef);
      if (!snap.exists) throw new Error('REQUEST_NOT_FOUND');
      const row: any = snap.data();
      if (String(row.companera_email || '').toLowerCase() !== email) throw new Error('FORBIDDEN');
      if (row.tipo_servicio !== 'COMPARTIDO' || row.estado_despacho !== 'Esperando aceptación de compañera') throw new Error('REQUEST_CLOSED');
      const ids = Array.isArray(row.warehouse_receipt_ids) ? row.warehouse_receipt_ids : [];
      const refs = ids.map((receiptId: string) => db.collection('warehouse_receipts').doc(String(receiptId)));
      const receipts = refs.length ? await tx.getAll(...refs) : [];
      if (decision === 'ACCEPT') {
        for (const receipt of receipts) if (!receipt.exists || receipt.get('status') !== 'En almacén' || receipt.get('shipping_request_id') !== id) throw new Error('RECEIPT_UNAVAILABLE');
        tx.update(requestRef, { estado_despacho: 'Por revisar', companera_acepto: true, accepted_at: now, updated_at: now });
      } else {
        tx.update(requestRef, { estado_despacho: 'Rechazado por compañera', companera_acepto: false, rejected_at: now, updated_at: now });
        receipts.forEach((receipt) => { if (receipt.exists && receipt.get('shipping_request_id') === id) tx.update(receipt.ref, { shipping_request_id: null, shipping_status: null, updated_at: now }); });
      }
      const ownerNotification = db.collection('notificaciones_joiners').doc();
      tx.create(ownerNotification, { user_email: row.user_email, tipo: decision === 'ACCEPT' ? 'shipping_accepted' : 'shipping_rejected', titulo: decision === 'ACCEPT' ? 'Envío compartido aceptado' : 'Envío compartido rechazado', mensaje: decision === 'ACCEPT' ? 'Tu compañera aceptó el envío. Pasará a revisión administrativa.' : 'Tu compañera rechazó el envío compartido. Los artículos quedaron liberados.', entity_id: id, created_at: now, leida: false });
      const audit = db.collection('audit_log').doc();
      tx.create(audit, { action: decision === 'ACCEPT' ? 'shipping_shared_accepted' : 'shipping_shared_rejected', entity: 'solicitudes_envio', entity_id: id, actor: email, created_at: now });
    });
    return NextResponse.json({ ok: true });
  } catch (error: any) {
    const message = error?.message || 'ERROR';
    const status = message === 'UNAUTHORIZED' ? 401 : message === 'FORBIDDEN' ? 403 : message === 'REQUEST_NOT_FOUND' ? 404 : 409;
    return NextResponse.json({ error: message }, { status });
  }
}
