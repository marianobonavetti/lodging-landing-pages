// Definición de los workflows: qué pasos tiene cada uno y cómo se decide si un paso salió bien.
import { existsSync, statSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from '../scripts/lib/util.mjs';

const prosp = (slug, f = '') => join(ROOT, 'data/prospectos', slug, f);
const nuevo = (p, desde) => existsSync(p) && statSync(p).mtimeMs >= desde - 2000;

// Lo que se le agrega a cada agente cuando corre desde el visor.
export const REGLAS_VISOR = `
Estás corriendo dentro del visor local del workflow: nadie mira la terminal y puede haber otros agentes trabajando en paralelo con otros prospectos.
- No hagas preguntas, nadie las va a contestar. Si te falta algo para seguir (un dato, un permiso, una web que no carga), terminá con una última línea que empiece con "ERROR:" y explique en castellano simple qué pasó y qué tiene que hacer Marian.
- No modifiques las columnas "seleccionado" ni "estado" de data/candidatos.csv: el visor las actualiza solo cuando el paso termina bien.
- Tocá solo los archivos de tu prospecto. En log.md agregá tu entrada con una sola escritura al final del archivo.
- Terminá con un resumen de 2 a 4 líneas de lo que hiciste.`;

// Pasos del workflow de un prospecto (estilo n8n: nodos en fila).
export const PASOS_PROSPECTO = [
  {
    id: 'construir', nombre: 'Construir', icono: '🛠', tipo: 'agente', agente: 'constructor',
    descripcion: 'Extrae la web vieja, prepara fotos, escribe content.json y arma la landing.',
    prompt: slug => `Construí la landing nueva del prospecto ${slug}.`,
    estadoAlTerminar: 'Demo armada',
    chequear(slug, inicio) {
      if (!nuevo(join(ROOT, 'sites', slug, 'index.html'), inicio))
        return { titulo: 'El constructor terminó pero no generó la landing', detalle: `No hay un sites/${slug}/index.html nuevo.`, solucion: 'Mirá el resumen del agente: suele explicar qué le faltó (por ejemplo, que la web no se pudo leer).' };
    },
    archivos: slug => [`data/prospectos/${slug}/content.json`, `data/prospectos/${slug}/source.json`],
    sincronizar: slug => [`data/prospectos/${slug}`, `sites/${slug}`, `wiki/prospectos/${slug}.md`],
  },
  {
    id: 'verificar', nombre: 'Verificar', icono: '🔎', tipo: 'agente', agente: 'verificador',
    descripcion: 'Otro agente compara la web vieja con la nueva: contactos, precios, números, servicios.',
    prompt: slug => `Compará la web vieja con la landing nueva del prospecto ${slug}. Al final de tu respuesta poné una línea "RESULTADO: LISTA PARA PUBLICAR" o "RESULTADO: VOLVER AL CONSTRUCTOR".`,
    estadoAlTerminar: 'Verificada',
    chequear(slug, inicio, salida) {
      const p = prosp(slug, 'verificacion.md');
      if (!nuevo(p, inicio)) return { titulo: 'El verificador no dejó verificacion.md', solucion: 'Reintentá el paso.' };
      const md = readFileSync(p, 'utf8');
      const revision = md.split(/## Revisión del verificador/i)[1] || '';
      if (/NO LISTA PARA PUBLICAR/.test(md) || /volver al constructor/i.test(revision) || /RESULTADO:\s*VOLVER/i.test(salida)) {
        const errores = [...md.matchAll(/^- ✗ (.+)$/gm)].map(m => m[1]);
        const filas = revision.split('\n').filter(l => /^\|.*\|\s*error\s*\|?\s*$/i.test(l)).map(l => l.split('|').map(s => s.trim()).filter(Boolean).slice(0, 3).join(' · '));
        return { titulo: 'La verificación encontró diferencias con la web original',
          detalle: [...errores, ...filas].slice(0, 15).map(e => '• ' + e).join('\n') || 'Ver verificacion.md',
          solucion: 'Corregí con "Reintentar desde Construir" (el constructor lee verificacion.md), o si un dato lo confirmaste con el dueño, agregalo a "verificado_manual" en content.json y reintentá Verificar.' };
      }
    },
    archivos: slug => [`data/prospectos/${slug}/verificacion.md`],
    sincronizar: slug => [`data/prospectos/${slug}`, `sites/${slug}`, `wiki/prospectos/${slug}.md`],
    demo: true,
  },
  {
    id: 'aprobar', nombre: 'Tu aprobación', icono: '✋', tipo: 'aprobacion',
    descripcion: 'Mirás la demo y la verificación. Nada se publica sin que toques "Aprobar".',
    demo: true, archivos: slug => [`data/prospectos/${slug}/verificacion.md`],
  },
  {
    id: 'publicar', nombre: 'Publicar', icono: '🚀', tipo: 'comando',
    descripcion: 'Vuelve a construir y verificar, y sube la demo a Cloudflare Pages (gratis, noindex).',
    comando: slug => [process.execPath, join(ROOT, 'scripts/deploy.mjs'), slug],
    estadoAlTerminar: 'Publicada',
    sincronizar: slug => [`sites/${slug}`, `data/prospectos/${slug}`, `wiki/prospectos/${slug}.md`],
    resultado(salida) { const m = salida.match(/Publicado: (https:\/\/\S+)/); return m ? { url: m[1] } : null; },
  },
  {
    id: 'mail', nombre: 'Mail', icono: '✉️', tipo: 'agente', agente: 'redactor',
    descripcion: 'Borrador del mail de diagnóstico + demo. No se envía: lo mandás vos.',
    prompt: slug => `Redactá el mail de diagnóstico + demo para el prospecto ${slug} (borrador, no se envía). Si ya hay un mail.md, escribilo de nuevo con la plantilla y las reglas actuales y reemplazalo; si abajo hay indicaciones o avisos del análisis, corregí eso. No afirmes que a su web le falta algo que tiene (mirá data/auditoria/${slug}.json → metricas.evidencia y source.json): el visor se lo marca a Marian.`,
    chequear(slug, inicio) {
      if (!nuevo(prosp(slug, 'mail.md'), inicio)) return { titulo: 'El redactor no dejó el borrador', detalle: `Falta data/prospectos/${slug}/mail.md`, solucion: 'Reintentá el paso. Si la demo no está publicada, el mail no tiene link: publicala primero.' };
    },
    archivos: slug => [`data/prospectos/${slug}/mail.md`],
    sincronizar: slug => [`data/prospectos/${slug}`, `wiki/prospectos/${slug}.md`],
  },
];

// Paso de medición: scripts/audit.mjs con Playwright, sin IA (no gasta tokens). Mide las webs nuevas y pone puntaje.
const pasoMedir = (rehacer = false) => ({ id: 'medir', nombre: rehacer ? 'Volver a medir todas' : 'Medir webs', icono: '📏', tipo: 'comando',
  descripcion: 'Abre cada web con un navegador y la puntúa (celular, WhatsApp, precios, reserva, tecnología…). Sin IA: no gasta tokens. 4 a la vez, máximo 90 s por sitio.',
  comando: () => [process.execPath, join(ROOT, 'scripts/audit.mjs'), ...(rehacer ? ['--rehacer'] : [])],
  sincronizar: () => ['data/auditoria', 'data/candidatos.csv'] });
const slugsDe = arg => String(arg || '').split(',').map(x => x.trim()).filter(x => /^[\w-]+$/.test(x));

// Tareas generales (no son de un prospecto): corren solas, sin otras en paralelo, porque reescriben las listas.
// Relevar = buscar con IA + medir sin IA. Auditar = revisión con IA solo de los que elige Marian (2026-12-05).
export const TAREAS = {
  relevar: {
    nombre: 'Relevar zona', icono: '🧭',
    pasos: zona => [{ id: 'relevar', nombre: `Relevar ${zona}`, icono: '🧭', tipo: 'agente', agente: 'relevador',
      descripcion: 'Busca alojamientos con web propia y los agrega a sitios.csv.',
      prompt: () => `Relevá alojamientos con web propia en la zona: ${zona}. No corras la medición (scripts/audit.mjs): el visor la corre sola cuando terminás.`, archivos: () => ['data/relevamiento/sitios.csv'],
      sincronizar: () => ['data/relevamiento', 'wiki/zonas'] }, pasoMedir()],
  },
  medir: {
    nombre: 'Medir webs', icono: '📏',
    pasos: arg => [pasoMedir(arg === '--rehacer')],
  },
  auditar: {
    nombre: 'Auditar con IA', icono: '🔎',
    pasos: arg => {
      const slugs = slugsDe(arg);
      return [{ id: 'auditar', nombre: slugs.length ? `Auditar ${slugs.length === 1 ? slugs[0] : slugs.length + ' alojamientos'}` : 'Auditar los medidos', icono: '🔎', tipo: 'agente', agente: 'auditor',
        descripcion: 'El agente auditor mira capturas y métricas, confirma la reserva online y escribe el diagnóstico. Solo de los elegidos.',
        prompt: () => `Auditá con IA ${slugs.length ? 'solo estos alojamientos (ya están medidos): ' + slugs.join(', ') : 'los alojamientos en estado "Medido" de data/candidatos.csv'}. La medición ya está hecha: no corras scripts/audit.mjs completo (si una medición salió mal, repetila con --solo <slug>). Podés escribir notas y reserva_revisada en data/candidatos.csv y correr --repuntuar; respetá seleccionado y estado (el visor pasa el estado a "Auditado").`,
        archivos: () => ['data/candidatos.csv'],
        sincronizar: () => ['data/auditoria', 'data/candidatos.csv', 'wiki/prospectos'],
        // Al terminar bien, los revisados pasan de "Medido" a "Auditado".
        async alTerminar({ leerCandidatos, actualizarCandidato, slugDe }) {
          const filas = leerCandidatos().filas, objetivo = slugs.length ? slugs : filas.filter(r => r.estado === 'Medido').map(slugDe);
          for (const sl of objetivo) {
            const r = filas.find(x => slugDe(x) === sl);
            if (r && (!r.estado || r.estado === 'Medido')) await actualizarCandidato(sl, { estado: 'Auditado' });
          }
          return objetivo.length;
        } }];
    },
  },
};

// Desde qué paso conviene arrancar según el estado del candidato.
export function pasoSugerido(estado) {
  return { 'Demo armada': 'verificar', 'Verificada': 'aprobar', 'Publicada': 'mail', 'Borrador creado': 'mail' }[estado] || 'construir';
}
