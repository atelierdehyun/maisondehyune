import { NextResponse } from 'next/server';
import { createHash, createHmac } from 'crypto';
import { db, requireAdmin } from '@/lib/firebaseAdmin';

export const dynamic = 'force-dynamic';

const sha256 = (v: string) => createHash('sha256').update(v).digest('hex');
const hmac = (k: Buffer | string, v: string) => createHmac('sha256', k).update(v).digest();
const awsEncode = (v: string) =>
  encodeURIComponent(v).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);

function cleanStr(v: unknown): string {
  return String(v ?? '').trim();
}

function cleanLower(v: unknown): string {
  return cleanStr(v).toLowerCase();
}

function normalizeId(v: unknown): string {
  if (v === undefined || v === null) return '';
  return String(v).trim();
}

function isValidImageUrl(url: string): boolean {
  const u = cleanStr(url);
  if (!u) return false;
  if (u === 'https://postimg.cc' || u === 'http://postimg.cc') return false;
  return u.startsWith('http://') || u.startsWith('https://') || u.startsWith('data:image/') || u.startsWith('/');
}

function signR2Url(storagePath: string): string {
  const endpoint = process.env.R2_ENDPOINT;
  const accessKeyId = process.env.R2_ACCESS_KEY_ID;
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY;
  const bucket = process.env.R2_BUCKET_NAME;
  if (!endpoint || !accessKeyId || !secretAccessKey || !bucket || !storagePath) return '';

  try {
    const url = new URL(endpoint.replace(/\/+$/, ''));
    const basePath = url.pathname.replace(/\/+$/, '');
    url.pathname = `${basePath}/${awsEncode(bucket)}/${storagePath
      .split('/')
      .map(awsEncode)
      .join('/')}`;

    const now = new Date();
    const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
    const date = amzDate.slice(0, 8);
    const credentialScope = `${date}/auto/s3/aws4_request`;

    const query: Record<string, string> = {
      'X-Amz-Algorithm': 'AWS4-HMAC-SHA256',
      'X-Amz-Credential': `${accessKeyId}/${credentialScope}`,
      'X-Amz-Date': amzDate,
      'X-Amz-Expires': '3600',
      'X-Amz-SignedHeaders': 'host',
    };

    const canonicalQuery = Object.entries(query)
      .map(([k, v]) => [awsEncode(k), awsEncode(v)] as const)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([k, v]) => `${k}=${v}`)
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

    const dateKey = hmac(`AWS4${secretAccessKey}`, date);
    const regionKey = hmac(dateKey, 'auto');
    const serviceKey = hmac(regionKey, 's3');
    const signingKey = hmac(serviceKey, 'aws4_request');
    const signature = createHmac('sha256', signingKey).update(stringToSign).digest('hex');

    url.search = `${canonicalQuery}&X-Amz-Signature=${signature}`;
    return url.toString();
  } catch {
    return '';
  }
}

