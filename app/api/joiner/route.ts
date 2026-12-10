import { NextResponse } from 'next/server';
import { db, requireUser } from '@/lib/firebaseAdmin';
import type { JoinerProfile } from '@/lib/types';

export const dynamic = 'force-dynamic';

function parseObject(value: unknown): Record<string, any> {
  if (value && typeof value === 'object' && !Array.isArray(value)) return value as Record<string, any>;
  if (typeof value === 'string' && value.trim()) {
    try {
      const parsed = JSON.parse(value);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed;
    } catch {}
  }
  return {};
}

function normalizePaymentStatus(value: unknown): string {
  const status = String(value || 'Pendiente de pago').trim();
  const normalized = status.toLowerCase();
  if (normalized === 'pagado') return 'Pagado completo';
  if (normalized === 'abonado' || normalized === 'abono parcial') return 'Pagado parcial';
  if (normalized === 'sin pagar') return 'Pendiente de pago';
  return status;
}

export async function GET(request: Request) {
  try {
    const decoded = await requireUser(request);
    const { searchParams } = new URL(request.url);
    const povUid = searchParams.get('povUid');
    const isAdminUser = (decoded.email || '').toLowerCase() === 'liahwang1852@gmail.com';

    let targetUid = decoded.uid;
    let email = (decoded.email || '').trim().toLowerCase();

    if (isAdminUser && povUid) {
      targetUid = povUid;
      const targetUserSnap = await db.collection('users').doc(povUid).get();
      if (targetUserSnap.exists && targetUserSnap.data()?.email) {
        email = String(targetUserSnap.data()?.email).trim().toLowerCase();
      } else if (povUid.includes('@')) {
        email = povUid.trim().toLowerCase();
      }
    }

    const userRef = db.collection('users').doc(targetUid);
    const snap = await userRef.get();

    const [
      newClaimsSnap,
      newClaimsUidSnap,
      oldPedidosEmailSnap,
      oldPedidosCorreoSnap,
      segClaimsSnap,
      prodSnap,
      gosSnap,
      newGosSnap,
      paymentsSnap,
    ] = await Promise.all([
      db.collection('claims').where('userId', '==', targetUid).get(),
      db.collection('claims').where('uid', '==', targetUid).get(),
      email ? db.collection('pedidos').where('user_email', '==', email).get() : Promise.resolve({ docs: [] } as any),
      email ? db.collection('pedidos').where('correo_joiner', '==', email).get() : Promise.resolve({ docs: [] } as any),
      email ? db.collection('seguimiento_claims').where('user_email', '==', email).get() : Promise.resolve({ docs: [] } as any),
      db.collection('productos').get(),
      db.collection('gos').get(),
      db.collection('group_orders').get(),
      db.collection('payments').where('userId', '==', targetUid).get(),
    ]);

    const goMap = new Map<string, { title: string; image: string }>();
    gosSnap.docs.forEach((d) => {
      const go = d.data();
      const entry = {
        title: String(go.title || go.titulo || go.nombre || go.group_name || 'Group Order'),
        image: String(go.imagen_general || go.coverImage || go.cover_image || go.image || go.image_url || ''),
      };
      goMap.set(String(d.id), entry);
      if (go.id !== undefined && go.id !== null) goMap.set(String(go.id), entry);
    });

    const prodMap = new Map<string, { price: number; image: string; title: string; goId: string; goTitle: string; goImage: string; claims: any }>();
    prodSnap.docs.forEach((d) => {
      const p = d.data();
      const goId = String(p.go_id || '');
      const goInfo = goMap.get(goId);
      const entry = {
        price: Number(p.precio || p.price || 0),
        image: String(p.imagen_producto || p.image || ''),
        title: String(p.nombre_producto || p.title || ''),
        goId,
        goTitle: goInfo?.title || '',
        goImage: goInfo?.image || '',
        claims: parseObject(p.claims_integrantes),
      };
      prodMap.set(String(d.id), entry);
      if (p.id !== undefined && p.id !== null) prodMap.set(String(p.id), entry);
    });

    const resolveLegacyProduct = (claimKey: string) => {
      const matchingIds = Array.from(prodMap.keys())
        .filter((key) => claimKey === key || claimKey.startsWith(`${key}-`))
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
        title: String(go.title || go.titulo || 'Group Order'),
        image: String(go.coverImage || go.cover_image || go.imagen_general || ''),
        items: Array.isArray(go.items) ? go.items : [],
      });
    });

    const resolveProductForItem = (itemId: string) => {
      const direct = prodMap.get(itemId);
      if (direct) return direct;
      const matchingIds = Array.from(prodMap.keys())
        .filter((key) => itemId.startsWith(`${key}_`) || itemId.startsWith(`${key}-`))
        .sort((a, b) => b.length - a.length);
      return matchingIds.length ? prodMap.get(matchingIds[0]) : undefined;
    };

    const newClaimsMap = new Map<string, any>();
    [...newClaimsSnap.docs, ...newClaimsUidSnap.docs].forEach((d) => {
      newClaimsMap.set(d.id, { id: d.id, ...d.data() });
    });
    const newClaims = Array.from(newClaimsMap.values()).map((claim: any) => {
      const itemId = String(claim.itemId || claim.productId || '');
      const productInfo = resolveProductForItem(itemId);
      const matchedNewGo = Array.from(newGoMap.entries()).find(([, go]) =>
        go.items.some((item: any) => String(item.id || '') === itemId)
      );
      const goId = String(claim.goId || productInfo?.goId || matchedNewGo?.[0] || '');
      const newGoInfo = newGoMap.get(goId);
      const legacyGoInfo = goMap.get(goId);
      const variant = newGoInfo?.items.find((item: any) => String(item.id || '') === itemId);
      const goTitle = String(claim.goTitle || newGoInfo?.title || productInfo?.goTitle || legacyGoInfo?.title || '');
      const memberName = String(claim.member || claim.memberName || claim.integrante || claim.variant || '').trim();
      const productTitle = String(productInfo?.title || variant?.label || variant?.name || '');
      const currentTitle = String(claim.itemTitle || claim.productTitle || claim.title || '').trim();
      const genericTitle = !currentTitle || /^(group order|art[ií]culo de group order|art[ií]culo|slot go|photocard \/ artículo go|ítem sin nombre)$/i.test(currentTitle);
      const itemTitle = genericTitle
        ? [goTitle, memberName, productTitle].filter(Boolean).join(' — ') || currentTitle
        : currentTitle;
      const itemImage = String(
        claim.itemImage || claim.image || variant?.image || productInfo?.image || productInfo?.goImage || newGoInfo?.image || legacyGoInfo?.image || ''
      );
      return {
        ...claim,
        goId: goId || claim.goId,
        goTitle: goTitle || claim.goTitle,
        itemTitle,
        itemImage,
        member: memberName || claim.member,
        status: normalizePaymentStatus(claim.status),
      };
    });

    const oldPedidosMap = new Map<string, any>();
    [...oldPedidosEmailSnap.docs, ...oldPedidosCorreoSnap.docs].forEach((d: any) => {
      oldPedidosMap.set(d.id, d.data());
    });

    const oldClaims = Array.from(oldPedidosMap.entries()).map(([docId, p]) => {
      const total = Number(p.total_pagar || p.precio_total || 0);
      const rawPaymentStatus = String(p.estado_pago || 'Pendiente de pago');
      const estadoPago = normalizePaymentStatus(rawPaymentStatus);
      const paid =
        rawPaymentStatus.toLowerCase() === 'pagado'
          ? total
          : Number(p.monto_abonado || p.abonado || 0);

      return {
        id: `shop-${String(p.id || docId)}`,
        userId: targetUid,
        joinerCode: String(p.codigo_joiner || email),
        joinerName: String(p.nombre_joiner || email),
        source: String(p.tipo_servicio || '').toUpperCase() === 'GO' ? 'go' : 'shop',
        goId: p.go_id ? String(p.go_id) : undefined,
        itemId: String(p.producto_id || docId),
        itemTitle: String(p.producto_nombre || 'Ãtem'),
        itemImage: String(p.imagen_producto || p.image || ''),
        totalPrice: total,
        amountPaid: paid,
        status: estadoPago,
        createdAt: String(p.fecha_pago || p.created_at || '2026-11-01'),
      };
    });

    const segClaims = segClaimsSnap.docs
      .filter((d: any) => String(d.data().estado_confirmacion || '').toLowerCase() !== 'cancelado')
      .map((d: any) => {
        const sc = d.data();
        const claimKey = String(sc.claim_key || d.id);
        const resolved = resolveLegacyProduct(claimKey);
        const prodId = resolved.id;
        const prodInfo = resolved.info;

        const goName = String(sc.go_title || sc.go_nombre || prodInfo?.goTitle || 'Group Order').trim();
        const memberName = String(sc.integrante || sc.slot || '').trim();
        const itemName = String(sc.producto_nombre || prodInfo?.title || 'Photocard / artículo GO').trim();
        const fullTitle = `${goName} — ${memberName ? `${memberName} · ` : ''}${itemName}`;
        const memberClaims = prodInfo?.claims?.[memberName];
        const ownQuantity = memberClaims && typeof memberClaims === 'object'
          ? Number(memberClaims[email] || 0)
          : 0;
        const quantity = Math.max(1, Number(sc.cantidad || ownQuantity || 1));
        const unitPrice = Number(sc.precio_unitario || prodInfo?.price || 0);
        const total = Number(sc.precio_total || (unitPrice * quantity) || sc.monto_abonado || 0);
        const rawPaymentStatus = String(sc.estado_pago || 'Sin pagar');
        const st = normalizePaymentStatus(rawPaymentStatus);
        const paid = rawPaymentStatus.toLowerCase() === 'pagado' ? total : Number(sc.monto_abonado || 0);

        return {
          id: claimKey,
          userId: targetUid,
          joinerCode: String(sc.codigo_joiner || email),
          joinerName: String(sc.nombre_joiner || email),
          source: 'go' as const,
          goId: String(sc.go_id || prodInfo?.goId || '') || undefined,
          goTitle: goName,
          itemId: prodId,
          itemTitle: fullTitle,
          member: memberName,
          itemImage: String(sc.imagen_producto || prodInfo?.image || prodInfo?.goImage || ''),
          quantity,
          totalPrice: total,
          amountPaid: paid,
          status: st,
          createdAt: String(sc.created_at || '2026-11-19'),
        };
      });

    const claims = [...newClaims, ...oldClaims, ...segClaims];
    const payments = paymentsSnap.docs.map((d) => ({ id: d.id, ...d.data() }));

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
          joinerCode: String(op.codigo || 'HYU'),
          name: String(op.nombre || email),
          email,
          whatsapp: String(op.telefono || op.whatsapp || ''),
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
    const name = String(body.name || '').trim();
    const whatsapp = String(body.whatsapp || '').trim();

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
        role: decoded.email?.toLowerCase() === 'liahwang1852@gmail.com' ? 'admin' : 'joiner',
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
