import { cp, mkdtemp, rm, writeFile, readFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { app } from "../../src/app";
import type { ProductoFila } from "../../src/config/baseDatos";

const RUTA_DATA_ORIGINAL = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../data",
);

describe("GET /api/productos", () => {
  let directorioTemporal = "";
  let dataDirAnterior: string | undefined;

  beforeEach(async () => {
    dataDirAnterior = process.env.DATA_DIR;
    directorioTemporal = await mkdtemp(
      path.join(os.tmpdir(), "feria-andina-productos-"),
    );
    await cp(RUTA_DATA_ORIGINAL, directorioTemporal, { recursive: true });
    process.env.DATA_DIR = directorioTemporal;
  });

  afterEach(async () => {
    if (dataDirAnterior === undefined) {
      delete process.env.DATA_DIR;
    } else {
      process.env.DATA_DIR = dataDirAnterior;
    }
    if (directorioTemporal) {
      await rm(directorioTemporal, { recursive: true, force: true });
    }
  });

  it("devuelve 200 con productos activos de la cooperativa paginados de a 20 (solo columnas del front)", async () => {
    const rutaProductos = path.join(directorioTemporal, "productos.json");
    const productosOriginales = JSON.parse(
      await readFile(rutaProductos, "utf8"),
    ) as ProductoFila[];

    // Agrega productos para verificar paginación de a 20.
    const productosExtra: ProductoFila[] = [];
    for (let i = 0; i < 20; i += 1) {
      productosExtra.push({
        id: 100 + i,
        cooperativa_id: 1,
        nombre: `Producto extra ${i}`,
        descripcion: null,
        precio: 100 + i,
        stock: 10,
        activo: true,
        creado_en: "2026-11-20T10:00:00.000Z",
        actualizado_en: "2026-11-20T10:00:00.000Z",
      });
    }
    await writeFile(
      rutaProductos,
      `${JSON.stringify([...productosOriginales, ...productosExtra], null, 2)}\n`,
      "utf8",
    );

    const respuestaPagina1 = await request(app).get(
      "/api/productos?cooperativaId=1&pagina=1",
    );

    expect(respuestaPagina1.status).toBe(200);
    expect(Array.isArray(respuestaPagina1.body)).toBe(true);
    expect(respuestaPagina1.body).toHaveLength(20);

    // Solo productos activos de la cooperativa 1, ordenados por id asc.
    const idsPagina1 = (respuestaPagina1.body as Array<{ id: number }>).map(
      (p) => p.id,
    );
    expect(idsPagina1).toEqual([10, 11, 12, 100, 101, 102, 103, 104, 105, 106, 107, 108, 109, 110, 111, 112, 113, 114, 115, 116]);
    expect(idsPagina1).not.toContain(13); // inactivo
    expect(idsPagina1).not.toContain(20); // otra cooperativa

    // Solo columnas usadas por el front.
    expect(respuestaPagina1.body[0]).toEqual({
      id: 10,
      cooperativaId: 1,
      nombre: "Miel andina",
      descripcion: "Miel pura de flores de altura 500g",
      precio: 1250,
      stock: 20,
    });
    expect(respuestaPagina1.body[0]).not.toHaveProperty("activo");
    expect(respuestaPagina1.body[0]).not.toHaveProperty("creado_en");
    expect(respuestaPagina1.body[0]).not.toHaveProperty("actualizado_en");

    const respuestaPagina2 = await request(app).get(
      "/api/productos?cooperativaId=1&pagina=2",
    );

    expect(respuestaPagina2.status).toBe(200);
    const idsPagina2 = (respuestaPagina2.body as Array<{ id: number }>).map(
      (p) => p.id,
    );
    expect(idsPagina2).toEqual([117, 118, 119]);
  });

  it("lista productos activos aunque tengan stock 0", async () => {
    const rutaProductos = path.join(directorioTemporal, "productos.json");
    const productos = JSON.parse(
      await readFile(rutaProductos, "utf8"),
    ) as ProductoFila[];
    const productosConStockCero = productos.map((producto) =>
      producto.id === 12 ? { ...producto, stock: 0 } : producto,
    );
    await writeFile(
      rutaProductos,
      `${JSON.stringify(productosConStockCero, null, 2)}\n`,
      "utf8",
    );

    const respuesta = await request(app).get(
      "/api/productos?cooperativaId=1",
    );

    expect(respuesta.status).toBe(200);
    expect(respuesta.body).toContainEqual({
      id: 12,
      cooperativaId: 1,
      nombre: "Dulce de cayote",
      descripcion: "Frasco artesanal 400g",
      precio: 850,
      stock: 0,
    });
  });

  it("devuelve 400 cuando falta cooperativaId (obligatorio)", async () => {
    const respuesta = await request(app).get("/api/productos?pagina=1");

    expect(respuesta.status).toBe(400);
    expect(respuesta.body).toEqual({
      error:
        "Los parámetros de consulta son inválidos: cooperativaId es obligatorio y pagina debe ser un entero mayor a 0",
    });
  });

  it("devuelve 400 cuando cooperativaId es inválido", async () => {
    const respuesta = await request(app).get(
      "/api/productos?cooperativaId=abc&pagina=1",
    );

    expect(respuesta.status).toBe(400);
    expect(respuesta.body).toEqual({
      error:
        "Los parámetros de consulta son inválidos: cooperativaId es obligatorio y pagina debe ser un entero mayor a 0",
    });
  });

  it("devuelve 400 cuando pagina es inválida", async () => {
    const respuesta = await request(app).get(
      "/api/productos?cooperativaId=1&pagina=0",
    );

    expect(respuesta.status).toBe(400);
    expect(respuesta.body).toEqual({
      error:
        "Los parámetros de consulta son inválidos: cooperativaId es obligatorio y pagina debe ser un entero mayor a 0",
    });
  });

  it("usa pagina 1 por defecto cuando no se envía pagina", async () => {
    const respuesta = await request(app).get("/api/productos?cooperativaId=1");

    expect(respuesta.status).toBe(200);
    expect(Array.isArray(respuesta.body)).toBe(true);
    const ids = (respuesta.body as Array<{ id: number }>).map((p) => p.id);
    expect(ids).toEqual([10, 11, 12]);
  });
});
