#!/usr/bin/env node
// Extrae TODO el contenido de la web actual de un prospecto: textos por página, contactos, precios, fotos.
// Uso: node scripts/extract.mjs <slug> [url] [--max 25]
//   Si no se pasa url, la toma de data/candidatos.csv.
// Salida: data/prospectos/<slug>/source.json y data/prospectos/<slug>/fotos-originales/
// source.json es la "fuente de verdad" contra la que verify.mjs compara la landing nueva.
import { chromium } from 'playwright';
import { readFileSync, mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { join, extname } from 'node:path';
import { createHash } from 'node:crypto';
import { ROOT, parseCSV, writeJSON } from './lib/util.mjs';

const [slug, urlArg] = process.argv.slice(2).filter(a => !a.startsWith('--'));
const max = process.argv.includes('--max') ? +process.argv[process.argv.indexOf('--max') + 1] : 25;
if (!slug) { console.error('Uso: node scripts/extract.mjs <slug> [url]'); process.exit(1); }
let start = urlArg;
if (!start) {
  const c = parseCSV(readFileSync(join(ROOT, 'data/candidatos.csv'), 'utf8')).find(r => r.slug === slug);
  if (!c) { console.error('No está en data/candidatos.csv: ' + slug); process.exit(1); }
  start = c.web;
}
if (!/^https?:/.test(start)) start = 'http://' + start;

const dir = join(ROOT, 'data/prospectos', slug);
const fotosDir = join(dir, 'fotos-originales');
mkdirSync(fotosDir, { recursive: true });

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, ignoreHTTPSErrors: true });
const page = await ctx.newPage();
const host = new URL(start).hostname.replace(/^www\./, '');
const sameSite = u => { try { const x = new URL(u); return x.hostname.replace(/^www\./, '') === host; } catch { return false; } };
const SKIP = /\.(pdf|jpe?g|png|gif|webp|zip|doc|xls|mp4|mp3)(\?|$)|^mailto:|^tel:|^javascript:/i;

const cola = [start], vistas = new Set(), paginas = [], imagenes = new Map(), links = new Set();
while (cola.length && paginas.length < max) {
  const url = cola.shift().split('#')[0];
  if (vistas.has(url)) continue; vistas.add(url);
  try {
    await page.goto(url, { waitUntil: 'load', timeout: 45000 });
    await page.waitForTimeout(1500);
    // scroll para disparar lazy-load
    await page.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 700) { window.scrollTo(0, y); await new Promise(r => setTimeout(r, 120)); } });
    const d = await page.evaluate(() => ({
      titulo: document.title,
      descripcion: document.querySelector('meta[name=description]')?.content || '',
      texto: document.body.innerText,
      // también texto de iframes/alt que no sale en innerText
      alts: [...document.images].map(i => i.alt).filter(Boolean),
      links: [...document.querySelectorAll('a[href]')].map(a => a.href),
      imgs: [...document.images].map(i => ({ src: i.currentSrc || i.src, w: i.naturalWidth, h: i.naturalHeight, alt: i.alt }))
        .concat([...document.querySelectorAll('*')].slice(0, 3000).map(e => getComputedStyle(e).backgroundImage)
          .filter(b => b && b.startsWith('url(')).map(b => ({ src: b.slice(5, -2), w: 0, h: 0, alt: '' }))),
      mapa: [...document.querySelectorAll('iframe')].map(f => f.src).filter(s => /google\.[^/]+\/maps|maps\.google/.test(s)),
    }));
    paginas.push({ url: page.url(), titulo: d.titulo, descripcion: d.descripcion, texto: d.texto, alts: d.alts, mapa: d.mapa });
    for (const l of d.links) { links.add(l); if (sameSite(l) && !SKIP.test(l) && !vistas.has(l.split('#')[0])) cola.push(l); }
    for (const i of d.imgs) if (i.src && !imagenes.has(i.src)) imagenes.set(i.src, { ...i, pagina: page.url() });
    console.log('  página', paginas.length, page.url());
  } catch (e) { console.warn('  ✗', url, String(e.message).split('\n')[0]); }
}

// Descargar imágenes (se descartan íconos chicos)
const fotos = [];
for (const [src, i] of imagenes) {
  if (!/^https?:/.test(src) || (i.w && i.w < 200)) continue;
  try {
    const r = await ctx.request.get(src, { timeout: 30000 });
    if (!r.ok()) continue;
    const buf = await r.body();
    if (buf.length < 8000) continue; // íconos, separadores
    const ext = (extname(new URL(src).pathname).toLowerCase().match(/\.(jpe?g|png|gif|webp)$/) || ['.jpg'])[0];
    const name = createHash('sha1').update(buf).digest('hex').slice(0, 10) + ext;
    if (!fotos.some(f => f.archivo === name)) { writeFileSync(join(fotosDir, name), buf); fotos.push({ archivo: name, src, ancho: i.w, alto: i.h, alt: i.alt, pagina: i.pagina, bytes: buf.length }); }
  } catch {}
}
await browser.close();

const todo = paginas.map(p => p.texto).join('\n') + ' ' + [...links].join(' ');
const uniq = a => [...new Set(a)];
const source = {
  slug, url: start, fecha: new Date().toISOString().slice(0, 10),
  contactos: {
    emails: uniq((todo.match(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g) || []).map(e => e.toLowerCase())),
    telefonos: uniq((todo.match(/(?:\+?54\s?9?\s?)?\(?0?\d{2,4}\)?[\s-]?(?:15[\s-]?)?\d{2,4}[\s-]?\d{4}/g) || []).map(x => x.trim())),
    // Links wa.me y también números escritos como texto ("wapp +54 9 2477 565869"): el mail no puede decir que no tienen WhatsApp.
    whatsapp: uniq([...links].filter(l => /wa\.me|whatsapp/i.test(l)).map(l => (l.match(/(?:wa\.me\/|phone=)(\d+)/) || [])[1]).filter(Boolean)
      .concat([...todo.matchAll(/(?:whats\s?app|whatsap|wapp|wpp|wsp)\W{0,20}(\+?\d[\d\s().-]{7,}\d)/gi)].map(x => x[1].replace(/\D/g, '')))),
    redes: uniq([...links].filter(l => /instagram\.com|facebook\.com|tripadvisor|booking\.com|airbnb/i.test(l))),
    mapas: uniq(paginas.flatMap(p => p.mapa)),
  },
  precios: uniq(todo.match(/(?:\$|ARS|USD|U\$S)\s?\d{1,3}(?:[.,]\d{3})+(?:[.,]\d{2})?|(?:\$|ARS|USD|U\$S)\s?\d{2,7}/g) || []),
  paginas,
  fotos,
};
writeJSON(join(dir, 'source.json'), source);
console.log(`✓ data/prospectos/${slug}/source.json: ${paginas.length} páginas, ${fotos.length} fotos, ` +
  `${source.contactos.emails.length} emails, ${source.contactos.telefonos.length} teléfonos, ${source.precios.length} precios`);