function normalizeMemberKey(raw: string): string {
  const s = cleanLower(raw)
    .replace(/\(solo\s*pob\)/gi, '')
    .replace(/\(solo\s*photocard\)/gi, '')
    .replace(/\bolive\s*young\b/gi, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

  for (const m of ['jungwon', 'jay', 'jake', 'sunghoon', 'sunoo', 'riki', 'ni-ki', 'niki']) {
    if (s.split(/\s+/).includes(m)) {
      return m === 'ni-ki' || m === 'niki' ? 'riki' : m;
    }
  }
  return s;
}

const KNOWN_MEMBERS = ['Jungwon', 'Jay', 'Jake', 'Sunghoon', 'Sunoo', 'Riki'];

function resolveMemberLabel(claim: any): string {
  const direct = cleanStr(
    claim.member ?? claim.integrante ?? claim.option ?? claim.variant ?? ''
  );
  if (direct && direct !== '()' && direct !== '( )') {
    const matchedKnown = KNOWN_MEMBERS.find(
      (m) => normalizeMemberKey(direct) === m.toLowerCase()
    );
    return matchedKnown || direct;
  }

  const title = cleanStr(claim.itemTitle ?? '');
  for (const m of KNOWN_MEMBERS) {
    const regex = new RegExp(`\\b${m}\\b`, 'i');
    if (regex.test(title)) return m;
  }

  const parts = cleanStr(claim.id ?? claim.claim_key ?? '').split('-');
  if (parts.length >= 2) {
    const seg = cleanStr(parts[1]);
    const matchedKnown = KNOWN_MEMBERS.find(
      (m) => normalizeMemberKey(seg) === m.toLowerCase()
    );
    if (matchedKnown) return matchedKnown;
  }

  return '';
}

function isConfirmedPaymentStatus(rawStatus: unknown): boolean {
  const s = cleanLower(rawStatus);
  return (
    s === 'aprobado' ||
    s === 'approved' ||
    s === 'verificado' ||
    s === 'verified' ||
    s === 'confirmado' ||
    s === 'confirmed' ||
    s === 'pagado' ||
    s === 'paid'
  );
}

export async function GET(request: Request) {
  try {
    await requireAdmin(request);

    const [
      newGosSnap,
      oldGosSnap,
      newShopSnap,
      tiendaSnap,
      prodSnap,
      newClaimsSnap,
      oldPedidosSnap,
      segClaimsSnap,
      paymentsSnap,
      comprobantesPagoSnap,
      newShipSnap,
      oldShipSnap,
      usersSnap,
      oldProfilesSnap,
    ] = await Promise.all([
      db.collection('group_orders').get(),
      db.collection('gos').get(),
      db.collection('shop_items').get(),
      db.collection('tienda_productos').get(),
      db.collection('productos').get(),
      db.collection('claims').get(),
      db.collection('pedidos').get(),
      db.collection('seguimiento_claims').get(),
      db.collection('payments').get(),
      db.collection('comprobantes_pago').get(),
      db.collection('shipments').get(),
      db.collection('solicitudes_envio').get(),
      db.collection('users').get(),
      db.collection('perfiles_joiners').get(),
    ]);

    const newUsers = usersSnap.docs.map((d) => d.data());
    const knownEmails = new Set(newUsers.map((u: any) => cleanLower(u.email)));
    const oldUsers = oldProfilesSnap.docs
      .map((d) => d.data())
      .filter((p: any) => !knownEmails.has(cleanLower(p.correo || p.email || p.user_email)))
      .map((p: any, i: number) => ({
        uid: String(p.uid || p.correo || p.email || p.user_email || `old_${i}`),
        joinerCode: String(p.codigo || `HYU-M${String(i + 1).padStart(2, '0')}`),
        name: String(p.nombre || p.correo || p.email || 'Joiner'),
        email: String(p.correo || p.email || p.user_email || ''),
        whatsapp: String(p.telefono || p.whatsapp || ''),
        role: 'joiner',
        totalSpent: 0,
        lateFees: 0,
        wishlist: [],
        createdAt: new Date().toISOString(),
      }));

    const allUsers = [...newUsers, ...oldUsers];
    const userByEmail = new Map<string, any>();
    const emailByUid = new Map<string, string>();
    const emailByCode = new Map<string, string>();
    allUsers.forEach((u: any) => {
      const em = cleanLower(u.email);
      const uid = cleanLower(u.uid);
      const code = cleanLower(u.joinerCode);
      if (em) userByEmail.set(em, u);
      if (uid && em) emailByUid.set(uid, em);
      if (code && em) emailByCode.set(code, em);
    });

    const newGos = newGosSnap.docs.map((d) => {
      const data = d.data();
      const cover = cleanStr(
        data.coverImage || data.cover_image || data.imagen_general || data.image || ''
      );
      const rawItems = Array.isArray(data.items) ? data.items : [];
      return {
        id: normalizeId(d.id),
        group: cleanStr(data.group || data.group_name || data.grupo || 'OTROS GRUPOS'),
        title: cleanStr(data.title || data.titulo || 'Group Order'),
        coverImage: isValidImageUrl(cover) ? cover : '',
        description: cleanStr(data.description || data.descripcion || ''),
        status:
          data.status === 'OPEN'
            ? 'Abierto'
            : cleanStr(data.status || data.estado || 'Abierto'),
        deadline: cleanStr(data.deadline || data.due_date || new Date().toISOString()),
        items: rawItems.map((it: any, idx: number) => {
          const itemImg = cleanStr(it.image || it.imagen || it.imagen_producto || '');
          return {
            ...it,
            id: cleanStr(it.id || `opt_${idx}`),
            label: cleanStr(it.label || it.name || it.nombre_producto || ''),
            price: Number(it.price ?? it.precio ?? 0),
            stock: Number(it.stock ?? it.cantidad_disponible ?? 0),
            image: isValidImageUrl(itemImg) ? itemImg : isValidImageUrl(cover) ? cover : '',
          };
        }),
        updates: Array.isArray(data.updates) ? data.updates : [],
        createdAt: cleanStr(data.createdAt || data.created_at || new Date().toISOString()),
      };
    });

    const oldGos = oldGosSnap.docs.map((d) => {
      const data = d.data();
      const cover = cleanStr(
        data.imagen_general || data.coverImage || data.cover_image || data.image || ''
      );
      const rawItems = Array.isArray(data.items) ? data.items : [];
      return {
        id: normalizeId(data.id || d.id),
        group: cleanStr(data.group_name || data.group || data.grupo || 'K-POP'),
        title: cleanStr(data.title || data.titulo || 'Group Order'),
        coverImage: isValidImageUrl(cover) ? cover : '',
        description: cleanStr(data.descripcion || data.description || ''),
        status:
          data.status === 'OPEN'
            ? 'Abierto'
            : cleanStr(data.estado_logistica || data.status || 'Abierto'),
        deadline: cleanStr(data.due_date || data.deadline || new Date().toISOString()),
        items: rawItems.map((it: any, idx: number) => {
          const itemImg = cleanStr(it.image || it.imagen || it.imagen_producto || '');
          return {
            ...it,
            id: cleanStr(it.id || `opt_${idx}`),
            label: cleanStr(it.label || it.name || it.nombre_producto || ''),
            price: Number(it.price ?? it.precio ?? 0),
            stock: Number(it.stock ?? it.cantidad_disponible ?? 0),
            image: isValidImageUrl(itemImg) ? itemImg : isValidImageUrl(cover) ? cover : '',
          };
        }),
        updates: Array.isArray(data.updates) ? data.updates : [],
        createdAt: cleanStr(data.created_at || data.createdAt || new Date().toISOString()),
      };
    });

    const allGos = [...newGos, ...oldGos];
    const goById = new Map<string, any>();
    allGos.forEach((g) => goById.set(normalizeId(g.id), g));

    const findMatchingGoId = (claim: any): string => {
      const directGoId = normalizeId(claim.goId ?? claim.go_id ?? '');
      if (directGoId && goById.has(directGoId)) return directGoId;

      const claimTitleUpper = cleanStr(claim.goTitle || claim.itemTitle || '').toUpperCase();
      if (claimTitleUpper) {
        const matched = allGos.find(
          (g) => g.title && claimTitleUpper.includes(cleanStr(g.title).toUpperCase())
        );
        if (matched) return normalizeId(matched.id);
      }
      return directGoId;
    };

    const resolveClaimImageFromGo = (claim: any): string => {
      const existingImg = cleanStr(claim.itemImage || claim.image || '');
      if (isValidImageUrl(existingImg)) return existingImg;

      const goId = findMatchingGoId(claim);
      const matchedGo = goId ? goById.get(goId) : undefined;

      const memberLower = cleanLower(
        claim.member || claim.integrante || claim.variant || claim.option || ''
      );
      if (matchedGo && Array.isArray(matchedGo.items) && memberLower) {
        const matchedItem = matchedGo.items.find((it: any) => {
          const lbl = cleanLower(it.label || it.name || '');
          return (
            lbl &&
            (lbl === memberLower ||
              lbl.includes(memberLower) ||
              memberLower.includes(lbl))
          );
        });
        if (matchedItem && isValidImageUrl(matchedItem.image)) {
          return cleanStr(matchedItem.image);
        }
      }

      if (matchedGo && isValidImageUrl(matchedGo.coverImage)) {
        return cleanStr(matchedGo.coverImage);
      }

      const goImg = cleanStr(claim.goImage || '');
      if (isValidImageUrl(goImg)) return goImg;

      return '';
    };

    const oldShop = [
      ...tiendaSnap.docs.map((d) => ({ docId: d.id, ...d.data() })),
      ...prodSnap.docs
        .map((d) => ({ docId: d.id, ...d.data() }))
        .filter((p: any) => p.isShop || !p.go_id),
    ].map((p: any) => ({
      id: normalizeId(p.id || p.docId),
      group: String(p.grupo || 'K-POP'),
      member: String(p.integrante || ''),
      category: p.tipo_pc || 'Photocard',
      title: String(p.nombre_producto || 'Producto'),
      price: Number(p.precio || 0),
      stock: Number(p.cantidad_disponible ?? 0),
      image: isValidImageUrl(p.imagen_producto) ? String(p.imagen_producto) : '',
      createdAt: String(p.created_at || new Date().toISOString()),
    }));

    const prodPriceById = new Map<string, { price: number; image: string; goId: string }>();
    prodSnap.docs.forEach((d) => {
      const p = d.data();
      const pImg = cleanStr(p.imagen_producto || '');
      prodPriceById.set(normalizeId(p.id || d.id), {
        price: Number(p.precio || 0),
        image: isValidImageUrl(pImg) ? pImg : '',
        goId: normalizeId(p.go_id ?? ''),
      });
    });

    const newClaims = newClaimsSnap.docs.map((d) => {
      const data = d.data();
      const resolvedGoId = findMatchingGoId(data);
      const resolvedImg = resolveClaimImageFromGo({ ...data, goId: resolvedGoId });
      const resolvedMember = resolveMemberLabel({ id: d.id, ...data });
      const email = cleanLower(
        data.userEmail ||
          data.email ||
          emailByUid.get(cleanLower(data.userId || '')) ||
          emailByCode.get(cleanLower(data.joinerCode || '')) ||
          ''
      );
      return {
        id: d.id,
        ...data,
        userEmail: email || undefined,
        goId: resolvedGoId || undefined,
        member: resolvedMember || data.member || '',
        option: resolvedMember || data.option || '',
        itemImage: resolvedImg,
      };
    });

    const oldClaims = oldPedidosSnap.docs.map((d) => {
      const p = d.data();
      const email = cleanLower(p.user_email || p.correo_joiner || '');
      const matchedUser = userByEmail.get(email);
      const detalles = String(p.detalles || '');
      const nameMatch = detalles.match(/Nombre:\s*([^|]+)/i);
      const realName = matchedUser?.name || (nameMatch ? nameMatch[1].trim() : email || 'Joiner');

      const total = Number(p.total_pagar || p.precio_total || 0);
      const estadoPago = String(p.estado_pago || 'Pendiente de pago');
      const paid =
        estadoPago.toLowerCase() === 'pagado'
          ? total
          : Number(p.monto_abonado || p.abonado || 0);

      const pImg = cleanStr(p.imagen_producto || '');
      const resolvedGoId = findMatchingGoId({
        goId: p.go_id,
        goTitle: p.producto_nombre,
      });

      return {
        id: `shop-${normalizeId(p.id || d.id)}`,
        userId: matchedUser?.uid || email,
        userEmail: email,
        joinerCode: matchedUser?.joinerCode || email,
        joinerName: realName,
        source: String(p.tipo_servicio || '').toUpperCase() === 'GO' ? 'go' : 'shop',
        goId: resolvedGoId || undefined,
        itemId: normalizeId(p.producto_id || d.id),
        itemTitle: String(p.producto_nombre || 'Ítem'),
        itemImage: isValidImageUrl(pImg) ? pImg : '',
        totalPrice: total,
        amountPaid: paid,
        status: estadoPago,
        createdAt: String(p.fecha_pago || p.created_at || '2026-11-01'),
      };
    });

    const segClaims = segClaimsSnap.docs
      .filter((d) => String(d.data().estado_confirmacion || '').toLowerCase() !== 'cancelado')
      .map((d) => {
        const sc = d.data();
        const email = cleanLower(sc.user_email || '');
        const matchedUser = userByEmail.get(email);
        const prodId = normalizeId(String(sc.claim_key || '').split('-')[0]);
        const prodInfo = prodPriceById.get(prodId);
        const total = prodInfo?.price || Number(sc.monto_abonado || 0);
        const st = String(sc.estado_pago || 'Sin pagar');
        const paid = st.toLowerCase() === 'pagado' ? total : Number(sc.monto_abonado || 0);

        const resolvedGoId =
          normalizeId(sc.go_id ?? '') ||
          prodInfo?.goId ||
          findMatchingGoId({ goTitle: sc.go_title });

        const resolvedImg = resolveClaimImageFromGo({
          ...sc,
          goId: resolvedGoId,
          itemImage: sc.imagen_producto || prodInfo?.image || '',
        });

        const titleText = `${sc.go_title || ''} — ${sc.integrante || ''} (${sc.producto_nombre || ''})`;
        const resolvedMember = resolveMemberLabel({
          ...sc,
          id: String(sc.claim_key || d.id),
          itemTitle: titleText,
        });

        return {
          id: String(sc.claim_key || d.id),
          userId: matchedUser?.uid || email,
          userEmail: email,
          joinerCode: matchedUser?.joinerCode || email,
          joinerName: matchedUser?.name || email,
          source: 'go',
          goId: resolvedGoId || undefined,
          itemId: prodId,
          member: resolvedMember || cleanStr(sc.integrante || ''),
          option: resolvedMember || cleanStr(sc.integrante || ''),
          itemTitle: titleText,
          itemImage: resolvedImg,
          totalPrice: total,
          amountPaid: paid,
          status: st,
          createdAt: String(sc.created_at || '2026-11-19'),
        };
      });

    const existingKeysByGo = new Set<string>();
    [...newClaims, ...oldClaims, ...segClaims].forEach((c: any) => {
      const goKey = findMatchingGoId(c);
      if (!goKey) return;
      const uidLower = cleanLower(c.userId || '');
      const codeLower = cleanLower(c.joinerCode || '');
      const email = cleanLower(
        c.userEmail || emailByUid.get(uidLower) || emailByCode.get(codeLower) || ''
      );
      const memberNorm = normalizeMemberKey(
        c.member || c.integrante || c.option || c.variant || c.itemTitle || ''
      );
      if (memberNorm) {
        if (email) existingKeysByGo.add(`${goKey}|${email}|${memberNorm}`);
        if (uidLower) existingKeysByGo.add(`${goKey}|${uidLower}|${memberNorm}`);
        if (codeLower) existingKeysByGo.add(`${goKey}|${codeLower}|${memberNorm}`);
      }
    });

    const legacyProductClaims: any[] = [];
    prodSnap.docs.forEach((d) => {
      const p = d.data();
      const claimsIntegrantes = p.claims_integrantes;
      if (!claimsIntegrantes || typeof claimsIntegrantes !== 'object') return;

      const prodId = normalizeId(p.id || d.id);
      const goId = normalizeId(p.go_id ?? '') || undefined;
      const matchedGo = goId ? goById.get(goId) : undefined;
      const goTitle = matchedGo?.title || '';
      const prodName = cleanStr(p.nombre_producto || 'Ítem');
      const unitPrice = Number(p.precio || 0);
      const prodImg = isValidImageUrl(p.imagen_producto)
        ? cleanStr(p.imagen_producto)
        : matchedGo?.coverImage || '';

      Object.entries(claimsIntegrantes).forEach(([memberKey, emailsMap]) => {
        if (!emailsMap || typeof emailsMap !== 'object') return;
        const memberName = cleanStr(memberKey);
        const memberNorm = normalizeMemberKey(memberName);

        Object.entries(emailsMap as Record<string, any>).forEach(([rawEmail, qtyVal]) => {
          const email = cleanLower(rawEmail);
          if (!email) return;

          const matchedUser = userByEmail.get(email);
          const uidLower = cleanLower(matchedUser?.uid || '');
          const codeLower = cleanLower(matchedUser?.joinerCode || '');

          if (goId) {
            const keysToCheck = [
              `${goId}|${email}|${memberNorm}`,
              uidLower ? `${goId}|${uidLower}|${memberNorm}` : '',
              codeLower ? `${goId}|${codeLower}|${memberNorm}` : '',
            ].filter(Boolean);

            if (keysToCheck.some((k) => existingKeysByGo.has(k))) return;
            keysToCheck.forEach((k) => existingKeysByGo.add(k));
          }

          const qty = Math.max(1, Number(qtyVal || 1));
          const total = Number((unitPrice * qty).toFixed(2));
          const claimId = `${prodId}-${memberName}-${email}`;

          legacyProductClaims.push({
            id: claimId,
            userId: matchedUser?.uid || email,
            userEmail: email,
            joinerCode: matchedUser?.joinerCode || email,
            joinerName: matchedUser?.name || email,
            source: 'go',
            goId,
            goTitle,
            itemId: prodId,
            member: memberName,
            option: memberName,
            itemTitle: goTitle
              ? `${goTitle} — ${memberName} (${prodName})`
              : `${memberName} (${prodName})`,
            itemImage: prodImg,
            quantity: qty,
            totalPrice: total,
            amountPaid: 0,
            status: 'Pendiente',
            createdAt: cleanStr(p.created_at || '2026-11-19'),
          });
        });
      });
    });

    const realProofs = comprobantesPagoSnap.docs.map((d) => {
      const c = d.data();
      const email = cleanLower(c.owner_email || c.user_email || c.email || '');
      const matched = userByEmail.get(email);
      const itemsDetalle = Array.isArray(c.items_detalle) ? c.items_detalle : [];

      const signedUrl =
        c.storage_provider === 'r2' && c.storage_path
          ? signR2Url(String(c.storage_path))
          : String(c.receipt_url || c.url || '');

      const rawStatus = String(c.status || 'Pendiente de revisión');
      const normalizedStatus = isConfirmedPaymentStatus(rawStatus)
        ? 'Aprobado'
        : cleanLower(rawStatus).includes('rechaz')
        ? 'Rechazado'
        : 'Pendiente';

      return {
        id: d.id,
        sourceCollection: 'comprobantes_pago',
        rawStatus,
        receiptNumber: String(c.reference || d.id.slice(0, 8).toUpperCase()),
        userId: matched?.uid || email,
        userEmail: email,
        joinerCode: matched?.joinerCode || email,
        joinerName: matched?.name || c.payer_name || email,
        claimIds: itemsDetalle.map((it: any) => String(it.claimKey || it.idUnico || '')),
        allocations: itemsDetalle.map((it: any) => ({
          claimId: String(it.claimKey || it.idUnico || ''),
          amount: Number(it.monto || 0),
          title: String(it.productoNombre || it.slot || 'Ítem'),
          source: String(it.origen || 'GO').toLowerCase(),
        })),
        amount: Number(c.amount || 0),
        isInstallment: true,
        payerName: String(c.payer_name || matched?.name || email),
        receiptImage: signedUrl,
        notes: String(c.go_title || ''),
        status: normalizedStatus,
        createdAt: String(c.created_at || c.payment_date || new Date().toISOString()),
      };
    });

    const rawPayments = paymentsSnap.docs.map((d) => {
      const data = d.data();
      const email = cleanLower(data.userEmail || data.email || data.owner_email || '');
      const matched = userByEmail.get(email);
      return {
        id: d.id,
        ...data,
        userEmail: email || undefined,
        userId: data.userId || matched?.uid || email,
      };
    });

    const allPayments = [...rawPayments, ...realProofs];
    const allClaims = [...newClaims, ...oldClaims, ...segClaims, ...legacyProductClaims];

    // Vincular comprobantes confirmados con el amountPaid de cada claim
    const claimMapById = new Map<string, any>();
    allClaims.forEach((c: any) => {
      if (c.id) claimMapById.set(cleanStr(c.id), c);
    });

    const directAllocatedByClaim = new Map<string, number>();
    const totalConfirmedByUser = new Map<string, number>();

    const resolveUserKey = (obj: any): string => {
      const uid = cleanLower(obj.userId || '');
      const code = cleanLower(obj.joinerCode || '');
      const email = cleanLower(
        obj.userEmail || emailByUid.get(uid) || emailByCode.get(code) || ''
      );
      if (email) return `email:${email}`;
      if (uid) return `uid:${uid}`;
      if (code) return `code:${code}`;
      return '';
    };

    allPayments.forEach((p: any) => {
      const confirmed =
        p.status === 'Aprobado' ||
        isConfirmedPaymentStatus(p.rawStatus || p.status);
      if (!confirmed) return;

      const uKey = resolveUserKey(p);
      const payAmount = Number(p.amount ?? p.monto ?? 0);
      if (uKey && payAmount > 0) {
        totalConfirmedByUser.set(
          uKey,
          Number(((totalConfirmedByUser.get(uKey) || 0) + payAmount).toFixed(2))
        );
      }

      if (Array.isArray(p.allocations)) {
        p.allocations.forEach((al: any) => {
          const cid = cleanStr(al?.claimId || '');
          const amt = Number(al?.amount || 0);
          if (cid && amt > 0 && claimMapById.has(cid)) {
            directAllocatedByClaim.set(
              cid,
              Number(((directAllocatedByClaim.get(cid) || 0) + amt).toFixed(2))
            );
          }
        });
      }
    });

    // Primero aplicar asignaciones directas por claimId
    directAllocatedByClaim.forEach((allocAmt, cid) => {
      const c = claimMapById.get(cid);
      if (!c) return;
      const basePaid = Number(c.amountPaid || 0);
      const nextPaid = Math.max(basePaid, allocAmt);
      c.amountPaid = Number(nextPaid.toFixed(2));
      const total = Number(c.totalPrice || 0);
      if (total > 0 && c.amountPaid >= total - 0.001) {
        c.status = 'Pagado';
      } else if (c.amountPaid > 0.001) {
        c.status = 'Parcial';
      }
    });

    // Luego distribuir cualquier excedente confirmado del usuario en sus claims pendientes
    const claimsByUser = new Map<string, any[]>();
    allClaims.forEach((c: any) => {
      const uKey = resolveUserKey(c);
      if (!uKey) return;
      if (!claimsByUser.has(uKey)) claimsByUser.set(uKey, []);
      claimsByUser.get(uKey)!.push(c);
    });

    totalConfirmedByUser.forEach((confirmedTotal, uKey) => {
      const userClaims = claimsByUser.get(uKey);
      if (!userClaims || userClaims.length === 0) return;

      const currentPaidSum = userClaims.reduce(
        (sum, c) => sum + Number(c.amountPaid || 0),
        0
      );
      let remainingCredit = Number((confirmedTotal - currentPaidSum).toFixed(2));
      if (remainingCredit <= 0.001) return;

      for (const c of userClaims) {
        if (remainingCredit <= 0.001) break;
        const total = Number(c.totalPrice || 0);
        const paid = Number(c.amountPaid || 0);
        const pendingOnClaim = Math.max(0, Number((total - paid).toFixed(2)));
        if (pendingOnClaim <= 0.001) continue;

        const addAmt = Math.min(pendingOnClaim, remainingCredit);
        c.amountPaid = Number((paid + addAmt).toFixed(2));
        remainingCredit = Number((remainingCredit - addAmt).toFixed(2));

        if (total > 0 && c.amountPaid >= total - 0.001) {
          c.status = 'Pagado';
        } else if (c.amountPaid > 0.001) {
          c.status = 'Parcial';
        }
      }
    });

    return NextResponse.json({
      gos: allGos,
      shopItems: [...newShopSnap.docs.map((d) => ({ id: d.id, ...d.data() })), ...oldShop],
      claims: allClaims,
      payments: allPayments,
      shipments: [
        ...newShipSnap.docs.map((d) => ({ id: d.id, ...d.data() })),
        ...oldShipSnap.docs.map((d) => ({ id: d.id, ...d.data() })),
      ],
      users: allUsers,
    });
  } catch (err: any) {
    const status = err?.message === 'FORBIDDEN' ? 403 : 401;
    return NextResponse.json({ error: err?.message || 'No autorizado' }, { status });
  }
}
