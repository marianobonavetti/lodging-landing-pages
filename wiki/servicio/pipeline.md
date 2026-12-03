---
titulo: Pipeline en etapas
tipo: servicio
fuentes: [raw/2026-12-03-idea-marian.md, raw/2026-12-03-relevamiento-skills.md]
actualizado: 2026-12-03
---
# Pipeline en etapas

Desde el 2026-12-03 cada etapa es un agente de Claude Code con su comando (ver `CLAUDE.md`):

1. **Relevar** (`/relevar`, agente relevador): alojamientos con web propia de una zona → `data/relevamiento/sitios.csv`. Los que no tienen web propia se anotan aparte (otro producto posible).
2. **Auditar y ordenar** (`/auditar`, agente auditor): Playwright mide cada web y le da un puntaje 0-100 ([[puntaje]]); el auditor mira las capturas y corrige. Resultado: `data/candidatos.csv` ordenado.
3. **Elegir** (`/candidatos`): Marian marca `seleccionado = sí`.
4. **Construir** (`/construir`, agente constructor): extrae la web vieja (`source.json`), prepara fotos, escribe `content.json` y genera `sites/<slug>/` con la [[plantilla]].
5. **Verificar** (`/verificar`, agente verificador, distinto del constructor): web vieja vs nueva, dato por dato.
6. **Publicar** (`/publicar`, agente publicador): Cloudflare Pages gratis en `<slug>-demo.pages.dev`, con noindex.
7. **Contactar** (`/mail`, agente redactor): borrador del mail con diagnóstico y link, ver [[mail-diagnostico]]. Marian aprueba y envía.
8. **Seguir**: columna `estado` de `candidatos.csv`, y lo aprendido en `wiki/outreach/`.

Las etapas 1, 2 y 4 (primera demo, Entremares) se hicieron a mano el 2026-12-03 y de ahí salieron los scripts.
