// Seguimiento de prospectos con demo publicada: mail enviado → WhatsApp a los N días → respuesta → cierre.
// El estado y las fechas viven en data/seguimiento.json (se sube a GitHub como el resto).
// Nada se envía solo: el visor arma el link wa.me con el mensaje y Marian toca "Enviar" en WhatsApp.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, readJSON } from '../scripts/lib/util.mjs';
import { revisarAfirmaciones } from '../scripts/lib/afirmaciones.mjs';

export const ARCHIVO = 'data/seguimiento.json';
const RUTA = join(ROOT, ARCHIVO);
export const DIAS_WHATSAPP = +(process.env.VISOR_DIAS_WHATSAPP || 3);
// Estados que se guardan. "Toca WhatsApp" no se guarda: se calcula (Mail enviado + DIAS_WHATSAPP días sin respuesta).
export const ESTADOS = ['Publicada', 'Borrador creado', 'Mail enviado', 'WhatsApp enviado', 'Respondió', 'Cerrado'];
// Respuesta del prospecto, para medir después (tasa de respuesta, aceptación y por qué no aceptan).
// Primera versión, a iterar con Marian (2026-12-05).
export const CANALES = ['Mail', 'WhatsApp', 'Teléfono', 'En persona', 'Otro'];
export const INTERES = ['Interesado', 'Lo está pensando', 'Pide más info', 'No le interesa'];
export const MOTIVOS = ['Nunca respondió', 'Precio', 'Está conforme con su web', 'Vende por Booking o redes', 'Ya trabaja con alguien', 'Ahora no, más adelante', 'Desconfía / no conoce', 'Otro'];
// Estados de candidatos.csv que ya significan "tiene demo publicada".
const POST_DEMO = ['Publicada', 'Borrador creado', 'Mail enviado', 'Respondió', 'Vendido', 'Descartado'];

// ---------- Teléfonos argentinos → número de WhatsApp (549 + área + número, sin 0 ni 15) ----------
const AREAS_3 = new Set('220 221 223 230 236 237 249 260 261 263 264 266 280 291 294 297 299 341 342 343 345 348 351 353 358 362 364 370 376 379 380 381 383 385 387 388'.split(' '));
const largoArea = d => d.startsWith('11') ? 2 : AREAS_3.has(d.slice(0, 3)) ? 3 : 4;

// Devuelve { numero: '549XXXXXXXXXX', tipo: 'celular' | 'probable' | 'fijo', original } o null.
// celular: el número lo dice (+54 9 o 15). probable: no lo dice y no parece fijo. fijo: el abonado empieza con 4.
export function whatsappDe(texto) {
  const partes = String(texto || '').split(/\s*(?:\/|;|,|\s-\s|\sy\s|\so\s)\s*/).filter(p => p.replace(/\D/g, '').length >= 8);
  const opciones = partes.map(analizar).filter(Boolean);
  return opciones.find(o => o.tipo === 'celular') || opciones.find(o => o.tipo === 'probable') || opciones[0] || null;
}
function analizar(original) {
  let d = original.replace(/\D/g, ''), celular = false;
  if (/^549/.test(d)) { celular = true; d = d.slice(3); }
  else if (/^54/.test(d)) d = d.slice(2);
  d = d.replace(/^0/, '');
  const m = d.match(/^(\d{2,4})15(\d{6,8})$/);
  if (m && (m[1] + m[2]).length === 10) { celular = true; d = m[1] + m[2]; }
  if (d.length !== 10) return null;
  const abonado = d.slice(largoArea(d));
  const tipo = celular ? 'celular' : abonado.startsWith('4') ? 'fijo' : 'probable';
  return { numero: '549' + d, tipo, original: original.trim() };
}
// El WhatsApp que figura en la web vieja (source.json) le gana al teléfono de candidatos.csv.
export function whatsappProspecto(slug, telefono) {
  const src = slug && readJSON(join(ROOT, 'data/prospectos', slug, 'source.json'), null);
  for (const w of src?.contactos?.whatsapp || []) {
    const d = String(w).replace(/\D/g, '');
    if (/^549\d{10}$/.test(d)) return { numero: d, tipo: 'celular', original: String(w), fuente: 'web' };
    const o = whatsappDe(w); if (o) return { ...o, tipo: 'celular', fuente: 'web' };
  }
  const o = whatsappDe(telefono);
  return o ? { ...o, fuente: 'telefono' } : null;
}
export const linkWhatsApp = (numero, texto) => `https://wa.me/${numero || ''}${texto ? '?text=' + encodeURIComponent(texto) : ''}`;

// ---------- Estado guardado ----------
let datos = null, simulado = false;
export const setSimulado = v => { simulado = v; };
function cargar() {
  if (!datos) datos = existsSync(RUTA) ? JSON.parse(readFileSync(RUTA, 'utf8')) : {};
  return datos;
}
// En --simular se guarda solo en memoria: no se toca ningún archivo.
function escribir() { if (!simulado) writeFileSync(RUTA, JSON.stringify(cargar(), null, 2) + '\n'); }

