#!/usr/bin/env node
// Verifica que la landing nueva diga lo mismo que la web original.
// Uso: node scripts/verify.mjs <slug>
// Compara data/prospectos/<slug>/content.json y sites/<slug>/index.html contra source.json (lo extraído de la web vieja).
//   ✗ error  : contacto, precio o número que NO está en la web original (dato inventado o mal copiado),
//              o dato de content.json que no quedó bien en el HTML.
//   ⚠ aviso  : dato de la web original que no aparece en la nueva (¿se perdió?), número sin respaldo claro,
//              o tono distinto al de la original (trato vos/tú/usted, coloquialismos como "al toque").
// Los datos confirmados por el dueño o por Marian se anotan en content.json → "verificado_manual": ["texto", ...].
// Escribe data/prospectos/<slug>/verificacion.md y sale con código 1 si hay errores (deploy.mjs no publica).
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, readJSON, phoneKey } from './lib/util.mjs';

const slug = process.argv[2];
if (!slug) { console.error('Uso: node scripts/verify.mjs <slug>'); process.exit(1); }
const dir = join(ROOT, 'data/prospectos', slug);
const src = readJSON(join(dir, 'source.json'));
const c = readJSON(join(dir, 'content.json'));
const htmlPath = join(ROOT, 'sites', slug, 'index.html');
if (!existsSync(htmlPath)) { console.error('Falta construir: node scripts/build.mjs ' + slug); process.exit(1); }
const html = readFileSync(htmlPath, 'utf8');
const htmlText = html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, ' ').replace(/<[^>]+>/g, ' ')
  .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ');

const fuente = src.paginas.map(p => [p.titulo, p.descripcion, p.texto, ...(p.alts || [])].join('\n')).join('\n');
const norm = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const fuenteN = norm(fuente);
const manual = (c.verificado_manual || []).map(norm);
const confirmado = s => manual.some(m => norm(s).includes(m) || m.includes(norm(s)));

// Todos los textos de content.json con su ruta (para decir dónde está el problema)
const textos = [];
(function walk(v, path) {
  if (typeof v === 'string') textos.push([path, v]);
  else if (Array.isArray(v)) v.forEach((x, i) => walk(x, `${path}[${i}]`));
  else if (v && typeof v === 'object') for (const k of Object.keys(v)) {
    if (['seo', 'tema', 'pendientes_con_cliente', 'verificado_manual', 'slug', 'url_original', 'dominio_original'].includes(k)) continue;
    walk(v[k], path ? `${path}.${k}` : k);
  }
})(c, '');

const errores = [], avisos = [], ok = [];
const srcEmails = new Set(src.contactos.emails.map(e => e.toLowerCase()));
const srcPhones = new Set([...src.contactos.telefonos, ...src.contactos.whatsapp].map(phoneKey));

// 1. Contactos de la landing nueva: tienen que existir en la original
const ct = c.contacto || {};
for (const e of [ct.email, ...(ct.emails || [])].filter(Boolean)) {
  if (srcEmails.has(e.toLowerCase()) || confirmado(e)) ok.push(`Email ${e} coincide con la web original`);
  else errores.push(`Email ${e} no está en la web original`);
  if (!html.includes(e)) errores.push(`Email ${e} no aparece en el HTML generado`);
}
for (const [k, v] of [['whatsapp', ct.whatsapp], ['telefono', ct.telefono], ['whatsapp_visible', ct.whatsapp_visible], ['telefono_visible', ct.telefono_visible]]) {
  if (!v) continue;
  if (srcPhones.has(phoneKey(v)) || confirmado(v)) ok.push(`Contacto ${k} (${v}) coincide con la web original`);
  else errores.push(`Contacto ${k} (${v}) no coincide con ningún teléfono/WhatsApp de la web original`);
}
if (ct.whatsapp) {
  const was = [...html.matchAll(/wa\.me\/(\d+)/g)].map(m => m[1]);
  const malos = [...new Set(was.filter(n => n !== ct.whatsapp))];
  if (!was.length) errores.push('El HTML no tiene ningún link de WhatsApp');
  else if (malos.length) errores.push('Links de WhatsApp con otro número en el HTML: ' + malos.join(', '));
  else ok.push(`${was.length} links de WhatsApp apuntan a ${ct.whatsapp}`);
}
// Emails/teléfonos escritos sueltos en cualquier texto
for (const [p, t] of textos) {
  for (const e of t.match(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g) || [])
    if (!srcEmails.has(e.toLowerCase()) && !confirmado(e)) errores.push(`${p}: email ${e} no está en la web original`);
}

