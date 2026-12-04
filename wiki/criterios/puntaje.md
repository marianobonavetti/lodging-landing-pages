---
titulo: Puntaje de candidatos (0-100)
tipo: criterio
fuentes: [scripts/lib/score.mjs, wiki/criterios/landing-vieja.md, raw/2026-12-04-prioridad-sin-reserva-marian.md]
actualizado: 2026-12-04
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
| Sin WhatsApp en ninguna sección | 10 | Es el canal donde se cierran las reservas. |
| WhatsApp escrito pero sin link (no se puede tocar) | 5 | Desde el celular hay que copiar el número a mano. |
| Sin precios en ninguna sección (ni imagen de tarifas) | 5 | El turista se va a Booking a comparar. |
| **Sin reserva online** (reservan por mail, WhatsApp o formulario; no muestran disponibilidad) | **20** | Es lo que hoy podemos mejorar sin backend de reservas (criterio de Marian, 2026-12-04). |
| **Con reserva online** (motor, calendario de disponibilidad o checkout propio) | **−15** | Todavía no les podemos ofrecer algo mejor: van al fondo. Ver [[segunda-iteracion-reservas]]. |
| Pesada (> 5 MB) o lenta (> 4 s) | 10 | Se abandona antes de cargar. |
| Poco contenido (< 250 palabras o < 4 fotos) | 5 | No alcanza para decidir. |

**Prioridad**: A ≥ 70 · B 50-69 · C < 50 (antes 55/35: los cortes subieron 15 junto con el peso de "sin reserva", así una web sin reserva online conserva la letra que tenía y una con motor baja). A igual puntaje van primero las que **no** tienen reserva online. El puntaje queda entre 0 y 100.

## Reserva online: cómo se decide (desde 2026-12-04)
Marian todavía no tiene backend de reservas, así que primero se encaran las landings simples donde se reserva por mail o WhatsApp. Diferencia entre dos webs iguales en todo lo demás: **35 puntos** (antes 5).

- **Cuenta como reserva online**: motor de reservas o calendario de disponibilidad en el sitio, propio o embebido (Octorate, Reservadirecto, Todoalojamiento, Cloudbeds, Beds24, Lodgify, Smoobu, MotoPress Hotel Booking, VikBooking, WP Booking Calendar, etc.), o un buscador de fechas que muestra disponibilidad o precio.
- **No cuenta**: formulario de consulta aunque pida fechas, botón "Reservar" que abre WhatsApp o un mail, ni un link o ícono a la ficha de Booking.com/Airbnb (el sitio en sí sigue reservando a mano; para el dueño es comisión que se ahorra).
- `scripts/audit.mjs` busca el motor en la portada y en la primera subpágina de "Reservar"/"Disponibilidad" del mismo sitio (a veces redirige a WhatsApp). Los textos dudosos ("reserva online", "ver disponibilidad", "check-in") quedan en la columna `reserva_detalle` para que el auditor mire.
- **El auditor confirma a mano** en la columna `reserva_revisada` (`Sí`/`No`) de `candidatos.csv`; eso le gana a lo detectado. Después `node scripts/audit.mjs --repuntuar` recalcula todo sin abrir las webs.

Revisión 2026-12-04 (Claude, desde el navegador de la Mac): Complejo Punta Pampa ("Reserva Online" es un formulario), Terrazas del Bosque y Tunquelen ("Reservar" lleva a WhatsApp), Marina de las Pampas y San Dionisio (solo link a su ficha de Booking) → **No**. Posta Cangrejo (buscador de fechas y cotizador) → **Sí**. Punta 28, Cafila, Abril, Colina Blanca, Pillmayken, Oasis (Octorate), Mar Azul Suites, Altos Médanos (Reservadirecto), Leyendas, 365 Playa (Todoalojamiento), Álamos, Casiopea → Sí, coincide con la lectura manual.

## Qué páginas mira (desde 2026-12-04)
Antes solo la portada, y Entremares salió "sin WhatsApp ni precios" cuando los tenía en Promociones; el mail lo repitió (lo vio Marian). Ahora `audit.mjs` abre la portada y hasta 8 secciones del menú del mismo sitio, primero tarifas, promociones, reservas y contacto, y también lee los frames de las webs viejas. Guarda en `metricas.evidencia` la URL donde encontró WhatsApp (link o escrito), precios, imagen de tarifas y motor de reservas, y la lista en `metricas.paginasRevisadas`. `candidatos.csv` suma las columnas `precios` y `paginas_revisadas`. Una auditoría sin `paginasRevisadas` es vieja: el mail no puede afirmar que algo falta con ella (`scripts/lib/afirmaciones.mjs`).

Lo que el script no ve (fotos pixeladas, textos de otra temporada, todo en mayúsculas) lo agrega el auditor en `notas` mirando las capturas. Ver [[landing-vieja]].

Calibración: la demo nueva de Entremares da 30 (C) en local, sin HTTPS ni dominio propio; publicada en pages.dev, con HTTPS, daría menos.

## Propuestas de ajuste (auditoría 2026-12-03, pendientes de aprobar)
Revisando las capturas de los 16 A y B aparecieron errores de medición. No se cambió ningún puntaje a mano; quedan anotados en `notas` de `candidatos.csv`.

1. **Celular (en `scripts/audit.mjs`, se usa en la regla `sin_celular` de `score.mjs`).** Hoy compara el ancho de la página con `window.innerWidth`, que en una web de escritorio se estira a 980-1060 px aunque tenga etiqueta viewport. Así Puerto de Palos (Wix de escritorio, se corta a la derecha) pasa como "adaptada". Y la tolerancia de 8 px marca como no adaptadas a Cafila y Punta 28 (responsive, se pasan 11-15 px por los íconos laterales de Mobirise). Propuesta:
   `m.mobileFriendly = r.vp && r.vw <= 400 && r.sw <= 390 + 24 && r.small < 15;`
   Efecto en esta tanda (con los pesos de 2026-12-03): Puerto de Palos 35 → 55 (A); Cafila 45 → 25 y Punta 28 45 → 25 (C). Con los pesos nuevos: Puerto de Palos 50 → 70 (A); Cafila y Punta 28 30 → 10.
2. **WhatsApp.** No detecta los botones flotantes de algunos plugins (Mi Lugar, Arrullos del Mar los tienen). Conviene buscar también íconos/clases `whatsapp`, `wa-`, `joinchat` y no solo links `wa.me`/`api.whatsapp.com`.
3. **Errores visibles.** Sumar acentos rotos en el `<title>` (Entremares: "CABAï¿½AS") y la búsqueda de `�`/`ï¿½` en el texto.
4. ~~**Reserva online.**~~ Resuelto el 2026-12-04: el "Reserva Online" de Punta Pampa es un formulario (no es motor). Ver la sección de arriba.
