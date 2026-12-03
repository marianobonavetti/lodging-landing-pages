# lodging-landing-pages

Landings modernas para alojamientos de la costa con webs viejas: relevamiento, ranking, demo, verificación y publicación gratis.

**Ejemplo:** Entremares (Las Gaviotas). Web original de 2011 → demo en `sites/entremares/` (abrir `index.html`).

## Cómo se usa (en la Mac, con Claude Code)

```bash
git clone https://github.com/marianobonavetti/lodging-landing-pages
cd lodging-landing-pages
npm install
npx playwright install chromium
pip3 install pillow          # solo para preparar fotos
claude                       # abre Claude Code en la carpeta
```

Dentro de Claude Code:

1. `/relevar Mar Azul` — busca alojamientos con web propia.
2. `/auditar` — mide todas las webs y arma `data/candidatos.csv` ordenado (más problemas arriba). Se puede abrir en Excel o Google Sheets.
3. `/candidatos` — muestra el top y te pregunta cuáles construir (o escribí `sí` en la columna `seleccionado`).
4. `/construir <slug>` — arma la landing nueva con los datos y fotos de la web vieja.
5. `/verificar <slug>` — otro agente compara la web vieja con la nueva: contactos, precios, números, servicios.
6. `/publicar <slug>` — la sube a `https://<slug>-demo.pages.dev` (Cloudflare Pages, gratis).
7. `/mail <slug>` — borrador del mail para el dueño (lo mandás vos).

### O con el visor (sin comandos)

```bash
npm run visor
```

Abre http://localhost:4321: tabla de candidatos con filtros, elegís varios, tocás **Lanzar workflow** y ves cada uno como una fila de nodos (Construir → Verificar → Tu aprobación → Publicar → Mail) con el registro en vivo. Corren hasta 3 a la vez (`VISOR_PARALELO=5 npm run visor` para más). Si un paso falla, dice qué pasó y qué hacer, y se reintenta desde ese paso. Nada se publica sin tu clic en **Aprobar**. Cada paso que sale bien se commitea y se sube solo a GitHub (`VISOR_GIT=0` lo apaga). Para probarlo sin gastar nada: `npm run visor -- --simular`.

Ver una landing en local: `npm run preview` y abrir http://localhost:4173/entremares/

## Publicar gratis (Cloudflare Pages)

Una sola vez: crear cuenta gratis en https://dash.cloudflare.com/sign-up y correr `npx wrangler login`.
Después cada `/publicar` crea su sitio. Plan gratis: sitios y tráfico ilimitados, 500 publicaciones por mes.
Las demos salen con `noindex` (no aparecen en Google) y una cinta de "Demo". Cuando un dueño compra: `node scripts/deploy.mjs <slug> --final` y se conecta su dominio.

Vercel no conviene: su plan gratis no permite uso comercial.

Más detalle del workflow y las reglas en [CLAUDE.md](CLAUDE.md).
