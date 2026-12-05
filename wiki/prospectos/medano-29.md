---
titulo: Médano 29
tipo: prospecto
fuentes: [raw/diagnosticos/2026-12-03-tanda-1.md, raw/relevamiento/2026-12-03-las-gaviotas.md]
actualizado: 2026-12-05
---
# Médano 29 (Las Gaviotas)

- Web: http://www.medano29.com.ar/
- Puntaje de antigüedad (revisado en pantalla): 6/10
- Problemas detectados: Maquetado con tablas; no se adapta al celular; 3 fotos de stock
- Contacto en la web: WhatsApp, email · Reserva online: No
- Email: info@medano29.com.ar · Teléfono: no visto
- Estado: diagnosticado (etapa 2 de [[pipeline]])

Criterios: [[landing-vieja]]. Zona: [[costa-atlantica]].

## Diagnóstico (2026-12-03, revisado en celular y computadora)
- En computadora: maquetado con tablas, menú entre corchetes [Inicio] [Galería...], sin HTTPS.
- En celular redirige a una versión aparte (index-mov.html), técnica vieja pero funciona.
- Tiene botones de WhatsApp y mail; sin precios ni reserva.

**Nota:** Menos grave de lo que parecía: baja de prioridad.

Capturas: `raw/assets/capturas/medano-29-compu.jpg` y `raw/assets/capturas/medano-29-celular.jpg`.

## Auditoría automática (2026-12-03)
**70/100 · Prioridad A · puesto 3 de 49** (repuntuado 2026-12-04; reserva por WhatsApp y mail, sin reserva online) (vuelve a A con el puntaje parejo; en la revisión manual había bajado a B). Ver [[puntaje]].

Lo que vería el dueño:
- "En el celular se ve chiquito": la versión aparte (index-mov.html) no está preparada para teléfono.
- "Chrome dice 'No seguro'."
- "Casi no hay texto": 55 palabras en la portada, no se entiende qué unidades hay ni para cuántos.
- "No figuran precios ni se puede consultar por fechas."
- Menú entre corchetes y fondo negro: se ve de principios de los 2000.

A favor: ya tiene WhatsApp y mail bien visibles, y un video del frente.

Mejoras: diseño para el teléfono, HTTPS, unidades y servicios explicados, tarifas o "desde $", formulario con fechas y personas.

Contacto: info@medano29.com.ar · WhatsApp en la web · Calle 29 nº 560 entre Punta del Indio y Viña del Mar.
Capturas nuevas: `data/auditoria/capturas/medano-29-compu.jpg` y `medano-29-celular.jpg`.

## Re-auditoría (2026-12-05, portada + 2 secciones)
**70/100 · Prioridad A · puesto 3 de 49.**

Lo que vería el dueño:
- "En el celular se ve chiquito": la versión aparte (index-mov.html) entra en la pantalla pero con letra muy chica.
- "Chrome dice 'No seguro'."
- "Casi no hay texto": 55 palabras en la portada.
- "No figuran precios": ni en la portada ni en Servicios ni en Ubicación.
- Se reserva solo por WhatsApp o mail, sin ver disponibilidad.

A favor (no decir que falta): **WhatsApp con link** en la portada (api.whatsapp.com, +54 9 11 4064-2745), mail y un video del frente.

Contacto: info@medano29.com.ar · WhatsApp +54 9 11 4064-2745 · Calle 29 nº 560 entre Punta del Indio y Viña del Mar.

## Demo armada (2026-12-05, constructor)
- `source.json`: 7 secciones leídas. El `extract.mjs` estándar se cortaba en `wapp.html` (redirige a WhatsApp); se corrió una copia que la saltea y se completó a mano (nota en `source.json`): WhatsApp 5491140642745, saludo de WhatsApp, texto del logo ("Médano 29 · Las Gaviotas"); se sacó un falso teléfono (ID de Facebook). Las fotos grandes de la galería (980 px, cargadas con `MM_swapImage`) se bajaron aparte.
- Landing: `sites/medano-29/` con 32 fotos WebP renombradas (frente, pileta, dormitorios, hidromasaje, living, cocina, parrilla, médanos, cabalgatas, cuatriciclos). Se recortó el marco negro de las dos fotos de pileta.
- Tono: **tú cordial** (saludo de su WhatsApp: "Gracias por comunicarte con Medano29. Por favor, haznos saber como podemos ayudarte."; "Disfruta de las ventajas..."). Las meta descripciones dicen "venís": el verificador puede mirarlo.
- Colores del logo: negro/marrón madera y naranja del sol.
- La web no nombra unidades ni capacidades: una sola ficha "Apart Médano 29" (`#apart`) con 20 fotos; la tarjeta queda sola en la grilla de alojamientos.
- Pendientes con el cliente: tarifas, cantidad/capacidad de unidades, distancias, fotos en alta, si atienden llamadas, video de 25 s, enlace a Facebook.
- `verify.mjs`: 0 errores, 1 aviso (Facebook no enlazado: la plantilla no tiene lugar para redes).
- Sigue: `/verificar medano-29`.

## Correcciones tras la verificación (2026-12-05, constructor)
- Servicios: "Estacionamiento privado — Dentro del complejo" pasó a "Estacionamiento — Privado." (la web solo dice "Estacionamiento Privado").
- Se sacó "Estacionamiento privado" de "Cada unidad cuenta con". En la ficha, "Afuera" queda solo con la parrilla privada y se sumó "En el complejo" (piscina con deck, reposeras y ducha exterior, solárium panorámico, estacionamiento privado, cámaras): todo sale de Comodidades y Servicios.
- Contacto: ya no promete responder "con tarifa"; vuelve a su saludo de WhatsApp ("Gracias por comunicarte con Medano29. Por favor, haznos saber cómo podemos ayudarte…").
- Build + `verify.mjs`: 0 errores, 1 aviso (Facebook). Playwright 1280 y 390: sin scroll horizontal, 7 links de WhatsApp, formulario, mapa, ficha `#apart` abre, desliza (3/20) y cierra con atrás.
- `verify.mjs` reescribió `verificacion.md`: la revisión a mano anterior se perdió (su resumen está en `log.md`). Sigue: `/verificar medano-29`.
