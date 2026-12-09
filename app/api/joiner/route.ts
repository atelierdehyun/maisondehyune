
import { NextResponse } from 'next/server';
import { db, requireUser } from '@/lib/firebaseAdmin';
import type { JoinerProfile } from '@/lib/types';

export const dynamic = 'force-dynamic';

function text(value: unknown, fallback = ''): string {
  const result = String(value ?? '').trim();
  return result || fallback;
}

function image(value: unknown): string {
  const result = text(value);
  if (!result || /^https?:\/\/(postimg\.cc|example\.com)(\/|$)/i.test(result)) return '';
  return result;
}

function asMoney(value: unknown): number {
  const amount = Number(value || 0);
  return Number.isFinite(amount) ? Math.round(amount * 100) / 100 : 0;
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

    // Leer el sistema nuevo y el histórico.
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

    type GoInfo = {
      id: string;
      title: string;
      image: string;
      items: any[];
    };

    const goMap = new Map<string, GoInfo>();

    // GOs históricos.
    gosSnap.docs.forEach((d) => {
      const go = d.data();
      const id = text(go.id, d.id);

      const info: GoInfo = {
        id,
        title: text(go.title || go.titulo || go.group_name, 'Group Order'),
        image: image(go.imagen_general || go.image || go.coverImage),
        items: [],
      };

      goMap.set(id, info);
      goMap.set(d.id, info);
    });

    // GOs nuevos: group_orders.
    newGosSnap.docs.forEach((d) => {
      const go = d.data();
      const id = text(go.id, d.id);

      const info: GoInfo = {
        id,
        title: text(go.title || go.name || go.group_name, 'Group Order'),
        image: image(go.coverImage || go.image || go.imagen_general),
        items: Array.isArray(go.items) ? go.items : [],
      };

      goMap.set(id, info);
      goMap.set(d.id, info);
    });

    const findVariant = (goId: unknown, itemId: unknown) => {
      const go = goMap.get(text(goId));
      if (!go || !Array.isArray(go.items)) return undefined;

      return go.items.find(
        (item: any) =>
          String(item.id ?? item.variantId ?? '') === text(itemId)
      );
    };

    // Productos históricos.
    const prodMap = new Map<string, {
      price: number;
      image: string;
      title: string;
      goId: string;
      goTitle: string;
      goImage: string;
      claims: any;
    }>();

    prodSnap.docs.forEach((d) => {
      const p = d.data();
      const goId = text(p.go_id || p.goId);
      const go = goMap.get(goId);

      prodMap.set(text(p.id, d.id), {
        price: asMoney(p.precio || p.price),
        image: image(p.imagen_producto || p.image || p.imagen_url),
        title: text(p.nombre_producto || p.title || p.name),
        goId,
        goTitle: go?.title || '',
        goImage: go?.image || '',
        claims: p.claims_integrantes || {},
      });
    });

    // Claims del sistema nuevo.
    const newClaimsMap = new Map<string, any>();

    [...newClaimsSnap.docs, ...newClaimsUidSnap.docs].forEach((d) => {
      const raw = d.data();
      const goId = text(raw.goId || raw.go_id);
      const go = goMap.get(goId);

      const itemId = text(raw.itemId || raw.variantId || raw.productId);
      const variant = findVariant(goId, itemId);

      const variantTitle = text(
        variant?.label || variant?.name || variant?.title
      );

      const goTitle = text(raw.goTitle || raw.go_title || go?.title);

      const rawItemTitle = text(
        raw.itemTitle ||
        raw.productTitle ||
        raw.productName ||
        raw.title ||
        variantTitle
      );

      const itemTitle =
        rawItemTitle && goTitle && rawItemTitle.startsWith(`${goTitle} — `)
          ? rawItemTitle.slice(goTitle.length + 3).trim()
          : text(rawItemTitle || variantTitle, 'Artículo de Group Order');

      const itemImage = image(
        raw.itemImage ||
        raw.image ||
        raw.productImage ||
        variant?.image ||
        variant?.coverImage ||
        go?.image
      );

      newClaimsMap.set(d.id, {
        id: d.id,
        ...raw,
        source: text(raw.source, 'go'),
        goId: goId || undefined,
        goTitle,
        itemId: itemId || undefined,
        itemTitle,
        itemImage,
        totalPrice: asMoney(raw.totalPrice ?? raw.total ?? raw.price),
        amountPaid: asMoney(raw.amountPaid ?? raw.paidAmount ?? raw.monto_abonado),
        status: text(raw.status || raw.paymentStatus, 'Sin pagar'),
      });
    });

    const newClaims = Array.from(newClaimsMap.values());

    // Pedidos históricos.
    const oldPedidosMap = new Map<string, any>();

    [...oldPedidosEmailSnap.docs, ...oldPedidosCorreoSnap.docs].forEach((d: any) => {
      oldPedidosMap.set(d.id, d.data());
    });

    const oldClaims = Array.from(oldPedidosMap.entries()).map(([docId, p]) => {
      const goId = text(p.go_id || p.goId);
      const go = goMap.get(goId);

      const itemId = text(p.producto_id || p.productId || docId);
      const variant = findVariant(goId, itemId);

      const total = asMoney(
        p.total_pagar || p.precio_total || p.totalPrice || p.price
      );

      const estadoPago = text(
        p.estado_pago || p.status,
        'Pendiente de pago'
      );

      const paid =
        estadoPago.toLowerCase() === 'pagado'
          ? total
          : asMoney(p.monto_abonado || p.abonado || p.amountPaid);

      const isGo =
        String(p.tipo_servicio || p.source || '').toUpperCase() === 'GO' ||
        Boolean(goId);

      return {
        id: `shop-${String(p.id || docId)}`,
        userId: targetUid,
        joinerCode: text(p.codigo_joiner || email),
        joinerName: text(p.nombre_joiner || email),
        source: isGo ? 'go' : 'shop',
        goId: goId || undefined,
        goTitle: text(p.go_title || p.goTitle || go?.title),
        itemId,
        itemTitle: text(
          p.producto_nombre ||
          p.itemTitle ||
          variant?.label ||
          variant?.name,
          'Artículo de Group Order'
        ),
        itemImage: image(
          p.imagen_producto ||
          p.image ||
          p.itemImage ||
          variant?.image ||
          go?.image
        ),
        totalPrice: total,
        amountPaid: paid,
        status: estadoPago,
        createdAt: text(p.fecha_pago || p.created_at, new Date().toISOString()),
      };
    });

    // Claims históricos por integrante.
    // El título del GO y el del artículo se mantienen separados.
    const segClaims = segClaimsSnap.docs
      .filter(
        (d: any) =>
          String(d.data().estado_confirmacion || '').toLowerCase() !== 'cancelado'
      )
      .map((d: any) => {
        const sc = d.data();

        const prodId = String(sc.claim_key || '').split('-')[0];
        const prodInfo = prodMap.get(prodId);

        const goId = text(sc.go_id || sc.goId || prodInfo?.goId);
        const go = goMap.get(goId);

        const memberName = text(sc.integrante || sc.memberName);
        const itemName = text(
          sc.producto_nombre || prodInfo?.title || sc.itemTitle,
          'Slot GO'
        );

        const goName = text(
          sc.go_title ||
          sc.go_nombre ||
          prodInfo?.goTitle ||
          go?.title
        );

        const itemTitle =
          memberName &&
          !itemName.toLowerCase().includes(memberName.toLowerCase())
            ? `${memberName} · ${itemName}`
            : itemName;

        const quantity = Math.max(
          1,
          Number(
            prodInfo?.claims?.[memberName]?.[email] ||
            sc.cantidad ||
            1
          )
        );

        const total = asMoney(
          sc.precio_total ||
          (Number(sc.precio_unitario || prodInfo?.price || 0) * quantity) ||
          sc.monto_abonado ||
          0
        );

        const st = text(sc.estado_pago, 'Sin pagar');

        const paid =
          st.toLowerCase() === 'pagado'
            ? total
            : asMoney(sc.monto_abonado);

        const variant = findVariant(
          goId,
          sc.item_id || sc.variantId || sc.claim_key
        );

        return {
          id: String(sc.claim_key || d.id),
          userId: targetUid,
          joinerCode: text(sc.codigo_joiner || email),
          joinerName: text(sc.nombre_joiner || email),
          source: 'go' as const,
          goId: goId || undefined,
          goTitle: goName || go?.title || '',
          itemId: prodId,
          itemTitle,
          itemImage: image(
            sc.imagen_producto ||
            sc.itemImage ||
            prodInfo?.image ||
            variant?.image ||
            go?.image ||
            prodInfo?.goImage
          ),
          quantity,
          totalPrice: total,
          amountPaid: paid,
          status: st,
          createdAt: text(sc.created_at, new Date().toISOString()),
        };
      });

    const claims = [...newClaims, ...oldClaims, ...segClaims];

    const payments = paymentsSnap.docs.map((d) => ({
      id: d.id,
      ...d.data(),
    }));

    let profile: JoinerProfile | null = snap.exists
      ? (snap.data() as JoinerProfile)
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
          joinerCode: text(op.codigo, 'HYU'),
          name: text(op.nombre, email),
          email,
          whatsapp: text(op.telefono || op.whatsapp),
          role: 'joiner',
          totalSpent: 0,
          lateFees: 0,
          wishlist: [],
          createdAt: new Date().toISOString(),
        };
      }
    }

    return NextResponse.json(
      { profile, claims, payments },
      { status: 200 }
    );
  } catch (err: any) {
    const status = err?.message === 'UNAUTHORIZED' ? 401 : 500;

    return NextResponse.json(
      { error: err?.message || 'Error interno' },
      { status }
    );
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

      return NextResponse.json(
        { profile: updated.data() },
        { status: 200 }
      );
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
        role:
          decoded.email?.toLowerCase() === 'liahwang1852@gmail.com'
            ? 'admin'
            : 'joiner',
        totalSpent: 0,
        lateFees: 0,
        wishlist: [],
        createdAt: new Date().toISOString(),
      };

      tx.set(userRef, newProfile);
      return newProfile;
    });

    return NextResponse.json(
      { profile },
      { status: 201 }
    );
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || 'Error al registrar' },
      { status: 400 }
    );
  }
}
