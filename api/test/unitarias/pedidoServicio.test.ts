import { cp, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type {
  PedidoFila,
  PedidoItemFila,
  ProductoFila,
} from "../../src/config/baseDatos";
import {
  cambiarEstadoPedido,
  confirmarPedido,
  listarPedidos,
  obtenerPedidoPorId,
} from "../../src/servicios/pedidoServicio";
import type { UsuarioAutenticado } from "../../src/tipos/autenticacion";
import {
  ErrorDominio,
  esTransicionEstadoValida,
} from "../../src/tipos/pedido";

const RUTA_DATA_ORIGINAL = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../data",
);

const COMPRADOR_A: UsuarioAutenticado = {
  id: 4,
  rol: "comprador",
  cooperativaId: null,
};

const COMPRADOR_B: UsuarioAutenticado = {
  id: 5,
  rol: "comprador",
  cooperativaId: null,
};

const COOPERATIVA_A: UsuarioAutenticado = {
  id: 1,
  rol: "cooperativa",
  cooperativaId: 1,
};

const COOPERATIVA_B: UsuarioAutenticado = {
  id: 2,
  rol: "cooperativa",
  cooperativaId: 2,
};

describe("pedidoServicio y persistencia transaccional JSON", () => {
  let directorioTemporal = "";
  let dataDirAnterior: string | undefined;

  /**
   * Lee y parsea una tabla JSON del directorio temporal usado por la prueba.
   */
  async function leerTablaTemporal<T>(nombreArchivo: string): Promise<T> {
    const contenido = await readFile(
      path.join(directorioTemporal, nombreArchivo),
      "utf8",
    );
    return JSON.parse(contenido) as T;
  }

  /**
   * Persiste una tabla JSON en el directorio temporal usado por la prueba.
   */
  async function escribirTablaTemporal<T>(
    nombreArchivo: string,
    registros: readonly T[],
  ): Promise<void> {
    await writeFile(
      path.join(directorioTemporal, nombreArchivo),
      `${JSON.stringify(registros, null, 2)}\n`,
      "utf8",
    );
  }

  beforeEach(async () => {
    dataDirAnterior = process.env.DATA_DIR;
    directorioTemporal = await mkdtemp(
      path.join(os.tmpdir(), "feria-andina-unit-"),
    );
    await cp(RUTA_DATA_ORIGINAL, directorioTemporal, { recursive: true });
    process.env.DATA_DIR = directorioTemporal;
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    if (dataDirAnterior === undefined) {
      delete process.env.DATA_DIR;
    } else {
      process.env.DATA_DIR = dataDirAnterior;
    }
    if (directorioTemporal) {
      await rm(directorioTemporal, { recursive: true, force: true });
    }
  });

  it("calcula subtotal y total con redondeo exacto a 2 decimales (19.99 * 3 = 59.97)", async () => {
    const pedido = await confirmarPedido(COMPRADOR_A, {
      cooperativaId: 1,
      items: [{ productoId: 11, cantidad: 3 }],
    });

    expect(pedido.total).toBe(59.97);
    expect(pedido.items).toEqual([
      {
        productoId: 11,
        cantidad: 3,
        precioUnitario: 19.99,
        subtotal: 59.97,
      },
    ]);
  });

  it("descuenta el stock de cada producto y persiste el pedido cuando un pedido multi-ítem es exitoso", async () => {
    const productosAntes =
      await leerTablaTemporal<ProductoFila[]>("productos.json");
    const pedidosAntes = await leerTablaTemporal<PedidoFila[]>("pedidos.json");
    const itemsAntes =
      await leerTablaTemporal<PedidoItemFila[]>("pedido_items.json");
    const producto10Antes = productosAntes.find((p) => p.id === 10);
    const producto11Antes = productosAntes.find((p) => p.id === 11);

    const pedido = await confirmarPedido(COMPRADOR_A, {
      cooperativaId: 1,
      items: [
        { productoId: 10, cantidad: 2 },
        { productoId: 11, cantidad: 3 },
      ],
    });

    expect(pedido.estado).toBe("recibido");
    expect(pedido.total).toBe(2559.97);
    expect(pedido.items).toEqual([
      {
        productoId: 10,
        cantidad: 2,
        precioUnitario: 1250,
        subtotal: 2500,
      },
      {
        productoId: 11,
        cantidad: 3,
        precioUnitario: 19.99,
        subtotal: 59.97,
      },
    ]);

    const productosDespues =
      await leerTablaTemporal<ProductoFila[]>("productos.json");
    const producto10Despues = productosDespues.find((p) => p.id === 10);
    const producto11Despues = productosDespues.find((p) => p.id === 11);

    expect(producto10Despues?.stock).toBe(18);
    expect(producto11Despues?.stock).toBe(12);
    expect(producto10Despues?.actualizado_en).not.toBe(
      producto10Antes?.actualizado_en,
    );
    expect(producto11Despues?.actualizado_en).not.toBe(
      producto11Antes?.actualizado_en,
    );
    expect(producto10Despues?.actualizado_en).toBe(pedido.creadoEn);
    expect(producto11Despues?.actualizado_en).toBe(pedido.creadoEn);

    const pedidosDespues =
      await leerTablaTemporal<PedidoFila[]>("pedidos.json");
    expect(pedidosDespues).toHaveLength(pedidosAntes.length + 1);
    expect(pedidosDespues[pedidosDespues.length - 1]).toMatchObject({
      id: pedido.id,
      comprador_id: COMPRADOR_A.id,
      cooperativa_id: 1,
      estado: "recibido",
      total: 2559.97,
      creado_en: pedido.creadoEn,
      actualizado_en: pedido.creadoEn,
    });

    const itemsDespues =
      await leerTablaTemporal<PedidoItemFila[]>("pedido_items.json");
    expect(itemsDespues).toHaveLength(itemsAntes.length + 2);
    const itemsPedido = itemsDespues.filter(
      (item) => item.pedido_id === pedido.id,
    );
    expect(itemsPedido).toHaveLength(2);
    expect(itemsPedido.find((item) => item.producto_id === 10)).toMatchObject({
      cantidad: 2,
      precio_unitario: 1250,
      subtotal: 2500,
    });
    expect(itemsPedido.find((item) => item.producto_id === 11)).toMatchObject({
      cantidad: 3,
      precio_unitario: 19.99,
      subtotal: 59.97,
    });
  });

  it("realiza rollback completo cuando falla el stock del segundo ítem en un pedido multi-ítem", async () => {
    const productosAntes = JSON.parse(
      await readFile(path.join(directorioTemporal, "productos.json"), "utf8"),
    ) as ProductoFila[];
    const stockItem1Antes = productosAntes.find((p) => p.id === 10)?.stock;

    await expect(
      confirmarPedido(COMPRADOR_A, {
        cooperativaId: 1,
        items: [
          { productoId: 10, cantidad: 2 },
          { productoId: 12, cantidad: 99 },
        ],
      }),
    ).rejects.toMatchObject({
      statusCode: 409,
      message: "Stock insuficiente para el producto solicitado",
    });

    const productosDespues = JSON.parse(
      await readFile(path.join(directorioTemporal, "productos.json"), "utf8"),
    ) as ProductoFila[];
    const stockItem1Despues = productosDespues.find((p) => p.id === 10)?.stock;

    expect(stockItem1Despues).toBe(stockItem1Antes);
  });

  it.each([
    { caso: "inactivo", productoId: 13 },
    { caso: "de otra cooperativa", productoId: 20 },
    { caso: "inexistente", productoId: 9999 },
  ])(
    "realiza rollback completo cuando el segundo ítem es inactivo, de otra cooperativa o inexistente y falla con 404",
    async ({ productoId }) => {
      const productosAntes =
        await leerTablaTemporal<ProductoFila[]>("productos.json");
      const pedidosAntes = await leerTablaTemporal<PedidoFila[]>("pedidos.json");
      const itemsAntes =
        await leerTablaTemporal<PedidoItemFila[]>("pedido_items.json");

      await expect(
        confirmarPedido(COMPRADOR_A, {
          cooperativaId: 1,
          items: [
            { productoId: 10, cantidad: 2 },
            { productoId, cantidad: 1 },
          ],
        }),
      ).rejects.toMatchObject({
        statusCode: 404,
        message: "Cooperativa o producto no encontrado",
      });

      expect(
        await leerTablaTemporal<ProductoFila[]>("productos.json"),
      ).toEqual(productosAntes);
      expect(await leerTablaTemporal<PedidoFila[]>("pedidos.json")).toEqual(
        pedidosAntes,
      );
      expect(
        await leerTablaTemporal<PedidoItemFila[]>("pedido_items.json"),
      ).toEqual(itemsAntes);
    },
  );

  it("maneja concurrencia sobre las últimas unidades sin dejar stock negativo", async () => {
    const resultados = await Promise.allSettled([
      confirmarPedido(COMPRADOR_A, {
        cooperativaId: 1,
        items: [{ productoId: 12, cantidad: 2 }],
      }),
      confirmarPedido(COMPRADOR_B, {
        cooperativaId: 1,
        items: [{ productoId: 12, cantidad: 2 }],
      }),
    ]);

    const exitosos = resultados.filter((r) => r.status === "fulfilled");
    const rechazados = resultados.filter((r) => r.status === "rejected");

    expect(exitosos).toHaveLength(1);
    expect(rechazados).toHaveLength(1);

    if (rechazados[0]?.status === "rejected") {
      expect(rechazados[0].reason).toBeInstanceOf(ErrorDominio);
      expect(rechazados[0].reason).toMatchObject({
        statusCode: 409,
        message: "Stock insuficiente para el producto solicitado",
      });
    }

    const productosDespues = JSON.parse(
      await readFile(path.join(directorioTemporal, "productos.json"), "utf8"),
    ) as ProductoFila[];
    const producto12 = productosDespues.find((p) => p.id === 12);
    expect(producto12?.stock).toBe(0);
  });

  it("rechaza con 409 un pedido sobre un producto activo con stock 0 sin modificar los datos", async () => {
    const productos = await leerTablaTemporal<ProductoFila[]>("productos.json");
    const productosConStockCero = productos.map((producto) =>
      producto.id === 12 ? { ...producto, stock: 0 } : producto,
    );
    await escribirTablaTemporal("productos.json", productosConStockCero);
    const pedidosAntes = await leerTablaTemporal<PedidoFila[]>("pedidos.json");
    const itemsAntes =
      await leerTablaTemporal<PedidoItemFila[]>("pedido_items.json");

    await expect(
      confirmarPedido(COMPRADOR_A, {
        cooperativaId: 1,
        items: [{ productoId: 12, cantidad: 1 }],
      }),
    ).rejects.toMatchObject({
      statusCode: 409,
      message: "Stock insuficiente para el producto solicitado",
    });

    expect(
      await leerTablaTemporal<ProductoFila[]>("productos.json"),
    ).toEqual(productosConStockCero);
    expect(await leerTablaTemporal<PedidoFila[]>("pedidos.json")).toEqual(
      pedidosAntes,
    );
    expect(
      await leerTablaTemporal<PedidoItemFila[]>("pedido_items.json"),
    ).toEqual(itemsAntes);
  });

  it("rechaza con 404 un pedido a una cooperativa existente sin productos activos", async () => {
    const productos = await leerTablaTemporal<ProductoFila[]>("productos.json");
    const productosSinActivos = productos.map((producto) =>
      producto.cooperativa_id === 1
        ? { ...producto, activo: false }
        : producto,
    );
    await escribirTablaTemporal("productos.json", productosSinActivos);
    const pedidosAntes = await leerTablaTemporal<PedidoFila[]>("pedidos.json");
    const itemsAntes =
      await leerTablaTemporal<PedidoItemFila[]>("pedido_items.json");

    await expect(
      confirmarPedido(COMPRADOR_A, {
        cooperativaId: 1,
        items: [{ productoId: 10, cantidad: 1 }],
      }),
    ).rejects.toMatchObject({
      statusCode: 404,
      message: "Cooperativa o producto no encontrado",
    });

    expect(
      await leerTablaTemporal<ProductoFila[]>("productos.json"),
    ).toEqual(productosSinActivos);
    expect(await leerTablaTemporal<PedidoFila[]>("pedidos.json")).toEqual(
      pedidosAntes,
    );
    expect(
      await leerTablaTemporal<PedidoItemFila[]>("pedido_items.json"),
    ).toEqual(itemsAntes);
  });

  it("rechaza con 404 producto inactivo o perteneciente a otra cooperativa", async () => {
    await expect(
      confirmarPedido(COMPRADOR_A, {
        cooperativaId: 1,
        items: [{ productoId: 13, cantidad: 1 }],
      }),
    ).rejects.toMatchObject({
      statusCode: 404,
      message: "Cooperativa o producto no encontrado",
    });

    await expect(
      confirmarPedido(COMPRADOR_A, {
        cooperativaId: 1,
        items: [{ productoId: 20, cantidad: 1 }],
      }),
    ).rejects.toMatchObject({
      statusCode: 404,
      message: "Cooperativa o producto no encontrado",
    });
  });

  it("filtra pedidos estrictamente por comprador o cooperativa en listarPedidos", async () => {
    const pedidosCompradorA = await listarPedidos(COMPRADOR_A);
    expect(pedidosCompradorA.every((p) => p.compradorId === 4)).toBe(true);

    const pedidosCoopB = await listarPedidos(COOPERATIVA_B);
    expect(pedidosCoopB.every((p) => p.cooperativaId === 2)).toBe(true);
  });

  it("impide acceso IDOR en obtenerPedidoPorId entre compradores y cooperativas", async () => {
    await expect(obtenerPedidoPorId(COMPRADOR_B, 1)).rejects.toMatchObject({
      statusCode: 403,
      message: "No tenés permiso para ver este pedido",
    });

    await expect(obtenerPedidoPorId(COOPERATIVA_B, 1)).rejects.toMatchObject({
      statusCode: 403,
      message: "No tenés permiso para ver este pedido",
    });
  });

  it("evalúa 404 antes de 403 y restringe transiciones secuenciales de estado", async () => {
    expect(esTransicionEstadoValida("recibido", "preparado")).toBe(true);
    expect(esTransicionEstadoValida("preparado", "entregado")).toBe(true);
    expect(esTransicionEstadoValida("recibido", "entregado")).toBe(false);
    expect(esTransicionEstadoValida("preparado", "recibido")).toBe(false);
    expect(esTransicionEstadoValida("entregado", "preparado")).toBe(false);
    expect(esTransicionEstadoValida("preparado", "preparado")).toBe(false);

    await expect(
      cambiarEstadoPedido(COOPERATIVA_A, 9999, "preparado"),
    ).rejects.toMatchObject({
      statusCode: 404,
      message: "Pedido no encontrado",
    });

    await expect(
      cambiarEstadoPedido(COOPERATIVA_B, 1, "preparado"),
    ).rejects.toMatchObject({
      statusCode: 403,
      message: "Solo la cooperativa del pedido puede cambiar su estado",
    });

    await expect(
      cambiarEstadoPedido(COOPERATIVA_A, 1, "entregado"),
    ).rejects.toMatchObject({
      statusCode: 409,
      message: "Transición de estado no permitida",
    });
  });
});
