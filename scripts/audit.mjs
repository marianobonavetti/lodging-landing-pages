#!/usr/bin/env node
// Audita las webs de data/relevamiento/sitios.csv y arma data/candidatos.csv ordenado por puntaje.
// Uso: node scripts/audit.mjs [--solo <slug>[,<slug>…]] [--rehacer] [--repuntuar] [--paralelo N]
//   Mira la portada y hasta 8 secciones del menú del mismo sitio (tarifas, promociones, contacto, reservas, unidades…)
//   y guarda en metricas.evidencia en qué URL encontró WhatsApp, precios y reserva (metricas.paginasRevisadas).
//   Sin --rehacer, salta los sitios que ya tienen data/auditoria/<slug>.json.
//   --repuntuar: no abre ninguna web; recalcula puntajes con las métricas guardadas (sirve cuando cambian las reglas).
//   --solo acepta varios slugs separados por coma (el visor lo usa para auditar solo los elegidos).
//   --paralelo N (o AUDIT_PARALELO): sitios a la vez, 4 por defecto.
// Límites (2026-12-05: 6 sitios se colgaban 4 min cada uno leyendo iframes de mapas y videos):
//   cada lectura de página o frame tiene 8 s, cada sitio 90 s en total, y nunca se abren videos ni mapas:
//   solo se anota que el sitio tiene video (metricas.videos) y de los mapas se saca la ubicación (metricas.ubicacion)
//   para ponerla después con Google Maps en la landing.
// Conserva las columnas que se completan a mano en candidatos.csv: seleccionado, estado, notas, reserva_revisada.
// Es la MEDICIÓN (sin IA, no gasta tokens): corre sola al final de Relevar y deja las filas nuevas en estado "Medido".
// La auditoría con IA (agente auditor: capturas, reserva, diagnóstico) se hace después solo sobre los que elige Marian
// y pasa el estado a "Auditado" (2026-12-05).
// playwright se carga solo si hay que abrir webs (--repuntuar no lo necesita)
import { readFileSync, existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { writeFileSync } from 'node:fs';
import { ROOT, slugify, parseCSV, toCSV, readJSON, writeJSON } from './lib/util.mjs';
import { score, reservaOnline } from './lib/score.mjs';

const args = process.argv.slice(2);
const solo = args.includes('--solo') ? new Set(args[args.indexOf('--solo') + 1].split(',').map(x => x.trim()).filter(Boolean)) : null;
const PARALELO = Math.max(1, +(args.includes('--paralelo') ? args[args.indexOf('--paralelo') + 1] : process.env.AUDIT_PARALELO || 4));
const T_LECTURA = 5000, T_SITIO = +(process.env.AUDIT_TOPE_SITIO_S || 90) * 1000, T_ACCION = 20000;
const rehacer = args.includes('--rehacer');
const repuntuar = args.includes('--repuntuar');

const sitiosPath = join(ROOT, 'data/relevamiento/sitios.csv');
const auditDir = join(ROOT, 'data/auditoria');
const capDir = join(auditDir, 'capturas');
mkdirSync(capDir, { recursive: true });

const sitios = parseCSV(readFileSync(sitiosPath, 'utf8'))
  .filter(s => s.web && !/^(no|-)$/i.test(s.web))
  .map(s => ({ ...s, slug: s.slug || slugify(s.alojamiento) }));

// Motores de reserva y calendarios de disponibilidad propios del sitio. Un link a booking.com/airbnb NO cuenta
// (el sitio sigue reservando por mail/WhatsApp) y tampoco el nombre de un tema de WordPress ("hotelbooking").
// "hbook" va con \b: sin eso matcheaba la fuente "LubalinGraphBook" y el ícono "fa-swatchbook" (2026-12-05).
const BOOKING = /octorate|reservadirecto|todoalojamiento|cloudbeds|sirvoy|beds24|motor-?de-?reservas|checkfront|hotelrunner|wubook|bookingengine|simplebooking|mirai\.com|fnsrooms|lodgify|smoobu|hostaway|guesty|avirato|roomcloud|hotelinking|motopress-hotel-booking|mphb-|vikbooking|\bhbook|wpbs-|booking-calendar|wpbc_|calendario de disponibilidad/i;
const BOOKING_NAME = h => (h.match(BOOKING) || [''])[0].toLowerCase();
// Textos que sugieren reserva online pero pueden ser un formulario o un link a WhatsApp: el auditor confirma.
const BOOKING_HINT = /reserv[aá] online|reserva online|reservar ahora|ver disponibilidad|consultar disponibilidad|buscar fecha|check-?in/i;
const OLD_TECH = [
  [/<embed[^>]+\.swf|application\/x-shockwave-flash/i, 'Flash'],
  [/jquery[.-]?1\.\d/i, 'jQuery 1.x'],
  [/content="Joomla! 1\.|content="Joomla! 2\.|\/media\/system\/js\/mootools/i, 'Joomla viejo'],
  [/content="WordPress [1-5]\./i, 'WordPress desactualizado'],
  [/WebSite X5|Incomedia/i, 'WebSite X5 (builder de escritorio)'],
  [/Mobirise/i, 'Mobirise'],
  [/content="Microsoft FrontPage|Adobe Dreamweaver|NetObjects/i, 'Editor de escritorio de los 2000'],
  [/<frameset|<marquee|<font /i, 'HTML de los 90/2000'],
];

// Secciones del menú que se recorren además de la portada (lo pidió Marian 2026-12-04: los precios de Entremares
// estaban en "Promociones" y la auditoría de solo la portada dijo "sin precios"). Primero las que suelen tener
// WhatsApp, tarifas o reservas; hasta MAX_SUB páginas del mismo sitio.
const MAX_SUB = 8;
const SECCION_UTIL = /tarifa|precio|promo|oferta|temporada|reserv|disponib|contact|consult|cabañ|caban|loft|depto|departament|habitaci|unidad|aloja|servicio|ubicaci|como llegar|info/i;
const SKIP = /\.(pdf|jpe?g|png|gif|webp|zip|docx?|xlsx?|mp4|mp3|swf)(\?|$)|^mailto:|^tel:|^javascript:|^whatsapp:/i;
const PRECIO = /\$\s?\d{2,3}([.,]\d{3})+|\bARS\s?\d|\bUSD\s?\d|U\$S\s?\d|tarifa[s]?\s*(desde|:)\s*\$?\s?\d/i;
const WA_LINK = /wa\.me|api\.whatsapp|whatsapp:\/\/|web\.whatsapp|wa\.link/i;
const WA_TEXTO = /(?:whats\s?app|whatsap|wapp|wpp|wsp)\W{0,20}(\+?\d[\d\s().-]{7,}\d)/i;
const TARIFA_IMG = /tarifa|precio|promo/i;

// Videos y mapas: no se leen ni se reproducen. Del video solo importa saber que existe (para sumarlo a la demo)
// y del mapa, dónde queda el alojamiento.
const VIDEO = /youtube\.com|youtube-nocookie\.com|youtu\.be|vimeo\.com|player\.|dailymotion|wistia|\.(mp4|webm|mov|m4v)(\?|$)/i;
const MAPA = /google\.[a-z.]+\/maps|maps\.google|maps\.googleapis|goo\.gl\/maps|maps\.app\.goo\.gl|openstreetmap|mapbox|here\.com\/|bing\.com\/maps|waze\.com/i;
function conTope(p, ms, msg) {
  let t; const tarde = new Promise((_, rej) => { t = setTimeout(() => rej(new Error(msg)), ms); });
  return Promise.race([p, tarde]).finally(() => clearTimeout(t));
}

// Ubicación a partir de un link o iframe de mapa: coordenadas (@lat,lng · !3dlat!4dlng · !2dlng!3dlat · ll= · q=lat,lng)
// o el texto buscado (q= / place/<nombre>).
export function ubicacionDeMapa(u) {
  let x; try { x = new URL(u); } catch { return null; }
  const s = decodeURIComponent(u), num = v => +(+v).toFixed(6);
  let m = s.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/) || s.match(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/);
  if (m) return { lat: num(m[1]), lng: num(m[2]), url: u };
  m = s.match(/!2d(-?\d+\.\d+)!3d(-?\d+\.\d+)/);
  if (m) return { lat: num(m[2]), lng: num(m[1]), url: u, ...(s.match(/!2s([^!]{3,120})/) ? { lugar: s.match(/!2s([^!]{3,120})/)[1].replace(/\+/g, ' ') } : {}) };
  const q = x.searchParams.get('q') || x.searchParams.get('query') || x.searchParams.get('daddr') || x.searchParams.get('ll') || x.searchParams.get('center');
  if (q) { const c = q.match(/^\s*(-?\d+\.\d+)\s*,\s*(-?\d+\.\d+)/); return c ? { lat: num(c[1]), lng: num(c[2]), url: u } : { busqueda: q.replace(/\+/g, ' ').trim(), url: u }; }
  m = s.match(/\/place\/([^/@?]+)/);
  if (m) return { busqueda: m[1].replace(/\+/g, ' '), url: u };
  return { url: u };
}
// Anota videos y mapas de una página (iframes, <video>, links) sin abrirlos.
// Se usa el src de los <iframe> (un iframe "lazy" que no cargó no tiene URL de frame) más los frames y los links.
function anotarMedios(m, page, info) {
  const urls = [...info.iframes, ...page.frames().map(f => f.url()), ...info.links.map(l => l.href)];
  for (const u of urls) {
    if (!u || u === 'about:blank') continue;
    if (VIDEO.test(u) && !MAPA.test(u) && m.videos.length < 5 && !m.videos.some(v => v.url === u)) m.videos.push({ url: u.slice(0, 200), en: page.url() });
    if (MAPA.test(u) && m.mapas.length < 5 && !m.mapas.includes(u)) {
      m.mapas.push(u.slice(0, 400));
      const ub = ubicacionDeMapa(u);
      // Las coordenadas ganan a una búsqueda por texto, y cualquiera de las dos a un link pelado.
      const rango = o => !o ? 0 : o.lat != null ? 3 : o.busqueda ? 2 : 1;
      if (rango(ub) > rango(m.ubicacion)) m.ubicacion = ub;
    }
  }
}

// Texto, links y HTML de una página, incluidos sus frames (las webs viejas con <frameset> no tienen nada en el documento principal).
// Los frames de video y mapa se saltean, y cada lectura tiene un tope: si un widget se traba, se sigue sin él.
async function leerPagina(page) {
  const partes = [];
  for (const f of page.frames()) {
    if (f !== page.mainFrame() && (VIDEO.test(f.url()) || MAPA.test(f.url()) || /recaptcha|facebook\.com\/plugins|instagram\.com\/embed|tripadvisor|booking\.com/i.test(f.url()))) continue;
    try {
      partes.push(await conTope(f.evaluate(() => {
        const a = [...document.querySelectorAll('a[href]')];
        const nav = a.filter(x => x.closest('nav,header,menu,[class*=menu],[id*=menu],[class*=nav],[id*=nav]'));
        return {
          text: document.body ? document.body.innerText : '', html: document.documentElement.outerHTML,
          robots: document.querySelector('meta[name=robots]')?.content || '',
          tablesLayout: [...document.querySelectorAll('table')].filter(t => t.offsetWidth > 600 && t.querySelector('img')).length,
          imgs: [...document.images].filter(i => i.naturalWidth >= 150).length,
          imgTarifas: [...document.images].map(i => `${i.alt} ${i.src}`).concat(a.filter(x => /\.(jpe?g|png|gif|webp|pdf)(\?|$)/i.test(x.href)).map(x => `${x.innerText} ${x.href}`)),
          links: a.map(x => ({ text: x.innerText.trim().slice(0, 40), href: x.href, nav: nav.includes(x) })),
          videos: document.querySelectorAll('video').length,
          iframes: [...document.querySelectorAll('iframe')].map(i => i.src || i.dataset.src || i.getAttribute('data-lazy-src') || '').filter(Boolean),
          title: document.title,
        };
      }), T_LECTURA, 'lectura trabada'));
    } catch {}
  }
  const p0 = partes[0] || { text: '', html: '', robots: '', tablesLayout: 0, imgs: 0, imgTarifas: [], links: [], title: '' };
  return {
    text: partes.map(p => p.text).join('\n'), html: partes.map(p => p.html).join('\n'), robots: p0.robots, title: p0.title,
    tablesLayout: partes.reduce((n, p) => n + p.tablesLayout, 0), imgs: partes.reduce((n, p) => n + p.imgs, 0),
    imgTarifas: partes.flatMap(p => p.imgTarifas), links: partes.flatMap(p => p.links), iframes: partes.flatMap(p => p.iframes || []), videoTags: partes.reduce((n, p) => n + (p.videos || 0), 0),
  };
}

// Anota en m.evidencia qué se encontró y en qué URL (el redactor no puede afirmar que algo falta si está acá).
function buscarEvidencia(m, url, info, frames = '') {
  const ev = m.evidencia, corto = s => s.replace(/\s+/g, ' ').trim().slice(0, 60);
  const waL = info.links.find(l => WA_LINK.test(l.href));
  if (waL && !ev.whatsapp.some(e => e.tipo === 'link')) ev.whatsapp.push({ url, tipo: 'link', muestra: corto(waL.href) });
  const waT = info.text.match(WA_TEXTO);
  if (waT && !ev.whatsapp.some(e => e.tipo === 'texto')) ev.whatsapp.push({ url, tipo: 'texto', muestra: corto(waT[0]) });
  const pr = info.text.match(PRECIO);
  if (pr && ev.precios.length < 3) ev.precios.push({ url, muestra: corto(info.text.slice(Math.max(0, pr.index - 30), pr.index + pr[0].length + 10)) });
  const img = info.imgTarifas.find(x => TARIFA_IMG.test(x));
  if (img && !ev.preciosImagen.length) ev.preciosImagen.push({ url, muestra: corto(img) });
  const motor = BOOKING_NAME(info.html) || BOOKING_NAME(frames) || BOOKING_NAME(info.links.map(l => l.href).join(' '));
  if (motor && !ev.reserva.length) ev.reserva.push({ url, muestra: motor });
}

async function auditar(browser, s) {
  const url = /^https?:/.test(s.web) ? s.web : 'http://' + s.web;
  const m = { url, finalUrl: null, https: false, mobileFriendly: true, copyrightYear: null, oldTech: [],
    visibleErrors: [], whatsapp: false, whatsappLink: false, prices: false, preciosEnImagen: false,
    bookingEngine: false, bookingVia: '', bookingHints: [], bytes: 0, loadMs: 0,
    words: 0, images: 0, tablesLayout: 0, emails: [], phones: [], title: '', error: null,
    paginasRevisadas: [], evidencia: { whatsapp: [], precios: [], preciosImagen: [], reserva: [] },
    videos: [], mapas: [], ubicacion: null };

  // Escritorio
  const ctx = await nuevoContexto(browser, { viewport: { width: 1280, height: 800 }, ignoreHTTPSErrors: true });
  ctxs.push(ctx);
  const page = await ctx.newPage();
  page.on('response', async r => { try { const b = await r.body(); m.bytes += b.length; } catch {} });
  const t0 = Date.now();
  try {
    const resp = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForLoadState('load', { timeout: 10000 }).catch(() => {}); // si algo externo no termina de cargar, se sigue
    m.loadMs = Date.now() - t0;
    await page.waitForTimeout(2000); // animaciones de entrada
    m.finalUrl = page.url();
    m.https = m.finalUrl.startsWith('https:');
    if (resp && resp.status() >= 400) m.visibleErrors.push('responde ' + resp.status());
    const info = await leerPagina(page);
    const html = info.html;
    m.paginasRevisadas.push(m.finalUrl);
    m.title = info.title;
    m.words = info.text.split(/\s+/).filter(Boolean).length;
    m.images = info.imgs;
    m.tablesLayout = info.tablesLayout;
    if (info.tablesLayout) m.oldTech.push('maquetado con tablas');
    for (const [re, label] of OLD_TECH) if (re.test(html) && !m.oldTech.includes(label)) m.oldTech.push(label);
    const years = [...info.text.matchAll(/(?:©|copyright|\(c\))\s*(?:\d{4}\s*[-–]\s*)?((?:19|20)\d{2})/gi)].map(x => +x[1]);
    if (years.length) m.copyrightYear = Math.max(...years);
    if (/noindex/i.test(info.robots)) m.visibleErrors.push('tiene "noindex": no aparece en Google');
    if (/Ã¡|Ã©|Ã³|Ã±|Â¿|&amp;aacute;/.test(info.text)) m.visibleErrors.push('acentos rotos');
    if (/lorem ipsum|dummy|sample page|hello world/i.test(info.text)) m.visibleErrors.push('texto de plantilla sin reemplazar');
    if (/en construcci[oó]n|under construction/i.test(info.text)) m.visibleErrors.push('secciones "en construcción"');
    const closed = info.text.match(/cerrado hasta[^\n]{0,40}(20\d{2})/i);
    if (closed && +closed[1] < new Date().getFullYear()) m.visibleErrors.push('cartel vencido: "' + closed[0].trim() + '"');
    buscarEvidencia(m, m.finalUrl, info, page.frames().map(f => f.url()).join(' '));
    anotarMedios(m, page, info);
    if (info.videoTags) m.videos.push({ url: '<video> en la página', en: m.finalUrl });
    m.bookingHints = [...new Set((info.text.match(new RegExp(BOOKING_HINT, 'gi')) || []).map(x => x.toLowerCase()))];
    let textoTodo = info.text, linksTodo = info.links.map(l => l.href);

    // Secciones del menú del mismo sitio: tarifas, promociones, contacto, reservas, unidades…
    const host = h => { try { return new URL(h).hostname.replace(/^www\./, ''); } catch { return ''; } };
    const limpia = h => h.split('#')[0].replace(/\/(index|default|inicio)\.(html?|php|asp)$/i, '/');
    const sitio = host(m.finalUrl), vistas = new Set([limpia(m.finalUrl)]);
    const candidatas = [];
    for (const l of info.links) {
      const u = limpia(l.href);
      if (host(u) !== sitio || SKIP.test(u) || vistas.has(u) || candidatas.some(c => c.u === u)) continue;
      const util = SECCION_UTIL.test(l.text + ' ' + u);
      if (!util && !l.nav) continue;
      candidatas.push({ u, text: l.text, peso: (util ? 2 : 0) + (l.nav ? 1 : 0) + (/tarifa|precio|promo|reserv|contact/i.test(l.text + ' ' + u) ? 2 : 0) });
    }
    candidatas.sort((a, b) => b.peso - a.peso);
    for (const c of candidatas.slice(0, MAX_SUB)) {
      try {
        const sp = await ctx.newPage();
        await sp.goto(c.u, { waitUntil: 'domcontentloaded', timeout: 20000 });
        await sp.waitForLoadState('load', { timeout: 6000 }).catch(() => {});
        await sp.waitForTimeout(800);
        const si = await leerPagina(sp);
        m.paginasRevisadas.push(sp.url());
        anotarMedios(m, sp, si);
        if (si.videoTags && !m.videos.some(v => v.en === sp.url())) m.videos.push({ url: '<video> en la página', en: sp.url() });
        buscarEvidencia(m, sp.url(), si, sp.frames().map(f => f.url()).join(' ') + ' ' + sp.url());
        // "Reservar" que termina en WhatsApp o en un formulario no es motor.
        if (/reserv|disponib/i.test(c.text + ' ' + c.u) && /wa\.me|whatsapp/i.test(sp.url())) m.bookingHints.push(`"${c.text}" lleva a WhatsApp`);
        for (const h of si.text.match(new RegExp(BOOKING_HINT, 'gi')) || []) if (!m.bookingHints.includes(h.toLowerCase())) m.bookingHints.push(h.toLowerCase());
        textoTodo += '\n' + si.text; linksTodo = linksTodo.concat(si.links.map(l => l.href));
        await sp.close().catch(() => {});
      } catch {}
    }
    const ev = m.evidencia;
    m.whatsappLink = ev.whatsapp.some(e => e.tipo === 'link');
    m.whatsapp = ev.whatsapp.length > 0;
    m.prices = ev.precios.length > 0;
    m.preciosEnImagen = !m.prices && ev.preciosImagen.length > 0;
    m.bookingVia = ev.reserva[0]?.muestra || '';
    m.bookingEngine = !!m.bookingVia;
    m.emails = [...new Set((textoTodo + ' ' + linksTodo.join(' ')).match(/[\w.+-]+@[\w-]+\.[\w.]+/g) || [])];
    m.phones = [...new Set((textoTodo.match(/(?:\+?54\s?9?\s?)?\(?0?\d{2,4}\)?[\s-]?(?:15[\s-]?)?\d{2,4}[\s-]?\d{4}/g) || []).map(x => x.trim()))].slice(0, 6);
    await page.screenshot({ path: join(capDir, s.slug + '-compu.jpg'), quality: 70, type: 'jpeg', timeout: 15000 });
  } catch (e) {
    m.error = String(e.message || e).split('\n')[0];
  }
  await ctx.close().catch(() => {});
  if (m.error) return m;

  // Celular: ¿la página entra en 390 px sin scroll horizontal?
  const mctx = await nuevoContexto(browser, { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1, ignoreHTTPSErrors: true });
  ctxs.push(mctx);
  const mp = await mctx.newPage();
  try {
    await mp.goto(m.finalUrl, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await mp.waitForLoadState('load', { timeout: 8000 }).catch(() => {});
    await mp.waitForTimeout(1500);
    const r = await conTope(mp.evaluate(() => ({
      sw: document.documentElement.scrollWidth, vw: window.innerWidth,
      vp: !!document.querySelector('meta[name=viewport]'),
      small: [...document.querySelectorAll('p,li,td,span,a')].slice(0, 300)
        .filter(e => e.innerText?.trim().length > 20 && parseFloat(getComputedStyle(e).fontSize) < 12).length,
    })), T_LECTURA, 'lectura trabada en celular');
    m.mobileFriendly = r.vp && r.sw <= r.vw + 8 && r.small < 15;
    await mp.screenshot({ path: join(capDir, s.slug + '-celular.jpg'), quality: 70, type: 'jpeg', timeout: 15000 });
  } catch (e) { m.mobileError = String(e.message || e).split('\n')[0]; }
  await mctx.close().catch(() => {});
  return m;
}

// Contexto con tope por acción y sin descargar videos ni audio (no se miran y son lo más pesado).
async function nuevoContexto(browser, opciones) {
  const ctx = await browser.newContext(opciones);
  ctx.setDefaultTimeout(T_ACCION); ctx.setDefaultNavigationTimeout(30000);
  await ctx.route('**/*', r => ['media'].includes(r.request().resourceType()) || /\.(mp4|webm|mov|m4v|mp3)(\?|$)/i.test(r.request().url()) ? r.abort() : r.continue());
  return ctx;
}

// Un sitio con tope total: si se pasa, se cierran sus ventanas (eso destraba a Playwright) y queda como error.
let ctxs = [];
async function auditarConTope(browser, s) {
  const propios = ctxs = [];
  let timer;
  const tope = new Promise(res => { timer = setTimeout(() => res('tope'), T_SITIO); });
  const r = await Promise.race([auditar(browser, s).catch(e => ({ error: String(e.message || e).split('\n')[0] })), tope]);
  clearTimeout(timer);
  if (r !== 'tope') return r;
  await Promise.all(propios.map(c => c.close().catch(() => {})));
  return { url: s.web, error: `se trabó más de ${T_SITIO / 1000} s (la web anda lenta o algo de la página no termina de cargar)`, paginasRevisadas: [], evidencia: { whatsapp: [], precios: [], preciosImagen: [], reserva: [] }, videos: [], mapas: [], ubicacion: null, emails: [], phones: [] };
}

const pendientes = repuntuar ? [] : sitios.filter(s => (!solo || solo.has(s.slug)) && (rehacer || solo || !existsSync(join(auditDir, s.slug + '.json'))));
if (solo) for (const x of solo) if (!sitios.some(s => s.slug === x)) console.log(`⚠ "${x}" no está en data/relevamiento/sitios.csv`);
process.on('unhandledRejection', () => {}); // promesas de un sitio cortado por tope que fallan al cerrar sus ventanas
const browser = pendientes.length ? await (await import('playwright')).chromium.launch() : null;
if (pendientes.length) console.log(`Auditando ${pendientes.length} sitio${pendientes.length === 1 ? '' : 's'}, ${Math.min(PARALELO, pendientes.length)} a la vez (tope ${T_SITIO / 1000} s por sitio)…`);
let hechos = 0;
// Cada "carril" toma el próximo sitio de la cola. Los contextos son por sitio, así que no se pisan.
async function carril() {
  for (let s; (s = pendientes.shift());) {
    const t0 = Date.now();
    const m = await auditarConTope(browser, s);
    const r = m.error ? { puntaje: null, prioridad: '?', problemas: ['No cargó: ' + m.error], mejoras: [], reglas: [] } : score(m);
    writeJSON(join(auditDir, s.slug + '.json'), { ...s, fecha: new Date().toISOString().slice(0, 10), metricas: m, ...r });
    const extra = [m.videos?.length && 'video', m.ubicacion && 'ubicación'].filter(Boolean).join(', ');
    console.log(`[${++hechos}] ${s.alojamiento} (${s.web}) ${m.error ? '✗ ' + m.error : `→ ${r.puntaje} (${r.prioridad})`}${extra ? ' · ' + extra : ''} · ${Math.round((Date.now() - t0) / 1000)} s`);
  }
}
await Promise.all(Array.from({ length: Math.min(PARALELO, pendientes.length) }, carril));
await browser?.close();

// Armar candidatos.csv conservando lo que se marcó a mano
const csvPath = join(ROOT, 'data/candidatos.csv');
const previo = existsSync(csvPath) ? Object.fromEntries(parseCSV(readFileSync(csvPath, 'utf8')).map(r => [r.slug, r])) : {};
const COLS = ['prioridad', 'puntaje', 'seleccionado', 'estado', 'localidad', 'alojamiento', 'web', 'problemas', 'mejoras',
  'contacto_en_web', 'reserva_online', 'reserva_detalle', 'reserva_revisada', 'whatsapp', 'precios', 'email', 'telefono', 'notas', 'auditado', 'paginas_revisadas', 'video', 'ubicacion', 'slug'];
const SI = v => /^s[ií]$/i.test(v || ''), NO = v => /^no$/i.test(v || '');
const filas = sitios.map(s => {
  const a = readJSON(join(auditDir, s.slug + '.json'), null);
  const p = previo[s.slug] || {};
  // Sin auditoría (todavía no se corrió o se borró para rehacerla): si ya avanzó en el workflow, la fila se
  // conserva tal cual para no perder su estado (el visor la necesita); si no, aparece cuando se audite.
  if (!a) return p.estado && !['Auditado', 'Medido'].includes(p.estado) ? { ...p, slug: s.slug } : null;
  const m = a.metricas;
  // Se repuntúa siempre con las reglas actuales y con lo que el auditor confirmó a mano en reserva_revisada.
  m.reservaRevisada = SI(p.reserva_revisada) ? true : NO(p.reserva_revisada) ? false : undefined;
  if (!m.error) {
    const r = score(m);
    if (r.puntaje !== a.puntaje || r.reglas.join() !== (a.reglas || []).join()) {
      const { reservaRevisada, ...metricas } = m;
      writeJSON(join(auditDir, s.slug + '.json'), { ...a, metricas, ...r });
    }
    Object.assign(a, r);
  }
  const conReserva = !m.error && reservaOnline(m);
  return {
    prioridad: a.prioridad, puntaje: a.puntaje ?? '', slug: s.slug, localidad: s.localidad, alojamiento: s.alojamiento, web: m.finalUrl || s.web,
    problemas: a.problemas.join('; '), mejoras: a.mejoras.join('; '),
    contacto_en_web: [m.whatsapp && 'WhatsApp', m.emails.length && 'email', m.phones.length && 'teléfono'].filter(Boolean).join(', ') || 'ninguno visible',
    reserva_online: m.error ? '' : conReserva ? 'Sí' : 'No',
    reserva_detalle: [m.bookingVia && 'motor: ' + m.bookingVia, ...(m.bookingHints || [])].filter(Boolean).join('; '),
    reserva_revisada: p.reserva_revisada || '',
    whatsapp: m.whatsapp ? (m.whatsappLink === false ? 'Escrito, sin botón' : 'Sí') : 'No',
    precios: m.error ? '' : m.prices ? 'Sí' : m.preciosEnImagen ? 'En imagen' : 'No',
    paginas_revisadas: (m.paginasRevisadas || []).length || '',
    video: m.error || !m.videos ? '' : m.videos.length ? 'Sí' : 'No', // vacío = auditado antes de medir videos
    ubicacion: !m.ubicacion ? '' : m.ubicacion.lat != null ? `${m.ubicacion.lat},${m.ubicacion.lng}${m.ubicacion.lugar ? ' (' + m.ubicacion.lugar + ')' : ''}` : m.ubicacion.busqueda || m.ubicacion.url,
    email: s.email || m.emails[0] || '', telefono: s.telefono || m.phones[0] || '',
    seleccionado: p.seleccionado || '', estado: p.estado || 'Medido', notas: p.notas || '', auditado: a.fecha,
  };
}).filter(Boolean);
// Orden: prioridad, puntaje desc; a igual puntaje primero las SIN reserva online (Marian: todavía no hay backend de reservas)
filas.sort((a, b) => (a.prioridad || 'Z').localeCompare(b.prioridad || 'Z') || (b.puntaje || 0) - (a.puntaje || 0)
  || a.reserva_online.localeCompare(b.reserva_online));
writeFileSync(csvPath, toCSV(filas, COLS));
console.log(`✓ data/candidatos.csv (${filas.length} sitios; A: ${filas.filter(f => f.prioridad === 'A').length})`);
