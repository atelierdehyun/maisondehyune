# Validación del paquete — 6 de diciembre de 2026

## Cambios incluidos en esta revisión
- Se corrigió la clave de idempotencia de referencias de comprobantes al eliminar un comprobante: la liberación usa el mismo hash global que el registro.
- La validación de propiedad de los artículos pagados normaliza el origen (`SHOP`/`GO`) antes de decidir qué colección consultar.
- Se añadió el módulo administrativo de almacén (`/admin/almacen`) y su API protegida. Registra recepciones físicas en Firestore, fecha, joiner, artículo, procedencia, cantidad, foto opcional y notas; crea auditoría y notificación; muestra avisos desde los días 20, 25 y 28 y marca como abandonado al alcanzar 30 días.
- Se añadió `.env.example` sin credenciales reales.

## Comprobaciones realizadas
- Análisis sintáctico TypeScript/TSX de 49 archivos: 0 errores de sintaxis.
- El ZIP se genera excluyendo `.env`, `node_modules`, `.next`, `.git` y archivos de sistema.

## Limitaciones que no deben confundirse con validación
- No se pudo completar `npm ci` en el entorno de trabajo por tiempos de espera; por ello no se ejecutó `next build` ni un typecheck completo.
- El contador y estado de abandono del almacén se calculan/actualizan desde el panel administrativo al cargar los registros. No hay un proceso programado externo que ejecute esa transición si el panel no se abre.
- Los registros nuevos de almacén no se vinculan automáticamente a cada línea de pedido/claim ni bloquean todavía una solicitud de envío por item abandonado. El módulo registra la recepción y alerta, pero esa regla de bloqueo integral requiere enlazar los identificadores de cada pedido/claim con el flujo de envío existente.
- Esta entrega no modifica Firebase, Cloudinary, R2, Supabase ni Vercel; los cambios son código fuente para instalar por la usuaria.

## Revisión adicional — 6 de diciembre de 2026

- Las solicitudes de cesión ya no confían en `cantidad`, `montoAbonado` ni `estadoPago` enviados por el navegador. La API obtiene cantidad, importe abonado y estado desde el pedido Shop o desde `seguimiento_claims` en Firestore.
- Se rechaza la cesión de pedidos/claims cancelados.
- Las operaciones administrativas de registro de pagos, pedidos Shop, claims GO y avisos dejan un evento en `audit_log`.
- Comprobación sintáctica TypeScript/TSX: 50 archivos, cero errores de sintaxis mediante `transpileModule`.

Esta comprobación no sustituye `tsc --noEmit`, `next build` ni pruebas de integración con Firebase. Esas validaciones siguen pendientes.
