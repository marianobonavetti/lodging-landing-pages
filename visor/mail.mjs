// Mail de diagnóstico + demo dentro del visor: leer/editar data/prospectos/<slug>/mail.md (lo escribe el agente
// redactor), sacar la captura de la demo en celular y armar el mensaje (texto casi plano + una imagen-link a la demo).
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, readJSON } from '../scripts/lib/util.mjs';
import { revisarAfirmaciones } from '../scripts/lib/afirmaciones.mjs';

const dir = slug => join(ROOT, 'data/prospectos', slug);
export const rutaMail = slug => `data/prospectos/${slug}/mail.md`;
export const rutaCaptura = slug => `data/prospectos/${slug}/demo-celular.jpg`;

// ---------- mail.md ----------
// Formato: frontmatter (prospecto, para, demo, estado, fecha) + "Asunto: …" + cuerpo en texto plano.
// Acepta también el formato viejo ("**Asunto:** …", negritas, pie con <small>) y lo pasa a texto plano.
export function leer(slug) {
  const p = join(ROOT, rutaMail(slug));
  if (!existsSync(p)) return null;
  const txt = readFileSync(p, 'utf8');
  const m = txt.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  const meta = {}, orden = [];
  if (m) for (const l of m[1].split('\n')) { const k = l.match(/^(\w+):\s*(.*)$/); if (k) { meta[k[1]] = k[2].trim(); orden.push(k[1]); } }
  let cuerpo = (m ? m[2] : txt).replace(/\r/g, '');
  let asunto = '';
  cuerpo = cuerpo.replace(/^\s*(?:\*\*)?Asunto:?(?:\*\*)?:?\s*(.+)\n/i, (_, a) => { asunto = a.replace(/\*\*/g, '').trim(); return ''; });
  return { meta, orden, asunto, cuerpo: aTextoPlano(cuerpo) };
}
export function aTextoPlano(s) {
  return s.replace(/<\/?small>/gi, '').replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '')
    .replace(/\*\*(.+?)\*\*/g, '$1').replace(/__(.+?)__/g, '$1').replace(/\[([^\]]+)\]\((https?:[^)]+)\)/g, '$2')
    .replace(/^\s*-{3,}\s*$/gm, '').replace(/\n{3,}/g, '\n\n').trim();
}
export function guardar(slug, { para, asunto, cuerpo }) {
  const actual = leer(slug) || { meta: { prospecto: slug }, orden: ['prospecto'] };
  const meta = { ...actual.meta, para: (para || '').trim() };
  const orden = [...new Set([...actual.orden, 'para'])];
  const fm = orden.map(k => `${k}: ${meta[k] ?? ''}`).join('\n');
  writeFileSync(join(ROOT, rutaMail(slug)), `---\n${fm}\n---\n\nAsunto: ${String(asunto || '').trim()}\n\n${aTextoPlano(String(cuerpo || '')).trim()}\n`);
}

// Emails posibles del prospecto: el del mail.md primero, después los de su web (source.json) y candidatos.csv.
export function emails(slug, fila) {
  const m = leer(slug), src = readJSON(join(dir(slug), 'source.json'), null);
  const todos = [m?.meta.para, ...(src?.contactos?.emails || []), ...String(fila?.email || '').split(/[\s,;/]+/)]
    .map(e => String(e || '').trim().toLowerCase()).filter(e => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e));
  return [...new Set(todos)];
}

