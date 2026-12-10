import { NextResponse } from 'next/server';
import { db, requireUser } from '@/lib/firebaseAdmin';
import type { JoinerProfile } from '@/lib/types';

export const dynamic = 'force-dynamic';

function parseObject(value: unknown): Record<string, any> {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    return value as Record<string, any>;
  }
  if (typeof value === 'string' && value.trim()) {
    try {
      const parsed = JSON.parse(value);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed;
      }
    } catch {}
  }
  return {};
}

function isPaidWord(value: unknown): boolean {
  const s = String(value || '').trim().toLowerCase();
  return (
    s === 'pagado' ||
    s === 'pagado completo' ||
    s === 'aprobado' ||
    s === 'confirmado'
  );
}

function normalizePaymentStatus(value: unknown): string {
  const status = String(value || 'Pendiente de pago').trim();
  const normalized = status.toLowerCase();
  if (normalized === 'pagado' || normalized === 'pagado completo') return 'Pagado completo';
  if (
    normalized === 'abonado' ||
    normalized === 'abono parcial' ||
    normalized === 'pagado parcial'
  ) {
    return 'Pagado parcial';
  }
  if (normalized === 'sin pagar') return 'Pendiente de pago';
  return status;
}

function cleanStr(v: unknown): string {
  return String(v || '').trim();
}

function cleanLower(v: unknown): string {
  return cleanStr(v).toLowerCase();
}

function toNum(v: unknown): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

