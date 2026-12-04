#!/usr/bin/env node
// Audita las webs de data/relevamiento/sitios.csv y arma data/candidatos.csv ordenado por puntaje.
// Uso: node scripts/audit.mjs [--solo <slug>] [--rehacer] [--repuntuar]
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

async function auditar(browser, s) {
  const url = /^https?:/.test(s.web) ? s.web : 'http://' + s.web;
  const m = { url, finalUrl: null, https: false, mobileFriendly: true, copyrightYear: null, oldTech: [],
    visibleErrors: [], whatsapp: false, prices: false, bookingEngine: false, bookingVia: '', bookingHints: [], bytes: 0, loadMs: 0,
    words: 0, images: 0, tablesLayout: 0, emails: [], phones: [], title: '', error: null };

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
    const html = await page.content();
    const info = await page.evaluate(() => {
      const text = document.body ? document.body.innerText : '';
      const robots = document.querySelector('meta[name=robots]')?.content || '';
      const tablesLayout = [...document.querySelectorAll('table')].filter(t => t.offsetWidth > 600 && t.querySelector('img')).length;
      const imgs = [...document.images].filter(i => i.naturalWidth >= 150).length;
      const hasViewport = !!document.querySelector('meta[name=viewport]');
      const reservaLinks = [...document.querySelectorAll('a[href]')]
        .filter(a => /reserv|disponib|booking|tarifas y fechas|buscar fecha/i.test(a.innerText + ' ' + a.href))
        .map(a => ({ text: a.innerText.trim().slice(0, 40), href: a.href }));
      return { text, robots, tablesLayout, imgs, hasViewport, title: document.title, reservaLinks,
        links: [...document.querySelectorAll('a[href]')].map(a => a.href) };
    });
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
    m.whatsapp = info.links.some(h => /wa\.me|api\.whatsapp|whatsapp:\/\//i.test(h));
    m.prices = /\$\s?\d{2,3}([.,]\d{3})+|\bARS\s?\d|\bUSD\s?\d|U\$S\s?\d|tarifa[s]?\s*(desde|:)\s*\$?\s?\d/i.test(info.text);
    m.bookingVia = BOOKING_NAME(html) || BOOKING_NAME(info.links.join(' '));
    m.bookingHints = [...new Set((info.text.match(new RegExp(BOOKING_HINT, 'gi')) || []).map(x => x.toLowerCase()))];
    // El motor suele estar en una subpágina ("Reservar" → /reservas/): se abre la primera del mismo sitio
    // y se mira adónde termina (a veces redirige a WhatsApp o a un formulario, eso no es motor).
    const sub = !m.bookingVia && info.reservaLinks.find(l => new URL(l.href).hostname === new URL(m.finalUrl).hostname && l.href !== m.finalUrl);
    if (sub) {
      try {
        const sp = await ctx.newPage();
        await sp.goto(sub.href, { waitUntil: 'load', timeout: 30000 });
        await sp.waitForTimeout(1500);
        const shtml = await sp.content();
        const frames = sp.frames().map(f => f.url()).join(' ');
        m.bookingVia = BOOKING_NAME(shtml) || BOOKING_NAME(frames) || BOOKING_NAME(sp.url());
        if (/wa\.me|whatsapp/i.test(sp.url())) m.bookingHints.push(`"${sub.text}" lleva a WhatsApp`);
        await sp.close();
      } catch {}
    }
    m.bookingEngine = !!m.bookingVia;
    m.emails = [...new Set((info.text + ' ' + info.links.join(' ')).match(/[\w.+-]+@[\w-]+\.[\w.]+/g) || [])];
    m.phones = [...new Set((info.text.match(/(?:\+?54\s?9?\s?)?\(?0?\d{2,4}\)?[\s-]?(?:15[\s-]?)?\d{2,4}[\s-]?\d{4}/g) || []).map(x => x.trim()))].slice(0, 6);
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
  'contacto_en_web', 'reserva_online', 'reserva_detalle', 'reserva_revisada', 'whatsapp', 'email', 'telefono', 'notas', 'auditado', 'slug'];
const SI = v => /^s[ií]$/i.test(v || ''), NO = v => /^no$/i.test(v || '');
const filas = sitios.map(s => {
  const a = readJSON(join(auditDir, s.slug + '.json'), null);
  const p = previo[s.slug] || {};
  if (!a) return null;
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
    whatsapp: m.whatsapp ? 'Sí' : 'No',
    email: s.email || m.emails[0] || '', telefono: s.telefono || m.phones[0] || '',
    seleccionado: p.seleccionado || '', estado: p.estado || 'Auditado', notas: p.notas || '', auditado: a.fecha,
  };
}).filter(Boolean);
// Orden: prioridad, puntaje desc; a igual puntaje primero las SIN reserva online (Marian: todavía no hay backend de reservas)
filas.sort((a, b) => (a.prioridad || 'Z').localeCompare(b.prioridad || 'Z') || (b.puntaje || 0) - (a.puntaje || 0)
  || a.reserva_online.localeCompare(b.reserva_online));
writeFileSync(csvPath, toCSV(filas, COLS));
console.log(`✓ data/candidatos.csv (${filas.length} sitios; A: ${filas.filter(f => f.prioridad === 'A').length})`);
