# Actualización del flujo de solicitud de envío — 5 de diciembre de 2026

## Archivo actualizado
- `components/SolicitarEnvioWizard.tsx`

## Interfaz del primer paso
- Reorganizado para seguir la referencia móvil de Hyuneatelier: selector de artículos en bodega/todos, filas compactas con miniatura y estado, selección individual, tipo de envío individual/compartido y datos de destino en la misma pantalla.
- Añadidos campos visibles de destinatario, teléfono, zona/ciudad, dirección completa y notas opcionales.
- El selector de zona conserva los importes configurados (Quito $3.50, Provincias $6.50, Selva o Galápagos $7.50) y actualiza la ciudad/zona que se guarda en la solicitud.
- El modo compartido conserva la validación del correo o Instagram de la compañera.
- El segundo paso conserva los datos del solicitante, cédula del destinatario y carga del comprobante de envío.
- El tercer paso conserva la revisión final antes de enviar.
- Se mantiene la inserción en `solicitudes_envio`, los campos históricos y estructurados, el cambio de estado de pedidos SHOP y la llamada `onSuccess`.

## Validación realizada
- Transpilación/sintaxis TSX del componente actualizado: sin diagnósticos.
- No se ejecutó `next build` porque el paquete entregado no incluye `node_modules` y no se instalaron dependencias en esta ejecución.
- No se ejecutaron migraciones ni se modificó la base de datos.