export async function GET(request: Request) {
  try {
    const decoded = await requireUser(request);
    const { searchParams } = new URL(request.url);
    const povUid = cleanStr(searchParams.get('povUid'));
    const isAdminUser = cleanLower(decoded.email) === 'liahwang1852@gmail.com';

    let targetUid = decoded.uid;
    let email = cleanLower(decoded.email);

    if (isAdminUser && povUid) {
      targetUid = povUid;
      const targetUserSnap = await db.collection('users').doc(povUid).get();
      if (targetUserSnap.exists && targetUserSnap.data()?.email) {
        email = cleanLower(targetUserSnap.data()?.email);
      } else if (povUid.includes('@')) {
        email = cleanLower(povUid);
      }
    }

    const userRef = db.collection('users').doc(targetUid);
    const snap = await userRef.get();
    const userDocData = snap.exists ? (snap.data() as Record<string, any>) : {};

    if (!email && userDocData?.email) {
      email = cleanLower(userDocData.email);
    }

    let joinerCode = cleanStr(
      userDocData?.joinerCode || userDocData?.codigo_joiner || userDocData?.codigo
    );

    if ((!email || !joinerCode) && email) {
      const byEmailUsers = await db
        .collection('users')
        .where('email', '==', email)
        .limit(1)
        .get();
      if (!byEmailUsers.empty) {
        const u = byEmailUsers.docs[0].data();
        if (!joinerCode) {
          joinerCode = cleanStr(u.joinerCode || u.codigo_joiner || u.codigo);
        }
      }
    }

    if (!email && joinerCode) {
      const byCodeUsers = await db
        .collection('users')
        .where('joinerCode', '==', joinerCode.toUpperCase())
        .limit(1)
        .get();
      if (!byCodeUsers.empty) {
        const u = byCodeUsers.docs[0].data();
        email = cleanLower(u.email);
        if (!targetUid || targetUid === decoded.uid) {
          targetUid = byCodeUsers.docs[0].id;
        }
      }
    }

    const codeUpper = joinerCode.toUpperCase();

    const [
      newClaimsSnap,
      newClaimsUidSnap,
      newClaimsEmailSnap,
      newClaimsUserEmailSnap,
      newClaimsCodeSnap,
      oldPedidosEmailSnap,
      oldPedidosCorreoSnap,
      oldPedidosCodeSnap,
      oldPedidosUidSnap,
      segClaimsSnap,
      segClaimsEmailAltSnap,
      segClaimsCodeSnap,
      prodSnap,
      shopProdSnap,
      gosSnap,
      newGosSnap,
      paymentsByUidSnap,
      paymentsByEmailSnap,
      paymentsByUserEmailSnap,
      paymentsByCodeSnap,
      compsByOwnerSnap,
      compsByUserEmailSnap,
      compsByEmailSnap,
      compsByCodeSnap,
    ] = await Promise.all([
      db.collection('claims').where('userId', '==', targetUid).get(),
      db.collection('claims').where('uid', '==', targetUid).get(),
      email
        ? db.collection('claims').where('email', '==', email).get()
        : Promise.resolve({ docs: [] } as any),
      email
        ? db.collection('claims').where('userEmail', '==', email).get()
        : Promise.resolve({ docs: [] } as any),
      codeUpper
        ? db.collection('claims').where('joinerCode', '==', codeUpper).get()
        : Promise.resolve({ docs: [] } as any),
      email
        ? db.collection('pedidos').where('user_email', '==', email).get()
        : Promise.resolve({ docs: [] } as any),
      email
        ? db.collection('pedidos').where('correo_joiner', '==', email).get()
        : Promise.resolve({ docs: [] } as any),
      codeUpper
        ? db.collection('pedidos').where('codigo_joiner', '==', codeUpper).get()
        : Promise.resolve({ docs: [] } as any),
      db.collection('pedidos').where('userId', '==', targetUid).get(),
      email
        ? db.collection('seguimiento_claims').where('user_email', '==', email).get()
        : Promise.resolve({ docs: [] } as any),
      email
        ? db.collection('seguimiento_claims').where('email', '==', email).get()
        : Promise.resolve({ docs: [] } as any),
      codeUpper
        ? db.collection('seguimiento_claims').where('codigo_joiner', '==', codeUpper).get()
        : Promise.resolve({ docs: [] } as any),
      db.collection('productos').get(),
      db.collection('tienda_productos').get(),
      db.collection('gos').get(),
      db.collection('group_orders').get(),
      db.collection('payments').where('userId', '==', targetUid).get(),
      email
        ? db.collection('payments').where('email', '==', email).get()
        : Promise.resolve({ docs: [] } as any),
      email
        ? db.collection('payments').where('userEmail', '==', email).get()
        : Promise.resolve({ docs: [] } as any),
      codeUpper
        ? db.collection('payments').where('joinerCode', '==', codeUpper).get()
        : Promise.resolve({ docs: [] } as any),
      email
        ? db.collection('comprobantes_pago').where('owner_email', '==', email).get()
        : Promise.resolve({ docs: [] } as any),
      email
        ? db.collection('comprobantes_pago').where('user_email', '==', email).get()
        : Promise.resolve({ docs: [] } as any),
      email
        ? db.collection('comprobantes_pago').where('email', '==', email).get()
        : Promise.resolve({ docs: [] } as any),
      codeUpper
        ? db.collection('comprobantes_pago').where('codigo_joiner', '==', codeUpper).get()
        : Promise.resolve({ docs: [] } as any),
    ]);

    const goMap = new Map<string, { title: string; image: string }>();
    gosSnap.docs.forEach((d) => {
      const go = d.data();
      const entry = {
        title: cleanStr(go.title || go.titulo || go.nombre || go.group_name || 'Group Order'),
        image: cleanStr(
          go.imagen_general || go.coverImage || go.cover_image || go.image || go.image_url || ''
        ),
      };
      goMap.set(String(d.id), entry);
      if (go.id !== undefined && go.id !== null) goMap.set(String(go.id), entry);
    });

    const prodMap = new Map<
      string,
      {
        price: number;
        image: string;
        title: string;
        goId: string;
        goTitle: string;
        goImage: string;
        claims: any;
      }
    >();
    prodSnap.docs.forEach((d) => {
      const p = d.data();
      const goId = cleanStr(p.go_id || '');
      const goInfo = goMap.get(goId);
      const entry = {
        price: toNum(p.precio || p.price || 0),
        image: cleanStr(p.imagen_producto || p.image || ''),
        title: cleanStr(p.nombre_producto || p.title || ''),
        goId,
        goTitle: goInfo?.title || '',
        goImage: goInfo?.image || '',
        claims: parseObject(p.claims_integrantes),
      };
      prodMap.set(String(d.id), entry);
      if (p.id !== undefined && p.id !== null) prodMap.set(String(p.id), entry);
    });

    const shopProdByName = new Map<string, string>();
    const shopProdById = new Map<string, string>();
    shopProdSnap.docs.forEach((d) => {
      const sp = d.data();
      const img = cleanStr(sp.imagen_producto || sp.image || sp.imagen || '');
      if (img) {
        shopProdById.set(String(d.id), img);
        if (sp.id !== undefined && sp.id !== null) shopProdById.set(String(sp.id), img);
        const nom = cleanLower(sp.nombre_producto || sp.title || sp.nombre || '');
        if (nom) shopProdByName.set(nom, img);
      }
    });

    const resolveShopImage = (ped: any, docId: string): string => {
      const direct = cleanStr(ped.imagen_producto || ped.image || ped.itemImage || '');
      if (direct) return direct;
      const pid = cleanStr(ped.producto_id || ped.productId || '');
      if (pid && shopProdById.has(pid)) return shopProdById.get(pid)!;
      if (shopProdById.has(docId)) return shopProdById.get(docId)!;
      const rawNom = cleanStr(ped.producto_nombre || ped.itemTitle || ped.detalles || '').replace(
        /^\d+x\s*/i,
        ''
      );
      const baseNom = cleanLower(rawNom.split('[')[0]?.split('(')[0] || '');
      if (baseNom && shopProdByName.has(baseNom)) return shopProdByName.get(baseNom)!;
      return '';
    };

    const resolveLegacyProduct = (claimKey: string) => {
      if (prodMap.has(claimKey)) {
        return { id: claimKey, info: prodMap.get(claimKey) };
      }
      const matchingIds = Array.from(prodMap.keys())
        .filter((key) => {
          if (!claimKey.startsWith(`${key}-`) && !claimKey.startsWith(`${key}_`)) return false;
          const rest = claimKey.slice(key.length + 1);
          return !/^\d+$/.test(rest);
        })
        .sort((a, b) => b.length - a.length);

      if (matchingIds.length) {
        const id = matchingIds[0];
        return { id, info: prodMap.get(id) };
      }
      const fallbackId = claimKey.split('-')[0];
      return { id: fallbackId, info: prodMap.get(fallbackId) };
    };

    const newGoMap = new Map<string, { title: string; image: string; items: any[] }>();
    newGosSnap.docs.forEach((d) => {
      const go = d.data();
      newGoMap.set(d.id, {
        title: cleanStr(go.title || go.titulo || 'Group Order'),
        image: cleanStr(go.coverImage || go.cover_image || go.imagen_general || ''),
        items: Array.isArray(go.items) ? go.items : [],
      });
    });

    const resolveProductForItem = (itemId: string) => {
      if (!itemId) return undefined;
      if (prodMap.has(itemId)) return prodMap.get(itemId);
      const matchingIds = Array.from(prodMap.keys())
        .filter((key) => {
          if (!itemId.startsWith(`${key}-`) && !itemId.startsWith(`${key}_`)) return false;
          const rest = itemId.slice(key.length + 1);
          return !/^\d+$/.test(rest);
        })
        .sort((a, b) => b.length - a.length);
      return matchingIds.length ? prodMap.get(matchingIds[0]) : undefined;
    };

    const newClaimsMap = new Map<string, any>();
    [
      ...newClaimsSnap.docs,
      ...newClaimsUidSnap.docs,
      ...newClaimsEmailSnap.docs,
      ...newClaimsUserEmailSnap.docs,
      ...newClaimsCodeSnap.docs,
    ].forEach((d: any) => {
      const data = d.data();
      if (cleanLower(data?.estado_confirmacion) !== 'cancelado') {
        newClaimsMap.set(d.id, { id: d.id, ...data });
      }
    });

    const newClaims = Array.from(newClaimsMap.values()).map((claim: any) => {
      const itemId = cleanStr(claim.itemId || claim.productId || '');
      const productInfo = resolveProductForItem(itemId);
      const matchedNewGo = Array.from(newGoMap.entries()).find(([, go]) =>
        go.items.some((item: any) => cleanStr(item.id || '') === itemId)
      );
      const goId = cleanStr(claim.goId || productInfo?.goId || matchedNewGo?.[0] || '');
      const newGoInfo = newGoMap.get(goId);
      const legacyGoInfo = goMap.get(goId);
      const variant = newGoInfo?.items.find((item: any) => cleanStr(item.id || '') === itemId);
      const goTitle = cleanStr(
        claim.goTitle || newGoInfo?.title || productInfo?.goTitle || legacyGoInfo?.title || ''
      );
      const memberName = cleanStr(
        claim.member || claim.memberName || claim.integrante || claim.variant || ''
      );
      const productTitle = cleanStr(productInfo?.title || variant?.label || variant?.name || '');
      const currentTitle = cleanStr(claim.itemTitle || claim.productTitle || claim.title || '');
      const genericTitle =
        !currentTitle ||
        /^(group order|art[ií]culo de group order|art[ií]culo|slot go|photocard \/ art[ií]culo go|[ií]tem sin nombre)$/i.test(
          currentTitle
        );
      const itemTitle = genericTitle
        ? [goTitle, memberName, productTitle].filter(Boolean).join(' — ') || currentTitle
        : currentTitle;

      const isShop = cleanLower(claim.source) === 'shop';
      const itemImage = isShop
        ? cleanStr(
            claim.itemImage ||
              claim.image ||
              shopProdById.get(itemId) ||
              shopProdByName.get(cleanLower(itemTitle.split('[')[0]?.split('(')[0] || '')) ||
              ''
          )
        : cleanStr(
            claim.itemImage ||
              claim.image ||
              variant?.image ||
              productInfo?.image ||
              newGoInfo?.image ||
              productInfo?.goImage ||
              legacyGoInfo?.image ||
              ''
          );

      const totalPrice = toNum(claim.totalPrice ?? claim.precio_total ?? claim.total ?? 0);
      const rawSt = cleanStr(claim.status || claim.estado_pago || 'Pendiente de pago');
      const normalizedSt = normalizePaymentStatus(rawSt);
      const amountPaid = isPaidWord(rawSt)
        ? totalPrice
        : Math.min(
            totalPrice,
            toNum(claim.amountPaid ?? claim.monto_abonado ?? claim.abonado ?? 0)
          );

      return {
        ...claim,
        userId: cleanStr(claim.userId || claim.uid || targetUid),
        joinerCode: cleanStr(claim.joinerCode || codeUpper || email),
        goId: goId || claim.goId,
        goTitle: goTitle || claim.goTitle,
        itemTitle,
        itemImage,
        member: memberName || claim.member,
        totalPrice,
        amountPaid,
        status: normalizedSt,
      };
    });

    const oldPedidosMap = new Map<string, any>();
    [
      ...oldPedidosEmailSnap.docs,
      ...oldPedidosCorreoSnap.docs,
      ...oldPedidosCodeSnap.docs,
      ...oldPedidosUidSnap.docs,
    ].forEach((d: any) => {
      const data = d.data();
      if (cleanLower(data?.estado_confirmacion) !== 'cancelado') {
        oldPedidosMap.set(d.id, data);
      }
    });

    const oldClaims = Array.from(oldPedidosMap.entries()).map(([docId, p]) => {
      const total = toNum(p.total_pagar ?? p.precio_total ?? p.totalPrice ?? 0);
      const rawPaymentStatus = cleanStr(p.estado_pago || p.status || 'Pendiente de pago');
      const estadoPago = normalizePaymentStatus(rawPaymentStatus);
      const paid = isPaidWord(rawPaymentStatus)
        ? total
        : Math.min(total, toNum(p.monto_abonado ?? p.abonado ?? p.amountPaid ?? 0));

      return {
        id: `shop-${cleanStr(p.id || docId)}`,
        userId: cleanStr(p.userId || p.uid || targetUid),
        joinerCode: cleanStr(p.codigo_joiner || p.joinerCode || codeUpper || email),
        joinerName: cleanStr(p.nombre_joiner || p.joinerName || userDocData?.name || email),
        source:
          cleanStr(p.tipo_servicio || p.source || '').toUpperCase() === 'GO' ? 'go' : 'shop',
        goId: p.go_id ? cleanStr(p.go_id) : undefined,
        itemId: cleanStr(p.producto_id || p.itemId || docId),
        itemTitle: cleanStr(p.producto_nombre || p.itemTitle || p.detalles || 'Ítem'),
        itemImage: resolveShopImage(p, docId),
        totalPrice: total,
        amountPaid: paid,
        status: estadoPago,
        createdAt: cleanStr(p.fecha_pago || p.created_at || p.createdAt || '2026-11-01'),
      };
    });

    const segMap = new Map<string, any>();
    [...segClaimsSnap.docs, ...segClaimsEmailAltSnap.docs, ...segClaimsCodeSnap.docs].forEach(
      (d: any) => {
        const data = d.data();
        if (cleanLower(data?.estado_confirmacion) !== 'cancelado') {
          segMap.set(d.id, data);
        }
      }
    );

    const segClaims = Array.from(segMap.entries()).map(([docId, sc]) => {
      const claimKey = cleanStr(sc.claim_key || docId);
      const resolved = resolveLegacyProduct(claimKey);
      const prodId = resolved.id;
      const prodInfo = resolved.info;

      const goName = cleanStr(sc.go_title || sc.go_nombre || prodInfo?.goTitle || 'Group Order');
      const memberName = cleanStr(sc.integrante || sc.slot || '');
      const itemName = cleanStr(
        sc.producto_nombre || prodInfo?.title || 'Photocard / artículo GO'
      );
      const fullTitle = `${goName} — ${memberName ? `${memberName} · ` : ''}${itemName}`;
      const memberClaims = prodInfo?.claims?.[memberName];
      const ownQuantity =
        memberClaims && typeof memberClaims === 'object' ? toNum(memberClaims[email] || 0) : 0;
      const quantity = Math.max(1, toNum(sc.cantidad || ownQuantity || 1));
      const unitPrice = toNum(sc.precio_unitario || prodInfo?.price || 0);
      const total = toNum(sc.precio_total || unitPrice * quantity || sc.monto_abonado || 0);
      const rawPaymentStatus = cleanStr(sc.estado_pago || 'Sin pagar');
      const st = normalizePaymentStatus(rawPaymentStatus);
      const paid = isPaidWord(rawPaymentStatus)
        ? total
        : Math.min(total, toNum(sc.monto_abonado || 0));

      return {
        id: claimKey,
        userId: cleanStr(sc.userId || sc.uid || targetUid),
        joinerCode: cleanStr(sc.codigo_joiner || codeUpper || email),
        joinerName: cleanStr(sc.nombre_joiner || userDocData?.name || email),
        source: 'go' as const,
        goId: cleanStr(sc.go_id || prodInfo?.goId || '') || undefined,
        goTitle: goName,
        itemId: prodId,
        itemTitle: fullTitle,
        member: memberName,
        itemImage: cleanStr(sc.imagen_producto || prodInfo?.image || prodInfo?.goImage || ''),
        quantity,
        totalPrice: total,
        amountPaid: paid,
        status: st,
        createdAt: cleanStr(sc.created_at || '2026-11-19'),
      };
    });

    const paymentsMap = new Map<string, any>();
    [
      ...paymentsByUidSnap.docs,
      ...paymentsByEmailSnap.docs,
      ...paymentsByUserEmailSnap.docs,
      ...paymentsByCodeSnap.docs,
    ].forEach((d: any) => {
      paymentsMap.set(d.id, { id: d.id, ...d.data() });
    });
    const payments = Array.from(paymentsMap.values());

    const approvedPaymentsTotal = payments
      .filter((pay: any) => {
        const st = cleanLower(pay.status || pay.estado || '');
        return (
          st.includes('verific') ||
          st === 'aprobado' ||
          st === 'approved' ||
          st === 'confirmado'
        );
      })
      .reduce(
        (sum: number, pay: any) =>
          sum + toNum(pay.amount ?? pay.monto ?? pay.total ?? pay.amountPaid ?? 0),
        0
      );

    const extraCompsMap = new Map<string, any>();
    [
      ...compsByOwnerSnap.docs,
      ...compsByUserEmailSnap.docs,
      ...compsByEmailSnap.docs,
      ...compsByCodeSnap.docs,
    ].forEach((d: any) => {
      extraCompsMap.set(d.id, { id: d.id, ...d.data() });
    });

    const extraApprovedTotal = Array.from(extraCompsMap.values())
      .filter((c: any) => {
        const st = cleanLower(c.status || c.estado || '');
        return (
          st.includes('verific') ||
          st === 'aprobado' ||
          st === 'approved' ||
          st === 'confirmado'
        );
      })
      .reduce(
        (sum: number, c: any) =>
          sum + toNum(c.amount ?? c.monto ?? c.total ?? c.amountPaid ?? 0),
        0
      );

    const totalApprovedCredit = Math.max(approvedPaymentsTotal, extraApprovedTotal);

    const rawCombinedClaims = [...newClaims, ...oldClaims, ...segClaims];
    const dedupedClaimsMap = new Map<string, any>();
    rawCombinedClaims.forEach((c: any) => {
      const rawId = cleanLower(c.id || '');
      const baseId = rawId.replace(/^shop-/, '');
      const dedupKey =
        baseId ||
        `${cleanStr(c.source || 'go').toLowerCase()}__${cleanLower(c.itemId)}__${cleanLower(
          c.itemTitle
        )}__${toNum(c.totalPrice || 0).toFixed(2)}__${cleanStr(c.createdAt)}`;

      const existing = dedupedClaimsMap.get(dedupKey);
      if (!existing) {
        dedupedClaimsMap.set(dedupKey, c);
      } else {
        const mergedImage = cleanStr(c.itemImage || existing.itemImage || '');
        const mergedPaid = Math.max(toNum(existing.amountPaid || 0), toNum(c.amountPaid || 0));
        dedupedClaimsMap.set(dedupKey, {
          ...existing,
          ...c,
          itemImage: mergedImage,
          amountPaid: mergedPaid,
        });
      }
    });

    const claims = Array.from(dedupedClaimsMap.values());
    const currentPaidSum = claims.reduce((sum: number, c: any) => sum + toNum(c.amountPaid || 0), 0);
    const totalPriceSum = claims.reduce((sum: number, c: any) => sum + toNum(c.totalPrice || 0), 0);

    if (totalApprovedCredit > currentPaidSum && totalPriceSum > 0) {
      let remainingCredit = totalApprovedCredit - currentPaidSum;
      for (const c of claims) {
        if (remainingCredit <= 0) break;
        const total = toNum(c.totalPrice || 0);
        const paid = toNum(c.amountPaid || 0);
        const pending = Math.max(0, total - paid);
        if (pending > 0) {
          const applyNow = Math.min(pending, remainingCredit);
          const nextPaid = paid + applyNow;
          c.amountPaid = nextPaid;
          remainingCredit -= applyNow;
          c.status = nextPaid >= total - 0.001 ? 'Pagado completo' : 'Pagado parcial';
        }
      }
    }

    let profile: JoinerProfile | null = snap.exists ? (snap.data() as JoinerProfile) : null;
    if (!profile && email) {
      const oldProfSnap = await db
        .collection('perfiles_joiners')
        .where('correo', '==', email)
        .limit(1)
        .get();
      if (!oldProfSnap.empty) {
        const op = oldProfSnap.docs[0].data();
        profile = {
          uid: targetUid,
          joinerCode: cleanStr(op.codigo || codeUpper || 'HYU'),
          name: cleanStr(op.nombre || email),
          email,
          whatsapp: cleanStr(op.telefono || op.whatsapp || ''),
          role: 'joiner',
          totalSpent: 0,
          lateFees: 0,
          wishlist: [],
          createdAt: new Date().toISOString(),
        };
      }
    }

    return NextResponse.json({ profile, claims, payments }, { status: 200 });
  } catch (err: any) {
    const status = err?.message === 'UNAUTHORIZED' ? 401 : 500;
    return NextResponse.json({ error: err?.message || 'Error interno' }, { status });
  }
}

