#!/usr/bin/env node
// Audita las webs de data/relevamiento/sitios.csv y arma data/candidatos.csv ordenado por puntaje.
// Uso: node scripts/audit.mjs [--solo <slug>] [--rehacer] [--repuntuar]
//   Mira la portada y hasta 8 secciones del menú del mismo sitio (tarifas, promociones, contacto, reservas, unidades…)
//   y guarda en metricas.evidencia en qué URL encontró WhatsApp, precios y reserva (metricas.paginasRevisadas).
//   Sin --rehacer, salta los sitios que ya tienen data/auditoria/<slug>.json.
//   --repuntuar: no abre ninguna web; recalcula puntajes con las métricas guardadas (sirve cuando cambian las reglas).
// Conserva las columnas que se completan a mano en candidatos.csv: seleccionado, estado, notas, reserva_revisada.
// playwright se carga solo si hay que abrir webs (--repuntuar no lo necesita)
import { readFileSync, existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { writeFileSync } from 'node:fs';
import { ROOT, slugify, parseCSV, toCSV, readJSON, writeJSON } from './lib/util.mjs';
import { score, reservaOnline } from './lib/score.mjs';

const args = process.argv.slice(2);
const solo = args.includes('--solo') ? args[args.indexOf('--solo') + 1] : null;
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
const BOOKING = /octorate|reservadirecto|todoalojamiento|cloudbeds|sirvoy|beds24|motor-?de-?reservas|checkfront|hotelrunner|wubook|bookingengine|simplebooking|mirai\.com|fnsrooms|lodgify|smoobu|hostaway|guesty|avirato|roomcloud|hotelinking|motopress-hotel-booking|mphb-|vikbooking|hbook|wpbs-|booking-calendar|wpbc_|calendario de disponibilidad/i;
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

// Texto, links y HTML de una página, incluidos sus frames (las webs viejas con <frameset> no tienen nada en el documento principal).
async function leerPagina(page) {
  const partes = [];
  for (const f of page.frames()) {
    try {
      partes.push(await f.evaluate(() => {
        const a = [...document.querySelectorAll('a[href]')];
        const nav = a.filter(x => x.closest('nav,header,menu,[class*=menu],[id*=menu],[class*=nav],[id*=nav]'));
        return {
          text: document.body ? document.body.innerText : '', html: document.documentElement.outerHTML,
          robots: document.querySelector('meta[name=robots]')?.content || '',
          tablesLayout: [...document.querySelectorAll('table')].filter(t => t.offsetWidth > 600 && t.querySelector('img')).length,
          imgs: [...document.images].filter(i => i.naturalWidth >= 150).length,
          imgTarifas: [...document.images].map(i => `${i.alt} ${i.src}`).concat(a.filter(x => /\.(jpe?g|png|gif|webp|pdf)(\?|$)/i.test(x.href)).map(x => `${x.innerText} ${x.href}`)),
          links: a.map(x => ({ text: x.innerText.trim().slice(0, 40), href: x.href, nav: nav.includes(x) })),
          title: document.title,
        };
      }));
    } catch {}
  }
  const p0 = partes[0] || { text: '', html: '', robots: '', tablesLayout: 0, imgs: 0, imgTarifas: [], links: [], title: '' };
  return {
    text: partes.map(p => p.text).join('\n'), html: partes.map(p => p.html).join('\n'), robots: p0.robots, title: p0.title,
    tablesLayout: partes.reduce((n, p) => n + p.tablesLayout, 0), imgs: partes.reduce((n, p) => n + p.imgs, 0),
    imgTarifas: partes.flatMap(p => p.imgTarifas), links: partes.flatMap(p => p.links),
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
    paginasRevisadas: [], evidencia: { whatsapp: [], precios: [], preciosImagen: [], reserva: [] } };

  // Escritorio
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, ignoreHTTPSErrors: true });
  const page = await ctx.newPage();
  page.on('response', async r => { try { const b = await r.body(); m.bytes += b.length; } catch {} });
  const t0 = Date.now();
  try {
    const resp = await page.goto(url, { waitUntil: 'load', timeout: 45000 });
    m.loadMs = Date.now() - t0;
    await page.waitForTimeout(2500); // animaciones de entrada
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
        await sp.goto(c.u, { waitUntil: 'load', timeout: 30000 });
        await sp.waitForTimeout(1200);
        const si = await leerPagina(sp);
        m.paginasRevisadas.push(sp.url());
        buscarEvidencia(m, sp.url(), si, sp.frames().map(f => f.url()).join(' ') + ' ' + sp.url());
        // "Reservar" que termina en WhatsApp o en un formulario no es motor.
        if (/reserv|disponib/i.test(c.text + ' ' + c.u) && /wa\.me|whatsapp/i.test(sp.url())) m.bookingHints.push(`"${c.text}" lleva a WhatsApp`);
        for (const h of si.text.match(new RegExp(BOOKING_HINT, 'gi')) || []) if (!m.bookingHints.includes(h.toLowerCase())) m.bookingHints.push(h.toLowerCase());
        textoTodo += '\n' + si.text; linksTodo = linksTodo.concat(si.links.map(l => l.href));
        await sp.close();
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
    await page.screenshot({ path: join(capDir, s.slug + '-compu.jpg'), quality: 70, type: 'jpeg' });
  } catch (e) {
    m.error = String(e.message || e).split('\n')[0];
  }
  await ctx.close();
  if (m.error) return m;

  // Celular: ¿la página entra en 390 px sin scroll horizontal?
  const mctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1, ignoreHTTPSErrors: true });
  const mp = await mctx.newPage();
  try {
    await mp.goto(m.finalUrl, { waitUntil: 'load', timeout: 45000 });
    await mp.waitForTimeout(2000);
    const r = await mp.evaluate(() => ({
      sw: document.documentElement.scrollWidth, vw: window.innerWidth,
      vp: !!document.querySelector('meta[name=viewport]'),
      small: [...document.querySelectorAll('p,li,td,span,a')].slice(0, 300)
        .filter(e => e.innerText?.trim().length > 20 && parseFloat(getComputedStyle(e).fontSize) < 12).length,
    }));
    m.mobileFriendly = r.vp && r.sw <= r.vw + 8 && r.small < 15;
    await mp.screenshot({ path: join(capDir, s.slug + '-celular.jpg'), quality: 70, type: 'jpeg' });
  } catch (e) { m.mobileError = String(e.message || e).split('\n')[0]; }
  await mctx.close();
  return m;
}

