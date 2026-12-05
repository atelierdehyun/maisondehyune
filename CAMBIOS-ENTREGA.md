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