export async function POST(request: Request) {
  try {
    const decoded = await requireUser(request);
    const body = await request.json();
    const name = cleanStr(body.name);
    const whatsapp = cleanStr(body.whatsapp);

    if (!name || !whatsapp) {
      return NextResponse.json(
        { error: 'Nombre y WhatsApp son obligatorios' },
        { status: 400 }
      );
    }

    const userRef = db.collection('users').doc(decoded.uid);
    const existing = await userRef.get();
    if (existing.exists) {
      await userRef.update({ name, whatsapp });
      const updated = await userRef.get();
      return NextResponse.json({ profile: updated.data() }, { status: 200 });
    }

    const counterRef = db.collection('counters').doc('joiners');
    const profile = await db.runTransaction(async (tx) => {
      const cSnap = await tx.get(counterRef);
      const nextNum = (cSnap.exists ? Number(cSnap.data()?.seq || 0) : 0) + 1;
      tx.set(counterRef, { seq: nextNum }, { merge: true });

      const joinerCode = `HYU-${String(nextNum).padStart(3, '0')}`;
      const newProfile: JoinerProfile = {
        uid: decoded.uid,
        joinerCode,
        name,
        email: decoded.email || '',
        whatsapp,
        role: cleanLower(decoded.email) === 'liahwang1852@gmail.com' ? 'admin' : 'joiner',
        totalSpent: 0,
        lateFees: 0,
        wishlist: [],
        createdAt: new Date().toISOString(),
      };
      tx.set(userRef, newProfile);
      return newProfile;
    });

    return NextResponse.json({ profile }, { status: 201 });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Error al registrar' }, { status: 400 });
  }
}
