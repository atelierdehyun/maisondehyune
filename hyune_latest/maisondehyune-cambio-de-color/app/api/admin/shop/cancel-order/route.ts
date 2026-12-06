import { NextResponse } from 'next/server';
import { db, requireAdmin } from '@/lib/firebaseAdmin';
export const runtime = 'nodejs';
const money = (n: unknown) => Math.round(Number(n || 0) * 100) / 100;
export async function POST(request: Request) {
  try {
    const admin = await requireAdmin(request);
    const body = await request.json();
    const id = String(body.orderId || '').trim();
    const reason = String(body.reason || '').trim().slice(0, 500);
    const restoreStock = body.restoreStock !== false;
    if (!id) return NextResponse.json({ error: 'Indica el pedido.' }, { status: 400 });
    const orderRef = db.collection('pedidos').doc(id);
    const now = new Date().toISOString();
    await db.runTransaction(async (tx) => {
      const orderSnap = await tx.get(orderRef);
      if (!orderSnap.exists) throw new Error('ORDER_NOT_FOUND');
      const order: any = orderSnap.data();
      if (String(order.tipo_servicio || '').toUpperCase() !== 'SHOP') throw new Error('NOT_SHOP_ORDER');
      if (order.estado_confirmacion === 'Cancelado') throw new Error('ALREADY_CANCELLED');
      if (['Despachado', 'Entregado'].includes(String(order.estado_envio || ''))) throw new Error('ALREADY_SHIPPED');
      if (String(order.estado_pago || '').toLowerCase() === 'pagado' || Number(order.monto_abonado || 0) > 0) throw new Error('PAYMENT_REQUIRES_REVERSAL');
      const lines = Array.isArray(order.items_detalle) ? order.items_detalle : [];
      if (restoreStock && !lines.length) throw new Error('LEGACY_ORDER_WITHOUT_LINES');
      const productRefs = restoreStock ? Array.from(new Map(lines.map((line: any) => [String(line.product_id), db.collection('tienda_productos').doc(String(line.product_id))])).values()) : [];
      const productSnaps = productRefs.length ? await tx.getAll(...productRefs) : [];
      const byId = new Map(productSnaps.map((snap) => [snap.id, snap]));
      const restoreByProduct = new Map<string, Map<string, number>>();
      for (const line of (restoreStock ? lines : [])) {
        const productId = String(line.product_id || '');
        const qty = Math.max(0, Math.floor(Number(line.quantity) || 0));
        if (!productId || !qty) continue;
        const variantKey = String(line.variant_name || '');
        const map = restoreByProduct.get(productId) || new Map<string, number>();
        map.set(variantKey, (map.get(variantKey) || 0) + qty);
        restoreByProduct.set(productId, map);
      }
      for (const [productId, quantities] of restoreByProduct) {
        const snap = byId.get(productId);
        if (!snap?.exists) throw new Error('PRODUCT_NOT_FOUND');
        const product: any = snap.data();
        const variants = Array.isArray(product.variantes) ? structuredClone(product.variantes) : [];
        if (variants.length) {
          for (const [variantName, qty] of quantities) {
            if (!variantName) throw new Error('VARIANT_NOT_FOUND');
            const variant = variants.find((v: any) => String(v.nombre).trim() === variantName.trim());
            if (!variant) throw new Error('VARIANT_NOT_FOUND');
            variant.stock = Math.max(0, Number(variant.stock || 0)) + qty;
          }
          const available = variants.reduce((sum: number, v: any) => sum + Math.max(0, Number(v.stock || 0)), 0);
          tx.update(snap.ref, { variantes: variants, cantidad_disponible: available, estado_pago: available > 0 ? 'INSTOCK' : 'SOLD OUT', updated_at: now });
        } else {
          const totalQty = Array.from(quantities.values()).reduce((sum, qty) => sum + qty, 0);
          const available = Math.max(0, Number(product.cantidad_disponible || 0)) + totalQty;
          tx.update(snap.ref, { cantidad_disponible: available, estado_pago: available > 0 ? 'INSTOCK' : 'SOLD OUT', updated_at: now });
        }
      }
      tx.update(orderRef, { estado_confirmacion: 'Cancelado', estado_pago: 'Cancelado', cancelado_at: now, cancelado_por: String(admin.email || '').toLowerCase(), motivo_cancelacion: reason, stock_restaurado: restoreStock, stock_restaurado_at: restoreStock ? now : null });
      const audit = db.collection('audit_log').doc();
      tx.create(audit, { action: 'SHOP_ORDER_CANCELLED_STOCK_RESTORED', entity: 'pedidos', entity_id: id, actor: String(admin.email || '').toLowerCase(), joiner_email: order.user_email, reason, restored_lines: restoreStock ? lines : [], stock_restored: restoreStock, created_at: now });
    });
    return NextResponse.json({ ok: true, orderId: id, stockRestored: restoreStock });
  } catch (error: any) {
    const message = error?.message || 'ERROR';
    const status = message === 'UNAUTHORIZED' ? 401 : message === 'ORDER_NOT_FOUND' ? 404 : 409;
    const friendly: Record<string, string> = { ORDER_NOT_FOUND: 'Pedido no encontrado.', NOT_SHOP_ORDER: 'El pedido no pertenece a Shop.', ALREADY_CANCELLED: 'El pedido ya estaba cancelado.', ALREADY_SHIPPED: 'No se puede cancelar un pedido ya despachado.', PAYMENT_REQUIRES_REVERSAL: 'El pedido tiene pagos registrados. Primero debe ejecutarse la reversión del pago.', LEGACY_ORDER_WITHOUT_LINES: 'Este pedido antiguo no contiene el detalle necesario para restaurar el stock con seguridad.', PRODUCT_NOT_FOUND: 'No se encontró uno de los productos del pedido.', VARIANT_NOT_FOUND: 'No se encontró una variante del pedido.' };
    return NextResponse.json({ error: friendly[message] || message }, { status });
  }
}
