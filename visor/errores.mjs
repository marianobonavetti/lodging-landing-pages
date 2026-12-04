// Traduce fallas técnicas a un mensaje que diga qué pasó y qué hacer.
// Cada regla: patrón sobre la salida del paso → { titulo, solucion }.
const REGLAS = [
  [/spawn claude ENOENT|claude: command not found/i, 'No encuentro Claude Code en esta Mac',
    'Instalalo con `npm install -g @anthropic-ai/claude-code` y abrilo una vez con `claude` para iniciar sesión. Para probar el visor sin Claude: `npm run visor -- --simular`.'],
  [/not logged in|please run \/login|invalid api key|authentication_error|OAuth token/i, 'Claude Code no tiene la sesión iniciada',
    'Abrí una terminal, corré `claude` y escribí `/login`. Después tocá "Reintentar".'],
  [/usage limit|rate.?limit|limit reached|overloaded/i, 'Se llegó al límite de uso de tu plan de Claude (o está saturado)',
    'Esperá a que se renueve el límite (el mensaje de abajo suele decir la hora) y tocá "Reintentar". Bajar los pasos en paralelo (VISOR_PARALELO) ayuda.'],
  [/error_max_turns|max.?turns/i, 'El agente llegó al tope de vueltas sin terminar',
    'Mirá el registro para ver dónde se trabó. Podés subir el tope con VISOR_MAX_TURNOS o reintentar.'],
  [/requested permissions|permission.*denied|was blocked|not allowed to use/i, 'El agente quiso usar una herramienta que el visor no le permite',
    'En el registro figura cuál. Si es segura, agregala a `herramientas` en `visor/config.mjs` y reintentá.'],
  [/You are not authenticated|wrangler login|Authentication error \[code: 10000\]|CLOUDFLARE_API_TOKEN/i, 'Wrangler no tiene sesión en Cloudflare',
    'Corré `npx wrangler login` en la carpeta del repo (abre el navegador, la cuenta gratis alcanza) y tocá "Reintentar".'],
  [/Could not detect a directory containing static files|Cloudflare Pages, now part of Cloudflare Workers/i, 'Wrangler intentó crear el proyecto en Workers y falló',
    'El script ya lo resuelve con `--force`: tocá "Reintentar". Si sigue, el detalle de abajo trae la respuesta de Cloudflare.'],
  [/Cloudflare rechazó el paso/i, 'Cloudflare no aceptó la publicación',
    'Leé el detalle de abajo (es la respuesta de Cloudflare). Si no es claro, copialo en Claude Code y pedile que lo revise.'],
  [/No publico: revisar|verificación tiene errores/i, 'La verificación encontró datos distintos a la web original y no se publicó',
    'Abrí `verificacion.md` (link abajo), corregí con "Reintentar desde Construir" o anotá el dato en `verificado_manual` si Marian lo confirmó.'],
  [/Cannot find (package|module) 'playwright'|ERR_MODULE_NOT_FOUND/i, 'Faltan dependencias de Node',
    'Corré `npm install` en la carpeta del repo y reintentá.'],
  [/Executable doesn't exist|playwright install/i, 'Falta el navegador de Playwright',
    'Corré `npx playwright install chromium` y reintentá.'],
  [/No module named 'PIL'|No module named PIL/i, 'Falta Pillow para preparar las fotos',
    'Corré `pip3 install pillow` y reintentá.'],
  [/ENOTFOUND|ERR_NAME_NOT_RESOLVED|ERR_CONNECTION|ETIMEDOUT|Timeout \d+ms exceeded|net::ERR_/i, 'La web del alojamiento no respondió',
    'Puede estar caída o lenta. Abrila en el navegador: si carga, reintentá; si no, anotalo en `notas` y descartala por ahora.'],
  [/No existe .*source\.json/i, 'Falta la extracción de la web vieja (source.json)',
    'Reintentá desde "Construir": ese paso la genera.'],
  [/No existe .*candidatos\.csv|candidatos\.csv.*no existe/i, 'Todavía no hay ranking de candidatos',
    'Corré primero "Auditar" desde el visor.'],
  [/ENOSPC|no space left/i, 'El disco de la Mac está lleno', 'Liberá espacio y reintentá.'],
];

export function explicar(texto, porDefecto = 'El paso terminó con error') {
  for (const [re, titulo, solucion] of REGLAS) if (re.test(texto)) return { titulo, solucion };
  return { titulo: porDefecto, solucion: 'Mirá las últimas líneas del registro de este paso. Si el error no es claro, copialo en Claude Code y pedile que lo revise.' };
}
