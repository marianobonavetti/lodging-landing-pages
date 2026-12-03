# Plantilla `lodging`

`render.mjs` arma la página completa (un solo HTML con CSS y JS adentro) desde un `content.json`. La referencia es `data/prospectos/entremares/content.json`.

## Esquema de content.json

| Campo | Obligatorio | Qué es |
|---|---|---|
| `slug`, `nombre`, `nombre_completo`, `rubro`, `localidad`, `provincia` | sí | Identidad. `nombre` tiene que aparecer igual en la web original. |
| `url_original`, `dominio_original` | sí | Web vieja (para el verificador y la cinta de demo). |
| `demo` | sí | `true` = cinta "Demo" + noindex. `build.mjs --final` lo apaga. |
| `seo` | sí | `title`, `description`, `og_title`, `og_description`. |
| `tema` | no | Colores: `ink`, `sea`, `sea-2`, `foam`, `sand`, `pine`, `sun`. Vacío = paleta costa. |
| `hero` | sí | `eyebrow`, `titulo`, `titulo_destacado`, `bajada`, `chips[]`, `badge{valor,texto}`, `fotos[3]{src,alt}`. |
| `datos[]` | sí | 4-6 datos clave: `{icono, titulo, texto}`. |
| `alojamientos` | sí | `titulo`, `intro`, `unidades[]{nombre, nombre_consulta, capacidad, boton, caracteristicas[], fotos[]{src,alt}}`. |
| `tarifas` | no | `titulo`, `texto`, `pill`, `precios[]{nombre, detalle, precio}`, `nota`. Solo precios que publica la web. |
| `servicios` | sí | `titulo`, `items[]{icono, titulo, texto}`. |
| `galeria_titulo`, `galeria[]` | sí | `{src, alt, cap, etiqueta, tam}`; `tam`: `"w"` ancha, `"t"` alta, `"w t"` grande. |
| `ubicacion` | sí | `titulo`, `direccion`, `direccion_mapa` (para Google Maps), `texto`, `distancias[]{valor,texto}`. |
| `actividades` | no | `titulo`, `texto`, `items[]{foto{src,alt}, titulo, texto}`. |
| `contacto` | sí | `whatsapp` (solo dígitos, con 549), `whatsapp_visible`, `telefono`, `telefono_visible`, `telefono_etiqueta`, `email`, `max_personas`, `texto`, `aviso_destacado`, `aviso`. |
| `pendientes_con_cliente[]` | no | Lo que hay que pedirle al dueño. No se muestra. |
| `verificado_manual[]` | no | Textos que el verificador acepta aunque no estén en la web original (confirmados por el dueño o por Marian). |
| `cloudflare_project` | no | Nombre del proyecto en Cloudflare Pages (por defecto `<slug>-demo`). |

Íconos: los nombres de `icons.mjs` (`mar`, `bosque`, `desayuno`, `piscina`, `wifi`, `parrilla`, `cochera`, `mascota`, ...). Uno desconocido se dibuja como ✓.
Imágenes: rutas `img/<archivo>.webp` relativas a `sites/<slug>/`.
