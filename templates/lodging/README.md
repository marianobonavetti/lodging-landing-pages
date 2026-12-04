# Plantilla `lodging`

`render.mjs` arma la página completa (un solo HTML con CSS y JS adentro) desde un `content.json`. La referencia es `data/prospectos/entremares/content.json`.

## Esquema de content.json

| Campo | Obligatorio | Qué es |
|---|---|---|
| `slug`, `nombre`, `nombre_completo`, `rubro`, `localidad`, `provincia` | sí | Identidad. `nombre` tiene que aparecer igual en la web original. |
| `url_original`, `dominio_original` | sí | Web vieja (para el verificador y la cinta de demo). |
| `demo` | sí | `true` = cinta "Demo" + noindex. `build.mjs --final` lo apaga. |
| `seo` | sí | `title`, `description`, `og_title`, `og_description`. |
| `tono` | sí | `trato` (`vos`, `tu` o `usted`), `registro` (p. ej. `formal-cordial`), `referencia` (cita textual de la web original), `textos{}` opcional para pisar textos fijos de `TONOS` en `render.mjs`. Ver `wiki/plantilla/tono.md`. |
| `tema` | no | Colores: `ink`, `sea`, `sea-2`, `foam`, `sand`, `pine`, `sun`. Vacío = paleta costa. |
| `hero` | sí | `eyebrow`, `titulo`, `titulo_destacado`, `bajada`, `chips[]`, `badge{valor,texto}`, `fotos[3]{src,alt}`. |
| `datos[]` | sí | 4-6 datos clave: `{icono, titulo, texto}`. |
| `alojamientos` | sí | `titulo`, `intro`, `incluye_titulo`, `incluye[]` (lo que tienen todas, va en cada ficha), `unidades[]{id, nombre, nombre_consulta, capacidad, boton, boton_ficha, caracteristicas[], descripcion, detalle[]{titulo, items[]}, fotos[]{src,alt}}`. Ver "Ficha por unidad" abajo. |
| `tarifas` | no | `titulo`, `texto`, `pill`, `precios[]{nombre, detalle, precio}`, `nota`. Solo precios que publica la web. |
| `servicios` | sí | `titulo`, `items[]{icono, titulo, texto}`. |
| `galeria_titulo`, `galeria[]` | sí | `{src, alt, cap, etiqueta, tam}`; `tam`: `"w"` ancha, `"t"` alta, `"w t"` grande. |
| `ubicacion` | sí | `titulo`, `direccion`, `direccion_mapa` (para Google Maps), `texto`, `distancias[]{valor,texto}`. |
| `actividades` | no | `titulo`, `texto`, `items[]{foto{src,alt}, titulo, texto}`. |
| `contacto` | sí | `titulo` (si falta, sale de `tono`), `whatsapp` (solo dígitos, con 549), `whatsapp_visible`, `telefono`, `telefono_visible`, `telefono_etiqueta`, `email`, `max_personas`, `texto`, `aviso_destacado`, `aviso`. |
| `pendientes_con_cliente[]` | no | Lo que hay que pedirle al dueño. No se muestra. |
| `verificado_manual[]` | no | Textos que el verificador acepta aunque no estén en la web original (confirmados por el dueño o por Marian). |
| `cloudflare_project` | no | Nombre del proyecto en Cloudflare Pages (por defecto `<slug>-demo`). |

Íconos: los nombres de `icons.mjs` (`mar`, `bosque`, `desayuno`, `piscina`, `wifi`, `parrilla`, `cochera`, `mascota`, ...). Uno desconocido se dibuja como ✓.
Imágenes: rutas `img/<archivo>.webp` relativas a `sites/<slug>/`.

## Ficha por unidad
Cada tarjeta de `alojamientos.unidades` abre una **ficha** (modal sobre la misma página) con todas sus fotos en un carrusel (swipe en celular, flechas y teclado en compu, contador `2 / 5`), `descripcion`, `detalle[]` (p. ej. Planta alta / Planta baja; si no hay, muestra `caracteristicas`), `alojamientos.incluye[]` y el botón de WhatsApp con la unidad en el mensaje.
- La ficha se abre con `#<id>` (`id` opcional; si falta sale del nombre: "Cabaña Grande" → `#cabana-grande`). Es link compartible y el botón atrás del celular la cierra y vuelve al mismo lugar.
- `fotos[]` lleva **todas** las fotos de esa unidad (no solo 3), en orden: exterior/vista general primero. El `alt` se muestra como epígrafe en la ficha, así que escribilo como pie de foto ("Cabaña grande, cocina").
- Agrupá las fotos por unidad con lo que dice la web original (epígrafes, carpetas, orden de la galería). Una foto que no se sabe de qué unidad es va a `galeria`, no a una unidad.
- `descripcion` y `detalle` se reescriben desde el texto de la web; ningún dato nuevo.
