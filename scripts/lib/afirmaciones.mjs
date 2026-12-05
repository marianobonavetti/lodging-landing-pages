// Controla que lo que el mail (o el WhatsApp) afirma sobre la web del prospecto sea cierto.
// Busca frases del tipo "no tiene WhatsApp", "sin precios", "no es segura", "en el celular no se lee"
// y las cruza con lo que hay en su web: source.json (lo que juntó el constructor recorriendo toda la web)
// y data/auditoria/<slug>.json (lo que midió el auditor, con las páginas que revisó).
// Regla de Marian (2026-12-04): nunca se afirma que algo falta sin haberlo comprobado. Ante la duda, se saca.
// Desde 2026-12-05 es un aviso: el visor lo muestra en amarillo y deja crear el borrador igual.
import { join } from 'node:path';
import { ROOT, readJSON } from './util.mjs';

const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

// WhatsApp escrito como texto ("wapp +54 9 2477 565869", "WhatsApp: 2477-565869"), aunque no sea un link.
export const WA_TEXTO = /(?:whats\s?app|whatsap|wapp|wpp|wsp)\W{0,20}(\+?\d[\d\s().-]{7,}\d)/i;

// Frases de cada tipo de afirmación sobre la web vieja (texto ya normalizado: sin acentos, minúsculas).
// "no hay/tiene/muestra … X" (hasta 30 letras de distancia) o "sin/ni/falta X" (pegado, con un artículo como mucho).
const NO_VERBO = '(?:no (?:hay|tiene|tienen|tenes|figura|figuran|aparece|aparecen|muestra|muestran|publica|publican|esta|estan|se ve|se ven|encontramos)[^.\\n]{0,30})';
const SIN = '(?:\\b(?:sin|ni|falta|faltan) (?:(?:un|una|el|la|los|las|sus|boton de|link de|link a|numero de) )?)';
const falta = x => new RegExp(`(?:${NO_VERBO}|${SIN})(?:${x})`);
const AFIRMACIONES = [
  { id: 'whatsapp', nombre: 'que no tienen WhatsApp',
    re: falta('whats ?app|wapp') },
  { id: 'precios', nombre: 'que no muestran precios o tarifas',
    re: new RegExp(falta('precio|tarifa|valores').source + '|para saber (?:cuanto|el precio|la tarifa)') },
  { id: 'reserva', nombre: 'que no se puede reservar online ni ver disponibilidad',
    re: /no se puede reservar|sin reserva|no (?:hay|tiene|tienen) (?:reserva|motor|calendario)|no (?:se puede|podes|pueden) ver (?:la )?disponibilidad/ },
  { id: 'https', nombre: 'que la web no es segura (sin HTTPS)',
    re: /no segura|no es segura|sin https/ },
  { id: 'celular', nombre: 'que no se adapta al celular',
    re: /(?:celular|telefono|movil)[^.\n]{0,70}(?:chiquit|zoom|no se lee|no se adapta|no se ve|cuesta leer|se corta)|no se adapta al (?:celular|telefono)/ },
  { id: 'copyright', nombre: 'el año del copyright o que se ve abandonada',
    re: /copyright|©|abandonad/ },
];

// Lo que se sabe de la web vieja, de las dos fuentes.
export function evidencia(slug) {
  const dir = join(ROOT, 'data/prospectos', slug);
  const src = readJSON(join(dir, 'source.json'), null);
  const aud = readJSON(join(ROOT, 'data/auditoria', slug + '.json'), null);
  const m = aud?.metricas || {};
  const textoSrc = (src?.paginas || []).map(p => p.texto || '').join('\n');
  const waSrc = [...(src?.contactos?.whatsapp || [])];
  const waTexto = textoSrc.match(WA_TEXTO);
  if (waTexto) waSrc.push(waTexto[0].trim());
  const ev = m.evidencia || {};
  // Auditoría nueva (desde 2026-12-04) = recorrió las secciones del menú. La vieja solo miró la portada.
  const recorrida = Array.isArray(m.paginasRevisadas) && m.paginasRevisadas.length > 0;
  return {
    hayAuditoria: !!aud && !m.error, recorrida, paginas: m.paginasRevisadas || [],
    whatsapp: waSrc.length ? `${waSrc[0]} (en su web, según source.json)`
      : ev.whatsapp?.[0] ? `${ev.whatsapp[0].muestra} (${ev.whatsapp[0].url})`
      : recorrida ? null : m.whatsapp ? 'link de WhatsApp en la portada' : undefined,
    whatsappLink: m.whatsappLink ?? (recorrida ? false : m.whatsapp),
    precios: src?.precios?.length ? `${src.precios.slice(0, 3).join(', ')} (en su web, según source.json)`
      : ev.precios?.[0] ? `${ev.precios[0].muestra} (${ev.precios[0].url})`
      : m.preciosEnImagen ? 'parece tener las tarifas en una imagen' : recorrida ? null : m.prices ? 'precios en la portada' : undefined,
    reserva: m.reservaRevisada === true || m.bookingEngine ? `reserva online (${m.bookingVia || 'confirmada por el auditor'})`
      : m.reservaRevisada === false || recorrida ? null : undefined,
    https: m.https === true ? `su web ya abre con HTTPS (${m.finalUrl})` : m.https === false ? null : undefined,
    celular: m.mobileFriendly === true ? 'el auditor midió que se adapta al celular' : m.mobileFriendly === false ? null : undefined,
    copyright: m.copyrightYear ? null : 'el auditor no encontró un año de copyright',
  };
}

// Devuelve [{ revisar: true, t }] con cada afirmación que no está respaldada. Son avisos para Marian, no frenan nada
// (Marian, 2026-12-05: que avise pero deje crear el borrador).
// valor === undefined → no se pudo comprobar; null → comprobado que falta; string → existe (la afirmación es falsa).
export function revisarAfirmaciones(slug, texto) {
  const ev = evidencia(slug);
  const avisos = [];
  const frases = norm(texto).split(/(?<=[.!?:\n])\s*/).filter(Boolean);
  for (const a of AFIRMACIONES) {
    const frase = frases.find(f => a.re.test(f));
    if (!frase) continue;
    const cita = `"${frase.trim().slice(0, 90)}"`;
    let v = ev[a.id];
    // "El WhatsApp está escrito pero no se puede tocar": cierto si hay número pero no link.
    if (a.id === 'whatsapp' && v && !ev.whatsappLink && /boton|tocar|link|enlace|directo|un toque|clic/.test(frase)) v = null;
    if (typeof v === 'string')
      avisos.push({ revisar: true, t: `El mail dice ${a.nombre} y no es cierto: ${v}. Sacalo o corregilo. Frase: ${cita}` });
    else if (v === undefined)
      avisos.push({ revisar: true, t: `El mail dice ${a.nombre}, pero no se pudo comprobar (${ev.hayAuditoria ? 'la auditoría solo miró la portada' : 'no hay auditoría'}). Re-auditá (node scripts/audit.mjs --solo ${slug} --rehacer) o sacalo. Frase: ${cita}` });
  }
  return avisos;
}
