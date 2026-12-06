# Hyuneatelier — remodelación visual

## Cambios incluidos
- Nueva identidad visual editorial para la tienda pública, con fondo blanco, ciruela, rosa suave, menta, mantequilla y lavanda.
- Nueva portada: navegación editorial, hero, accesos a Shop, GOs, Proxy y guía, bloque de acceso al escritorio de joiner.
- Navegación pública responsive: cabecera desktop y barra inferior móvil.
- Nuevo marco de administración: sidebar desktop, barra superior, navegación móvil y acceso a vista joiner.
- Se elimina la navegación duplicada que aparecía al renderizar el AdminShell dentro del marco global.
- Se conserva el código de los módulos existentes y sus conexiones de datos; esta entrega no elimina colecciones ni ejecuta migraciones.

## Servicios y datos
- No se ha conectado ni modificado Firebase, Cloudinary, Cloudflare R2, Supabase ni Vercel.
- No se han cambiado variables de entorno ni datos de producción.
- El proyecto mantiene una capa de compatibilidad llamada `app/supabase.ts`; sus consultas de datos se envían a las rutas `/api/data/*` que usan Firebase. Algunas páginas siguen usando esa interfaz de compatibilidad. No borrar esa capa sin terminar y probar la migración.
- Las subidas de medios pasan por `/api/media/upload`; no se ha cambiado su destino.

## Verificación realizada
- Se validó la sintaxis TSX de los tres archivos modificados con el compilador TypeScript global: OK.
- `npm ci --no-audit --no-fund` no terminó dentro del tiempo disponible; no se instalaron dependencias.
- Por esa razón no se pudo ejecutar `next build`, ESLint ni pruebas de integración. Esta entrega no afirma que el proyecto completo esté libre de errores ni que todas las funciones acordadas estén implementadas.