// 2. Precios: cada monto de la landing tiene que estar en la original
const montoKey = s => s.replace(/\D/g, '');
const srcMontos = new Set([...src.precios.map(montoKey), ...(fuente.match(/\d{1,3}(?:\.\d{3})+/g) || []).map(montoKey)]);
for (const [p, t] of textos) {
  for (const m of t.match(/\$\s?\d{1,3}(?:\.\d{3})+|\$\s?\d+(?:\s?mil|k)?/gi) || []) {
    let k = montoKey(m); if (/mil|k/i.test(m)) k += '000';
    if (srcMontos.has(k) || confirmado(m)) ok.push(`Precio ${m} (${p}) coincide`);
    else errores.push(`${p}: precio ${m} no está en la web original`);
  }
}

// 3. Números con unidad (m², metros, km, personas, dormitorios...): tienen que tener respaldo
const UNIDAD = /(\d{1,3}(?:[.,]\d{3})*(?:[.,]\d+)?)\s*(m2|m²|mts?|metros|km|kil[oó]metros|cuadras|pax|personas|hu[eé]spedes|dormitorios?|ambientes?|ba[nñ]os?|noches|d[ií]as|cuotas|unidades|caba[nñ]as|lofts?|a[nñ]os|hs?\b|horas)/gi;
const visto = new Set();
for (const [p, t] of textos) {
  for (const m of t.matchAll(UNIDAD)) {
    const n = m[1].replace(/[.,]/g, ''); const key = n + m[2].toLowerCase().slice(0, 3);
    if (visto.has(key)) continue; visto.add(key);
    const numRe = new RegExp('(^|[^\\d])' + m[1].replace(/[.,]/g, '[.,]?') + '([^\\d]|$)');
    if (numRe.test(fuente) || confirmado(m[0])) continue;
    avisos.push(`${p}: "${m[0]}" — el número ${m[1]} no aparece en la web original (¿calculado o inventado?)`);
  }
}

// 4. Lo que estaba en la original y no está en la nueva
const allContent = JSON.stringify(c);
const contentPhones = new Set((allContent.match(/\+?\d[\d\s().-]{7,}\d/g) || []).map(phoneKey));
for (const e of srcEmails) if (!allContent.toLowerCase().includes(e)) avisos.push(`La web original tiene el email ${e} y la nueva no lo muestra`);
for (const t of src.contactos.telefonos) if (!contentPhones.has(phoneKey(t))) avisos.push(`La web original tiene el teléfono ${t} y la nueva no lo muestra`);
for (const r of src.contactos.redes || []) if (!allContent.includes(r.replace(/^https?:\/\/(www\.)?/, '').split('?')[0])) avisos.push(`Red/perfil de la web original no enlazado: ${r}`);

// 5. Nombre y dirección
if (c.nombre && !fuenteN.includes(norm(c.nombre))) errores.push(`El nombre "${c.nombre}" no aparece en la web original`);
const dir_ = c.ubicacion?.direccion;
if (dir_) {
  const partes = norm(dir_).split(/[,y]| entre /).map(s => s.trim()).filter(s => s.length > 3);
  const faltan = partes.filter(s => !fuenteN.includes(s));
  if (faltan.length) avisos.push(`Dirección "${dir_}": no encontré en la original → ${faltan.join(' | ')}`);
  else ok.push('Dirección coincide');
}

// 6. Imágenes y estado demo
for (const r of new Set(allContent.match(/img\/[\w.-]+/g) || []))
  if (!existsSync(join(ROOT, 'sites', slug, r))) errores.push(`Falta la imagen sites/${slug}/${r}`);
if (c.demo && !/noindex/.test(html)) errores.push('Es demo pero el HTML no tiene noindex');

