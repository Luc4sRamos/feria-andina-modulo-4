import express from "express";
import { manejarErrores } from "./middlewares/manejarErrores";
import { rutasApi } from "./rutas/index";

/** Instancia de Express exportada para pruebas de integración y arranque del servidor. */
export const app = express();

app.use(express.json());
app.use("/api", rutasApi);

/**
 * Responde `404` con formato `{ error: string }` para rutas no registradas,
 * evitando la página HTML por defecto de Express y manteniendo el contrato de errores.
 */
app.use((_req, res) => {
  res.status(404).json({ error: "Recurso no encontrado" });
});

app.use(manejarErrores);
