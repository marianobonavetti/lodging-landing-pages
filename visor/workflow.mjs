// Definición de los workflows: qué pasos tiene cada uno y cómo se decide si un paso salió bien.
import { existsSync, statSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from '../scripts/lib/util.mjs';
import { revisarAfirmaciones } from '../scripts/lib/afirmaciones.mjs';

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
    prompt: slug => `Redactá el mail de diagnóstico + demo para el prospecto ${slug} (borrador, no se envía). No afirmes nada de su web que no esté en data/auditoria/${slug}.json (metricas.evidencia) y que contradiga source.json: el paso falla si el mail dice que falta algo que su web tiene.`,
    chequear(slug, inicio) {
      if (!nuevo(prosp(slug, 'mail.md'), inicio)) return { titulo: 'El redactor no dejó el borrador', detalle: `Falta data/prospectos/${slug}/mail.md`, solucion: 'Reintentá el paso. Si la demo no está publicada, el mail no tiene link: publicala primero.' };
      const falsas = revisarAfirmaciones(slug, readFileSync(prosp(slug, 'mail.md'), 'utf8'));
      if (falsas.length) return { titulo: 'El mail dice cosas de su web que no están comprobadas', detalle: falsas.map(a => '• ' + a.t).join('\n'),
        solucion: 'Reintentá el paso (el redactor tiene que sacar esas frases) o corregí el mail a mano en Seguimiento. Si la auditoría es vieja, re-auditá ese sitio.' };
    },
    archivos: slug => [`data/prospectos/${slug}/mail.md`],
    sincronizar: slug => [`data/prospectos/${slug}`, `wiki/prospectos/${slug}.md`],
  },
];

// Tareas generales (no son de un prospecto): corren solas, sin otras en paralelo, porque reescriben las listas.
export const TAREAS = {
  relevar: {
    nombre: 'Relevar zona', icono: '🧭',
    pasos: zona => [{ id: 'relevar', nombre: `Relevar ${zona}`, icono: '🧭', tipo: 'agente', agente: 'relevador',
      descripcion: 'Busca alojamientos con web propia y los agrega a sitios.csv.',
      prompt: () => `Relevá alojamientos con web propia en la zona: ${zona}.`, archivos: () => ['data/relevamiento/sitios.csv'],
      sincronizar: () => ['data/relevamiento', 'wiki/zonas'] }],
  },
  auditar: {
    nombre: 'Auditar', icono: '📊',
    pasos: arg => [{ id: 'auditar', nombre: 'Auditar y ordenar', icono: '📊', tipo: 'agente', agente: 'auditor',
      descripcion: 'Mide cada web con Playwright, revisa capturas y ordena candidatos.csv.',
      prompt: () => `Auditá las webs relevadas y ordená data/candidatos.csv. Argumentos: ${arg || '(ninguno)'}. En este caso sí podés escribir data/candidatos.csv (lo genera audit.mjs), respetando seleccionado, estado y notas.`,
      archivos: () => ['data/candidatos.csv'],
      sincronizar: () => ['data/auditoria', 'data/candidatos.csv', 'wiki/prospectos'],
      chequear(_, inicio) { if (!nuevo(join(ROOT, 'data/candidatos.csv'), inicio)) return { titulo: 'No se actualizó data/candidatos.csv', solucion: 'Mirá el registro: si las webs no cargan, ¿hay internet? El auditor tiene que correr en la Mac.' }; } }],
  },
};

// Desde qué paso conviene arrancar según el estado del candidato.
export function pasoSugerido(estado) {
  return { 'Demo armada': 'verificar', 'Verificada': 'aprobar', 'Publicada': 'mail', 'Borrador creado': 'mail' }[estado] || 'construir';
}