const browser = repuntuar ? null : await (await import('playwright')).chromium.launch();
for (const s of repuntuar ? [] : sitios) {
  if (solo && s.slug !== solo) continue;
  const out = join(auditDir, s.slug + '.json');
  if (existsSync(out) && !rehacer) continue;
  process.stdout.write(`… ${s.alojamiento} (${s.web}) `);
  const m = await auditar(browser, s);
  const r = m.error ? { puntaje: null, prioridad: '?', problemas: ['No cargó: ' + m.error], mejoras: [], reglas: [] } : score(m);
  writeJSON(out, { ...s, fecha: new Date().toISOString().slice(0, 10), metricas: m, ...r });
  console.log(m.error ? '✗ ' + m.error : `→ ${r.puntaje} (${r.prioridad})`);
}
await browser?.close();

// Armar candidatos.csv conservando lo que se marcó a mano
const csvPath = join(ROOT, 'data/candidatos.csv');
const previo = existsSync(csvPath) ? Object.fromEntries(parseCSV(readFileSync(csvPath, 'utf8')).map(r => [r.slug, r])) : {};
const COLS = ['prioridad', 'puntaje', 'seleccionado', 'estado', 'localidad', 'alojamiento', 'web', 'problemas', 'mejoras',
  'contacto_en_web', 'reserva_online', 'reserva_detalle', 'reserva_revisada', 'whatsapp', 'precios', 'email', 'telefono', 'notas', 'auditado', 'paginas_revisadas', 'slug'];
const SI = v => /^s[ií]$/i.test(v || ''), NO = v => /^no$/i.test(v || '');
const filas = sitios.map(s => {
  const a = readJSON(join(auditDir, s.slug + '.json'), null);
  const p = previo[s.slug] || {};
  // Sin auditoría (todavía no se corrió o se borró para rehacerla): si ya avanzó en el workflow, la fila se
  // conserva tal cual para no perder su estado (el visor la necesita); si no, aparece cuando se audite.
  if (!a) return p.estado && p.estado !== 'Auditado' ? { ...p, slug: s.slug } : null;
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
    email: s.email || m.emails[0] || '', telefono: s.telefono || m.phones[0] || '',
    seleccionado: p.seleccionado || '', estado: p.estado || 'Auditado', notas: p.notas || '', auditado: a.fecha,
  };
}).filter(Boolean);
// Orden: prioridad, puntaje desc; a igual puntaje primero las SIN reserva online (Marian: todavía no hay backend de reservas)
filas.sort((a, b) => (a.prioridad || 'Z').localeCompare(b.prioridad || 'Z') || (b.puntaje || 0) - (a.puntaje || 0)
  || a.reserva_online.localeCompare(b.reserva_online));
writeFileSync(csvPath, toCSV(filas, COLS));
console.log(`✓ data/candidatos.csv (${filas.length} sitios; A: ${filas.filter(f => f.prioridad === 'A').length})`);
