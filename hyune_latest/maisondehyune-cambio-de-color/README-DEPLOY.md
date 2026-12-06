# Hyuneatelier — configuración de despliegue

## Servicios que utiliza el código

- **Firebase Authentication y Firestore:** cuentas, perfiles y datos operativos.
- **Cloudflare R2:** almacenamiento privado de comprobantes de pago.
- **Cloudinary:** imágenes públicas del catálogo y de los GOs.
- **Supabase:** se conserva únicamente para las fotografías antiguas que ya estaban allí. No ejecutar migraciones ni borrar esos recursos.
- **Vercel:** alojamiento de Next.js y ejecución programada del cron.

## Variables de entorno

Configura en Vercel las variables que utiliza el proyecto. Consulta `.env.example` para la lista de nombres; nunca subas credenciales reales al repositorio.

En particular, `CRON_SECRET` debe existir en Vercel y ser un valor aleatorio largo. Vercel envía la autorización al endpoint `/api/cron/warehouse` según `vercel.json`.

## Almacén

La administración registra la recepción física y puede asociar un ID de pedido de Shop o un `claim_key` de GO. El contador se calcula desde `received_at`. El cron diario emite avisos de 20, 25 y 28 días y marca como abandonados los registros que alcanzan 30 días. Las solicitudes de envío de joiners se validan en el servidor contra los registros abandonados; los registros antiguos sin identificador asociado conservan una comprobación por nombre de artículo.

## Comprobaciones antes de publicar

1. Instala dependencias con `npm ci`.
2. Ejecuta `npm run build`.
3. Configura las variables de entorno en Vercel.
4. Comprueba el endpoint del cron con un secreto de prueba en un entorno de staging.
5. Realiza pruebas con cuentas de administración y joiner separadas.

No ejecutes importaciones o migraciones de datos en producción como parte de la instalación del código.

### Almacén: ejecución programada y estados

El cron `/api/cron/warehouse` recorre las recepciones activas en páginas para no detenerse en los primeros 500 registros. Las alertas de 20, 25 y 28 días y el cambio a `Abandonado` en el día 30 usan identificadores deterministas para evitar notificaciones duplicadas. El cambio de estado manual se valida dentro de una transacción de Firestore: un registro cerrado no puede reabrirse ni un artículo abandonado volver a despacho.
