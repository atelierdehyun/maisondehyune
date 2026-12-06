# Pagos y cesiones: flujo implementado

## Comprobantes y abonos

- La aprobación se ejecuta en una transacción de Firestore.
- La pantalla de administración envía una distribución explícita del principal entre pedidos Shop y claims GO seleccionados.
- El servidor vuelve a validar titularidad, estado, saldo pendiente, integrante y cantidades antes de acreditar.
- El total asignado debe coincidir con el principal del comprobante (importe menos mora); no se acredita la mora a los artículos.
- Los abonos parciales actualizan `monto_abonado` y `estado_pago` como `Abonado` o `Pagado`.
- Las aprobaciones duplicadas son idempotentes.
- Rechazar un comprobante ya acreditado genera una reversión compensatoria; no elimina la operación original.
- La reversión conserva un registro negativo en `operaciones_pagos` y actualiza los saldos dentro de la misma transacción.
- Comprobantes antiguos sin `credited_allocations` no se revierten automáticamente: requieren conciliación manual para evitar modificar saldos equivocados.

## Cesiones

- La solicitud se crea en `cesiones-pedidos`; no se modifica directamente el pedido o claim desde el navegador.
- El servidor valida que el pedido/claim pertenezca al remitente y que el identificador corresponda al artículo solicitado.
- Se bloquean solicitudes duplicadas del mismo artículo mientras exista una pendiente.
- El destinatario recibe una notificación y puede aceptar o rechazar desde su escritorio.
- La aceptación mueve el pedido Shop o el claim GO y su saldo abonado en una transacción; las notificaciones y la auditoría se escriben en esa misma transacción.
- El remitente y el destinatario ven el estado de la solicitud en el escritorio.

## Verificación pendiente

El código pasó comprobación sintáctica TypeScript/TSX. Aún se requiere `npm ci`, `npm run build`, typecheck completo y pruebas de integración con un proyecto Firebase de prueba (dos cuentas joiner, pedidos y claims de prueba). No ejecutar estas pruebas contra datos de producción sin una copia/entorno separado.
