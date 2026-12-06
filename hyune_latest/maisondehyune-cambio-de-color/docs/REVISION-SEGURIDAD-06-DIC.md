# Revisión de seguridad y auditoría — 6 de diciembre de 2026

## Cambios de esta revisión

### Cesiones entre joiners
- El cliente ya no determina la cantidad, el importe abonado ni el estado de pago que se transfieren.
- Para Shop, esos valores se recuperan del documento `pedidos` que pertenece al remitente.
- Para GO, se recuperan de `seguimiento_claims` y se valida la titularidad actual del slot.
- Se rechaza la cesión de artículos cancelados.

### Operaciones administrativas
- Se agregan eventos privados a `audit_log` al registrar pagos, pedidos Shop, claims GO y avisos de GO.
- Los eventos incluyen actor, entidad, destinatario y datos operativos mínimos para rastrear la acción.

## Validaciones pendientes
- Ejecutar `npm ci`, `npx tsc --noEmit` y `npm run build` en un entorno con dependencias instalables.
- Ejecutar pruebas de integración con Firebase de prueba para pago parcial, pago total, comprobante asociado, cesión SHOP, cesión GO, concurrencia de stock y rechazo de cesión.
- Revisar reglas de Firestore y configuración real de Vercel antes de producción. No se ejecutaron escrituras en servicios externos durante esta revisión.
