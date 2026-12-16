import { ejecutarEnTransaccion } from "../config/baseDatos";
import {
  ErrorDominio,
  MENSAJES_ERROR_PEDIDO,
  esTransicionEstadoValida,
  type EstadoPedido,
  type EstadoPedidoActualizadoRespuesta,
  type ItemPedidoCreado,
  type ItemPedidoDetalle,
  type ItemPedidoEntrada,
  type PedidoCreadoRespuesta,
  type PedidoDetalleRespuesta,
  type PedidoResumenRespuesta,
} from "../tipos/pedido";

/** Criterios opcionales para filtrar el listado de pedidos. */
export interface FiltroPedidosRepositorio {
  compradorId?: number;
  cooperativaId?: number;
  estado?: EstadoPedido;
}

/**
 * Redondea un importe numérico a 2 decimales evitando imprecisiones binarias.
 */
function redondearMoneda(valor: number): number {
  return Math.round((valor + Number.EPSILON) * 100) / 100;
}

/**
 * Calcula el próximo ID incremental a partir de los registros existentes.
 */
function obtenerSiguienteId(registros: readonly { id: number }[]): number {
  let maximo = 0;
  for (const registro of registros) {
    if (registro.id > maximo) {
      maximo = registro.id;
    }
  }
  return maximo + 1;
}

/**
 * Verifica la existencia de la cooperativa, valida productos activos y stock suficiente,
 * descuenta inventario y persiste el pedido junto a sus ítems dentro de una transacción.
 *
 * @param compradorId ID del usuario comprador autenticado.
 * @param cooperativaId ID de la cooperativa destinataria.
 * @param items Lista validada de productos y cantidades.
 * @returns Pedido confirmado con su detalle e importes calculados en servidor.
 * @throws {ErrorDominio} 404 si falta cooperativa/producto o 409 si no alcanza el stock.
 */
export async function crearPedidoConStock(
  compradorId: number,
  cooperativaId: number,
  items: readonly ItemPedidoEntrada[],
): Promise<PedidoCreadoRespuesta> {
  return ejecutarEnTransaccion((tablas) => {
    const cooperativaExiste = tablas.cooperativas.some(
      (coop) => coop.id === cooperativaId,
    );
    if (!cooperativaExiste) {
      throw new ErrorDominio(404, "Cooperativa o producto no encontrado");
    }

    const productosPorId = new Map(
      tablas.productos
        .filter(
          (producto) =>
            producto.cooperativa_id === cooperativaId && producto.activo,
        )
        .map((producto) => [producto.id, producto]),
    );

    const ahora = new Date().toISOString();
    const itemsCalculados: ItemPedidoCreado[] = [];
    let total = 0;

    for (const item of items) {
      const producto = productosPorId.get(item.productoId);
      if (!producto) {
        throw new ErrorDominio(404, "Cooperativa o producto no encontrado");
      }

      if (producto.stock < item.cantidad) {
        throw new ErrorDominio(
          409,
          "Stock insuficiente para el producto solicitado",
        );
      }

      const subtotal = redondearMoneda(producto.precio * item.cantidad);
      total = redondearMoneda(total + subtotal);

      itemsCalculados.push({
        productoId: item.productoId,
        cantidad: item.cantidad,
        precioUnitario: producto.precio,
        subtotal,
      });

      producto.stock -= item.cantidad;
      producto.actualizado_en = ahora;
    }

    const nuevoPedidoId = obtenerSiguienteId(tablas.pedidos);
    tablas.pedidos.push({
      id: nuevoPedidoId,
      comprador_id: compradorId,
      cooperativa_id: cooperativaId,
      estado: "recibido",
      total,
      creado_en: ahora,
      actualizado_en: ahora,
    });

    let siguienteItemId = obtenerSiguienteId(tablas.pedido_items);
    for (const item of itemsCalculados) {
      tablas.pedido_items.push({
        id: siguienteItemId,
        pedido_id: nuevoPedidoId,
        producto_id: item.productoId,
        cantidad: item.cantidad,
        precio_unitario: item.precioUnitario,
        subtotal: item.subtotal,
      });
      siguienteItemId += 1;
    }

    return {
      id: nuevoPedidoId,
      compradorId,
      cooperativaId,
      estado: "recibido",
      total,
      creadoEn: ahora,
      items: itemsCalculados,
    };
  });
}

