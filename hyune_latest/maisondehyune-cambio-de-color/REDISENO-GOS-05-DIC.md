# Rediseño de Group Orders — 5 de diciembre de 2026

## Qué cambió
La ruta `/admin/gos` ahora presenta un workspace de administración compacto y mobile-first, en lugar de una cuadrícula de tarjetas grandes como pantalla inicial.

- Navegación de workspace: Inicio, Group Orders, Shop, Operaciones/Pagos, Biblioteca y Envíos.
- Secciones por estado: Activos (abierta por defecto), Cerrados y Cancelados (colapsadas inicialmente).
- Contadores visibles por sección.
- Búsqueda por título y filtros por grupo y era.
- Filas compactas por GO con portada, grupo, estado logístico y acceso a su gestión.
- La vista interna del GO y sus funciones de productos, stock, claims, joiners, comprobantes y envíos se mantienen.
- Se añadió `Cerrado` al selector de estado logístico. Cerrar un GO lo mueve a la sección de historial sin borrar pedidos ni productos.

## Clasificación
- Cancelado: estado `status` que incluya `CANCEL` o estado logístico que incluya `cancel`.
- Cerrado: `status` que incluya `CLOSED`/`COMPLET` o estado logístico que incluya `cerrad`.
- Activo: cualquier otro estado, incluyendo `HIDDEN` (oculto en la tienda no significa cerrado).

## Verificación
- `app/admin/gos/page.tsx` transpila sin errores de sintaxis TypeScript/JSX.
- No se ejecutó `next build`; no hay dependencias instaladas en este entorno.
- No se hicieron escrituras ni migraciones en Firebase/Supabase.
