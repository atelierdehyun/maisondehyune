# Hyuneatelier — estado real de la entrega

Este ZIP contiene código fuente para instalar desde GitHub/Vercel. No incluye credenciales, no realiza commits, no ejecuta migraciones y no escribe datos en Firebase durante su preparación.

## Integraciones presentes
- Firebase Authentication y Firestore para usuarios y datos operativos.
- Cloudflare R2 para comprobantes privados de pago; se firman accesos temporales desde el servidor.
- Cloudinary para imágenes públicas de catálogo y biblioteca multimedia.
- Supabase no se modifica; las fotos antiguas permanecen allí.

## Funciones presentes en el código
- Panel administrativo y módulos separados para GOs, Shop, Joiners, envíos, almacén, pagos y biblioteca multimedia.
- Registro manual de pedidos Shop y GO, con validación de stock/claims.
- Operaciones de pagos GO/Shop con aplicación transaccional y registro de auditoría.
- Comprobantes privados en R2, con validación de propiedad, referencia duplicada y revisión administrativa.
- Feed de avisos de Joiners y flujo de cesión de artículos.
- Almacén con registro de recepción, fecha, joiner, procedencia, cantidad, foto opcional y notas.
- Alertas de almacén en días 20, 25 y 28; transición a abandonado al día 30.
- Endpoint programado `/api/cron/warehouse`, protegido con `CRON_SECRET`, y cron diario configurado en `vercel.json` a las 09:00 UTC.
- Solicitudes de envío rechazan coincidencias textuales con registros abandonados del mismo joiner. La asociación por ID individual de cada claim/pedido todavía no está implementada; véase limitaciones.

## Variables de entorno
Usar `.env.example` como lista de nombres requeridos. Copiar a `.env.local` en desarrollo y configurar las mismas variables en Vercel. Nunca subir `.env.local` ni claves reales al repositorio.

## Limitaciones conocidas
- No se pudo completar `npm ci` en este entorno por timeout. No se ejecutó `next build`, `tsc --noEmit` ni pruebas end-to-end con servicios reales.
- El almacén todavía registra recepciones como filas independientes y el bloqueo de envíos usa coincidencia textual; para un control exacto por unidad debe vincularse cada recepción a `pedido_id`/`claim_key` desde los flujos de compra/claim.
- El cron de Vercel requiere configurar `CRON_SECRET` en el proyecto. En planes de Vercel que no admitan la frecuencia configurada, ajustar el horario a una frecuencia permitida por el plan.
- La verificación de Cloudinary/R2/Firebase en producción depende de las credenciales y permisos reales, que no se probaron aquí.

## Antes de producción
1. Configurar las variables de `.env.example` en Vercel.
2. Confirmar que el plan de Vercel admite el cron diario y que `CRON_SECRET` coincide.
3. Ejecutar `npm ci` y `npm run build` en CI/Preview.
4. Probar con cuentas de prueba: admin, dos Joiners, pago GO, pago Shop, comprobante duplicado, cesión aceptada/rechazada, recepción y alertas de almacén, envío y stock.
5. No ejecutar migraciones ni borrar las fotos antiguas de Supabase.