/**
 * Lista pedidos filtrados por dueño (`compradorId` o `cooperativaId`) y estado opcional.
 *
 * @param filtro Criterios de búsqueda aplicados según el rol autenticado.
 * @returns Arreglo de pedidos ordenados del más reciente al más antiguo.
 */
export async function listarPedidosPorFiltro(
  filtro: FiltroPedidosRepositorio,
): Promise<PedidoResumenRespuesta[]> {
  return ejecutarEnTransaccion((tablas) => {
    return tablas.pedidos
      .filter((pedido) => {
        if (
          filtro.compradorId !== undefined &&
          pedido.comprador_id !== filtro.compradorId
        ) {
          return false;
        }
        if (
          filtro.cooperativaId !== undefined &&
          pedido.cooperativa_id !== filtro.cooperativaId
        ) {
          return false;
        }
        if (filtro.estado !== undefined && pedido.estado !== filtro.estado) {
          return false;
        }
        return true;
      })
      .sort(
        (a, b) =>
          b.creado_en.localeCompare(a.creado_en) || b.id - a.id,
      )
      .map((pedido) => ({
        id: pedido.id,
        compradorId: pedido.comprador_id,
        cooperativaId: pedido.cooperativa_id,
        estado: pedido.estado,
        total: pedido.total,
        creadoEn: pedido.creado_en,
      }));
  }, true);
}

/**
 * Obtiene el detalle completo de un pedido por su ID, incluyendo nombre de productos.
 *
 * @param pedidoId Identificador del pedido buscado.
 * @returns Detalle del pedido o `null` si no existe.
 */
export async function obtenerPedidoDetallePorId(
  pedidoId: number,
): Promise<PedidoDetalleRespuesta | null> {
  return ejecutarEnTransaccion((tablas) => {
    const pedido = tablas.pedidos.find((fila) => fila.id === pedidoId);
    if (!pedido) {
      return null;
    }

    const nombresProductos = new Map(
      tablas.productos.map((producto) => [producto.id, producto.nombre]),
    );

    const items: ItemPedidoDetalle[] = tablas.pedido_items
      .filter((item) => item.pedido_id === pedidoId)
      .map((item) => ({
        productoId: item.producto_id,
        nombre: nombresProductos.get(item.producto_id) ?? "",
        cantidad: item.cantidad,
        precioUnitario: item.precio_unitario,
        subtotal: item.subtotal,
      }));

    return {
      id: pedido.id,
      compradorId: pedido.comprador_id,
      cooperativaId: pedido.cooperativa_id,
      estado: pedido.estado,
      total: pedido.total,
      creadoEn: pedido.creado_en,
      actualizadoEn: pedido.actualizado_en,
      items,
    };
  }, true);
}

/**
 * Actualiza el estado operativo de un pedido validando existencia (`404`),
 * pertenencia a la cooperativa (`403`) y transición secuencial (`409`).
 *
 * @param pedidoId ID del pedido a actualizar.
 * @param cooperativaId ID de la cooperativa autenticada.
 * @param nuevoEstado Estado destino validado.
 * @returns Resumen actualizado con `id`, `estado` y `actualizadoEn`.
 * @throws {ErrorDominio} 404 si no existe, 403 si es de otra cooperativa o 409 por transición inválida.
 */
export async function actualizarEstadoPedidoEnBd(
  pedidoId: number,
  cooperativaId: number,
  nuevoEstado: EstadoPedido,
): Promise<EstadoPedidoActualizadoRespuesta> {
  return ejecutarEnTransaccion((tablas) => {
    const pedido = tablas.pedidos.find((fila) => fila.id === pedidoId);
    if (!pedido) {
      throw new ErrorDominio(404, "Pedido no encontrado");
    }

    if (pedido.cooperativa_id !== cooperativaId) {
      throw new ErrorDominio(
        403,
        MENSAJES_ERROR_PEDIDO.soloCooperativaDelPedido,
      );
    }

    if (!esTransicionEstadoValida(pedido.estado, nuevoEstado)) {
      throw new ErrorDominio(409, "Transición de estado no permitida");
    }

    const ahora = new Date().toISOString();
    pedido.estado = nuevoEstado;
    pedido.actualizado_en = ahora;

    return {
      id: pedido.id,
      estado: pedido.estado,
      actualizadoEn: pedido.actualizado_en,
    };
  });
}
