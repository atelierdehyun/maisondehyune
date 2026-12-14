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
    s === 'approved' ||
    s === 'verificado' ||
    s === 'verified' ||
    s === 'confirmado' ||
    s === 'confirmed' ||
    s === 'paid'
  );
}

function isCancelledStatusWord(value: unknown): boolean {
  const s = String(value || '').trim().toLowerCase();
  return s === 'cancelado' || s === 'cancelled' || s === 'anulado';
}

function isApprovedPayment(pay: any): boolean {
  const st = String(pay?.status || pay?.estado || '').trim().toLowerCase();
  return (
    st.includes('verific') ||
    st === 'aprobado' ||
    st === 'approved' ||
    st === 'confirmado' ||
    st === 'confirmed' ||
    st === 'pagado' ||
    st === 'paid'
  );
}

function normalizePaymentStatus(value: unknown): string {
  const status = String(value || 'Pendiente de pago').trim();
  const normalized = status.toLowerCase();
  if (normalized === 'cancelado' || normalized === 'cancelled') return 'Cancelado';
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

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export async function GET(request: Request) {
  try {
    const decoded = await requireUser(request);
    const { searchParams } = new URL(request.url);
    const povUid = cleanStr(searchParams.get('povUid'));
    const isAdminUser = cleanLower(decoded.email) === 'liahwang1852@gmail.com';

    let targetUid = decoded.uid;
    let email = cleanLower(decoded.email);
    let rawEmail = cleanStr(decoded.email);

    if (isAdminUser && povUid) {
      targetUid = povUid;
      const targetUserSnap = await db.collection('users').doc(povUid).get();
      if (targetUserSnap.exists && targetUserSnap.data()?.email) {
        rawEmail = cleanStr(targetUserSnap.data()?.email);
        email = cleanLower(rawEmail);
      } else if (povUid.includes('@')) {
        rawEmail = povUid;
        email = cleanLower(povUid);
      }
    }

    const userRef = db.collection('users').doc(targetUid);
    const snap = await userRef.get();
    const userDocData = snap.exists ? (snap.data() as Record<string, any>) : {};

    if (!email && userDocData?.email) {
      rawEmail = cleanStr(userDocData.email);
      email = cleanLower(rawEmail);
    }

    let joinerCode = cleanStr(
      userDocData?.joinerCode || userDocData?.codigo_joiner || userDocData?.codigo
    );

    const knownUids = new Set<string>([targetUid].filter(Boolean));
    if (userDocData?.uid) knownUids.add(cleanStr(userDocData.uid));

    let mergedUserDocData: Record<string, any> = { ...userDocData };

    if (email) {
      const byEmailUsers = await db
        .collection('users')
        .where('email', '==', email)
        .get();
      byEmailUsers.docs.forEach((doc) => {
        knownUids.add(doc.id);
        const u = doc.data() || {};
        mergedUserDocData = { ...u, ...mergedUserDocData };
        if (u?.uid) knownUids.add(cleanStr(u.uid));
        if (!joinerCode) {
          joinerCode = cleanStr(u.joinerCode || u.codigo_joiner || u.codigo);
        }
      });
    }

    if (!email && joinerCode) {
      const byCodeUsers = await db
        .collection('users')
        .where('joinerCode', '==', joinerCode.toUpperCase())
        .limit(1)
        .get();
      if (!byCodeUsers.empty) {
        const u = byCodeUsers.docs[0].data() || {};
        mergedUserDocData = { ...u, ...mergedUserDocData };
        rawEmail = cleanStr(u.email);
        email = cleanLower(rawEmail);
        knownUids.add(byCodeUsers.docs[0].id);
        if (!targetUid || targetUid === decoded.uid) {
          targetUid = byCodeUsers.docs[0].id;
        }
      }
    }

    const walletBalance = round2(
      Math.max(
        0,
        toNum(
          mergedUserDocData?.walletBalance ??
            mergedUserDocData?.saldo_billetera ??
            mergedUserDocData?.wallet ??
            mergedUserDocData?.saldoFavor ??
            0
        )
      )
    );

    const codeUpper = joinerCode.toUpperCase();
    const isValidSpecificCode =
      Boolean(codeUpper) && codeUpper !== 'HYU' && codeUpper !== 'HYU-000';
    const emailVariants = Array.from(new Set([email, rawEmail].filter(Boolean)));

    const belongsToTargetUser = (record: Record<string, any>): boolean => {
      const recUid = cleanStr(record.userId || record.uid);
      if (recUid && knownUids.has(recUid)) {
        return true;
      }

      const recEmails = [
        cleanLower(record.email),
        cleanLower(record.userEmail),
        cleanLower(record.user_email),
        cleanLower(record.correo_joiner),
        cleanLower(record.owner_email),
      ].filter(Boolean);
      if (email && recEmails.includes(email)) {
        return true;
      }

      const recCode = cleanStr(
        record.joinerCode || record.codigo_joiner || record.codigo
      ).toUpperCase();
      if (isValidSpecificCode && recCode && recCode === codeUpper) {
        return true;
      }

      return false;
    };

    const queryByEmailFields = async (
      colName: string,
      fields: string[]
    ): Promise<any[]> => {
      if (emailVariants.length === 0) return [];
      const promises: Promise<any>[] = [];
      for (const field of fields) {
        for (const val of emailVariants) {
          promises.push(db.collection(colName).where(field, '==', val).get());
        }
      }
      const snaps = await Promise.all(promises);
      return snaps.flatMap((s) => s.docs || []);
    };

    const [
      newClaimsSnap,
      newClaimsUidSnap,
      newClaimsCodeSnap,
      newClaimsEmailDocs,
      oldPedidosCodeSnap,
      oldPedidosUidSnap,
      oldPedidosUidAltSnap,
      oldPedidosEmailDocs,
      segClaimsCodeSnap,
      segClaimsUidSnap,
      segClaimsEmailDocs,
      prodSnap,
      shopProdSnap,
      gosSnap,
      newGosSnap,
      paymentsByUidSnap,
      paymentsByCodeSnap,
      paymentsEmailDocs,
      compsByCodeSnap,
      compsEmailDocs,
    ] = await Promise.all([
      db.collection('claims').where('userId', '==', targetUid).get(),
      db.collection('claims').where('uid', '==', targetUid).get(),
      isValidSpecificCode
        ? db.collection('claims').where('joinerCode', '==', codeUpper).get()
        : Promise.resolve({ docs: [] } as any),
      queryByEmailFields('claims', ['email', 'userEmail', 'user_email']),
      isValidSpecificCode
        ? db.collection('pedidos').where('codigo_joiner', '==', codeUpper).get()
        : Promise.resolve({ docs: [] } as any),
      db.collection('pedidos').where('userId', '==', targetUid).get(),
      db.collection('pedidos').where('uid', '==', targetUid).get(),
      queryByEmailFields('pedidos', ['user_email', 'correo_joiner', 'email', 'userEmail']),
      isValidSpecificCode
        ? db.collection('seguimiento_claims').where('codigo_joiner', '==', codeUpper).get()
        : Promise.resolve({ docs: [] } as any),
      db.collection('seguimiento_claims').where('userId', '==', targetUid).get(),
      queryByEmailFields('seguimiento_claims', ['user_email', 'correo_joiner', 'email']),
      db.collection('productos').get(),
      db.collection('tienda_productos').get(),
      db.collection('gos').get(),
      db.collection('group_orders').get(),
      db.collection('payments').where('userId', '==', targetUid).get(),
      isValidSpecificCode
        ? db.collection('payments').where('joinerCode', '==', codeUpper).get()
        : Promise.resolve({ docs: [] } as any),
      queryByEmailFields('payments', ['email', 'userEmail', 'user_email']),
      isValidSpecificCode
        ? db.collection('comprobantes_pago').where('codigo_joiner', '==', codeUpper).get()
        : Promise.resolve({ docs: [] } as any),
      queryByEmailFields('comprobantes_pago', ['owner_email', 'user_email', 'email']),
    ]);

    const cancelledGoIds = new Set<string>();
    const cancelledGoTitles = new Set<string>();

    const registerGoCancellation = (goObj: any, docId: string) => {
      if (
        isCancelledStatusWord(goObj?.status) ||
        isCancelledStatusWord(goObj?.estado) ||
        isCancelledStatusWord(goObj?.estado_go)
      ) {
        if (docId) cancelledGoIds.add(cleanLower(docId));
        if (goObj?.id !== undefined && goObj?.id !== null) {
          cancelledGoIds.add(cleanLower(goObj.id));
        }
        const titleVal = cleanLower(
          goObj?.title || goObj?.titulo || goObj?.nombre || goObj?.group_name || ''
        );
        if (titleVal) cancelledGoTitles.add(titleVal);
      }
    };

    const goMap = new Map<string, { title: string; image: string; cancelled: boolean }>();
    gosSnap.docs.forEach((d) => {
      const go = d.data() || {};
      registerGoCancellation(go, String(d.id));
      const isCanc =
        isCancelledStatusWord(go.status) ||
        isCancelledStatusWord(go.estado) ||
        isCancelledStatusWord(go.estado_go);
      const entry = {
        title: cleanStr(go.title || go.titulo || go.nombre || go.group_name || 'Group Order'),
        image: cleanStr(
          go.imagen_general || go.coverImage || go.cover_image || go.image || go.image_url || ''
        ),
        cancelled: isCanc,
      };
      goMap.set(String(d.id), entry);
      if (go.id !== undefined && go.id !== null) goMap.set(String(go.id), entry);
    });

    const newGoMap = new Map<
      string,
      { title: string; image: string; items: any[]; cancelled: boolean }
    >();
    newGosSnap.docs.forEach((d) => {
      const go = d.data() || {};
      registerGoCancellation(go, String(d.id));
      const isCanc =
        isCancelledStatusWord(go.status) ||
        isCancelledStatusWord(go.estado) ||
        isCancelledStatusWord(go.estado_go);
      newGoMap.set(d.id, {
        title: cleanStr(go.title || go.titulo || 'Group Order'),
        image: cleanStr(go.coverImage || go.cover_image || go.imagen_general || ''),
        items: Array.isArray(go.items) ? go.items : [],
        cancelled: isCanc,
      });
    });

    const isItemCancelled = (item: any): boolean => {
      if (!item) return false;
      if (
        isCancelledStatusWord(item.estado_confirmacion) ||
        isCancelledStatusWord(item.status) ||
        isCancelledStatusWord(item.estado_go)
      ) {
        return true;
      }
      const goId = cleanLower(item.goId || item.go_id || '');
      if (goId && cancelledGoIds.has(goId)) return true;

      const goTitle = cleanLower(item.goTitle || item.go_title || item.nombre_go || '');
      if (goTitle && cancelledGoTitles.has(goTitle)) return true;

      const fullTitle = cleanLower(
        item.itemTitle || item.producto_nombre || item.title || ''
      );
      for (const cTitle of cancelledGoTitles) {
        if (cTitle && fullTitle.includes(cTitle)) return true;
      }
      return false;
    };

    const prodMap = new Map<
      string,
      {
        docId: string;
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
        docId: String(d.id),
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

    // 1. Colección `claims`
    const newClaimsMap = new Map<string, any>();
    [
      ...newClaimsSnap.docs,
      ...newClaimsUidSnap.docs,
      ...newClaimsCodeSnap.docs,
      ...newClaimsEmailDocs,
    ].forEach((d: any) => {
      const data = d.data();
      if (belongsToTargetUser(data)) {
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

      const cancelled =
        isItemCancelled(claim) ||
        Boolean(newGoInfo?.cancelled) ||
        Boolean(legacyGoInfo?.cancelled);

      const totalPrice = round2(toNum(claim.totalPrice ?? claim.precio_total ?? claim.total ?? 0));
      const rawSt = cleanStr(claim.status || claim.estado_pago || 'Pendiente de pago');
      const normalizedSt = cancelled ? 'Cancelado' : normalizePaymentStatus(rawSt);
      const amountPaid = isPaidWord(rawSt)
        ? totalPrice
        : round2(
            Math.min(
              totalPrice,
              toNum(claim.amountPaid ?? claim.monto_abonado ?? claim.abonado ?? 0)
            )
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
        isCancelled: cancelled,
      };
    });

    // 2. Colección `pedidos` (Tienda / Shop y legacy)
    const oldPedidosMap = new Map<string, any>();
    [
      ...oldPedidosCodeSnap.docs,
      ...oldPedidosUidSnap.docs,
      ...oldPedidosUidAltSnap.docs,
      ...oldPedidosEmailDocs,
    ].forEach((d: any) => {
      const data = d.data();
      if (belongsToTargetUser(data)) {
        oldPedidosMap.set(d.id, data);
      }
    });

    const oldClaims = Array.from(oldPedidosMap.entries()).map(([docId, p]) => {
      const cancelled = isItemCancelled(p);
      const total = round2(
        toNum(p.total_pagar ?? p.precio_total ?? p.totalPrice ?? p.total ?? p.precio ?? 0)
      );
      const rawPaymentStatus = cleanStr(p.estado_pago || p.status || 'Pendiente de pago');
      const estadoPago = cancelled ? 'Cancelado' : normalizePaymentStatus(rawPaymentStatus);
      const paid = isPaidWord(rawPaymentStatus)
        ? total
        : round2(
            Math.min(total, toNum(p.monto_abonado ?? p.abonado ?? p.amountPaid ?? 0))
          );

      return {
        id: `shop-${docId}`,
        userId: cleanStr(p.userId || p.uid || targetUid),
        joinerCode: cleanStr(p.codigo_joiner || p.joinerCode || codeUpper || email),
        joinerName: cleanStr(p.nombre_joiner || p.joinerName || userDocData?.name || email),
        source:
          cleanStr(p.tipo_servicio || p.source || '').toUpperCase() === 'GO' ? 'go' : 'shop',
        goId: p.go_id ? cleanStr(p.go_id) : undefined,
        itemId: cleanStr(p.producto_id || p.itemId || docId),
        itemTitle: cleanStr(p.producto_nombre || p.itemTitle || p.detalles || 'Ítem'),
        itemImage: resolveShopImage(p, docId),
        quantity: Math.max(1, toNum(p.cantidad || p.quantity || 1)),
        totalPrice: total,
        amountPaid: paid,
        status: estadoPago,
        isCancelled: cancelled,
        createdAt: cleanStr(p.fecha_pago || p.created_at || p.createdAt || '2026-11-01'),
      };
    });

    // 3. Colección `seguimiento_claims`
    const segMap = new Map<string, any>();
    [...segClaimsCodeSnap.docs, ...segClaimsUidSnap.docs, ...segClaimsEmailDocs].forEach(
      (d: any) => {
        const data = d.data();
        if (belongsToTargetUser(data)) {
          segMap.set(d.id, data);
        }
      }
    );

    const existingSegKeys = new Set<string>();
    const segClaims = Array.from(segMap.entries()).map(([docId, sc]) => {
      const claimKey = cleanStr(sc.claim_key || docId);
      existingSegKeys.add(cleanLower(claimKey));
      const resolved = resolveLegacyProduct(claimKey);
      const prodId = resolved.id;
      const prodInfo = resolved.info;
      const resolvedGoId = cleanStr(sc.go_id || prodInfo?.goId || '');
      const cancelled =
        isItemCancelled(sc) ||
        Boolean(goMap.get(resolvedGoId)?.cancelled) ||
        Boolean(newGoMap.get(resolvedGoId)?.cancelled);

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
      const total = round2(
        toNum(sc.precio_total || unitPrice * quantity || sc.monto_abonado || 0)
      );
      const rawPaymentStatus = cleanStr(sc.estado_pago || 'Sin pagar');
      const st = cancelled ? 'Cancelado' : normalizePaymentStatus(rawPaymentStatus);
      const paid = isPaidWord(rawPaymentStatus)
        ? total
        : round2(Math.min(total, toNum(sc.monto_abonado ?? sc.amountPaid ?? 0)));

      return {
        id: claimKey,
        userId: cleanStr(sc.userId || sc.uid || targetUid),
        joinerCode: cleanStr(sc.codigo_joiner || codeUpper || email),
        joinerName: cleanStr(sc.nombre_joiner || userDocData?.name || email),
        source: 'go' as const,
        goId: resolvedGoId || undefined,
        goTitle: goName,
        itemId: prodId,
        itemTitle: fullTitle,
        member: memberName,
        itemImage: cleanStr(sc.imagen_producto || prodInfo?.image || prodInfo?.goImage || ''),
        quantity,
        totalPrice: total,
        amountPaid: paid,
        status: st,
        isCancelled: cancelled,
        createdAt: cleanStr(sc.created_at || '2026-11-19'),
      };
    });

    // 4. Respaldo directo desde `productos.claims_integrantes`
    const directProductClaims: any[] = [];
    if (email || isValidSpecificCode) {
      prodSnap.docs.forEach((d) => {
        const p = d.data();
        const prodId = String(p.id ?? d.id);
        const goId = cleanStr(p.go_id || '');
        const goInfo = goMap.get(goId);
        if (goInfo?.cancelled) return;
        const goName = cleanStr(goInfo?.title || 'Group Order');
        const itemName = cleanStr(p.nombre_producto || p.title || 'Artículo GO');
        const unitPrice = toNum(p.precio || p.price || 0);
        const itemImg = cleanStr(p.imagen_producto || p.image || goInfo?.image || '');
        const claimsObj = parseObject(p.claims_integrantes);

        Object.entries(claimsObj).forEach(([slot, rawVal]: [string, any]) => {
          let qty = 0;
          if (typeof rawVal === 'string') {
            const v = cleanLower(rawVal);
            if ((email && v === email) || (isValidSpecificCode && v === cleanLower(codeUpper))) {
              qty = 1;
            }
          } else if (rawVal && typeof rawVal === 'object') {
            for (const [k, count] of Object.entries(rawVal)) {
              const kl = cleanLower(k);
              if ((email && kl === email) || (isValidSpecificCode && kl === cleanLower(codeUpper))) {
                qty += toNum(count);
              }
            }
          }

          if (qty <= 0) return;

          const claimKey = `${prodId}-${slot}`;
          const claimKeyWithEmail = email ? `${prodId}-${slot}-${email}` : claimKey;
          if (
            existingSegKeys.has(cleanLower(claimKey)) ||
            existingSegKeys.has(cleanLower(claimKeyWithEmail))
          ) {
            return;
          }

          const alreadyInNewClaims = newClaims.some(
            (nc) =>
              cleanLower(nc.id) === cleanLower(claimKey) ||
              cleanLower(nc.id) === cleanLower(claimKeyWithEmail) ||
              (cleanStr(nc.itemId) === prodId && cleanLower(nc.member) === cleanLower(slot))
          );
          if (alreadyInNewClaims) return;

          directProductClaims.push({
            id: claimKey,
            userId: targetUid,
            joinerCode: isValidSpecificCode ? codeUpper : email,
            joinerName: cleanStr(userDocData?.name || email),
            source: 'go' as const,
            goId: goId || undefined,
            goTitle: goName,
            itemId: prodId,
            itemTitle: `${goName} — ${slot ? `${slot} · ` : ''}${itemName}`,
            member: slot,
            itemImage: itemImg,
            quantity: qty,
            totalPrice: round2(unitPrice * qty),
            amountPaid: 0,
            status: 'Pendiente de pago',
            isCancelled: false,
            createdAt: cleanStr(p.created_at || '2026-11-19'),
          });
        });
      });
    }

    // Deduplicación de ítems evitando duplicar pedidos de tienda entre `claims` y `pedidos`
    const rawCombinedClaims = [
      ...newClaims,
      ...oldClaims,
      ...segClaims,
      ...directProductClaims,
    ];
    const dedupedClaimsMap = new Map<string, any>();
    rawCombinedClaims.forEach((c: any) => {
      const rawId = cleanLower(c.id || '').replace(/^shop-/, '');
      const dedupKey =
        rawId ||
        `${cleanStr(c.source || 'go').toLowerCase()}__${cleanLower(c.itemId)}__${cleanLower(
          c.itemTitle
        )}__${toNum(c.totalPrice || 0).toFixed(2)}__${cleanStr(c.createdAt)}`;

      const existing = dedupedClaimsMap.get(dedupKey);
      if (!existing) {
        dedupedClaimsMap.set(dedupKey, c);
      } else {
        const mergedCancelled = Boolean(existing.isCancelled || c.isCancelled);
        const mergedImage = cleanStr(c.itemImage || existing.itemImage || '');
        const mergedPaid = round2(
          Math.max(toNum(existing.amountPaid || 0), toNum(c.amountPaid || 0))
        );
        const mergedTotal = round2(
          Math.max(toNum(existing.totalPrice || 0), toNum(c.totalPrice || 0))
        );
        dedupedClaimsMap.set(dedupKey, {
          ...existing,
          ...c,
          id: existing.id || c.id,
          itemImage: mergedImage,
          totalPrice: mergedTotal,
          amountPaid: mergedPaid,
          isCancelled: mergedCancelled,
          status: mergedCancelled
            ? 'Cancelado'
            : mergedTotal > 0 && mergedPaid >= mergedTotal - 0.001
            ? 'Pagado completo'
            : mergedPaid > 0
            ? 'Pagado parcial'
            : existing.status || c.status,
        });
      }
    });

    const allDedupedClaims = Array.from(dedupedClaimsMap.values());

    // Unir comprobantes de `payments` y `comprobantes_pago` sin perder ninguno
    const paymentsMap = new Map<string, any>();
    [...paymentsByUidSnap.docs, ...paymentsByCodeSnap.docs, ...paymentsEmailDocs].forEach(
      (d: any) => {
        const data = d.data();
        if (belongsToTargetUser(data)) {
          paymentsMap.set(`pay_${d.id}`, { id: d.id, sourceCollection: 'payments', ...data });
        }
      }
    );

    const seenReceipts = new Set<string>();
    paymentsMap.forEach((p) => {
      const recNum = cleanLower(p.receiptNumber || p.reference || '');
      if (recNum) seenReceipts.add(recNum);
    });

    [...compsByCodeSnap.docs, ...compsEmailDocs].forEach((d: any) => {
      const data = d.data();
      if (!belongsToTargetUser(data)) return;
      const recNum = cleanLower(data.reference || data.receiptNumber || '');
      if (recNum && seenReceipts.has(recNum)) return;
      if (recNum) seenReceipts.add(recNum);
      paymentsMap.set(`comp_${d.id}`, {
        id: d.id,
        sourceCollection: 'comprobantes_pago',
        receiptNumber: cleanStr(data.reference || d.id.slice(0, 8).toUpperCase()),
        amount: toNum(data.amount || 0),
        status: cleanStr(data.status || 'Pendiente'),
        items_detalle: Array.isArray(data.items_detalle) ? data.items_detalle : [],
        createdAt: cleanStr(data.created_at || data.payment_date || new Date().toISOString()),
        ...data,
      });
    });

    const payments = Array.from(paymentsMap.values());

    // 1. Aplicar asignaciones específicas (allocations / items_detalle) de comprobantes APROBADOS
    const claimByNormId = new Map<string, any>();
    allDedupedClaims.forEach((c: any) => {
      const fullNorm = cleanLower(c.id);
      const strippedNorm = fullNorm.replace(/^shop-/, '');
      if (fullNorm) claimByNormId.set(fullNorm, c);
      if (strippedNorm) claimByNormId.set(strippedNorm, c);
    });

    const directAllocatedByClaim = new Map<string, number>();

    payments.forEach((pay: any) => {
      if (!isApprovedPayment(pay)) return;

      const allocs =
        Array.isArray(pay.allocations) && pay.allocations.length > 0
          ? pay.allocations
          : Array.isArray(pay.items_detalle)
          ? pay.items_detalle.map((it: any) => ({
              claimId: String(it?.claimKey || it?.idUnico || ''),
              amount: toNum(it?.monto ?? it?.amount ?? 0),
            }))
          : [];

      allocs.forEach((al: any) => {
        const rawCid = cleanLower(al?.claimId || '');
        const normCid = rawCid.replace(/^shop-/, '');
        const amt = round2(toNum(al?.amount || 0));
        const targetClaim = claimByNormId.get(rawCid) || claimByNormId.get(normCid);
        if (targetClaim && amt > 0 && !targetClaim.isCancelled) {
          const key = cleanLower(targetClaim.id);
          directAllocatedByClaim.set(
            key,
            round2((directAllocatedByClaim.get(key) || 0) + amt)
          );
        }
      });
    });

    directAllocatedByClaim.forEach((allocAmt, key) => {
      const c = claimByNormId.get(key);
      if (!c || c.isCancelled) return;
      const total = round2(toNum(c.totalPrice || 0));
      const nextPaid = round2(Math.min(total, Math.max(toNum(c.amountPaid || 0), allocAmt)));
      c.amountPaid = nextPaid;
      c.status =
        total > 0 && nextPaid >= total - 0.001
          ? 'Pagado completo'
          : nextPaid > 0
          ? 'Pagado parcial'
          : c.status;
    });

    const cancelledClaims = allDedupedClaims.filter((c: any) => Boolean(c.isCancelled));
    const claims = allDedupedClaims.filter((c: any) => !c.isCancelled);

    let profile: JoinerProfile | null = snap.exists
      ? ({
          ...(snap.data() as JoinerProfile),
          walletBalance,
          saldo_billetera: walletBalance,
        } as any)
      : null;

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
          joinerCode: cleanStr(op.codigo || (isValidSpecificCode ? codeUpper : 'HYU')),
          name: cleanStr(op.nombre || email),
          email,
          whatsapp: cleanStr(op.telefono || op.whatsapp || ''),
          role: 'joiner',
          totalSpent: 0,
          lateFees: 0,
          walletBalance,
          saldo_billetera: walletBalance,
          wishlist: [],
          createdAt: new Date().toISOString(),
        } as any;
      }
    }

    return NextResponse.json(
      {
        profile,
        walletBalance,
        claims,
        cancelledClaims,
        payments,
      },
      { status: 200 }
    );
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
