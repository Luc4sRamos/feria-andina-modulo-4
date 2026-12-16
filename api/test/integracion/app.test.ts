import request from "supertest";
import { describe, expect, it } from "vitest";
import { app } from "../../src/app";

describe("Rutas inexistentes", () => {
  it("devuelve 404 con el formato de error JSON de la API", async () => {
    const respuesta = await request(app).get("/api/inexistente");

    expect(respuesta.status).toBe(404);
    expect(respuesta.body).toEqual({ error: "Recurso no encontrado" });
  });

  it.each([
    {
      caso: "POST /api/inexistente",
      peticion: () => request(app).post("/api/inexistente"),
    },
    {
      caso: "PATCH /api/inexistente",
      peticion: () => request(app).patch("/api/inexistente"),
    },
    {
      caso: "GET /inexistente (fuera de /api)",
      peticion: () => request(app).get("/inexistente"),
    },
  ])("responde 404 JSON a $caso", async ({ peticion }) => {
    const respuesta = await peticion();

    expect(respuesta.status).toBe(404);
    expect(respuesta.body).toEqual({ error: "Recurso no encontrado" });
  });
});
