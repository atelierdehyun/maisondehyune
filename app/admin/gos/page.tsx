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

const roundMoney = (val: unknown) => Math.round(Number(val || 0) * 100) / 100;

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
    const lateFee = roundMoney(form.get('lateFee') || 0);
    const amount = roundMoney(form.get('amount'));

    if (!/^\d{4}-\d{2}-\d{2}$/.test(paymentDate)) {
      return NextResponse.json(
        { error: 'La fecha real de transferencia no es válida.' },
        { status: 400 }
      );
    }
    if (!reference) {
      return NextResponse.json(
        { error: 'Ingresa el número de comprobante.' },
        { status: 400 }
      );
    }
    if (!Number.isFinite(lateFee) || lateFee < 0) {
      return NextResponse.json(
        { error: 'La mora indicada no es válida.' },
        { status: 400 }
      );
    }

    const previousProofs = await db
      .collection('comprobantes_pago')
      .where('owner_email', '==', email)
      .get();

    const duplicate = previousProofs.docs.find((doc) => {
      const data = doc.data() || {};
      const legacyTitle = clean(data.go_title, 600).toLowerCase();
      return (
        clean(data.status, 40).toLowerCase() !== 'rechazado' &&
        (clean(data.reference, 100).trim().toLowerCase() === reference.toLowerCase() ||
          legacyTitle.includes(`ref: ${reference.toLowerCase()}`))
      );
    });

    if (duplicate) {
      return NextResponse.json(
        { error: `El comprobante ${reference} ya fue registrado.` },
        { status: 409 }
      );
    }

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
    if (!itemsDetalle.length) {
      return NextResponse.json(
        { error: 'Selecciona los artículos que estás pagando.' },
        { status: 400 }
      );
    }

    const idsDetalle = new Set<string>();
    let sumaPrincipal = 0;
    let sumaMora = 0;

    for (const item of itemsDetalle) {
      const itemId = clean(item.idUnico, 220);
      const origen = clean(item.origen, 12).toUpperCase();
      const principal = roundMoney(item.monto || 0);
      const moraItem = roundMoney(item.mora || 0);
      if (
        !itemId ||
        !['GO', 'SHOP'].includes(origen) ||
        !Number.isFinite(principal) ||
        principal <= 0 ||
        !Number.isFinite(moraItem) ||
        moraItem < 0 ||
        idsDetalle.has(itemId)
      ) {
        return NextResponse.json(
          { error: 'La distribución de artículos contiene datos inválidos o repetidos.' },
          { status: 400 }
        );
      }
      idsDetalle.add(itemId);
      sumaPrincipal = roundMoney(sumaPrincipal + principal);
      sumaMora = roundMoney(sumaMora + moraItem);
    }

    if (
      Math.abs(sumaMora - lateFee) > 0.01 ||
      Math.abs(sumaPrincipal + sumaMora - amount) > 0.01
    ) {
      return NextResponse.json(
        { error: 'El total del comprobante no coincide con los abonos y la mora.' },
        { status: 400 }
      );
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
      principal_amount: sumaPrincipal,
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

    await db.collection('comprobantes_pago').doc(id).create(record);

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
    const status =
      message === 'UNAUTHORIZED'
        ? 401
        : message === 'R2_NOT_CONFIGURED'
        ? 503
        : 500;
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
    const status =
      message === 'UNAUTHORIZED'
        ? 401
        : message === 'R2_NOT_CONFIGURED'
        ? 503
        : 403;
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
      return NextResponse.json(
        { error: 'Estado de comprobante no válido.' },
        { status: 400 }
      );
    }

    const ref = db.collection('comprobantes_pago').doc(id);
    const now = new Date().toISOString();
    const reviewer = clean(admin.email, 180).toLowerCase();

    const result = await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists) {
        return { notFound: true as const };
      }

      const proof = snap.data() || {};
      const shouldCredit =
        status === 'Verificado' && !proof.credited_at && !body?.skipAutoCredit;

      if (shouldCredit) {
        const joinerEmail = clean(proof.owner_email, 180).toLowerCase();
        const scopeRaw = clean(proof.scope, 20).toUpperCase();
        const scope = ['GO', 'SHOP', 'MIXTO'].includes(scopeRaw) ? scopeRaw : 'GO';
        const lateFee = roundMoney(proof.late_fee || 0);
        const totalAmount = roundMoney(proof.amount || 0);
        const principalAmount =
          proof.principal_amount !== undefined
            ? roundMoney(proof.principal_amount)
            : Math.max(0, roundMoney(totalAmount - lateFee));

        const detailedItems = Array.isArray(proof.items_detalle)
          ? proof.items_detalle
          : [];

        if (joinerEmail && detailedItems.length > 0) {
          for (const dItem of detailedItems) {
            const montoItem = roundMoney(dItem.monto || 0);
            if (montoItem <= 0) continue;

            if (String(dItem.origen || '').toUpperCase() === 'SHOP') {
              const pedId = String(dItem.idUnico || '').replace(/^shop-/, '');
              if (pedId) {
                const pRef = db.collection('pedidos').doc(pedId);
                const pSnap = await tx.get(pRef);
                if (pSnap.exists) {
                  const ord = pSnap.data() || {};
                  if (clean(ord.user_email, 180).toLowerCase() !== joinerEmail) {
                    throw new Error('El pedido Shop ya no pertenece a este joiner.');
                  }
                  const cur = roundMoney(ord.monto_abonado || 0);
                  const tot = roundMoney(ord.total_pagar || 0);
                  if (montoItem > Math.max(0, tot - cur) + 0.005) {
                    throw new Error('El abono supera el saldo del pedido Shop.');
                  }
                  const next = roundMoney(cur + montoItem);
                  tx.set(
                    pRef,
                    {
                      monto_abonado: next,
                      ...(next + 0.005 >= tot
                        ? {
                            estado_pago: 'Pagado',
                            fecha_pago:
                              clean(proof.payment_date, 10) || now.slice(0, 10),
                          }
                        : {}),
                    },
                    { merge: true }
                  );
                }
              }
            } else if (dItem.claimKey) {
              const trackingId = `${dItem.claimKey}-${Buffer.from(
                joinerEmail
              ).toString('base64url')}`;
              const tRef = db.collection('seguimiento_claims').doc(trackingId);
              const tSnap = await tx.get(tRef);
              const tData = tSnap.exists ? tSnap.data() || {} : {};
              const cur = roundMoney(tData.monto_abonado || 0);
              const prodId = String(dItem.claimKey).split('-').at(0);
              const prodRef = prodId ? db.collection('productos').doc(prodId) : null;
              const prodSnap = prodRef ? await tx.get(prodRef) : null;
              const prodData = prodSnap?.exists ? prodSnap.data() || {} : {};
              const claimsObj = parseObject(prodData.claims_integrantes);
              const slotObj = claimsObj[dItem.slot];
              let qty = 0;
              if (
                typeof slotObj === 'string' &&
                clean(slotObj, 180).toLowerCase() === joinerEmail
              ) {
                qty = 1;
              } else if (slotObj && typeof slotObj === 'object') {
                const mk = Object.keys(slotObj).find(
                  (m) => clean(m, 180).toLowerCase() === joinerEmail
                );
                if (mk) qty = Math.max(0, Number(slotObj[mk] || 0));
              }
              if (!qty) {
                throw new Error('El artículo GO ya no pertenece a este joiner.');
              }
              const tot = roundMoney(Number(prodData.precio || 0) * qty);
              if (montoItem > Math.max(0, tot - cur) + 0.005) {
                throw new Error('El abono supera el saldo del artículo GO.');
              }
              const next = roundMoney(cur + montoItem);
              tx.set(
                tRef,
                {
                  claim_key: dItem.claimKey,
                  user_email: joinerEmail,
                  integrante: dItem.slot || '',
                  producto_nombre:
                    dItem.productoNombre || prodData.nombre_producto || '',
                  monto_abonado: next,
                  ...(tot > 0 && next + 0.005 >= tot
                    ? {
                        estado_pago: 'Pagado',
                        fecha_pago:
                          clean(proof.payment_date, 10) || now.slice(0, 10),
                      }
                    : {}),
                },
                { merge: true }
              );
            }
          }

          const opRef = db.collection('operaciones_pagos').doc();
          tx.set(opRef, {
            scope,
            go_id: null,
            go_title: proof.go_title || null,
            joiner_email: joinerEmail,
            amount: principalAmount,
            total_paid_with_fee: totalAmount,
            late_fee: lateFee,
            currency: 'USD',
            method: 'Transferencia (Comprobante)',
            reference: proof.reference || proof.file_name || id,
            note: `Aprobado desde comprobante ${id}`,
            proof_id: id,
            proof_status: 'verified',
            payment_date: proof.payment_date || null,
            created_at: now,
            created_by: reviewer,
          });
        } else if (joinerEmail && principalAmount > 0) {
          const rawGoTitle = clean(proof.go_title, 600).toLowerCase();
          const targetGoTitle = rawGoTitle
            .replace(/fecha pago:[^|]*\|\s*ref:[^|]*\|\s*titular:/i, '')
            .trim();

          const allocations: Array<{
            ref: any;
            current: number;
            due: number;
            meta?: Record<string, any>;
          }> = [];

          if (scope === 'GO') {
            const gosSnap = await tx.get(db.collection('gos'));
            const matchingGoIds = new Set<string>();
            gosSnap.docs.forEach((g) => {
              const title = clean(
                g.data()?.title || g.data()?.nombre || '',
                240
              ).toLowerCase();
              if (
                targetGoTitle &&
                (title === targetGoTitle ||
                  title.includes(targetGoTitle) ||
                  targetGoTitle.includes(title))
              ) {
                matchingGoIds.add(String(g.id));
              }
            });

            if (targetGoTitle && matchingGoIds.size === 0) {
              throw new Error(
                'No se encontró un GO coincidente para acreditar este comprobante.'
              );
            }

            const prodsSnap = await tx.get(db.collection('productos'));
            const candidates: Array<{
              ref: any;
              claimKey: string;
              slot: string;
              product: any;
              quantity: number;
            }> = [];

            for (const pDoc of prodsSnap.docs) {
              const prod = pDoc.data() || {};
              if (
                matchingGoIds.size > 0 &&
                !matchingGoIds.has(String(prod.go_id))
              ) {
                continue;
              }
              const claims = parseObject(prod.claims_integrantes);
              for (const [slot, rawClaim] of Object.entries(claims)) {
                let qty = 0;
                if (typeof rawClaim === 'string') {
                  qty =
                    clean(rawClaim, 180).toLowerCase() === joinerEmail ? 1 : 0;
                } else if (rawClaim && typeof rawClaim === 'object') {
                  const matchMail = Object.keys(rawClaim).find(
                    (m) => clean(m, 180).toLowerCase() === joinerEmail
                  );
                  qty = matchMail ? Number((rawClaim as any)[matchMail] || 0) : 0;
                }
                if (qty > 0) {
                  const claimKey = `${pDoc.id}-${slot}`;
                  const trackingId = `${claimKey}-${Buffer.from(
                    joinerEmail
                  ).toString('base64url')}`;
                  candidates.push({
                    ref: db.collection('seguimiento_claims').doc(trackingId),
                    claimKey,
                    slot,
                    product: prod,
                    quantity: qty,
                  });
                }
              }
            }

            for (const c of candidates) {
              const tSnap = await tx.get(c.ref);
              const tData = tSnap.exists ? tSnap.data() || {} : {};
              if (
                tData.estado_confirmacion === 'Cancelado' ||
                tData.estado_pago === 'Pagado'
              ) {
                continue;
              }
              const current = roundMoney(tData.monto_abonado || 0);
              const totalItem = roundMoney(
                Number(c.product.precio || 0) * c.quantity
              );
              const due = Math.max(0, roundMoney(totalItem - current));
              if (due > 0) {
                allocations.push({
                  ref: c.ref,
                  current,
                  due,
                  meta: {
                    claim_key: c.claimKey,
                    user_email: joinerEmail,
                    integrante: c.slot,
                    producto_nombre: c.product.nombre_producto || '',
                  },
                });
              }
            }
          } else {
            const ordersSnap = await tx.get(
              db.collection('pedidos').where('user_email', '==', joinerEmail)
            );
            for (const oDoc of ordersSnap.docs) {
              const ord = oDoc.data() || {};
              if (
                ord.estado_confirmacion === 'Cancelado' ||
                ord.estado_pago === 'Pagado'
              ) {
                continue;
              }
              const current = roundMoney(ord.monto_abonado || 0);
              const totalOrd = roundMoney(ord.total_pagar || 0);
              const due = Math.max(0, roundMoney(totalOrd - current));
              if (due > 0) {
                allocations.push({ ref: oDoc.ref, current, due });
              }
            }
          }

          let remaining = principalAmount;
          for (const item of allocations) {
            if (remaining <= 0) break;
            const applied = Math.min(item.due, remaining);
            const nextPaid = roundMoney(item.current + applied);
            const values: Record<string, any> = { monto_abonado: nextPaid };
            if (nextPaid + 0.005 >= item.current + item.due) {
              values.estado_pago = 'Pagado';
              values.fecha_pago =
                clean(proof.payment_date, 10) || now.slice(0, 10);
            }
            tx.set(item.ref, { ...(item.meta || {}), ...values }, { merge: true });
            remaining = roundMoney(remaining - applied);
          }

          const opRef = db.collection('operaciones_pagos').doc();
          tx.set(opRef, {
            scope,
            go_id: null,
            go_title: proof.go_title || null,
            joiner_email: joinerEmail,
            amount: principalAmount,
            total_paid_with_fee: totalAmount,
            late_fee: lateFee,
            currency: 'USD',
            method: 'Transferencia (Comprobante)',
            reference: proof.reference || proof.file_name || id,
            note: `Aprobado desde comprobante ${id}`,
            proof_id: id,
            proof_status: 'verified',
            created_at: now,
            created_by: reviewer,
          });
        }
      }

      tx.set(
        ref,
        {
          status,
          reviewed_at: now,
          reviewed_by: reviewer,
          ...(status === 'Verificado'
            ? { credited_at: proof.credited_at || now }
            : {}),
        },
        { merge: true }
      );

      return { notFound: false as const };
    });

    if (result.notFound) {
      return NextResponse.json(
        { error: 'Comprobante no encontrado.' },
        { status: 404 }
      );
    }

    return NextResponse.json({ ok: true, id, status });
  } catch (error: any) {
    const message = error?.message || 'ERROR';
    const isClientErr =
      message.includes('supera el saldo') ||
      message.includes('ya no pertenece') ||
      message.includes('No se encontró un GO');
    return NextResponse.json(
      { error: message },
      {
        status:
          message === 'UNAUTHORIZED'
            ? 401
            : isClientErr
            ? 400
            : 403,
      }
    );
  }
}

export async function DELETE(request: Request) {
  try {
    await requireAdmin(request);
    const url = new URL(request.url);
    const body = await request.json().catch(() => ({}));
    const rawIds = Array.isArray(body.ids)
      ? body.ids
      : [body.id || url.searchParams.get('id')];
    const ids = [
      ...new Set(rawIds.map((value: any) => clean(value, 100)).filter(Boolean)),
    ].slice(0, 100);

    if (!ids.length) {
      return NextResponse.json(
        { error: 'Falta el identificador del comprobante.' },
        { status: 400 }
      );
    }

    let deleted = 0;
    for (const id of ids) {
      const ref = db.collection('comprobantes_pago').doc(id);
      const snap = await ref.get();
      if (!snap.exists) continue;
      const record = snap.data() || {};
      if (record.storage_provider === 'r2' && record.storage_path) {
        await deleteFromR2(String(record.storage_path));
      }
      await ref.delete();
      deleted++;
    }

    return NextResponse.json({ ok: true, deleted });
  } catch (error: any) {
    const message = error?.message || 'ERROR';
    return NextResponse.json(
      { error: message },
      { status: message === 'UNAUTHORIZED' ? 401 : 403 }
    );
  }
}