// ---------- Reglas anti-spam (avisos, no bloquean) ----------
const PALABRAS = ['gratis', 'gratuito', 'gratuita', 'oferta', 'promo', 'promoción', 'descuento', 'oportunidad única', 'urgente', 'ganá', 'gana dinero', 'sin costo', 'imperdible', '100%', 'garantizado', 'click aquí', 'hacé click', 'clic aquí'];
// Con slug, además cruza lo que el mail dice de su web con source.json y la auditoría (avisos "revisar": se muestran, no frenan el borrador).
export function revisar({ para, asunto, cuerpo }, demo, slug) {
  const avisos = slug ? revisarAfirmaciones(slug, `${asunto}\n${cuerpo}`) : [], t = `${asunto}\n${cuerpo}`.toLowerCase();
  if (!para) avisos.push({ grave: true, t: 'Falta el email del prospecto: no está en su web ni en candidatos.csv. Conseguilo (Facebook, Google Maps) y escribilo en "Para".' });
  else if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(para)) avisos.push({ grave: true, t: `"${para}" no parece un email.` });
  if (!asunto) avisos.push({ grave: true, t: 'Falta el asunto.' });
  const malas = PALABRAS.filter(p => new RegExp(`(^|[^\\p{L}])${p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^\\p{L}]|$)`, 'u').test(t));
  if (malas.length) avisos.push({ t: `Palabras que suelen mandar a spam: ${malas.map(p => `"${p}"`).join(', ')}.` });
  const links = [...new Set(cuerpo.match(/https?:\/\/[^\s)>"]+/g) || [])];
  if (!links.length) avisos.push({ grave: true, t: 'No tiene el link de la demo.' });
  else if (links.length > 1) avisos.push({ t: `Tiene ${links.length} links distintos: mejor uno solo (la demo).` });
  else if (demo && links[0].replace(/\/$/, '') !== demo.replace(/\/$/, '')) avisos.push({ t: `El link (${links[0]}) no es el de la demo publicada (${demo}).` });
  if (!/no (te|les|le) (escribo|escribimos|molesto|molestamos|vuelvo a escribir|volvemos a escribir)|no (te|les) (mando|mandamos) más|darse de baja|dar de baja/i.test(cuerpo))
    avisos.push({ t: 'Falta la línea de baja, por ejemplo: "Si no les interesa, avísennos y no les escribimos más."' });
  if (!/\?/.test(cuerpo.split('\n').filter(l => l.trim()).slice(-6).join(' '))) avisos.push({ t: 'Conviene cerrar con una pregunta simple.' });
  if (/!{2,}|\b[A-ZÁÉÍÓÚÑ]{6,}\b/.test(`${asunto}\n${cuerpo}`)) avisos.push({ t: 'Evitá MAYÚSCULAS y signos de exclamación repetidos.' });
  const palabras = cuerpo.split(/\s+/).filter(Boolean).length;
  if (palabras > 150) avisos.push({ t: `Es largo (${palabras} palabras): mejor menos de 120.` });
  return avisos;
}

// ---------- Captura de la demo en celular ----------
// La saca de la demo publicada (lo que va a ver el dueño); si no carga, de la copia local en sites/<slug>/.
export async function capturar(slug, demo) {
  let chromium;
  try { ({ chromium } = await import('playwright')); }
  catch { throw new Error('Falta Playwright para sacar la captura: corré `npm install` en la carpeta del repo.'); }
  const navegador = await chromium.launch();
  try {
    const nueva = () => navegador.newPage({ viewport: { width: 375, height: 720 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    const local = join(ROOT, 'sites', slug, 'index.html');
    let pag = await nueva();
    try { await pag.goto(demo, { waitUntil: 'networkidle', timeout: 30000 }); }
    catch (err) {
      if (!existsSync(local)) throw new Error(`No pude abrir la demo (${demo}) para la captura: ${err.message.split('\n')[0]}`);
      await pag.close(); pag = await nueva();
      await pag.goto('file://' + local, { waitUntil: 'load', timeout: 30000 });
    }
    await pag.waitForTimeout(800);
    await pag.screenshot({ path: join(ROOT, rutaCaptura(slug)), type: 'jpeg', quality: 72 });
  } finally { await navegador.close(); }
}

// ---------- Mensaje MIME (texto + HTML mínimo + imagen embebida) ----------
const escHTML = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const encabezado = s => /^[\x20-\x7e]*$/.test(s) ? s : `=?UTF-8?B?${Buffer.from(s).toString('base64')}?=`;
const b64 = buf => Buffer.from(buf).toString('base64').replace(/.{76}/g, '$&\r\n');
const direccion = (nombre, email) => nombre ? `${encabezado(nombre.replace(/"/g, ''))} <${email}>` : email;

// HTML lo más parecido a un mail escrito a mano: párrafos, links clickeables y la captura (linkeada a la demo)
// justo después del párrafo que tiene el link.
function aHTML(cuerpo, demo, cidCaptura, firma) {
  let imagenPuesta = false;
  const img = `<a href="${escHTML(demo || '')}"><img src="cid:${cidCaptura}" alt="Así se ve la demo en el celular" width="260" style="border:1px solid #ddd;border-radius:8px"></a>`;
  const parrafos = cuerpo.split(/\n{2,}/).map(p => {
    let h = escHTML(p).replace(/https?:\/\/[^\s<]+/g, u => `<a href="${u}">${u}</a>`).replace(/\n/g, '<br>');
    if (cidCaptura && !imagenPuesta && demo && p.includes(demo.replace(/\/$/, ''))) { imagenPuesta = true; h += '<br><br>' + img; }
    return h;
  });
  if (cidCaptura && !imagenPuesta && demo) parrafos.push(img);
  return `<div dir="ltr">${parrafos.join('<br><br>')}${firma ? `<br><br><div class="gmail_signature">${firma}</div>` : ''}</div>`;
}
// La firma de Gmail trae el logo como data: URI. Gmail no las muestra y al guardar el borrador las pasa a
// adjuntos con Content-ID propios, que llegaron a pisar la captura (se veía el logo en su lugar).
// Por eso cada imagen data: de la firma va como parte inline propia, con un Content-ID único.
function separarImagenesFirma(firma, sufijo) {
  const partes = [];
  const html = String(firma || '').replace(/src=(["'])data:(image\/[\w.+-]+);base64,([^"']+)\1/gi, (_, q, tipo, datos) => {
    const n = partes.length + 1, ext = tipo.split('/')[1].replace('jpeg', 'jpg').replace(/\W.*/, '');
    const cid = `firma-${n}.${sufijo}@aurabit`;
    partes.push({ cid, tipo, nombre: `firma-${n}.${ext}`, datos: Buffer.from(datos.replace(/\s+/g, ''), 'base64') });
    return `src=${q}cid:${cid}${q}`;
  });
  return { html, partes };
}
export function armarMIME({ de, para, replyTo, asunto, cuerpo, demo, imagen, firma }) {
  const sufijo = Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const sep1 = 'rel_' + sufijo, sep2 = 'alt_' + sufijo;
  const sig = separarImagenesFirma(firma, sufijo);
  const textoFirma = firma ? '\n\n-- \n' + aTextoPlano(sig.html.replace(/<\/(div|p)>/gi, '\n')) : '';
  const inline = [
    ...(imagen ? [{ cid: `captura-demo.${sufijo}@aurabit`, tipo: 'image/jpeg', nombre: 'demo-celular.jpg', datos: imagen }] : []),
    ...sig.partes,
  ];
  const alt = [
    `--${sep2}`, 'Content-Type: text/plain; charset="UTF-8"', 'Content-Transfer-Encoding: base64', '', b64(cuerpo + textoFirma),
    `--${sep2}`, 'Content-Type: text/html; charset="UTF-8"', 'Content-Transfer-Encoding: base64', '', b64(aHTML(cuerpo, demo, imagen ? inline[0].cid : null, sig.html)),
    `--${sep2}--`,
  ];
  const cab = [`From: ${direccion(de.nombre, de.email)}`, `To: ${para}`, replyTo ? `Reply-To: ${replyTo}` : null, `Subject: ${encabezado(asunto)}`, 'MIME-Version: 1.0'].filter(Boolean);
  const partes = inline.length ? [
    ...cab, `Content-Type: multipart/related; boundary="${sep1}"`, '',
    `--${sep1}`, `Content-Type: multipart/alternative; boundary="${sep2}"`, '', ...alt,
    ...inline.flatMap(p => [`--${sep1}`, `Content-Type: ${p.tipo}; name="${p.nombre}"`, 'Content-Transfer-Encoding: base64', `Content-ID: <${p.cid}>`,
      `X-Attachment-Id: ${p.cid.split('@')[0]}`, `Content-Disposition: inline; filename="${p.nombre}"`, '', b64(p.datos)]),
    `--${sep1}--`,
  ] : [...cab, `Content-Type: multipart/alternative; boundary="${sep2}"`, '', ...alt];
  return Buffer.from(partes.join('\r\n')).toString('base64url');
}
