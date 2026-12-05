# Hyuneatelier — correcciones de la rama cambio-de-color

## Cambios aplicados

- `/shop` ahora es una tienda pública de consulta: carga un catálogo limitado desde `/api/public/shop`, permite buscar, filtrar y agregar productos/variantes al carrito. No exige rol de administrador para ver el catálogo.
- La gestión administrativa de la tienda permanece en `/admin/shop`.
- El pedido desde la tienda pública se confirma con `/api/shop/order` y requiere una sesión autenticada de joiner. El endpoint existente mantiene su validación transaccional de stock.
- El login comprueba el rol administrativo contra el endpoint protegido del servidor. Si la cuenta es ADMIN, entra directamente a `/admin` aunque el destino original fuera el escritorio de Joiner; si es Joiner, conserva su destino. La ruta `/admin` vuelve a validar el rol en servidor.
- Un administrador que visite `/mi-escritorio` sin `?preview=1` vuelve a `/admin`. La vista simulada de joiner sigue disponible mediante el enlace administrativo `Vista Joiner`.
- Se corrigieron enlaces de WhatsApp mal construidos en Mi escritorio, Envíos, GOs y Centro de pagos.
- Se añadieron fallbacks para campos alternativos de imágenes de artículos y un marcador visual cuando una imagen de pedido no carga.
- En el workspace de GOs, las tarjetas de pedidos se generan a partir de los productos del GO seleccionado. El perfil del joiner conserva su consulta global de pedidos GO + Shop y comprobantes.
- Se añadió una sección de participantes y estado de pago en el detalle público del GO, sin mostrar correo, teléfono ni montos individuales.
- Se añadió navegación administrativa persistente en móvil y escritorio.
- Centro de pagos muestra por separado fecha real de transferencia, referencia bancaria, fecha de subida y mora.
- Al verificar un comprobante, la mora se separa del principal: solo el principal reduce el saldo de los artículos, evitando marcar como pagado un artículo por sumar la mora.
- La fecha real de transferencia se guarda en `fecha_pago` cuando el artículo queda totalmente pagado.
- Se agregó un bloqueo idempotente por correo + referencia bancaria para impedir comprobantes duplicados incluso con envíos simultáneos. Al eliminar un comprobante, se libera su referencia para permitir un reenvío legítimo.
- Se reforzó la jerarquía del encabezado de revisión de comprobantes en Centro de pagos.

## Archivos de integraciones protegidas

No se modificaron `lib/firebaseClient.ts`, `lib/firebaseAdmin.ts`, `app/supabase.ts`, `package.json`, `package-lock.json`, `next.config.js` ni las variables de entorno. No se ejecutaron migraciones ni escrituras en la base de datos durante la preparación.

## Verificación realizada

- Los 47 archivos TS/TSX pasaron la transpilación sintáctica de TypeScript sin diagnósticos de sintaxis.
- Se intentó instalar dependencias con `npm ci --ignore-scripts --no-audit --no-fund`, pero el entorno agotó el tiempo disponible; por ello no se pudo completar `next build` ni certificar los tipos contra las dependencias instaladas.
- Se intentó `npm ci --ignore-scripts --no-audit --no-fund`, pero la instalación excedió el tiempo disponible.
- Por ese motivo no fue posible ejecutar `next build`, ESLint ni pruebas reales de integración con Firebase, Supabase o Cloudinary.

## Antes de producción

Subir primero a la rama de prueba y comprobar en Preview: catálogo público, login de joiner y confirmación de pedido, panel admin, Mi escritorio, fotos reales, estados de pago compartidos del GO, perfil administrativo, comprobantes y enlaces de WhatsApp. No hacer merge a `main` hasta completar estas pruebas.
