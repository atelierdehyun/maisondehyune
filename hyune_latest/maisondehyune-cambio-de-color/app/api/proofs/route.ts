import { NextResponse } from 'next/server';
import { randomUUID, createHash, createHmac } from 'crypto';
import { db, requireAdmin, requireUser } from '@/lib/firebaseAdmin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MAX_SIZE = 8 * 1024 * 1024;
const isAllowedFile = (type: string) =>
  !type || type.startsWith('image/') || type === 'application/pdf';

const clean = (value: unknown, max = 160) =>
  String(value ?? '').trim().slice(0, max);

const parseObject = (value: any) => {
  if (value && typeof value === 'object' && !Array.isArray(value)) return value;
  if (typeof value !== 'string' || !value.trim()) return {};
  try {
    const parsed = JSON.parse(value);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? parsed
      : {};
  } catch {
    return {};
  }
};

const sha256 = (value: Buffer | string) =>
  createHash('sha256').update(value).digest('hex');

const hmac = (key: Buffer | string, value: string) =>
  createHmac('sha256', key).update(value).digest();

const awsEncode = (value: string) =>
  encodeURIComponent(value).replace(/[!'()*]/g, (char) =>
    `%${char.charCodeAt(0).toString(16).toUpperCase()}`
  );
function getR2Config() {
  const endpoint = process.env.R2_ENDPOINT;
  const accessKeyId = process.env.R2_ACCESS_KEY_ID;
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY;
  const bucket = process.env.R2_BUCKET_NAME;

  if (!endpoint || !accessKeyId || !secretAccessKey || !bucket) {
    throw new Error('R2_NOT_CONFIGURED');
  }

  return {
    endpoint: endpoint.replace(/\/+$/, ''),
    accessKeyId,
    secretAccessKey,
    bucket,
  };
}

function getObjectUrl(endpoint: string, bucket: string, key: string) {
  const url = new URL(endpoint);
  const basePath = url.pathname.replace(/\/+$/, '');
  const objectPath = `${basePath}/${awsEncode(bucket)}/${key
    .split('/')
    .map(awsEncode)
    .join('/')}`;

  url.pathname = objectPath;
  url.search = '';
  return url;
}

function getSigningKey(secret: string, date: string) {
  const dateKey = hmac(`AWS4${secret}`, date);
  const regionKey = hmac(dateKey, 'auto');
  const serviceKey = hmac(regionKey, 's3');
  return hmac(serviceKey, 'aws4_request');
}
function signRequest(
  method: string,
  url: URL,
  headers: Record<string, string>,
  payloadHash: string,
  accessKeyId: string,
  secretAccessKey: string
) {
  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
  const date = amzDate.slice(0, 8);

  const allHeaders: Record<string, string> = {
    host: url.host,
    ...Object.fromEntries(
      Object.entries(headers).map(([key, value]) => [
        key.toLowerCase(),
        value.trim(),
      ])
    ),
    'x-amz-content-sha256': payloadHash,
    'x-amz-date': amzDate,
  };

  const signedHeaders = Object.keys(allHeaders).sort().join(';');
  const canonicalHeaders = Object.keys(allHeaders)
    .sort()
    .map((key) => `${key}:${allHeaders[key]}\n`)
    .join('');

  const canonicalRequest = [
    method,
    url.pathname,
    '',
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join('\n');

  const credentialScope = `${date}/auto/s3/aws4_request`;
  const stringToSign = [
    'AWS4-HMAC-SHA256',
    amzDate,
    credentialScope,
    sha256(canonicalRequest),
  ].join('\n');

  const signature = createHmac(
    'sha256',
    getSigningKey(secretAccessKey, date)
  )
    .update(stringToSign)
    .digest('hex');

  const authorization =
    `AWS4-HMAC-SHA256 Credential=${accessKeyId}/${credentialScope}, ` +
    `SignedHeaders=${signedHeaders}, Signature=${signature}`;

  return {
    ...headers,
    'x-amz-content-sha256': payloadHash,
    'x-amz-date': amzDate,
    Authorization: authorization,
  };
}
async function uploadToR2(
  key: string,
  bytes: Buffer,
  contentType: string,
  email: string,
  scope: string
) {
  const config = getR2Config();
  const url = getObjectUrl(config.endpoint, config.bucket, key);
  const payloadHash = sha256(bytes);

  const headers = signRequest(
    'PUT',
    url,
    {
      'content-type': contentType || 'image/jpeg',
      'cache-control': 'private, no-store, max-age=0',
      'x-amz-meta-owner': Buffer.from(email).toString('base64'),
      'x-amz-meta-scope': scope,
    },
    payloadHash,
    config.accessKeyId,
    config.secretAccessKey
  );

  const response = await fetch(url.toString(), {
    method: 'PUT',
    headers,
    body: bytes,
  });

  if (!response.ok) {
    const detail = await response.text().catch(() => '');
    throw new Error(`R2_UPLOAD_FAILED: ${response.status} ${detail.slice(0, 300)}`);
  }
}

async function deleteFromR2(key: string) {
  const config = getR2Config();
  const url = getObjectUrl(config.endpoint, config.bucket, key);
  const payloadHash = sha256('');

  const headers = signRequest(
    'DELETE',
    url,
    {},
    payloadHash,
    config.accessKeyId,
    config.secretAccessKey
  );

  const response = await fetch(url.toString(), {
    method: 'DELETE',
    headers,
  });

  if (!response.ok) {
    throw new Error(`R2_DELETE_FAILED: ${response.status}`);
  }
}
function createSignedDownloadUrl(key: string, expiresIn = 600) {
  const config = getR2Config();
  const url = getObjectUrl(config.endpoint, config.bucket, key);

  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
  const date = amzDate.slice(0, 8);
  const credentialScope = `${date}/auto/s3/aws4_request`;

  const query: Record<string, string> = {
    'X-Amz-Algorithm': 'AWS4-HMAC-SHA256',
    'X-Amz-Credential': `${config.accessKeyId}/${credentialScope}`,
    'X-Amz-Date': amzDate,
    'X-Amz-Expires': String(expiresIn),
    'X-Amz-SignedHeaders': 'host',
  };

  const canonicalQuery = Object.entries(query)
    .map(([key, value]) => [awsEncode(key), awsEncode(value)] as const)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, value]) => `${key}=${value}`)
    .join('&');

  const canonicalRequest = [
    'GET',
    url.pathname,
    canonicalQuery,
    `host:${url.host}\n`,
    'host',
    'UNSIGNED-PAYLOAD',
  ].join('\n');

  const stringToSign = [
    'AWS4-HMAC-SHA256',
    amzDate,
    credentialScope,
    sha256(canonicalRequest),
  ].join('\n');

  const signature = createHmac(
    'sha256',
    getSigningKey(config.secretAccessKey, date)
  )
    .update(stringToSign)
    .digest('hex');

  url.search = `${canonicalQuery}&X-Amz-Signature=${signature}`;
  return url.toString();
}