// 7. Tono: los textos que redactamos imitan el registro de la web original (wiki/plantilla/tono.md).
//    Solo avisos: el tono no frena la publicación, lo mira el verificador.
const htmlN = norm(htmlText);
const COLOQUIAL = /\b(al toque|re (lindo|linda|lindos|lindas|bueno|buena|comodo|comoda)|barbaro|copado|copada|genial|dale|posta|joya|che|mortal|zarpado|flashear|ni bien)\b/g;
for (const m of new Set(htmlN.match(COLOQUIAL) || []))
  if (!fuenteN.includes(m) && !confirmado(m)) avisos.push(`Tono: "${m}" es coloquial y la web original no habla así. Usar un registro cordial (p. ej. "a la brevedad").`);
// Trato: se cuenta con tildes porque "contactanos" (vos) y "contáctanos" (tú) solo se distinguen así.
const TRATO = {
  usted: /(?<![\p{L}])(usted|ustedes|consulte|comuníquese|contáctenos|escríbanos|llámenos|visítenos|reserve|disfrute|no se deje|elija|le responderemos|lo esperamos|los esperamos|su (?:estadía|reserva|consulta|nombre|familia))(?![\p{L}])/giu,
  tu: /(?<![\p{L}])(contáctanos|escríbenos|llámanos|visítanos|puedes|quieres|tienes|elige|disfruta|toca|viajas|te responderemos)(?![\p{L}])/giu,
  vos: /(?<![\p{L}])(completá|envialo|enviala|contactanos|escribinos|llamanos|visitanos|contanos|consultá|reservá|elegí|tocá|pedila|pedilas|querés|podés|tenés|viajás|disfrutá|abonás|sugerinos|vení)(?![\p{L}])/giu,
};
const trato = txt => Object.fromEntries(Object.entries(TRATO).map(([k, re]) => [k, txt.match(re) || []]));
const tOrig = trato(fuente.normalize('NFC')), tNuevo = trato(htmlText.normalize('NFC'));
const domina = t => Object.entries(t).sort((x, y) => y[1].length - x[1].length)[0];
const [tratoOrig, ejOrig] = domina(tOrig);
const declarado = c.tono && c.tono.trato;
if (!c.tono) avisos.push('Tono: content.json no declara "tono" (trato y registro de la web original). Sin eso la plantilla usa vos formal-cordial.');
if (ejOrig.length >= 2) {
  ok.push(`Tono: la web original trata de ${tratoOrig} (${[...new Set(ejOrig.map(x => x.toLowerCase()))].slice(0, 5).join(', ')})`);
  if (declarado && declarado !== tratoOrig) avisos.push(`Tono: content.json declara trato "${declarado}" pero la web original usa sobre todo "${tratoOrig}" (${[...new Set(ejOrig)].slice(0, 4).join(', ')}).`);
  for (const [t, ej] of Object.entries(tNuevo)) {
    if (t === tratoOrig || !ej.length) continue;
    const propios = [...new Set(ej.map(x => x.toLowerCase()))].filter(x => !fuenteN.includes(norm(x)) && !confirmado(x));
    if (propios.length) avisos.push(`Tono: la landing usa trato de ${t} (${propios.slice(0, 5).join(', ')}) y la web original trata de ${tratoOrig}.`);
  }
} else if (!declarado) avisos.push('Tono: no pude detectar el trato de la web original; revisar a mano y declararlo en content.json → tono.');

const pend = c.pendientes_con_cliente || [];
const md = [`# Verificación: ${c.nombre || slug}`, '',
  `Fecha: ${new Date().toISOString().slice(0, 10)} · Original: ${src.url} (extraído ${src.fecha})`, '',
  `**${errores.length ? '✗ NO LISTA PARA PUBLICAR' : '✓ Lista para publicar'}**: ${errores.length} errores, ${avisos.length} avisos, ${ok.length} chequeos OK.`, '',
  '## Errores', ...(errores.length ? errores.map(e => '- ✗ ' + e) : ['- Ninguno']), '',
  '## Avisos (revisar a mano)', ...(avisos.length ? avisos.map(e => '- ⚠ ' + e) : ['- Ninguno']), '',
  '## Pendientes con el cliente', ...(pend.length ? pend.map(e => '- ' + e) : ['- Ninguno']), '',
  '## Chequeos OK', ...ok.map(e => '- ✓ ' + e), ''].join('\n');
writeFileSync(join(dir, 'verificacion.md'), md);
console.log(md.split('\n').slice(0, 4 + errores.length + avisos.length + 6).join('\n'));
process.exit(errores.length ? 1 : 0);
