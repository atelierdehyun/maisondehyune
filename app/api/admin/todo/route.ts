import { NextResponse } from 'next/server';
import { createHash, createHmac } from 'crypto';
import { db, requireAdmin } from '@/lib/firebaseAdmin';

export const dynamic = 'force-dynamic';

const sha256 = (v: string) => createHash('sha256').update(v).digest('hex');
const hmac = (k: Buffer | string, v: string) => createHmac('sha256', k).update(v).digest();
const awsEncode = (v: string) =>
  encodeURIComponent(v).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);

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
    const knownEmails = new Set(newUsers.map((u: any) => (u.email || '').toLowerCase()));
    const oldUsers = oldProfilesSnap.docs
      .map((d) => d.data())
      .filter((p: any) => !knownEmails.has((p.correo || p.email || p.user_email || '').toLowerCase()))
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
    allUsers.forEach((u: any) => {
      if (u.email) userByEmail.set(u.email.toLowerCase(), u);
    });

    const oldGos = oldGosSnap.docs.map((d) => {
      const data = d.data();
      return {
        id: String(data.id || d.id),
        group: String(data.group_name || 'K-POP'),
        title: String(data.title || 'Group Order'),
        coverImage: String(data.imagen_general || ''),
        description: String(data.descripcion || ''),
        status:
          data.status === 'OPEN'
            ? 'Abierto'
            : String(data.estado_logistica || data.status || 'Abierto'),
        deadline: String(data.due_date || new Date().toISOString()),
        items: [],
        updates: data.updates || [],
        createdAt: String(data.created_at || new Date().toISOString()),
      };
    });

    const oldShop = [
      ...tiendaSnap.docs.map((d) => ({ docId: d.id, ...d.data() })),
      ...prodSnap.docs
        .map((d) => ({ docId: d.id, ...d.data() }))
        .filter((p: any) => p.isShop || !p.go_id),
    ].map((p: any) => ({
      id: String(p.id || p.docId),
      group: String(p.grupo || 'K-POP'),
      member: String(p.integrante || ''),
      category: p.tipo_pc || 'Photocard',
      title: String(p.nombre_producto || 'Producto'),
      price: Number(p.precio || 0),
      stock: Number(p.cantidad_disponible ?? 0),
      image: String(p.imagen_producto || ''),
      createdAt: String(p.created_at || new Date().toISOString()),
    }));

    const prodPriceById = new Map<string, { price: number; image: string }>();
    prodSnap.docs.forEach((d) => {
      const p = d.data();
      prodPriceById.set(String(p.id || d.id), {
        price: Number(p.precio || 0),
        image: String(p.imagen_producto || ''),
      });
    });

    const oldClaims = oldPedidosSnap.docs.map((d) => {
      const p = d.data();
      const email = String(p.user_email || p.correo_joiner || '').trim().toLowerCase();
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

      return {
        id: `shop-${String(p.id || d.id)}`,
        userId: matchedUser?.uid || email,
        joinerCode: matchedUser?.joinerCode || email,
        joinerName: realName,
        source: String(p.tipo_servicio || '').toUpperCase() === 'GO' ? 'go' : 'shop',
        goId: p.go_id ? String(p.go_id) : undefined,
        itemId: String(p.producto_id || d.id),
        itemTitle: String(p.producto_nombre || 'Ítem'),
        itemImage: String(
          p.imagen_producto ||
            'https://postimg.cc'
        ),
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
        const email = String(sc.user_email || '').trim().toLowerCase();
        const matchedUser = userByEmail.get(email);
        const prodId = String(sc.claim_key || '').split('-')[0];
        const prodInfo = prodPriceById.get(prodId);
        const total = prodInfo?.price || Number(sc.monto_abonado || 0);
        const st = String(sc.estado_pago || 'Sin pagar');
        const paid = st.toLowerCase() === 'pagado' ? total : Number(sc.monto_abonado || 0);

        return {
          id: String(sc.claim_key || d.id),
          userId: matchedUser?.uid || email,
          joinerCode: matchedUser?.joinerCode || email,
          joinerName: matchedUser?.name || email,
          source: 'go',
          itemId: prodId,
          itemTitle: `${sc.go_title || ''} — ${sc.integrante || ''} (${sc.producto_nombre || ''})`,
          itemImage:
            prodInfo?.image ||
            'https://postimg.cc',
          totalPrice: total,
          amountPaid: paid,
          status: st,
          createdAt: String(sc.created_at || '2026-11-19'),
        };
      });

    // Mapear TODOS los comprobantes reales de 'comprobantes_pago' con firma R2
    const realProofs = comprobantesPagoSnap.docs.map((d) => {
      const c = d.data();
      const email = String(c.owner_email || '').trim().toLowerCase();
      const matched = userByEmail.get(email);
      const itemsDetalle = Array.isArray(c.items_detalle) ? c.items_detalle : [];

      const signedUrl =
        c.storage_provider === 'r2' && c.storage_path
          ? signR2Url(String(c.storage_path))
          : String(c.receipt_url || c.url || '');

      const rawStatus = String(c.status || 'Pendiente de revisión');
      const normalizedStatus =
        rawStatus === 'Verificado' || rawStatus === 'Aprobado'
          ? 'Aprobado'
          : rawStatus === 'Rechazado'
          ? 'Rechazado'
          : 'Pendiente';

      return {
        id: d.id,
        sourceCollection: 'comprobantes_pago',
        receiptNumber: String(c.reference || d.id.slice(0, 8).toUpperCase()),
        userId: matched?.uid || email,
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

    return NextResponse.json({
      gos: [...newGosSnap.docs.map((d) => ({ id: d.id, ...d.data() })), ...oldGos],
      shopItems: [...newShopSnap.docs.map((d) => ({ id: d.id, ...d.data() })), ...oldShop],
      claims: [
        ...newClaimsSnap.docs.map((d) => ({ id: d.id, ...d.data() })),
        ...oldClaims,
        ...segClaims,
      ],
      payments: [
        ...paymentsSnap.docs.map((d) => ({ id: d.id, ...d.data() })),
        ...realProofs,
      ],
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
