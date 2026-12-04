---
titulo: Plantilla de landing para alojamientos
tipo: plantilla
fuentes: [raw/prospectos/entremares/textos-web-2026-12-03.md]
actualizado: 2026-12-04
---
# Plantilla de landing para alojamientos

Primera versión construida para [[entremares]] (`sites/entremares/index.html`). Un solo HTML sin dependencias (solo Google Fonts), fotos en `img/` en WebP. Pesa ~1,5 MB en total.

## Secciones (en orden)
1. Cinta "Propuesta de rediseño" (sacarla al entregar) + header fijo con botón de WhatsApp.
2. Hero: localidad, titular con el diferencial de ubicación, bajada, 2 botones (WhatsApp / ver alojamientos), chips de servicios clave, mosaico de 3 fotos con badge de distancia al mar.
3. Franja de 5 datos duros (distancia, predio, desayuno, piscina, cuotas).
4. Alojamientos: una tarjeta por unidad con carrusel de fotos (swipe, flechas en compu, contador), capacidad, características y botón de WhatsApp con mensaje prearmado por unidad. "Ver fotos y detalles" (o tocar una foto) abre la **ficha de la unidad**: modal con todas sus fotos deslizables y epígrafe, descripción, planta alta/baja, "Todas las unidades incluyen" y "Consultar por WhatsApp" con el nombre de la unidad. Se abre con `#<id>` (link compartible) y se cierra con ×, Esc o el botón atrás del celular, volviendo al mismo lugar. Marian la eligió el 2026-12-04 porque las fotos de las unidades no se podían deslizar.
5. Tarifas: tarjetas de precio + nota de vigencia + pastilla de cuotas.
6. Servicios: grilla de 12 con íconos.
7. Galería con lightbox.
8. Ubicación: distancias + mapa de Google embebido (sin API key).
9. Actividades en la zona (3 tarjetas).
10. Contacto: WhatsApp, teléfono, email, aviso "sin intermediarios" y formulario que arma el mensaje de WhatsApp (no necesita servidor).
11. Footer. Botón flotante de WhatsApp en compu y barra fija "Llamar / WhatsApp" en celular.

Los textos fijos (contacto, formulario, botones) siguen el trato y registro de la web original: ver [[tono]].

## Técnico
- `noindex` mientras es demo; quitarlo al publicar en el dominio del cliente.
- Datos estructurados schema.org `LodgingBusiness`.
- Fotos: se recortan la marca de agua y el epígrafe, se agrandan 2x con nitidez y se pasan a WebP.
- Para cambiar el número de WhatsApp: constante `WA` en el script.

## Para reutilizar con otro prospecto
Cambiar textos, unidades, tarifas, servicios, fotos, dirección del mapa, número de WhatsApp y colores (`:root`).
