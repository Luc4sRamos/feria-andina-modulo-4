import type { UsuarioAutenticado } from "../tipos/autenticacion";
import {
  CODIGOS_HTTP,
  ErrorDominio,
  MENSAJES_ERROR_PEDIDO,
  type CrearPedidoBody,
  type EstadoPedido,
  type EstadoPedidoActualizadoRespuesta,
  type PedidoCreadoRespuesta,
  type PedidoDetalleRespuesta,
  type PedidoResumenRespuesta,
} from "../tipos/pedido";
import {
  actualizarEstadoPedidoEnBd,
  crearPedidoConStock,
  listarPedidosPorFiltro,
  obtenerPedidoDetallePorId,
} from "../repositorios/pedidoRepositorio";

/**
 * Orquesta la confirmación de un pedido para un usuario con rol `comprador`.
 *
 * La restricción de rol se valida en la capa HTTP con `requerirRol`, por lo que
 * este servicio solo aplica las reglas de negocio del pedido.
 *
 * @param usuario Usuario autenticado que realiza la solicitud.
 * @param datos Cuerpo validado del pedido.
 * @returns Pedido confirmado con su detalle e importes calculados en servidor.
 * @throws {ErrorDominio} 404 si falta cooperativa/producto o 409 por stock (delegados al repositorio).
 */
export async function confirmarPedido(
  usuario: UsuarioAutenticado,
  datos: CrearPedidoBody,
): Promise<PedidoCreadoRespuesta> {
  return crearPedidoConStock(usuario.id, datos.cooperativaId, datos.items);
}

/**
 * Lista los pedidos visibles para el usuario autenticado según su rol,
 * aplicando un filtro opcional por estado.
 *
 * @param usuario Usuario autenticado (`comprador` o `cooperativa`).
 * @param estado Estado opcional para filtrar resultados.
 * @returns Arreglo de pedidos pertenecientes al usuario o su cooperativa.
 */
export async function listarPedidos(
  usuario: UsuarioAutenticado,
  estado?: EstadoPedido,
): Promise<PedidoResumenRespuesta[]> {
  if (usuario.rol === "comprador") {
    return listarPedidosPorFiltro({ compradorId: usuario.id, estado });
  }

  if (usuario.cooperativaId === null) {
    throw new ErrorDominio(
      CODIGOS_HTTP.prohibido,
      "No tenés permiso para ver pedidos",
    );
  }

  return listarPedidosPorFiltro({ cooperativaId: usuario.cooperativaId, estado });
}

/**
 * Obtiene el detalle de un pedido verificando existencia (`404`) y permiso
 * de acceso (`403`) para evitar accesos indebidos entre usuarios o cooperativas (IDOR).
 *
 * @param usuario Usuario autenticado que consulta el pedido.
 * @param pedidoId Identificador del pedido solicitado.
 * @returns Detalle completo del pedido.
 * @throws {ErrorDominio} 404 si el pedido no existe o 403 si no le pertenece al usuario.
 */
export async function obtenerPedidoPorId(
  usuario: UsuarioAutenticado,
  pedidoId: number,
): Promise<PedidoDetalleRespuesta> {
  const pedido = await obtenerPedidoDetallePorId(pedidoId);
  if (!pedido) {
    throw new ErrorDominio(CODIGOS_HTTP.noEncontrado, "Pedido no encontrado");
  }

  const tienePermiso =
    (usuario.rol === "comprador" && pedido.compradorId === usuario.id) ||
    (usuario.rol === "cooperativa" &&
      usuario.cooperativaId !== null &&
      pedido.cooperativaId === usuario.cooperativaId);

  if (!tienePermiso) {
    throw new ErrorDominio(
      CODIGOS_HTTP.prohibido,
      "No tenés permiso para ver este pedido",
    );
  }

  return pedido;
}

/**
 * Cambia el estado de un pedido perteneciente a la cooperativa autenticada.
 *
 * La restricción de rol se valida en la capa HTTP con `requerirRol`; este servicio
 * solo exige que el usuario tenga una cooperativa asignada y delega la pertenencia
 * del pedido y la transición al repositorio.
 *
 * @param usuario Usuario autenticado con rol `cooperativa`.
 * @param pedidoId Identificador del pedido a modificar.
 * @param nuevoEstado Nuevo estado operativo solicitado.
 * @returns Datos actualizados del pedido.
 * @throws {ErrorDominio} 403 si el usuario no tiene cooperativa asignada o el pedido no le pertenece, 404 si no existe o 409 por transición inválida.
 */
export async function cambiarEstadoPedido(
  usuario: UsuarioAutenticado,
  pedidoId: number,
  nuevoEstado: EstadoPedido,
): Promise<EstadoPedidoActualizadoRespuesta> {
  if (usuario.cooperativaId === null) {
    throw new ErrorDominio(
      CODIGOS_HTTP.prohibido,
      MENSAJES_ERROR_PEDIDO.soloCooperativaDelPedido,
    );
  }

  return actualizarEstadoPedidoEnBd(
    pedidoId,
    usuario.cooperativaId,
    nuevoEstado,
  );
}
