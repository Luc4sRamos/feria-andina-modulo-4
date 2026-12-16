import request from "supertest";
import { describe, expect, it } from "vitest";
import { app } from "../../src/app";

describe("Rutas inexistentes", () => {
  it("devuelve 404 con el formato de error JSON de la API", async () => {
    const respuesta = await request(app).get("/api/inexistente");

    expect(respuesta.status).toBe(404);
    expect(respuesta.body).toEqual({ error: "Recurso no encontrado" });
  });
});