function getExtension(type: string) {
  if (type === 'image/png') return 'png';
  if (type === 'image/webp') return 'webp';
  if (type === 'application/pdf') return 'pdf';
  return 'jpg';
}
export async function POST(request: Request) {
  let uploadedKey = '';

  try {
    const user = await requireUser(request);
    const email = clean(user.email, 180).toLowerCase();

    if (!email) throw new Error('UNAUTHORIZED');

    const form = await request.formData();
    const file = form.get('file');

    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: 'Selecciona un comprobante.' },
        { status: 400 }
      );
    }

    if (file.size <= 0 || file.size > MAX_SIZE) {
      return NextResponse.json(
        { error: 'El archivo debe pesar hasta 8 MB.' },
        { status: 413 }
      );
    }

    if (!isAllowedFile(file.type)) {
      return NextResponse.json(
        { error: 'Usa JPG, PNG, WebP o PDF.' },
        { status: 415 }
      );
    }

        const scope = clean(form.get('scope'), 12).toUpperCase();
    const safeScope = ['GO', 'SHOP', 'MIXTO'].includes(scope) ? scope : 'GO';
    const goTitle = clean(form.get('goTitle'), 600);
    const payerName = clean(form.get('payerName'), 160);
    const paymentDate = clean(form.get('paymentDate'), 10);
    const reference = clean(form.get('reference'), 100).trim();
    const lateFee = Math.round(Number(form.get('lateFee') || 0) * 100) / 100;
    const amount = Math.round(Number(form.get('amount')) * 100) / 100;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(paymentDate)) return NextResponse.json({ error: 'La fecha real de transferencia no es válida.' }, { status: 400 });
    if (!reference) return NextResponse.json({ error: 'Ingresa el número de comprobante.' }, { status: 400 });
    if (!Number.isFinite(lateFee) || lateFee < 0) return NextResponse.json({ error: 'La mora indicada no es válida.' }, { status: 400 });
    const previousProofs = await db.collection('comprobantes_pago').where('owner_email', '==', email).get();
    const duplicate = previousProofs.docs.find((doc) => {
      const data = doc.data() || {};
      const legacyTitle = clean(data.go_title, 600).toLowerCase();
      return clean(data.status, 40).toLowerCase() !== 'rechazado' && (
        clean(data.reference, 100).trim().toLowerCase() === reference.toLowerCase() ||
        legacyTitle.includes(`ref: ${reference.toLowerCase()}`)
      );
    });
    if (duplicate) return NextResponse.json({ error: `El comprobante ${reference} ya fue registrado.` }, { status: 409 });
    let itemsDetalle: any[] = [];
    try {
      const rawItems = String(form.get('itemsDetalle') || '');
      if (rawItems) {
        const parsed = JSON.parse(rawItems);
        if (Array.isArray(parsed)) itemsDetalle = parsed.slice(0, 50);
      }
    } catch {}


    if (!Number.isFinite(amount) || amount <= 0) {
      return NextResponse.json(
        { error: 'Indica un importe de abono válido.' },
        { status: 400 }
      );
    }
    if (!itemsDetalle.length) return NextResponse.json({ error: 'Selecciona los artículos que estás pagando.' }, { status: 400 });
    const idsDetalle = new Set<string>();
    let sumaPrincipal = 0;
    let sumaMora = 0;
    for (const item of itemsDetalle) {
      const itemId = clean(item.idUnico, 220);
      const origen = clean(item.origen, 12).toUpperCase();
      const principal = Math.round(Number(item.monto || 0) * 100) / 100;
      const moraItem = Math.round(Number(item.mora || 0) * 100) / 100;
      if (!itemId || !['GO', 'SHOP'].includes(origen) || !Number.isFinite(principal) || principal <= 0 || !Number.isFinite(moraItem) || moraItem < 0 || idsDetalle.has(itemId)) {
        return NextResponse.json({ error: 'La distribución de artículos contiene datos inválidos o repetidos.' }, { status: 400 });
      }
      idsDetalle.add(itemId);
      sumaPrincipal = Math.round((sumaPrincipal + principal) * 100) / 100;
      sumaMora = Math.round((sumaMora + moraItem) * 100) / 100;
    }
    if (Math.abs(sumaMora - lateFee) > 0.01 || Math.abs(sumaPrincipal + sumaMora - amount) > 0.01) {
      return NextResponse.json({ error: 'El total del comprobante no coincide con los abonos y la mora.' }, { status: 400 });
    }

    // Never trust item ownership or balances supplied by the browser.
    // Recalculate them from Firestore before accepting a proof for review.
    for (const item of itemsDetalle) {
      const principal = Math.round(Number(item.monto || 0) * 100) / 100;
      const itemOrigin = clean(item.origen, 12).toUpperCase();
      if (itemOrigin === 'SHOP') {
        const orderId = clean(item.idUnico, 220).replace(/^shop-/, '');
        if (!/^\d+$/.test(orderId)) return NextResponse.json({ error: 'Pedido Shop inválido.' }, { status: 400 });
        const orderSnap = await db.collection('pedidos').doc(orderId).get();
        if (!orderSnap.exists) return NextResponse.json({ error: 'No encontramos uno de los pedidos seleccionados.' }, { status: 404 });
        const order = orderSnap.data() || {};
        if (clean(order.user_email, 180).toLowerCase() !== email || String(order.tipo_servicio || '').toUpperCase() !== 'SHOP' || order.estado_confirmacion === 'Cancelado') {
          return NextResponse.json({ error: 'Uno de los pedidos seleccionados no pertenece a tu cuenta.' }, { status: 403 });
        }
        const due = Math.max(0, Math.round((Number(order.total_pagar || 0) - Number(order.monto_abonado || 0)) * 100) / 100);
        if (principal > due + 0.005) return NextResponse.json({ error: 'El abono supera el saldo pendiente de un pedido Shop.' }, { status: 409 });
      } else {
        const claimKey = clean(item.claimKey, 220);
        const match = claimKey.match(/^(\d+)-(.+)$/);
        if (!match || !clean(item.slot, 100)) return NextResponse.json({ error: 'Claim GO inválido.' }, { status: 400 });
        const [, productId, slot] = match;
        if (slot !== clean(item.slot, 100)) return NextResponse.json({ error: 'El integrante del claim no coincide.' }, { status: 400 });
        const productSnap = await db.collection('productos').doc(productId).get();
        if (!productSnap.exists) return NextResponse.json({ error: 'No encontramos uno de los artículos GO.' }, { status: 404 });
        const product = productSnap.data() || {};
        const claims = parseObject(product.claims_integrantes);
        const slotValue = claims[slot];
        const quantity = typeof slotValue === 'string' ? (slotValue.trim().toLowerCase() === email ? 1 : 0) : Number(slotValue?.[email] || 0);
        if (quantity <= 0) return NextResponse.json({ error: 'Uno de los claims seleccionados ya no pertenece a tu cuenta.' }, { status: 403 });
        const trackingId = `${claimKey}-${Buffer.from(email).toString('base64url')}`;
        const trackingSnap = await db.collection('seguimiento_claims').doc(trackingId).get();
        const tracking = trackingSnap.exists ? trackingSnap.data() || {} : {};
        if (tracking.estado_confirmacion === 'Cancelado' || tracking.estado_pago === 'Pagado') return NextResponse.json({ error: 'Uno de los claims ya está cancelado o pagado.' }, { status: 409 });
        const due = Math.max(0, Math.round((Number(product.precio || 0) * quantity - Number(tracking.monto_abonado || 0)) * 100) / 100);
        if (principal > due + 0.005) return NextResponse.json({ error: 'El abono supera el saldo pendiente de un claim GO.' }, { status: 409 });
      }
    }

    const id = randomUUID();
    const extension = getExtension(file.type);
    const safeUid = String(user.uid).replace(/[^a-zA-Z0-9_-]/g, '');
    const storagePath = `payment-proofs/${safeUid}/${id}.${extension}`;
    const bytes = Buffer.from(await file.arrayBuffer());

    await uploadToR2(storagePath, bytes, file.type || 'image/jpeg', email, safeScope);
    uploadedKey = storagePath;

        const record = {
      owner_email: email,
      payer_name: payerName || null,
      payment_date: paymentDate,
      reference,
      late_fee: lateFee,
      scope: safeScope,
      go_title: goTitle || null,
      items_detalle: itemsDetalle,
      amount,

      currency: 'USD',
      storage_path: storagePath,
      storage_provider: 'r2',
      file_name: clean(file.name, 180),
      mime_type: file.type || 'image/jpeg',
      size_bytes: file.size,
      status: 'Pendiente de revisión',
      created_at: new Date().toISOString(),
    };

    // Bloqueo global por referencia: evita reutilizar el mismo comprobante
    // entre cuentas y dobles envíos simultáneos.
    const referenceKey = sha256(reference.toLowerCase());
    const referenceRef = db.collection('payment_proof_references').doc(referenceKey);
    const proofRef = db.collection('comprobantes_pago').doc(id);
    await db.runTransaction(async (transaction) => {
      const lock = await transaction.get(referenceRef);
      if (lock.exists) throw new Error('DUPLICATE_PAYMENT_REFERENCE');
      transaction.create(referenceRef, {
        owner_email: email,
        reference,
        proof_id: id,
        created_at: record.created_at,
      });
      transaction.create(proofRef, record);
    });

    return NextResponse.json(
      { ok: true, id, status: record.status },
      { status: 201 }
    );
  } catch (error: any) {
    if (uploadedKey) {
      try {
        await deleteFromR2(uploadedKey);
      } catch {}
    }
    const message = error?.message || 'ERROR';
    const status = message === 'UNAUTHORIZED' ? 401 : message === 'R2_NOT_CONFIGURED' ? 503 : message === 'DUPLICATE_PAYMENT_REFERENCE' ? 409 : 500;
    return NextResponse.json(
      {
        error:
          message === 'R2_NOT_CONFIGURED'
            ? 'Cloudflare R2 no está configurado en el servidor.'
            : message === 'DUPLICATE_PAYMENT_REFERENCE'
              ? `El comprobante ${reference} ya fue registrado.`
              : message,
      },
      { status }
    );
  }
}
export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const id = clean(url.searchParams.get('id'), 100);

    if (!id) {
      return NextResponse.json(
        { error: 'Falta el identificador del comprobante.' },
        { status: 400 }
      );
    }

    const token = request.headers.get('authorization') || '';
    let email = '';
    let isAdmin = false;

    if (token) {
      try {
        const admin = await requireAdmin(request);
        email = clean(admin.email, 180).toLowerCase();
        isAdmin = true;
      } catch {
        const user = await requireUser(request);
        email = clean(user.email, 180).toLowerCase();
      }
    } else {
      const user = await requireUser(request);
      email = clean(user.email, 180).toLowerCase();
    }

    const ref = db.collection('comprobantes_pago').doc(id);
    const snap = await ref.get();

    if (!snap.exists) {
      return NextResponse.json(
        { error: 'Comprobante no encontrado.' },
        { status: 404 }
      );
    }

    const record = snap.data() || {};

    if (!isAdmin && clean(record.owner_email, 180).toLowerCase() !== email) {
      return NextResponse.json({ error: 'FORBIDDEN' }, { status: 403 });
    }

    if (record.storage_provider !== 'r2' || !record.storage_path) {
      return NextResponse.json(
        { error: 'Este comprobante todavía no está almacenado en R2.' },
        { status: 409 }
      );
    }

    const signedUrl = createSignedDownloadUrl(String(record.storage_path), 600);

    return NextResponse.json(
      { url: signedUrl, expires_in_seconds: 600 },
      { headers: { 'Cache-Control': 'private, no-store' } }
    );
  } catch (error: any) {
    const message = error?.message || 'ERROR';
    const status = message === 'UNAUTHORIZED' ? 401 : message === 'R2_NOT_CONFIGURED' ? 503 : 403;
    return NextResponse.json(
      {
        error:
          message === 'R2_NOT_CONFIGURED'
            ? 'Cloudflare R2 no está configurado en el servidor.'
            : message,
      },
      { status }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const admin = await requireAdmin(request);
    const body = await request.json();
    const id = clean(body.id, 100);
    const status = clean(body.status, 40);
    if (!id || !['Verificado', 'Rechazado'].includes(status)) {
      return NextResponse.json({ error: 'Estado de comprobante no válido.' }, { status: 400 });
    }

    const proofRef = db.collection('comprobantes_pago').doc(id);
    const operationRef = db.collection('operaciones_pagos').doc(`proof-${id}-${status.toLowerCase()}`);
    const now = new Date().toISOString();
    const reviewer = clean(admin.email, 180).toLowerCase();
    const requested = Array.isArray(body.allocations) ? body.allocations.slice(0, 100) : [];

    await db.runTransaction(async (tx) => {
      const proofSnap = await tx.get(proofRef);
      if (!proofSnap.exists) throw new Error('COMPROBANTE_NO_ENCONTRADO');
      const proof = proofSnap.data() || {};
      const currentStatus = clean(proof.status, 40);
      const isCredited = !!proof.credited_at;
      const owner = clean(proof.owner_email, 180).toLowerCase();
      const principal = Math.round((Number(proof.amount || 0) - Number(proof.late_fee || 0)) * 100) / 100;

      if (status === 'Verificado' && currentStatus === 'Verificado' && isCredited) return;
      if (status === 'Verificado' && !!proof.reversed_at) throw new Error('COMPROBANTE_REVERSADO_NO_REACTIVABLE');
      if (status === 'Rechazado' && currentStatus === 'Rechazado' && (!isCredited || !!proof.reversed_at)) return;

      // Approval requires an explicit allocation chosen in the admin UI.
      // The server re-reads each order/claim and recalculates its due balance.
      if (status === 'Verificado' && !isCredited) {
        if (principal < 0 || !requested.length) {
          throw new Error('ASIGNACION_REQUERIDA: selecciona los artículos a los que se aplicará el pago.');
        }
        const normalized = requested.map((a: any) => ({
          origin: clean(a.origin, 12).toUpperCase(),
          orderId: clean(a.orderId, 220).replace(/^shop-/, ''),
          claimKey: clean(a.claimKey, 220),
          slot: clean(a.slot, 100),
          amount: Math.round(Number(a.amount || 0) * 100) / 100,
        }));
        const seen = new Set<string>();
        let allocated = 0;
        const refs: any[] = [];
        const meta: any[] = [];
        for (const a of normalized) {
          const key = a.origin === 'SHOP' ? `SHOP:${a.orderId}` : `GO:${a.claimKey}:${a.slot}`;
          if (!['SHOP', 'GO'].includes(a.origin) || !a.amount || a.amount < 0 || seen.has(key)) throw new Error('DISTRIBUCION_INVALIDA');
          seen.add(key);
          allocated = Math.round((allocated + a.amount) * 100) / 100;
          if (a.origin === 'SHOP') {
            if (!/^\d+$/.test(a.orderId)) throw new Error('PEDIDO_INVALIDO');
            const ref = db.collection('pedidos').doc(a.orderId);
            refs.push(ref);
            meta.push({ ...a, ref, key });
          } else {
            const match = a.claimKey.match(/^(\d+)-(.+)$/);
            if (!match || match[2] !== a.slot) throw new Error('CLAIM_INVALIDO');
            const productRef = db.collection('productos').doc(match[1]);
            const trackRef = db.collection('seguimiento_claims').doc(`${a.claimKey}-${Buffer.from(owner).toString('base64url')}`);
            refs.push(productRef, trackRef);
            meta.push({ ...a, productRef, trackRef, productId: match[1], key });
          }
        }
        if (allocated > principal + 0.005 || Math.abs(allocated - principal) > 0.01) {
          throw new Error('DISTRIBUCION_NO_COINCIDE: la suma asignada debe coincidir con el principal del comprobante.');
        }
        const snapshots = refs.length ? await tx.getAll(...refs) : [];
        const snapByPath = new Map(snapshots.map((snap: any) => [snap.ref.path, snap]));
        const ledger: any[] = [];
        for (const a of meta) {
          if (a.origin === 'SHOP') {
            const snap: any = snapByPath.get(a.ref.path);
            if (!snap?.exists) throw new Error('PEDIDO_NO_ENCONTRADO');
            const order = snap.data() || {};
            if (clean(order.user_email, 180).toLowerCase() !== owner || String(order.tipo_servicio || '').toUpperCase() !== 'SHOP' || order.estado_confirmacion === 'Cancelado') throw new Error('PEDIDO_NO_PERTENECE');
            const current = Math.round(Number(order.monto_abonado || 0) * 100) / 100;
            const total = Math.round(Number(order.total_pagar || 0) * 100) / 100;
            const due = Math.max(0, Math.round((total - current) * 100) / 100);
            if (a.amount > due + 0.005) throw new Error('ABONO_SUPERA_SALDO_SHOP');
            const next = Math.round((current + a.amount) * 100) / 100;
            tx.set(a.ref, { monto_abonado: next, estado_pago: next + 0.005 >= total ? 'Pagado' : 'Abonado', ...(next + 0.005 >= total ? { fecha_pago: clean(proof.payment_date, 10) || now.slice(0, 10) } : {}) }, { merge: true });
            ledger.push({ key: a.key, origin: 'SHOP', orderId: a.orderId, amount: a.amount });
          } else {
            const productSnap: any = snapByPath.get(a.productRef.path);
            const trackSnap: any = snapByPath.get(a.trackRef.path);
            if (!productSnap?.exists) throw new Error('PRODUCTO_GO_NO_ENCONTRADO');
            const product = productSnap.data() || {};
            const claims = parseObject(product.claims_integrantes);
            const raw = claims[a.slot];
            const qty = typeof raw === 'string' ? (raw.trim().toLowerCase() === owner ? 1 : 0) : Number(raw?.[owner] || 0);
            if (qty <= 0) throw new Error('CLAIM_NO_PERTENECE');
            const tracking = trackSnap?.exists ? trackSnap.data() || {} : {};
            if (tracking.estado_confirmacion === 'Cancelado' || tracking.estado_pago === 'Pagado') throw new Error('CLAIM_NO_PAGABLE');
            const current = Math.round(Number(tracking.monto_abonado || 0) * 100) / 100;
            const total = Math.round(Number(product.precio || 0) * qty * 100) / 100;
            const due = Math.max(0, Math.round((total - current) * 100) / 100);
            if (a.amount > due + 0.005) throw new Error('ABONO_SUPERA_SALDO_GO');
            const next = Math.round((current + a.amount) * 100) / 100;
            tx.set(a.trackRef, { claim_key: a.claimKey, user_email: owner, integrante: a.slot, producto_nombre: product.nombre_producto || '', monto_abonado: next, estado_pago: next + 0.005 >= total ? 'Pagado' : 'Abonado', ...(next + 0.005 >= total ? { fecha_pago: clean(proof.payment_date, 10) || now.slice(0, 10) } : {}) }, { merge: true });
            ledger.push({ key: a.key, origin: 'GO', claimKey: a.claimKey, slot: a.slot, amount: a.amount });
          }
        }
        tx.set(proofRef, { status, reviewed_at: now, reviewed_by: reviewer, credited_at: now, credited_allocations: ledger, credited_principal: allocated, reversed_at: null }, { merge: true });
        tx.set(operationRef, { scope: proof.scope || 'MIXTO', joiner_email: owner, amount: Number(proof.amount || 0), principal: allocated, late_fee: Number(proof.late_fee || 0), currency: 'USD', method: 'Transferencia (Comprobante)', reference: proof.reference || proof.file_name || id, proof_id: id, proof_status: 'verified', payment_date: proof.payment_date || null, created_at: now, created_by: reviewer }, { merge: false });
        return;
      }

      // A reversal is a compensating ledger entry. It never deletes the original payment.
      if (status === 'Rechazado' && isCredited) {
        const ledger = Array.isArray(proof.credited_allocations) ? proof.credited_allocations : [];
        if (!ledger.length) throw new Error('REVERSA_NO_DISPONIBLE: este comprobante no tiene detalle de acreditación verificable.');
        const refs: any[] = [];
        const meta: any[] = [];
        for (const a of ledger) {
          if (a.origin === 'SHOP') {
            const ref = db.collection('pedidos').doc(String(a.orderId)); refs.push(ref); meta.push({ ...a, ref });
          } else if (a.origin === 'GO') {
            const ref = db.collection('seguimiento_claims').doc(`${a.claimKey}-${Buffer.from(owner).toString('base64url')}`);
            const productRef = db.collection('productos').doc(String(a.claimKey).split('-')[0]);
            refs.push(ref, productRef); meta.push({ ...a, ref, productRef });
          } else throw new Error('LEDGER_INVALIDO');
        }
        const snaps = refs.length ? await tx.getAll(...refs) : [];
        const byPath = new Map(snaps.map((snap: any) => [snap.ref.path, snap]));
        // If a GO claim was ceded after this payment, reverse the credit on the
        // current holder's tracking document, not on the former owner's archive.
        const redirected: any[] = [];
        for (const a of meta) {
          if (a.origin !== 'GO') continue;
          const oldSnap: any = byPath.get(a.ref.path);
          const oldData = oldSnap?.exists ? oldSnap.data() || {} : {};
          const currentHolder = clean(oldData.cedido_a, 180).toLowerCase();
          if (currentHolder) {
            const targetRef = db.collection('seguimiento_claims').doc(`${a.claimKey}-${Buffer.from(currentHolder).toString('base64url')}`);
            redirected.push({ ...a, ref: targetRef, holder: currentHolder });
          }
        }
        const redirectedSnaps = redirected.length ? await tx.getAll(...redirected.map((a) => a.ref)) : [];
        const redirectedByPath = new Map(redirectedSnaps.map((snap: any) => [snap.ref.path, snap]));
        for (const a of meta) {
          const redirect = redirected.find((r) => r.key === a.key && r.claimKey === a.claimKey && r.slot === a.slot);
          const targetRef = redirect?.ref || a.ref;
          const snap: any = redirect ? redirectedByPath.get(targetRef.path) : byPath.get(a.ref.path);
          if (!snap?.exists) throw new Error('ITEM_PARA_REVERSA_NO_ENCONTRADO');
          const data = snap.data() || {};
          const current = Math.round(Number(data.monto_abonado || 0) * 100) / 100;
          const amount = Math.round(Number(a.amount || 0) * 100) / 100;
          if (amount <= 0 || current + 0.005 < amount) throw new Error('SALDO_CAMBIO_NO_SE_PUEDE_REVERSAR');
          const next = Math.max(0, Math.round((current - amount) * 100) / 100);
          let total = Number(data.total_pagar || 0);
          if (a.origin === 'GO') {
            const productSnap: any = byPath.get(a.productRef.path);
            const product = productSnap?.exists ? productSnap.data() || {} : {};
            const claims = parseObject(product.claims_integrantes);
            const holder = redirect?.holder || owner;
            const raw = claims[a.slot];
            const qty = typeof raw === 'string' ? (raw.trim().toLowerCase() === holder ? 1 : 0) : Number(raw?.[holder] || 0);
            total = Number(product.precio || 0) * qty;
          }
          tx.set(targetRef, { monto_abonado: next, estado_pago: next <= 0 ? 'Sin pagar' : next + 0.005 >= total ? 'Pagado' : 'Abonado', ...(next <= 0 ? { fecha_pago: null } : {}) }, { merge: true });
        }
        tx.set(proofRef, { status: 'Rechazado', reviewed_at: now, reviewed_by: reviewer, reversed_at: now, reversed_by: reviewer }, { merge: true });
        const reversalRef = db.collection('operaciones_pagos').doc(`reversal-${id}`);
        tx.set(reversalRef, { scope: proof.scope || 'MIXTO', joiner_email: owner, amount: -Number(proof.amount || 0), principal: -Number(proof.credited_principal || 0), currency: 'USD', method: 'Reversión de comprobante', reference: proof.reference || id, proof_id: id, proof_status: 'reversed', created_at: now, created_by: reviewer, note: `Reversión compensatoria del comprobante ${id}` }, { merge: false });
        return;
      }

      tx.set(proofRef, { status, reviewed_at: now, reviewed_by: reviewer }, { merge: true });
    });
    return NextResponse.json({ ok: true, id, status });
  } catch (error: any) {
    const message = error?.message || 'ERROR';
    const status = message === 'UNAUTHORIZED' ? 401 : message === 'COMPROBANTE_NO_ENCONTRADO' ? 404 : message.startsWith('DISTRIBUCION') || message.includes('INVALID') ? 400 : 409;
    return NextResponse.json({ error: message }, { status });
  }
}

