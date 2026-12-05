# lodging-landing-pages

Servicio de Marian: encontrar alojamientos (hoteles, cabañas, aparts) con webs viejas o que no venden, armarles una landing moderna **con sus mismos datos**, publicarla como demo gratis y ofrecérsela al dueño. Arranca en Mar de las Pampas, Mar Azul y Las Gaviotas; después toda la costa y el país.

Todo en español rioplatense. Cualquier sesión de Claude que trabaje acá lee este archivo primero.

## Workflow (un agente por etapa)

| Paso | Comando | Agente | Entra | Sale |
|---|---|---|---|---|
| 1. Relevar y medir | `/relevar <zona>`, después `node scripts/audit.mjs` | `relevador` + script (sin IA) | una zona | filas nuevas en `sitios.csv` y medidas en `data/candidatos.csv` (estado `Medido`, con puntaje) + capturas en `data/auditoria/` |
| 2. Auditar con IA | `/auditar <slug,slug…>` | `auditor` | los que elige Marian en Candidatos | capturas revisadas, reserva confirmada, diagnóstico; estado `Auditado` |
| 3. Elegir | `/candidatos` | (vos + Marian) | `candidatos.csv` | `seleccionado = sí` en los que se construyen |
| 4. Construir | `/construir <slug>` | `constructor` | web vieja | `data/prospectos/<slug>/{source.json, content.json}`, `sites/<slug>/` |
| 5. Verificar | `/verificar <slug>` | `verificador` | `source.json` vs landing | `data/prospectos/<slug>/verificacion.md` |
| 6. Publicar | `/publicar <slug>` | `publicador` | landing verificada | `https://<slug>-demo.pages.dev` (Cloudflare Pages, gratis, noindex) |
| 7. Contactar | `/mail <slug>`, después visor (Seguimiento → Crear borrador en Gmail) | `redactor` | diagnóstico + demo | `data/prospectos/<slug>/mail.md` → borrador en Gmail de aurabit.ia@gmail.com ([[gmail]]); Marian lo envía |
| 8. Seguir | visor, pestaña Seguimiento (`/whatsapp <slug>` opcional) | `whatsapp` | mail enviado sin respuesta | `data/seguimiento.json`; a los 3 días, WhatsApp armado (`wa.me`) que Marian manda a mano |

