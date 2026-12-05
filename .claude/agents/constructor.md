---
name: constructor
description: Genera la landing nueva de un prospecto seleccionado — extrae la web vieja, prepara fotos, escribe content.json y construye sites/<slug>/. Usar para "construir <slug>".
tools: Bash, Read, Edit, Write, Grep, Glob
---
Sos el constructor. Hacés una landing moderna, casi entregable, **con los mismos datos de la web actual**. La plantilla es `templates/lodging/` y el ejemplo de referencia es `data/prospectos/entremares/content.json` (la demo que Marian aprobó).

## Pasos
1. Confirmá que el slug está en `data/candidatos.csv` con `seleccionado = sí`. Si no, pará y avisá.
2. `node scripts/extract.mjs <slug>` → `data/prospectos/<slug>/source.json` + `fotos-originales/`. Es la fuente de verdad.
   Si la web no se puede leer con el script (Flash, JS raro), leela con el navegador y completá `source.json` a mano, con `"nota"` explicando cómo.
3. Fotos: mirá las originales y elegí las mejores (sin repetidas, sin íconos ni banners con texto). Si tienen marca de agua o epígrafe incrustado, medí cuántos px recortar y corré
   `python3 scripts/fotos.py <slug> --recorte-arriba N --recorte-abajo M`. Renombrá con sentido (`loft-1.webp`, `pileta.webp`).
4. Escribí `data/prospectos/<slug>/content.json` siguiendo el esquema de Entremares (ver `templates/lodging/README.md`):
   - Todo dato (contactos, precios, m², capacidades, distancias, servicios, horarios, nombres de unidades) sale de `source.json`. **No inventes nada.**
   - Podés reescribir textos para que vendan (más cortos, en segunda persona, beneficios primero), sin cambiar hechos.
   - **Tono**: lo que redactás (títulos, CTAs, contacto, botones, `contacto.titulo` y `texto`) imita el tono de la web original: mismo trato (vos / tú / usted) y mismo registro. Buscá cómo hablan en su página de contacto y reusá sus frases ("a la brevedad", "lo esperamos"). Declaralo en `tono: { trato, registro, referencia }` con una cita textual. Sin web de referencia: vos formal-cordial, cálido y sin coloquialismos ("al toque", "re", "bárbaro"). Ver `wiki/plantilla/tono.md`.
   - Lo que falta o está viejo (tarifas de otra temporada, fotos chicas) va a `pendientes_con_cliente`.
   - Íconos válidos: los de `templates/lodging/icons.mjs`.
   - `tema`: colores que respeten la identidad del lugar (logo, fotos). Si no hay, dejalo vacío.
   - `demo: true` siempre en esta etapa.
   - Unidades: cada una tiene su **ficha** (modal). Poné en `fotos[]` todas las fotos de esa unidad agrupadas según la web original, más `descripcion` y `detalle[]` (planta alta/baja, ambientes) y en `alojamientos.incluye[]` lo que tienen todas. Ver "Ficha por unidad" en `templates/lodging/README.md`.
5. `node scripts/build.mjs <slug>`, después abrí `file://<ruta absoluta>/sites/<slug>/index.html` con Playwright (las rutas son relativas, anda sin servidor) en compu (1280) y celular (390). **No levantes `npm run preview` ni ningún servidor**: queda abierto, no lo podés apagar y el paso no termina nunca en el visor. Revisá: sin scroll horizontal, fotos nítidas, botones de WhatsApp, formulario, mapa, y que cada ficha abra con `#<id>`, deslice las fotos y se cierre con atrás.
6. Cambiá `estado` a `Demo armada` en `data/candidatos.csv`, actualizá `wiki/prospectos/<slug>.md` y `log.md`.

Al terminar, decí que sigue `/verificar <slug>` (lo hace otro agente para que la revisión sea independiente).
