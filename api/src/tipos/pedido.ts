/** Estados operativos permitidos para un pedido. */
export type EstadoPedido = "recibido" | "preparado" | "entregado";

/** Lista ordenada de estados válidos de un pedido. */
export const ESTADOS_PEDIDO: readonly EstadoPedido[] = [
  "recibido",
  "preparado",
  "entregado",
];

/** Mapa de transiciones secuenciales válidas de estado de un pedido. */
const TRANSICIONES_VALIDAS: Record<EstadoPedido, EstadoPedido | null> = {
  recibido: "preparado",
  preparado: "entregado",
  entregado: null,
};

/**
 * Verifica si una transición entre estados de pedido respeta el flujo secuencial
 * permitido (`recibido` -> `preparado` -> `entregado`).
 *
 * @param estadoActual Estado vigente del pedido.
 * @param nuevoEstado Estado destino solicitado.
 * @returns `true` si la transición está permitida.
 */
export function esTransicionEstadoValida(
  estadoActual: EstadoPedido,
  nuevoEstado: EstadoPedido,
): boolean {
  return TRANSICIONES_VALIDAS[estadoActual] === nuevoEstado;
}

/** Ítem enviado en el body de `POST /api/pedidos`. */
export interface ItemPedidoEntrada {
  /** Identificador del producto a comprar. */
  productoId: number;
  /** Cantidad solicitada (entero mayor a 0). */
  cantidad: number;
}

/** Cuerpo esperado en `POST /api/pedidos`. */
export interface CrearPedidoBody {
  /** Cooperativa a la que pertenecen los productos del pedido. */
  cooperativaId: number;
  /** Lista no vacía de productos solicitados. */
  items: readonly ItemPedidoEntrada[];
}

/** Ítem confirmado devuelto en la respuesta de `POST /api/pedidos`. */
export interface ItemPedidoCreado {
  productoId: number;
  cantidad: number;
  precioUnitario: number;
  subtotal: number;
}

/** Respuesta exitosa (`201 Created`) de `POST /api/pedidos`. */
export interface PedidoCreadoRespuesta {
  id: number;
  compradorId: number;
  cooperativaId: number;
  estado: EstadoPedido;
  total: number;
  creadoEn: string;
  items: ItemPedidoCreado[];
}

/** Resumen de un pedido devuelto en `GET /api/pedidos`. */
export interface PedidoResumenRespuesta {
  id: number;
  compradorId: number;
  cooperativaId: number;
  estado: EstadoPedido;
  total: number;
  creadoEn: string;
}

/** Ítem detallado devuelto dentro de `GET /api/pedidos/:id`. */
export interface ItemPedidoDetalle {
  productoId: number;
  nombre: string;
  cantidad: number;
  precioUnitario: number;
  subtotal: number;
}

/** Respuesta exitosa (`200 OK`) de `GET /api/pedidos/:id`. */
export interface PedidoDetalleRespuesta {
  id: number;
  compradorId: number;
  cooperativaId: number;
  estado: EstadoPedido;
  total: number;
  creadoEn: string;
  actualizadoEn: string;
  items: ItemPedidoDetalle[];
}

/** Cuerpo esperado en `PATCH /api/pedidos/:id/estado`. */
export interface ActualizarEstadoPedidoBody {
  /** Nuevo estado operativo del pedido. */
  estado: EstadoPedido;
}

/** Respuesta exitosa (`200 OK`) de `PATCH /api/pedidos/:id/estado`. */
export interface EstadoPedidoActualizadoRespuesta {
  id: number;
  estado: EstadoPedido;
  actualizadoEn: string;
}

/** Códigos de estado HTTP usados por los errores de dominio de pedidos. */
export const CODIGOS_HTTP = {
  /** El usuario no tiene permiso para realizar la operación. */
  prohibido: 403,
  /** El recurso solicitado no existe. */
  noEncontrado: 404,
} as const;

/**
 * Mensajes de error compartidos por las capas de rutas, servicios y persistencia
 * de pedidos, para que la redacción tenga una única fuente de verdad.
 */
export const MENSAJES_ERROR_PEDIDO = {
  /** El endpoint `POST /api/pedidos` exige rol `comprador`. */
  soloComprador: "Solo un comprador puede confirmar pedidos",
  /** El endpoint `PATCH /api/pedidos/:id/estado` exige una cooperativa dueña del pedido. */
  soloCooperativaDelPedido:
    "Solo la cooperativa del pedido puede cambiar su estado",
} as const;

/** Error de dominio con código HTTP asociado para el middleware `manejarErrores`. */
export class ErrorDominio extends Error {
  /** Código de estado HTTP correspondiente al error de dominio. */
  public readonly statusCode: number;

  constructor(statusCode: number, mensaje: string) {
    super(mensaje);
    this.name = "ErrorDominio";
    this.statusCode = statusCode;
  }
}
