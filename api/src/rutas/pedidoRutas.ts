import { Router } from "express";
import { autenticar } from "../middlewares/autenticar";
import { requerirRol } from "../middlewares/requerirRol";
import {
  validarParams,
  validarQuery,
  validarRequest,
} from "../middlewares/validarRequest";
import {
  validarActualizarEstadoPedido,
  validarCrearPedido,
  validarFiltroEstadoPedido,
  validarIdPedidoParam,
} from "../validaciones/pedidoValidaciones";
import {
  actualizarEstadoPedidoControlador,
  crearPedidoControlador,
  listarPedidosControlador,
  obtenerPedidoPorIdControlador,
} from "../controladores/pedidoControlador";
import { MENSAJES_ERROR_PEDIDO } from "../tipos/pedido";

/** Enrutador de recursos bajo `/api/pedidos`. */
export const pedidoRutas = Router();

pedidoRutas.post(
  "/",
  autenticar,
  requerirRol("comprador", MENSAJES_ERROR_PEDIDO.soloComprador),
  validarRequest(validarCrearPedido),
  crearPedidoControlador,
);

pedidoRutas.get(
  "/",
  autenticar,
  validarQuery(validarFiltroEstadoPedido, "estadoFiltro"),
  listarPedidosControlador,
);

pedidoRutas.get(
  "/:id",
  autenticar,
  validarParams(validarIdPedidoParam, "pedidoId"),
  obtenerPedidoPorIdControlador,
);

pedidoRutas.patch(
  "/:id/estado",
  autenticar,
  requerirRol(
    "cooperativa",
    MENSAJES_ERROR_PEDIDO.soloCooperativaDelPedido,
  ),
  validarParams(validarIdPedidoParam, "pedidoId"),
  validarRequest(validarActualizarEstadoPedido),
  actualizarEstadoPedidoControlador,
);
