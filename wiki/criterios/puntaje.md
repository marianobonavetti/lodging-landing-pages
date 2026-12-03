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
