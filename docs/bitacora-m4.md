# Bitácora M4 · Calidad antes del deploy

## Tests
- Regla elegida: Stock
- Casos borde de la IA (✅ validados / ❌ descartados): 

| Validados | Descartados |
|---|---|
| Pedido multi-ítem exitoso, rollback por 404 tras un ítem válido, stock 0 en pedidoServicio.test.ts,  cooperativa sin productos activos en pedidoServicio.test.ts  | Enteros fuera de rango seguro, Producto inexistente dentro de una cooperativa válida, Lectura después de escritura, Concurrencia entre procesos |
- Qué mostró la cobertura: Los tres casos ya existen en api/test/integracion/pedidos.test.ts, usando Supertest:
201 con pedido válido y verificación de stock descontado.
400 con ítems inválidos, vacíos, duplicados o JSON malformado.
409 por stock insuficiente.

## Refactors
| Smell | Archivo | Commit |
|---|---|---|
| 1 | pedidoServicio.ts, pedido.ts | refactor(api): Numeros magicos a constantes en pedidoServicio.ts |
| 2 | pedidoServicio.ts, pedidoRepositorio.ts, pedidoRutas.ts, pedido.ts | refactor(api): Centralizar validaciones en middleware requerirRol |
## Code review (PR: https://github.com/Luc4sRamos/feria-andina-modulo-4/pull/1)
| Comentario de la IA | Veredicto | Motivo |
|---|---|---|
| Cobertura del test: El caso cubre GET /api/inexistente. Sumaría un path fuera de /api (por ejemplo /), para blindar el fallback ante futuros cambios de orden en app.ts. No es bloqueante. | 🟢 correcto | Trataria el caso de retornar 404 en un path fuera de /api porque por el momento no está probado |
- Mi observación: El nombre de la branch "fix/configuracion-incorrecta" es ambigua, deberia ser mas especifica.

## Seguridad
- npm audit: 3 vulerabilidades, 2 criticas
- Vulnerabilidad corregida: Sin manejador 404 y formato de error inconsistente (categoría OWASP: Security Misconfiguration)
- Test que lo demuestra: `app.test.ts`: "Rutas inexistentes"