const hoy = () => new Date().toISOString();
const diasDesde = f => f ? Math.floor((Date.now() - new Date(f).getTime()) / 86400000) : null;

// Prospectos que entran en Seguimiento: estado post-demo en candidatos.csv, demo en las notas o ya seguidos.
export function listar(filas, slugDe) {
  const d = cargar();
  return filas.filter(r => POST_DEMO.includes(r.estado) || /Demo: https:\/\//.test(r.notas || '') || d[slugDe(r)])
    .map(r => fila(r, slugDe(r)));
}
// URL de la demo publicada en Cloudflare, o null si todavía no se publicó.
export function demoPublicada(r, slug) {
  const publicada = POST_DEMO.includes(r.estado) || /Demo: https:\/\//.test(r.notas || '') || cargar()[slug];
  return publicada ? demoDe(r, slug) : null;
}
function demoDe(r, slug) {
  const m = (r.notas || '').match(/Demo: (https:\/\/\S+)/);
  if (m) return m[1];
  const mail = leerMd(slug, 'mail.md');
  return mail?.meta.demo || `https://${slug}-demo.pages.dev`;
}
function fila(r, slug) {
  const s = cargar()[slug] || {};
  const guardado = s.estado || (POST_DEMO.includes(r.estado) && r.estado !== 'Publicada' ? (['Borrador creado', 'Mail enviado', 'Respondió'].includes(r.estado) ? r.estado : 'Cerrado') : 'Publicada');
  const dMail = diasDesde(s.mail_enviado);
  const toca = guardado === 'Mail enviado' && dMail != null && dMail >= DIAS_WHATSAPP;
  const demo = demoDe(r, slug);
  const sug = mensajeSugerido(slug, r.alojamiento, demo);
  return {
    slug, alojamiento: r.alojamiento, localidad: r.localidad, email: r.email, telefono: r.telefono, web: r.web, demo,
    estado: toca ? 'Toca WhatsApp' : guardado, estadoGuardado: guardado,
    resultado: s.resultado || (['Vendido', 'Descartado'].includes(r.estado) ? r.estado : null),
    fechas: { borrador_creado: s.borrador_creado || null, mail_enviado: s.mail_enviado || null, whatsapp_enviado: s.whatsapp_enviado || null, respondio: s.respondio || null, cerrado: s.cerrado || null },
    diasDesdeMail: dMail, faltanParaWhatsApp: guardado === 'Mail enviado' && dMail != null ? Math.max(0, DIAS_WHATSAPP - dMail) : null,
    wa: whatsappProspecto(slug, r.telefono),
    mensaje: s.mensaje || sug.texto, mensajeFuente: s.mensaje ? 'editado' : sug.fuente, mensajeSugerido: sug.texto,
    // Lo que el WhatsApp diga de su web tiene que estar respaldado (mismas reglas que el mail).
    avisosMensaje: revisarAfirmaciones(slug, s.mensaje || sug.texto).map(a => a.t.replace(/^El mail/, 'El mensaje')),
    respuesta: s.respuesta || null, motivo: s.motivo || null,
    notas: s.notas || '', historial: s.historial || [], borrador: s.borrador || null,
    archivos: { mail: !!leerMd(slug, 'mail.md'), whatsapp: !!leerMd(slug, 'whatsapp.md') },
  };
}

// Cambia el seguimiento de un prospecto. Devuelve el estado para candidatos.csv (o null si no cambia).
export function actualizar(slug, b) {
  const d = cargar(), s = d[slug] ||= { estado: 'Publicada', historial: [] };
  const fecha = b.fecha ? new Date(b.fecha + 'T12:00:00').toISOString() : hoy();
  const pasar = (estado, campo, soloSiFalta = false) => {
    s.estado = estado; if (campo && !(soloSiFalta && s[campo])) s[campo] = fecha;
    s.historial = [...(s.historial || []), { fecha: hoy(), estado: estado + (s.resultado && estado === 'Cerrado' ? ` (${s.resultado})` : '') }];
  };
  let csv = null;
  switch (b.accion) {
    case 'borrador': // lo llama el visor al crear el borrador en Gmail (no lo manda: eso lo marca Marian)
      s.borrador = { id: b.id, mensaje: b.mensaje, para: b.para, fecha: hoy() };
      if (['Publicada', 'Borrador creado'].includes(s.estado)) { pasar('Borrador creado', 'borrador_creado'); csv = 'Borrador creado'; }
      break;
    case 'mail': pasar('Mail enviado', 'mail_enviado'); csv = 'Mail enviado'; break;
    case 'whatsapp': pasar('WhatsApp enviado', 'whatsapp_enviado'); break;
    case 'respondio': pasar('Respondió', 'respondio'); csv = 'Respondió'; break;
    case 'cerrar':
      if (!['Vendido', 'Descartado'].includes(b.resultado)) throw new Error('Al cerrar, decime si fue Vendido o Descartado.');
      s.resultado = b.resultado; pasar('Cerrado', 'cerrado'); csv = b.resultado; break;
    case 'estado': // cambio a mano desde el selector
      if (!ESTADOS.includes(b.estado)) throw new Error('Estado desconocido: ' + b.estado);
      if (b.estado !== 'Cerrado') delete s.resultado;
      // Volver atrás borra las fechas de los pasos posteriores; avanzar a mano pone la fecha solo si no estaba.
      for (const [campo, e] of [['borrador_creado', 'Borrador creado'], ['mail_enviado', 'Mail enviado'], ['whatsapp_enviado', 'WhatsApp enviado'], ['respondio', 'Respondió'], ['cerrado', 'Cerrado']])
        if (ESTADOS.indexOf(e) > ESTADOS.indexOf(b.estado)) delete s[campo];
      pasar(b.estado, { 'Borrador creado': 'borrador_creado', 'Mail enviado': 'mail_enviado', 'WhatsApp enviado': 'whatsapp_enviado', 'Respondió': 'respondio' }[b.estado], true);
      csv = { Publicada: 'Publicada', 'Borrador creado': 'Borrador creado', 'Mail enviado': 'Mail enviado', 'WhatsApp enviado': 'Mail enviado', 'Respondió': 'Respondió', Cerrado: s.resultado || null }[b.estado];
      break;
    case 'respuesta': { // registrar qué pasó: respondió / aceptó / no aceptó / nunca respondió, con canal, resumen y motivo
      const r = { ...(s.respuesta || {}) };
      for (const k of ['canal', 'resumen', 'interes']) if (b[k] !== undefined) r[k] = String(b[k] || '').trim();
      if (r.canal && !CANALES.includes(r.canal)) throw new Error('Canal desconocido: ' + r.canal);
      if (r.interes && !INTERES.includes(r.interes)) throw new Error('Interés desconocido: ' + r.interes);
      if (b.motivo !== undefined) { if (b.motivo && !MOTIVOS.includes(b.motivo)) throw new Error('Motivo desconocido: ' + b.motivo); if (b.motivo) s.motivo = b.motivo; else delete s.motivo; }
      if (b.tipo === 'respondio') { if (s.estado !== 'Respondió') pasar('Respondió', 'respondio', true); csv = 'Respondió'; }
      if (b.tipo === 'acepto' || b.tipo === 'rechazo' || b.tipo === 'sin_respuesta') {
        if (b.tipo === 'rechazo' && !(b.motivo || s.motivo)) throw new Error('Elegí el motivo por el que no aceptó: sirve para medir después.');
        const res = b.tipo === 'acepto' ? 'Vendido' : 'Descartado';
        if (b.tipo !== 'sin_respuesta' && !s.respondio) s.respondio = fecha;
        if (b.tipo === 'sin_respuesta') { s.motivo = 'Nunca respondió'; delete s.respondio; }
        if (b.tipo === 'acepto') delete s.motivo;
        s.resultado = res; pasar('Cerrado', 'cerrado'); csv = res;
      }
      if (Object.values(r).some(Boolean)) s.respuesta = { ...r, fecha: r.fecha || hoy() }; else delete s.respuesta;
      break;
    }
    case 'fecha_mail': s.mail_enviado = fecha; break;
    case 'mensaje': if (b.mensaje && b.mensaje.trim()) s.mensaje = b.mensaje.trim(); else delete s.mensaje; break;
    case 'notas': s.notas = String(b.notas || '').trim(); break;
    default: throw new Error('Acción desconocida: ' + b.accion);
  }
  escribir();
  return { csv, estado: s.estado };
}

// ---------- Mensaje de WhatsApp ----------
function leerMd(slug, nombre) {
  const p = join(ROOT, 'data/prospectos', slug, nombre);
  if (!existsSync(p)) return null;
  const txt = readFileSync(p, 'utf8');
  const m = txt.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  const meta = {};
  if (m) for (const l of m[1].split('\n')) { const k = l.match(/^(\w+):\s*(.*)$/); if (k) meta[k[1]] = k[2].trim(); }
  return { meta, cuerpo: (m ? m[2] : txt).trim() };
}
// whatsapp.md (lo escribe el agente /whatsapp) le gana a la plantilla. La plantilla saca el saludo de mail.md.
export function mensajeSugerido(slug, nombre, demo) {
  const wa = leerMd(slug, 'whatsapp.md');
  if (wa?.cuerpo) return { texto: wa.cuerpo.replace(/\n---[\s\S]*$/, '').trim(), fuente: 'whatsapp.md' };
  const mail = leerMd(slug, 'mail.md');
  const saludo = mail?.cuerpo.match(/^Hola\b.*$/m)?.[0].trim() || 'Hola, ¿cómo andan?';
  const texto = `${saludo} Soy Marian.\nHace unos días les mandé un mail con un diseño nuevo para la web de ${nombre}, ¿les llegó?\n` +
    `Les dejo la demo por si no la pudieron ver: ${demo}\n¿Qué les pareció? Cualquier cosa me escriben por acá.`;
  return { texto, fuente: 'plantilla' };
}
