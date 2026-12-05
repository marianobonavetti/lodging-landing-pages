---
titulo: Abuelo Berto
tipo: prospecto
fuentes: [raw/diagnosticos/2026-12-03-tanda-1.md, raw/relevamiento/2026-12-03-mar-de-las-pampas.md]
actualizado: 2026-12-05
---
# Abuelo Berto (Mar de las Pampas)

- Web: https://www.abueloberto.com.ar/
- Puntaje de antigüedad (revisado en pantalla): 9/10
- Problemas detectados: © 2019; WordPress 5.2 desactualizado; home con noindex (no aparece en Google)
- Contacto en la web: Formulario, email, teléfono · Reserva online: No
- Email: reservasabueloberto@gmail.com · Teléfono: (2255) 475970
- Estado: demo armada (etapa 4 de [[pipeline]]); sigue `/verificar abuelo-berto`

Criterios: [[landing-vieja]]. Zona: [[costa-atlantica]].

## Diagnóstico (2026-12-03, revisado en celular y computadora)
- La home tiene la etiqueta "noindex": le pide a Google que no la muestre en los resultados.
- Pesa 24 MB y tardó 7 s en cargar.
- WordPress 5.2 (desactualizado desde 2019, riesgo de seguridad).
- Único llamado a la acción: "CONTACTANOS..."; sin WhatsApp.
- Años visibles 2008, 2015 y 2019.

**Nota:** El argumento "tu web no aparece en Google" es muy fuerte para el mail.

Capturas: `raw/assets/capturas/abuelo-berto-compu.jpg` y `raw/assets/capturas/abuelo-berto-celular.jpg`.

## Auditoría automática (2026-12-03)
**70/100 · Prioridad A · puesto 2 de 49** (repuntuado 2026-12-04; reserva por formulario y mail, sin reserva online). Ver [[puntaje]].

Lo que vería el dueño:
- "Si me busco en Google no aparezco": la home tiene noindex.
- "Tarda mucho en abrir": pesa 28 MB y tardó 6,9 s.
- "En el celular el título se corta por el costado."
- "No hay WhatsApp ni precios; el único botón es 'CONTACTANOS...'."
- WordPress desactualizado (riesgo de que la hackeen).

Mejoras: aparecer en Google, página liviana (menos de 2 s), WhatsApp fijo con mensaje armado, tarifas o "desde $", formulario de consulta con fechas y personas.

Contacto: reservasabueloberto@gmail.com · (2255) 475970.
Capturas nuevas: `data/auditoria/capturas/abuelo-berto-compu.jpg` y `abuelo-berto-celular.jpg`.

## Re-auditoría (2026-12-05)
**70/100 · Prioridad A · puesto 2 de 49.** Es una web de una sola página (el menú son anclas), así que la portada es toda la web.

Lo que vería el dueño:
- "Si me busco en Google no aparezco": la home tiene noindex.
- "Tarda mucho en abrir": 28,4 MB y 7,3 s.
- "No hay WhatsApp ni precios": confirmado, el único llamado es "CONTACTANOS..." (formulario) y el mail.
- WordPress desactualizado.

Corrige lo de arriba: en la captura de celular de hoy el título **no** se corta, la web se adapta bien al teléfono. No usar ese argumento.

Reserva: No (formulario y mail). Contacto: reservasabueloberto@gmail.com · (2255) 475970.

## Demo (2026-12-05)
- `source.json` de `extract.mjs` más la "GALERIA DE FOTOS" (FooGallery con carga diferida), que se bajó a mano: 49 fotos `galeria-N.jpg`, con `nota`. La agrupación por apartamento se confirmó en el navegador (cada carrusel está en la fila de su APARTAMENTO N).
- 77 fotos WebP (800 px, sin marcas de agua). Fichas `#apartamento-1` a `#apartamento-4` con 16, 17, 10 y 16 fotos, separadas en dormitorio, estar y equipamiento.
- Tono **usted formal-cordial** ("encontrara todo el confort…", "Los esperamos…"). Colores de su web: violeta grisáceo #47425d y coral #d65050.
- **Sin WhatsApp** (la web no publica ninguno): la plantilla no muestra el formulario ni el botón flotante, y los botones verdes con ícono de WhatsApp llevan a #contacto. Contacto: teléfono (2255) 475970, los dos de La Plata en el texto y el mail.
- Pendientes con el cliente: WhatsApp, tarifas, fotos en alta, redes, testimonios, planta de los aptos 1 y 2.
- `verify.mjs`: 0 errores, 0 avisos. Revisado en 1280 y 390.