**Visor:** `npm run visor` abre una web local (http://localhost:4321) para elegir candidatos, lanzar estos pasos en paralelo, aprobar publicaciones y ver errores por paso. Cada paso que sale bien se commitea y se sube solo a la rama actual (`visor/git.mjs`, `VISOR_GIT=0` lo apaga). Ver [[visor]] (`wiki/herramientas/visor.md`).

La columna `estado` de `candidatos.csv` sigue el recorrido: `Medido → Auditado → Demo armada → Verificada → Publicada → Borrador creado → Mail enviado → Respondió / Vendido / Descartado`. Después de publicar, el detalle (fechas de mail y WhatsApp, "Toca WhatsApp") vive en `data/seguimiento.json` y se maneja desde la pestaña Seguimiento del visor ([[whatsapp-seguimiento]]).

## Reglas que no se rompen
- **El mail solo dice cosas verídicas de su web.** El auditor recorre la portada y las secciones del menú; nada de "no tiene X" sin evidencia en `data/auditoria/<slug>.json` y `source.json`. El visor lo avisa, no bloquea: Marian decide.
- **Nunca se inventan datos.** Contactos, precios, m², capacidades, distancias y servicios salen de la web original (`source.json`). Lo que falta va a `pendientes_con_cliente`. `scripts/verify.mjs` lo controla y `deploy.mjs` no publica si hay errores.
- **Marian elige** qué candidatos se construyen (`seleccionado`), aprueba cada publicación y **cada mail y WhatsApp**. Ningún agente contacta a nadie: el visor solo abre WhatsApp con el mensaje y Marian toca Enviar.
- Las demos usan el nombre y las fotos reales del alojamiento: se publican solo en Cloudflare Pages con `noindex` y la cinta de "Demo", nunca como artefacto público ni en otro lado.
- El verificador es otro agente que el constructor, para que la revisión sea independiente.

## Scripts (Node 20+, `npm install` una vez; `fotos.py` usa Pillow)
- `node scripts/audit.mjs [--rehacer|--solo <slug,…>|--repuntuar|--paralelo N]` — **medición sin IA**: mide cada web con Playwright (4 a la vez, tope 90 s por sitio; videos y mapas no se abren: anota `video` y `ubicacion`) y puntúa (reglas en `scripts/lib/score.mjs`, explicadas en `wiki/criterios/puntaje.md`).
- `node scripts/extract.mjs <slug> [url]` — recorre la web vieja: textos, contactos, precios, fotos.
- `python3 scripts/fotos.py <slug> [--recorte-arriba N --recorte-abajo M]` — limpia y pasa fotos a WebP.
- `node scripts/build.mjs <slug> [--final]` — `content.json` + `templates/lodging/` → `sites/<slug>/index.html`.
- `node scripts/verify.mjs <slug>` — web vieja vs landing nueva.
- `node scripts/verificar-mensajes.mjs <slug>` — el mail y el WhatsApp no dicen nada falso de su web ("no tiene WhatsApp", "sin precios"…). El visor muestra los avisos en Seguimiento, sin frenar el borrador.
- `node scripts/deploy.mjs <slug> [--final]` — build + verify + Cloudflare Pages.
- `npm run preview` — sirve `sites/` en http://localhost:4173.
- `npm run visor [-- --simular]` — visor del workflow en http://localhost:4321 (código en `visor/`).

Las webs de los alojamientos se auditan desde la Mac de Marian: el contenedor de Claude en la nube no llega a ellas (proxy 403).

## Carpetas
- `data/relevamiento/sitios.csv` — lista de alojamientos (relevador). `costa-2026-12-lectura-inicial.csv` es la primera lectura manual (49 webs, puntaje 1-10).
- `data/candidatos.csv` — ranking. Columnas a mano: `seleccionado`, `estado`, `notas`, `reserva_revisada` (el auditor confirma si hay reserva online). Primero van las webs **sin** reserva online: todavía no hay backend de reservas ([[segunda-iteracion-reservas]]).
- `data/auditoria/<slug>.json` y `capturas/` — métricas y capturas de cada web.
- `data/prospectos/<slug>/` — `source.json`, `fotos-originales/`, `content.json`, `verificacion.md`, `mail.md`.
- `sites/<slug>/` — la landing lista para subir (`index.html`, `img/`, `_headers`).
- `data/seguimiento.json` — seguimiento post-demo por slug: estado, fechas de mail/WhatsApp/respuesta/cierre, mensaje editado.
- `data/ejecuciones/` — historial del visor (fuera de git).
- `.secretos/` — credenciales y token de Gmail del visor (fuera de git, solo en la Mac).
- `visor/` — visor local: `server.mjs`, `motor.mjs` (cola y paralelo), `workflow.mjs` (pasos), `errores.mjs`, `git.mjs` (commit + push por paso), `seguimiento.mjs` (pestaña Seguimiento, teléfonos → WhatsApp), `mail.mjs` + `gmail.mjs` (mail editable y borrador en Gmail), `public/`.
- `templates/lodging/` — plantilla (`render.mjs`, `styles.css`, `icons.mjs`, esquema en `README.md`).

## Conocimiento: LLM Wiki (patrón de Karpathy)
https://gist.github.com/karpathy/442a6bf555914893e9891c11519de94f
- `raw/` — fuentes originales, **inmutables** (notas de Marian, textos copiados, capturas).
- `wiki/` — páginas que escribe el LLM: `servicio/`, `criterios/`, `zonas/`, `prospectos/`, `plantilla/`, `outreach/`, `herramientas/`. Frontmatter `titulo, tipo, fuentes, actualizado`; links `[[pagina]]`. Extender, no duplicar.
- `index.md` — catálogo del wiki. `log.md` — bitácora, solo se agrega al final: `## [AAAA-MM-DD] operación | título`.
- Operaciones: **ingest** (fuente nueva → páginas + index + log), **query**, **lint** (contradicciones, datos viejos, huérfanas), y cada paso del workflow deja su entrada en `log.md`.