export async function DELETE(request: Request) {
  try {
    await requireAdmin(request);
    const url = new URL(request.url);
    const body = await request.json().catch(() => ({}));
    const rawIds = Array.isArray(body.ids) ? body.ids : [body.id || url.searchParams.get('id')];
    const ids = [...new Set(rawIds.map((value: any) => clean(value, 100)).filter(Boolean))].slice(0, 100);
    if (!ids.length) return NextResponse.json({ error: 'Falta el identificador del comprobante.' }, { status: 400 });
    let deleted = 0;
    for (const id of ids) {
      const ref = db.collection('comprobantes_pago').doc(id);
      const snap = await ref.get();
      if (!snap.exists) continue;
      const record = snap.data() || {};
      if (record.storage_provider === 'r2' && record.storage_path) await deleteFromR2(String(record.storage_path));
      const owner = clean(record.owner_email, 180).toLowerCase();
      const reference = clean(record.reference, 100).toLowerCase();
      if (owner && reference) {
        const referenceKey = sha256(reference);
        const referenceRef = db.collection('payment_proof_references').doc(referenceKey);
        const lockSnap = await referenceRef.get();
        if (lockSnap.exists && clean(lockSnap.data()?.proof_id, 100) === id) await referenceRef.delete();
      }
      await ref.delete();
      deleted++;
    }
    return NextResponse.json({ ok: true, deleted });
  } catch (error: any) {
    const message = error?.message || 'ERROR';
    return NextResponse.json({ error: message }, { status: message === 'UNAUTHORIZED' ? 401 : 403 });
  }
}
