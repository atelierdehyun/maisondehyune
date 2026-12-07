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
        id: String(p.id || d.id),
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

    const oldComprobantes = oldComprobantesSnap.docs.map((d) => {
      const c = d.data();
      return {
        id: String(c.id || d.id),
        receiptNumber: String(c.numero_comprobante || c.receiptNumber || d.id),
        userId: String(c.usuario_uid || c.user_email || ''),
        joinerCode: String(c.codigo_joiner || 'JOINER'),
        joinerName: String(c.nombre_joiner || c.user_email || 'Joiner'),
        claimIds: Array.isArray(c.pedido_ids) ? c.pedido_ids.map(String) : [],
        amount: Number(c.monto || c.amount || 0),
        isInstallment: Boolean(c.es_abono),
        payerName: String(c.titular || c.nombre_joiner || 'No especificado'),
        receiptImage: String(c.comprobante_url || c.imagen_url || ''),
        notes: String(c.notas || ''),
        status:
          c.estado === 'Aprobado'
            ? 'Aprobado'
            : c.estado === 'Rechazado'
            ? 'Rechazado'
            : 'Pendiente',
        createdAt: String(c.created_at || c.fecha || new Date().toISOString()),
      };
    });

    const pedidosConComprobante = oldPedidosSnap.docs
      .filter((d) => Boolean(d.data().comprobante_url))
      .map((d) => {
        const p = d.data();
        const email = String(p.user_email || '').toLowerCase();
        const matched = userByEmail.get(email);
        return {
          id: `ped_${d.id}`,
          receiptNumber: String(p.numero_comprobante || `PED-${p.id || d.id}`),
          userId: matched?.uid || email,
          joinerCode: matched?.joinerCode || email,
          joinerName: matched?.name || email,
          claimIds: [String(p.id || d.id)],
          amount: Number(p.monto_abonado || p.total_pagar || 0),
          isInstallment: Number(p.monto_abonado || 0) < Number(p.total_pagar || 0),
          payerName: matched?.name || email,
          receiptImage: String(p.comprobante_url),
          notes: String(p.detalles || ''),
          status: p.estado_pago === 'Pagado' ? 'Aprobado' : 'Pendiente',
          createdAt: String(p.fecha_pago || '2026-11-01'),
        };
      });

    return NextResponse.json({
      gos: [...newGosSnap.docs.map((d) => ({ id: d.id, ...d.data() })), ...oldGos],
      shopItems: [...newShopSnap.docs.map((d) => ({ id: d.id, ...d.data() })), ...oldShop],
      claims: [...newClaimsSnap.docs.map((d) => ({ id: d.id, ...d.data() })), ...oldClaims],
      payments: [
        ...paymentsSnap.docs.map((d) => ({ id: d.id, ...d.data() })),
        ...oldComprobantes,
        ...pedidosConComprobante,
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
