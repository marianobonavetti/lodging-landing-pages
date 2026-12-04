---
titulo: Segunda iteración: reservas y disponibilidad online
tipo: servicio
fuentes: [raw/2026-12-04-prioridad-sin-reserva-marian.md]
actualizado: 2026-12-04
---
# Segunda iteración: reservas y disponibilidad online

**Hoy (iteración 1)** la landing que armamos no tiene backend: la consulta sale con fechas y personas armada hacia el WhatsApp o el mail del dueño. Por eso, desde el 2026-12-04, el auditor prioriza los alojamientos que **ya reservan así** (mail, WhatsApp, formulario) y baja a los que tienen motor de reservas o calendario de disponibilidad: a esos no les podemos ofrecer algo mejor todavía. Regla y pesos en [[puntaje]].

**Iteración 2 (pendiente, sin fecha)**: sumar un gestor de reservas para poder ofrecer la landing también a quienes ya reservan online, o venderle el upgrade a los clientes de la iteración 1.

## Qué tendría que resolver
- Calendario de disponibilidad por unidad (cabaña/depto), que el dueño actualice desde el celular.
- Bloqueo de fechas cuando reserva por WhatsApp, Booking o Airbnb (sincronizar iCal para no sobrevender).
- Solicitud de reserva con seña (o solo pedido, y el dueño confirma).
- Avisos al dueño y al huésped (mail/WhatsApp).
- Tarifas por temporada.

## Opciones a evaluar
- Integrar un motor que ya usen en la zona (Octorate, Reservadirecto, Todoalojamiento, Cloudbeds) en vez de construir uno: menos trabajo, pero cobran comisión o abono.
- Backend propio liviano (por ejemplo Cloudflare Workers + D1, ya que las demos están en Cloudflare Pages) con calendario y sincronización iCal.

## Cuando arranque
- Volver a mirar los C de `data/candidatos.csv` con `reserva_online = Sí`: pasan a ser candidatos.
- Bajar o sacar la regla `con_reserva_online` de `scripts/lib/score.mjs` y revisar los cortes A/B/C.

Ver también [[vision]] y [[pipeline]].
