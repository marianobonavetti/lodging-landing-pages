---
titulo: Entremares
tipo: prospecto
fuentes: [raw/relevamiento/2026-12-03-las-gaviotas.md, raw/diagnosticos/2026-12-03-tanda-1.md, raw/prospectos/entremares/textos-web-2026-12-03.md]
actualizado: 2026-12-05
---
# Entremares (Las Gaviotas)

- Web actual: http://www.entremares.com.ar · Puntaje 10/10 · Prioridad A · **Primera demo** (elegida por Marian el 2026-12-03)
- Dirección: Mar del Plata y Calle 30, Las Gaviotas, Villa Gesell. Predio de 3.150 m², a 150 m de la playa.
- Dueños / atención: María Cobarrubia y Gustavo Castells (sin intermediarios).
- Contacto: WhatsApp +54 9 2477 565869 · Tel. 02477 15565869 · entremares@gesell.com.ar · entremareslg@gmail.com
- Pago: hasta 4 cuotas fijas sin interés.

## Unidades
| Unidad | Capacidad | Detalle |
|---|---|---|
| Loft Premium | 2-3 | 35 m², sommier, futón, hidromasaje doble |
| Loft Standard | 2-3 | 35 m², sommier, futón, bañera |
| Cabaña Mediana | 3-4 | Dúplex, 1 dormitorio en planta alta |
| Cabaña Grande | 5-6 | Dúplex, 2 dormitorios, toilette |

## Diferenciales para el copy
Desayuno incluido, mucama y ropa blanca, piscina climatizada ecológica, servicio de playa, servicio para bebés gratis, cochera cubierta, parrilla individual, bosque + mar, atención directa de los dueños.

## Tarifas conocidas
Escapadas octubre 2026 (3 noches): Loft $240.000, Mediana $270.000, Grande $300.000. Temporada 2027: publicada por ellos pero no visible en la web (la imagen no carga). **Confirmar antes de mostrar.**

## Diagnóstico
- Sin versión para celular, sin HTTPS, copyright 2011, título con error de acentos.
- La sección "Las Gaviotas" usa Flash: no se ve en ningún navegador actual.
- La imagen de tarifas en Promociones no carga.
- Fotos de 375 px con marca de agua y texto incrustado.
- Sin botón de WhatsApp aunque lo atienden.

## Demo
Carpeta `sites/entremares/` (index.html + img/). Ver [[plantilla]] y [[mail-diagnostico]].

## Auditoría automática (2026-12-03)
**90/100 · Prioridad A · puesto 1 de 49** (repuntuado 2026-12-04; reserva por mail y teléfono, sin reserva online). Ver [[puntaje]].

Lo que vería el dueño:
- "Desde el celular la página sale chiquita, hay que hacer zoom para leer."
- "Chrome dice 'No seguro' al lado de la dirección."
- "Abajo dice Copyright 2011: parece que nadie la toca hace años."
- "No hay botón de WhatsApp ni precios; el que quiere saber cuánto sale tiene que mandar un mail."
- "En la pestaña del navegador dice 'CABAï¿½AS' en vez de 'CABAÑAS'."

Mejoras de la landing nueva: diseño para el teléfono primero, HTTPS, WhatsApp fijo con mensaje armado, tarifas o "desde $", formulario con fechas y personas, secciones completas (unidades, servicios, ubicación, galería).

Contacto: entremares@gesell.com.ar · 02477 15565869.
Capturas: `data/auditoria/capturas/entremares-compu.jpg` y `entremares-celular.jpg`.

## Re-auditoría (2026-12-05, portada + 4 secciones)
**80/100 · Prioridad A · puesto 1 de 49.** Ya en curso (demo publicada, borrador creado).

Corrige lo de arriba: **sí tiene WhatsApp y precios**, los dos en Promociones (`promociones.php`): "wapp +54 9 2477 565869" escrito sin link y "LOFT (monoambiente) 2/3 pax $240.000.- las 3 noches". No decir "no hay WhatsApp ni precios".

Lo que vería el dueño: en el celular sale la página de compu achicada (se lee con zoom); Chrome dice "No seguro"; © 2011; el WhatsApp está escrito pero no se puede tocar; reservan por mail o WhatsApp, sin ver disponibilidad.
