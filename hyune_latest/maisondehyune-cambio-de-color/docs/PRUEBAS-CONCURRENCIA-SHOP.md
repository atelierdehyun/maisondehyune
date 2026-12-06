# Compras y cancelaciones concurrentes de Shop

## Protecciones implementadas

- El endpoint `POST /api/shop/order` lee y actualiza los documentos de producto dentro de una transacción de Firestore. Si dos compradores intentan adquirir las últimas unidades, Firestore serializa/reintenta las transacciones y la segunda operación vuelve a validar el stock actualizado.
- Las cantidades de líneas repetidas se agregan por producto y variante antes de validar disponibilidad.
- Los valores derivados del pedido (`total`, resumen, detalle e imagen) se reconstruyen dentro de cada ejecución del callback transaccional. No se acumulan accidentalmente si Firestore reintenta el callback.
- La tienda genera un `requestId` estable durante un intento de checkout. El servidor crea un registro idempotente `shop_order_requests` ligado al email autenticado; repetir la misma petición devuelve el pedido existente sin descontar stock otra vez.
- `POST /api/admin/shop/cancel-order` lee el pedido y los productos y restaura las unidades/variantes dentro de una sola transacción. La cancelación y la restauración se confirman juntas.
- Dos cancelaciones simultáneas del mismo pedido no restauran dos veces: la transacción que se reintenta encuentra el pedido ya cancelado.
- Una compra simultánea con una cancelación compite por el mismo documento de producto. Firestore obliga a reintentar una de las transacciones y la operación reintentada lee el stock resultante.
- La cancelación sin restauración conserva el stock tal como está y marca el pedido cancelado; se reserva para duplicados u otros casos autorizados por administración.

## Matriz de pruebas pendiente en un proyecto Firebase de prueba

Estas pruebas requieren Firestore real o el emulador y credenciales de prueba. No se ejecutaron contra el Firebase de producción ni se debe usar producción para simular concurrencia.

1. Crear producto con stock 1; lanzar dos checkouts distintos simultáneamente, cada uno con cantidad 1. Esperado: un pedido confirmado, una respuesta `OUT_OF_STOCK`/409 y stock 0.
2. Repetir dos veces la misma petición con el mismo `requestId`. Esperado: mismo `orderId`, mismo total y un único descuento.
3. Crear pedido de dos unidades; lanzar dos cancelaciones con restauración simultáneas. Esperado: una cancelación exitosa, la otra recibe `ALREADY_CANCELLED`, stock restaurado exactamente en 2.
4. Lanzar una compra y una cancelación de otro pedido sobre el mismo producto simultáneamente. Esperado: ambas transacciones se serializan correctamente y el stock final equivale al stock inicial menos compras válidas más unidades canceladas.
5. Repetir para producto con variantes distintas y dos líneas de carrito de la misma variante.
6. Repetir cancelación con `restoreStock=false`. Esperado: pedido cancelado, stock sin cambios.
7. Intentar cancelar pedido pagado, despachado, entregado o antiguo sin `items_detalle`. Esperado: rechazo sin cambios de stock ni estado.

## Estado de verificación

Se realizó comprobación de sintaxis TypeScript/TSX. La matriz anterior sigue pendiente porque esta revisión no dispone de dependencias instaladas ni de un proyecto Firebase de prueba conectado. No afirmar que las pruebas de concurrencia fueron ejecutadas hasta correr esta matriz en el emulador.
