# Correcciones preparadas para Preview — 4 de diciembre de 2026

Base: `maisondehyune-cambio-de-color.zip` (rama `cambio-de-color`).

## Cambios aplicados
- `/shop` pasa a ser un catálogo público de solo lectura con búsqueda, categorías y carrito; la administración permanece en `/admin/shop`.
- Se añadió `/api/public/shop` para exponer únicamente el catálogo público desde `tienda_productos`.
- El registro de pedidos continúa usando la ruta existente `/api/shop/order`, que exige autenticación Firebase y valida stock en servidor.
- Corregidos enlaces de WhatsApp mal construidos en Mi escritorio, Centro, Envíos y GOs.
- Si la cuenta administradora abre `/mi-escritorio` sin `?preview=1`, se redirige a `/admin`. La vista simulada sigue disponible desde el enlace explícito de Vista Joiner.
- Se añadieron campos alternativos de imagen (`imagen_url` y `foto`) como fallback al cargar artículos en Mi escritorio y perfiles de GOs.

## Integraciones preservadas
No se editaron `lib/firebaseClient.ts`, `lib/firebaseAdmin.ts`, `app/supabase.ts`, las variables de entorno, la configuración de Cloudinary, las rutas de subida ni el esquema/migraciones de datos. Se mantiene la ruta de pedidos existente.

## Validación y límites
- Se revisó que los enlaces mal formados `wa.me{...}` ya no aparezcan en los archivos corregidos.
- Se intentó instalar dependencias con `npm ci --ignore-scripts --no-audit --no-fund`, pero el proceso agotó el tiempo disponible en este entorno.
- Por ello NO se pudo ejecutar `next build` ni pruebas de integración reales. Este ZIP debe desplegarse primero como Preview de la rama `cambio-de-color` y probarse antes de fusionarlo a `main`.
- El catálogo público requiere que `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL` y `FIREBASE_PRIVATE_KEY` ya estén configuradas en Vercel, como en el proyecto actual.
- Las fotos dependen de que los campos almacenados contengan URLs públicas válidas. Se añadió fallback de nombres de campo, pero no se puede confirmar el acceso a cada archivo sin probarlo en Preview con datos reales.
