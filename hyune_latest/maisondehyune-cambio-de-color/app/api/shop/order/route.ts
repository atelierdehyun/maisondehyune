import { NextResponse } from 'next/server';
import { createHash } from 'node:crypto';
import { FieldValue } from 'firebase-admin/firestore';
import { db, requireUser } from '@/lib/firebaseAdmin';

type Item = {
  productId: number | string;
  variantName?: string;
  quantity: number;
};

export async function POST(request: Request) {
  try {
    const user = await requireUser(request);
    const email = (user.email || '').toLowerCase().trim();
    if (!email) {
      return NextResponse.json({ error: 'Inicia sesión.' }, { status: 401 });
    }

    const body = await request.json();
    const requestId = String(body.requestId || '').trim();
    if (!/^[a-zA-Z0-9_-]{16,100}$/.test(requestId)) {
      return NextResponse.json({ error: 'Identificador de compra inválido. Actualiza la página e inténtalo de nuevo.' }, { status: 400 });
    }
    const requestKey = createHash('sha256').update(`${email}:${requestId}`).digest('hex');
    const requestRef = db.collection('shop_order_requests').doc(requestKey);
    const orderRef = db.collection('pedidos').doc();
    const items = body.items as Item[];
    if (!Array.isArray(items) || !items.length || items.length > 30) {
      return NextResponse.json({ error: 'Carrito inválido.' }, { status: 400 });
    }

    for (const item of items) {
      const pid = String(item.productId ?? '').trim();
      if (!pid || !Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > 30) {
        throw new Error('CANTIDAD_INVALIDA');
      }
    }

    const byProduct = new Map<string, Item[]>();
    for (const item of items) {
      const pid = String(item.productId).trim();
      byProduct.set(pid, [...(byProduct.get(pid) || []), item]);
    }

    const result = await db.runTransaction(async (tx) => {
      // A stable request key makes retries/double taps idempotent. If Firestore
      // retries this callback after contention, all derived values are rebuilt.
      const existingRequest = await tx.get(requestRef);
      if (existingRequest.exists) {
        const previous = existingRequest.data() || {};
        return { total: Number(previous.total || 0), orderId: String(previous.order_id || ''), duplicate: true };
      }
      let total = 0;
      const summary: string[] = [];
      const orderItems: Array<{ product_id: string; product_name: string; variant_name: string | null; quantity: number; unit_price: number; line_total: number }> = [];
      let firstImage: string | null = null;
      const entries = Array.from(byProduct.entries());
      const resolvedDocs: Array<{
        ref: FirebaseFirestore.DocumentReference;
        product: Record<string, any>;
        productItems: Item[];
      }> = [];

      for (const [pid, productItems] of entries) {
        const directRef = db.collection('tienda_productos').doc(pid);
        const directSnap = await tx.get(directRef);

        if (directSnap.exists) {
          resolvedDocs.push({
            ref: directSnap.ref,
            product: directSnap.data() || {},
            productItems,
          });
        } else {
          const numId = Number(pid);
          const querySnap = await tx.get(
            db.collection('tienda_productos').where('id', '==', Number.isFinite(numId) ? numId : pid).limit(1)
          );
          if (querySnap.empty) {
            throw new Error('PRODUCT_NOT_FOUND');
          }
          const found = querySnap.docs[0];
          resolvedDocs.push({
            ref: found.ref,
            product: found.data() || {},
            productItems,
          });
        }
      }

      for (const { ref, product, productItems } of resolvedDocs) {
        const variants = Array.isArray(product.variantes) ? structuredClone(product.variantes) : [];

        if (variants.length > 0) {
          // Aggregate duplicate cart lines by variant before checking/decrementing
          // stock. Otherwise two lines for the same variant could each pass against
          // the original stock and oversell it inside one order.
          const quantitiesByVariant = new Map<string, number>();
          for (const item of productItems) {
            const variantName = String(item.variantName || '').trim();
            if (!variantName) throw new Error('VARIANT_REQUIRED');
            quantitiesByVariant.set(variantName, (quantitiesByVariant.get(variantName) || 0) + item.quantity);
          }
          for (const [variantName, quantity] of quantitiesByVariant) {
            const variant = variants.find((v: any) => String(v.nombre).trim() === variantName);
            if (!variant || Number(variant.stock || 0) < quantity) {
              throw new Error('OUT_OF_STOCK');
            }
            const price = Number(variant.precio);
            if (!Number.isFinite(price) || price < 0) {
              throw new Error('PRECIO_INVALIDO');
            }
            variant.stock = Math.max(0, Number(variant.stock || 0) - quantity);
            total += price * quantity;
            summary.push(`${quantity}x ${product.nombre_producto} [${variantName}]`);
            orderItems.push({ product_id: String(ref.id), product_name: String(product.nombre_producto || 'Producto'), variant_name: variantName, quantity, unit_price: price, line_total: Math.round(price * quantity * 100) / 100 });
          }
        } else {
          const quantity = productItems.reduce((n, item) => n + item.quantity, 0);
          const stock = Number(product.cantidad_disponible || 0);
          if (stock < quantity) {
            throw new Error('OUT_OF_STOCK');
          }
          const price = Number(product.precio);
          if (!Number.isFinite(price) || price < 0) {
            throw new Error('PRECIO_INVALIDO');
          }
          total += price * quantity;
          summary.push(`${quantity}x ${product.nombre_producto}`);
          orderItems.push({ product_id: String(ref.id), product_name: String(product.nombre_producto || 'Producto'), variant_name: null, quantity, unit_price: price, line_total: Math.round(price * quantity * 100) / 100 });
        }

        const remaining = variants.length > 0
          ? variants.reduce((n: number, v: any) => n + Number(v.stock || 0), 0)
          : Math.max(0, Number(product.cantidad_disponible || 0) - productItems.reduce((n, item) => n + item.quantity, 0));

        tx.update(ref, {
          ...(variants.length > 0 ? { variantes: variants } : {}),
          cantidad_disponible: remaining,
          estado_pago: remaining === 0 ? 'SOLD OUT' : product.estado_pago || 'INSTOCK',
        });

        if (!firstImage && product.imagen_producto) {
          firstImage = String(product.imagen_producto);
        }
      }

      const totalRedondeado = Math.round(total * 100) / 100;
      const orderId = orderRef.id;

      tx.set(orderRef, {
        id: orderId,
        user_email: email,
        tipo_servicio: 'SHOP',
        producto_nombre: summary.join(' + '),
        items_detalle: orderItems,
        imagen_producto: firstImage,
        total_pagar: totalRedondeado,
        estado_pago: 'Sin pagar',
        estado_confirmacion: 'Pendiente',
        estado_envio: 'En bodega',
        detalles: `Nombre: ${String(body.name || '')} | IG: ${String(body.instagram || '')} | En bodega`,
        created_at: FieldValue.serverTimestamp(),
        request_id: requestKey,
      });
      tx.create(requestRef, { order_id: orderId, total: totalRedondeado, user_email: email, created_at: FieldValue.serverTimestamp() });
      return { total: totalRedondeado, orderId, duplicate: false };
    });

    return NextResponse.json({ ok: true, total: result.total, orderId: result.orderId, duplicate: result.duplicate });
  } catch (e: any) {
    const m = e.message || 'ERROR';
    return NextResponse.json(
      { error: m },
      { status: m === 'UNAUTHORIZED' ? 401 : m === 'OUT_OF_STOCK' ? 409 : 400 }
    );
  }
}
