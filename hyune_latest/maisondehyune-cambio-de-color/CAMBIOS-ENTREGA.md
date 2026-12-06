# Entrega — Hyuneatelier corregido

Se corrigió el ZIP más reciente en los flujos de inicio de sesión administrativo y pagos.

## Cambios importantes

- ADMIN entra directamente a `/admin` después de autenticarse; el rol se verifica mediante el endpoint protegido del servidor.
- Joiners mantienen su redirección habitual.
- La Vista Joiner sigue disponible desde el panel con `?preview=1`.
- Centro de pagos separa fecha real de transferencia, referencia, fecha de subida y mora.
- La mora de $0.50 por día no se suma al abono de los artículos al verificar: el principal se acredita por separado.
- La fecha real de transferencia se registra en los artículos cuando se completan.
- La referencia bancaria queda protegida contra duplicados incluso ante envíos simultáneos; borrar el comprobante libera la referencia.
- Se conservan Firebase, Cloudinary, Supabase compat, configuraciones y datos existentes. No se ejecutaron migraciones ni escrituras en bases de datos.

## Verificación

- 47 archivos TS/TSX transpilados sin errores de sintaxis.
- Se intentó `npm ci --ignore-scripts --no-audit --no-fund`, pero agotó el tiempo disponible. Por eso no se pudo ejecutar `next build` ni pruebas de integración reales.
- Probar primero en Preview con una cuenta ADMIN y una cuenta Joiner antes de publicar en producción.

Ver también `CORRECCIONES-04-DIC.md` para el detalle técnico.

## Rediseño de Group Orders (5 de diciembre)
- `/admin/gos` ahora abre un workspace administrativo compacto, con navegación lateral adaptable y accesos separados a Inicio, GOs, Shop, Operaciones/Pagos, Biblioteca y Envíos.
- Los Group Orders se organizan en secciones desplegables: Activos (abierta por defecto), Cerrados y Cancelados. Las secciones de historial permanecen colapsadas y no eliminan pedidos ni registros.
- Se añadieron contadores por estado, búsqueda y filtros por grupo/era; cada GO abre su pantalla de gestión existente para conservar los flujos de productos, claims, joiners, comprobantes y envíos.
- Se añadió el estado logístico `Cerrado` para archivar un GO sin borrar su historial. `Cancelado` continúa disponible.
- Se corrigió la selección inicial del GO para nuevos productos: antes intentaba leer `id` del arreglo en lugar del primer GO.
- Validación TSX: transpilación sintáctica correcta con TypeScript. No se certificó `next build` porque este entorno no dispone de `node_modules` y la instalación de dependencias no terminó anteriormente.

## Revisión de seguridad de solicitudes (6 de diciembre de 2026)

- Las solicitudes de envío creadas por joiners aceptan únicamente los datos logísticos necesarios; los estados, importes y metadatos administrativos se calculan/sobrescriben en servidor.
- La tarifa se determina en servidor a partir de la zona seleccionada: Quito USD 3.50, Provincias USD 6.50 y Selva/Galápagos USD 7.50.
- Los envíos compartidos requieren una cuenta joiner existente y distinta de la cuenta solicitante.
- Se amplió la lista de campos de perfil que ya utiliza el formulario de joiner (`nombre_completo` y `usuario_red`) para evitar bloquear la actualización legítima del perfil. No se habilitan campos administrativos.
- Validación realizada: transpilación sintáctica de 50 archivos TypeScript/TSX, sin errores. No equivale a `next build` ni a pruebas de integración.
