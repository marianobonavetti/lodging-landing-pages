---
titulo: Puntaje de candidatos (0-100)
tipo: criterio
fuentes: [scripts/lib/score.mjs, wiki/criterios/landing-vieja.md]
actualizado: 2026-12-03
---
# Puntaje de candidatos

Mide **cuánto necesita una web nueva** un alojamiento. Más puntos = web peor = mejor candidato. Lo calcula `scripts/audit.mjs` con las reglas de `scripts/lib/score.mjs`; si cambia un peso, se cambia en los dos lugares.

| Regla | Puntos | Por qué importa para vender |
|---|---|---|
| No se adapta al celular | 20 | La mayoría de las consultas de turismo llegan desde el teléfono. |
| Sin HTTPS | 10 | Chrome la marca "No segura". |
| Copyright viejo | 10 si tiene 5+ años, 5 si 2-4 | Se ve abandonada. |
| Tecnología vieja (tablas, Flash, Joomla/WordPress viejos, builders de escritorio) | 10 | Difícil de actualizar, se rompe. |
| Errores visibles (noindex, acentos rotos, texto de plantilla, carteles vencidos, 404) | 15 | Pierde confianza o no aparece en Google. |
| Sin botón de WhatsApp | 10 | Es el canal donde se cierran las reservas. |
| Sin precios | 5 | El turista se va a Booking a comparar. |
| Sin reserva ni consulta de disponibilidad | 5 | Más fricción. |
| Pesada (> 5 MB) o lenta (> 4 s) | 10 | Se abandona antes de cargar. |
| Poco contenido (< 250 palabras o < 4 fotos) | 5 | No alcanza para decidir. |

**Prioridad**: A ≥ 55 · B 35-54 · C < 35. A igual puntaje van primero las que **no** tienen reserva online (criterio de Marian: arrancar por las más viejas o casi vacías).

Lo que el script no ve (fotos pixeladas, textos de otra temporada, todo en mayúsculas) lo agrega el auditor en `notas` mirando las capturas. Ver [[landing-vieja]].

Calibración: la demo nueva de Entremares da 30 (C) en local, sin HTTPS ni dominio propio; publicada en pages.dev, con HTTPS, daría menos.

## Propuestas de ajuste (auditoría 2026-12-03, pendientes de aprobar)
Revisando las capturas de los 16 A y B aparecieron errores de medición. No se cambió ningún puntaje a mano; quedan anotados en `notas` de `candidatos.csv`.

1. **Celular (en `scripts/audit.mjs`, se usa en la regla `sin_celular` de `score.mjs`).** Hoy compara el ancho de la página con `window.innerWidth`, que en una web de escritorio se estira a 980-1060 px aunque tenga etiqueta viewport. Así Puerto de Palos (Wix de escritorio, se corta a la derecha) pasa como "adaptada". Y la tolerancia de 8 px marca como no adaptadas a Cafila y Punta 28 (responsive, se pasan 11-15 px por los íconos laterales de Mobirise). Propuesta:
   `m.mobileFriendly = r.vp && r.vw <= 400 && r.sw <= 390 + 24 && r.small < 15;`
   Efecto en esta tanda: Puerto de Palos 35 → 55 (A); Cafila 45 → 25 y Punta 28 45 → 25 (C).
2. **WhatsApp.** No detecta los botones flotantes de algunos plugins (Mi Lugar, Arrullos del Mar los tienen). Conviene buscar también íconos/clases `whatsapp`, `wa-`, `joinchat` y no solo links `wa.me`/`api.whatsapp.com`.
3. **Errores visibles.** Sumar acentos rotos en el `<title>` (Entremares: "CABAï¿½AS") y la búsqueda de `�`/`ï¿½` en el texto.
4. **Reserva online.** Complejo Punta Pampa tiene "Reserva Online" en el encabezado y no se detectó; sumar ese texto a la búsqueda.
