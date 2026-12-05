#!/usr/bin/env node
// Visor del workflow: web local para ver candidatos, lanzar ejecuciones y seguir cada paso.
// Uso: npm run visor            (abre http://localhost:4321)
//      npm run visor -- --simular   (Claude de mentira: para probar sin gastar nada ni tocar archivos)
import { createServer } from 'node:http';
import { readFileSync, existsSync, statSync, createReadStream } from 'node:fs';
import { join, normalize, extname, sep } from 'node:path';
import { exec } from 'node:child_process';
import { ROOT, readJSON } from '../scripts/lib/util.mjs';
import { CONFIG } from './config.mjs';
import { PASOS_PROSPECTO, TAREAS, pasoSugerido } from './workflow.mjs';
import * as M from './motor.mjs';
import * as S from './seguimiento.mjs';
import { sincronizar } from './git.mjs';
import * as G from './gmail.mjs';
import * as Mail from './mail.mjs';

if (process.argv.includes('--simular')) { M.setSimular(true); S.setSimulado(true); }
const PUB = join(ROOT, 'visor/public');
const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.md': 'text/plain; charset=utf-8', '.webp': 'image/webp', '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg', '.png': 'image/png', '.gif': 'image/gif', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.txt': 'text/plain; charset=utf-8' };

const json = (res, o, code = 200) => { res.writeHead(code, { 'content-type': TIPOS['.json'], 'cache-control': 'no-store' }); res.end(JSON.stringify(o)); };
const fallo = (res, err, code = 400) => json(res, { error: err.message || String(err) }, code);
async function cuerpo(req) { let s = ''; for await (const c of req) s += c; return s ? JSON.parse(s) : {}; }
function servir(res, base, rel) {
  let p = normalize(join(base, decodeURIComponent(rel)));
  if (!p.startsWith(base + sep) && p !== base) return fallo(res, 'Ruta no permitida', 403);
  if (existsSync(p) && statSync(p).isDirectory()) p = join(p, 'index.html');
  if (!existsSync(p)) return fallo(res, 'No existe', 404);
  res.writeHead(200, { 'content-type': TIPOS[extname(p).toLowerCase()] || 'application/octet-stream', 'cache-control': 'no-store' });
  createReadStream(p).pipe(res);
}
const existe = r => existsSync(join(ROOT, r));
// Resumen de una línea de verificacion.md: "Lista para publicar: 0 errores, 1 avisos".
function resumenVerif(slug) {
  const r = `data/prospectos/${slug}/verificacion.md`;
  if (!existe(r)) return null;
  const l = readFileSync(join(ROOT, r), 'utf8').split('\n').find(x => /\d+ errores/.test(x));
  if (!l) return { ok: null, texto: 'Ver informe' };
  const err = +(l.match(/(\d+) errores/) || [])[1] || 0, av = +(l.match(/(\d+) avisos?/) || [])[1] || 0;
  return { ok: err === 0, errores: err, avisos: av, texto: `${err ? 'Con errores' : 'Lista'}: ${err} ${err === 1 ? 'error' : 'errores'}, ${av} ${av === 1 ? 'aviso' : 'avisos'}` };
}

function candidatos() {
  const { fuente, filas } = M.leerCandidatos();
  const activas = new Map(M.enCurso().filter(e => e.slug).map(e => [e.slug, e]));
  const ultimas = new Map(); for (const e of M.listar().filter(e => e.slug).reverse()) ultimas.set(e.slug, e);
  return { fuente, filas: filas.map(r => {
    const slug = M.slugDe(r);
    const aud = existe(`data/auditoria/${slug}.json`) ? readJSON(join(ROOT, `data/auditoria/${slug}.json`), null) : null;
    const u = ultimas.get(slug);
    return { ...r, slug, sugerido: pasoSugerido(r.estado), wa: S.whatsappProspecto(slug, r.telefono),
      demo_publicada: S.demoPublicada(r, slug),
      archivos: { demo: existe(`sites/${slug}/index.html`), verificacion: existe(`data/prospectos/${slug}/verificacion.md`),
        mail: existe(`data/prospectos/${slug}/mail.md`), wiki: existe(`wiki/prospectos/${slug}.md`) },
      verif: resumenVerif(slug),
      auditoria: aud ? { error: aud.error || aud.metricas?.error || null } : null,
      ejecucion: activas.get(slug)?.id || null,
      ultima: u ? { id: u.id, estado: u.estado } : null };
  }) };
}

const clientes = new Set();
const enviar = (tipo, data) => { const s = `event: ${tipo}\ndata: ${JSON.stringify(data)}\n\n`; for (const c of clientes) c.write(s); };
M.eventos.on('ejecucion', e => enviar('ejecucion', e));
M.eventos.on('log', l => enviar('log', l));
M.eventos.on('borrada', id => enviar('borrada', id));
M.eventos.on('candidatos', () => enviar('candidatos', {}));

const server = createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  const ruta = url.pathname;
  try {
    if (req.method === 'GET' && ruta === '/api/estado') return json(res, {
      simulado: M.esSimulado(), paralelo: CONFIG.paralelo, raiz: ROOT,
      pasos: PASOS_PROSPECTO.map(({ id, nombre, icono, tipo, descripcion }) => ({ id, nombre, icono, tipo, descripcion })),
      tareas: Object.fromEntries(Object.entries(TAREAS).map(([k, t]) => [k, { nombre: t.nombre, icono: t.icono }])) });
    if (req.method === 'GET' && ruta === '/api/candidatos') return json(res, candidatos());
    let m;
    if (req.method === 'POST' && (m = ruta.match(/^\/api\/candidatos\/([\w-]+)$/))) {
      const b = await cuerpo(req);
      await M.actualizarCandidato(m[1], { seleccionado: b.seleccionado ? 'sí' : '' });
      return json(res, { ok: true });
    }
    if (req.method === 'GET' && ruta === '/api/seguimiento') {
      const { filas } = M.leerCandidatos();
      return json(res, { dias: S.DIAS_WHATSAPP, estados: S.ESTADOS, canales: S.CANALES, interes: S.INTERES, motivos: S.MOTIVOS, filas: S.listar(filas, M.slugDe) });
    }
    if (req.method === 'POST' && (m = ruta.match(/^\/api\/seguimiento\/([\w-]+)$/))) {
      const b = await cuerpo(req), slug = m[1];
      if (!M.leerCandidatos().filas.some(r => M.slugDe(r) === slug)) throw new Error(`"${slug}" no está en data/candidatos.csv`);
      const r = S.actualizar(slug, b);
      if (r.csv && !M.esSimulado()) await M.actualizarCandidato(slug, { estado: r.csv });
      if (CONFIG.git && !M.esSimulado() && !['mensaje', 'notas'].includes(b.accion))
        sincronizar([S.ARCHIVO, 'data/candidatos.csv'], `Seguimiento: ${slug} → ${b.resultado || r.estado} (visor)`, (t, x) => console.log(x));
      enviar('seguimiento', { slug });
      return json(res, { ok: true });
    }
    // ---------- Mail y Gmail ----------
    if (req.method === 'GET' && ruta === '/api/gmail') return json(res, G.estado());
    if (req.method === 'GET' && ruta === '/api/gmail/conectar') { res.writeHead(302, { location: G.urlAutorizar() }); return res.end(); }
    if (req.method === 'POST' && ruta === '/api/gmail/desconectar') { G.desconectar(); return json(res, { ok: true }); }
    if (req.method === 'GET' && ruta === '/api/gmail/oauth') {
      const volver = msg => { res.writeHead(302, { location: `http://localhost:${CONFIG.puerto}/?gmail=${encodeURIComponent(msg)}#seguimiento` }); res.end(); };
      if (url.searchParams.get('error')) return volver('No se autorizó Gmail (' + url.searchParams.get('error') + ').');
      try { return volver('ok:' + await G.recibirCodigo(url.searchParams.get('code'), url.searchParams.get('state'))); }
      catch (err) { return volver(err.message); }
    }
    if ((m = ruta.match(/^\/api\/mail\/([\w-]+)(?:\/(captura|borrador))?$/))) {
      const slug = m[1], { filas } = M.leerCandidatos();
      const r = filas.find(x => M.slugDe(x) === slug);
      if (!r) throw new Error(`"${slug}" no está en data/candidatos.csv`);
      const f = S.listar(filas, M.slugDe).find(x => x.slug === slug);
      const demo = f?.demo || S.demoPublicada(r, slug);
      const subir = msg => CONFIG.git && !M.esSimulado() && sincronizar([Mail.rutaMail(slug), Mail.rutaCaptura(slug), S.ARCHIVO, 'data/candidatos.csv'], msg, (t, x) => console.log(x));
      if (req.method === 'GET' && !m[2]) {
        const md = Mail.leer(slug), opciones = Mail.emails(slug, r);
        const datos = md ? { para: md.meta.para || opciones[0] || '', asunto: md.asunto, cuerpo: md.cuerpo } : null;
        return json(res, { slug, alojamiento: r.alojamiento, demo, existe: !!md, ...datos, opciones,
          avisos: datos ? Mail.revisar(datos, demo, slug) : [], captura: existe(Mail.rutaCaptura(slug)),
          borrador: f?.borrador ? { ...f.borrador, link: G.linkBorrador(f.borrador.mensaje) } : null, gmail: G.estado() });
      }
      if (req.method !== 'POST') return fallo(res, 'No encontrado', 404);
      const b = await cuerpo(req);
      if (m[2] === 'captura') {
        if (!demo) throw new Error('Todavía no hay demo publicada para sacarle la captura.');
        await Mail.capturar(slug, demo); return json(res, { ok: true });
      }
      const datos = { para: String(b.para || '').trim(), asunto: String(b.asunto || '').trim(), cuerpo: Mail.aTextoPlano(String(b.cuerpo || '')) };
      if (!M.esSimulado()) Mail.guardar(slug, datos);
      if (!m[2]) { subir(`Mail: ${slug} editado (visor)`); return json(res, { ok: true, avisos: Mail.revisar(datos, demo, slug) }); }
      // Crear (o actualizar) el borrador en Gmail. No se envía nada.
      const graves = Mail.revisar(datos, demo, slug).filter(a => a.grave);
      if (graves.length) throw new Error(graves.map(a => a.t).join('\n'));
      if (!existe(Mail.rutaCaptura(slug)) && demo && !M.esSimulado()) await Mail.capturar(slug, demo);
      let borrador;
      if (M.esSimulado()) borrador = { id: 'simulado', message: { id: '' } };
      else {
        const de = await G.remitente();
        if (CONFIG.mail.nombre) de.nombre = CONFIG.mail.nombre;
        const imagen = existe(Mail.rutaCaptura(slug)) ? readFileSync(join(ROOT, Mail.rutaCaptura(slug))) : null;
        const raw = Mail.armarMIME({ de, para: datos.para, replyTo: CONFIG.mail.replyTo && CONFIG.mail.replyTo.toLowerCase() !== de.email.toLowerCase() ? CONFIG.mail.replyTo : '', asunto: datos.asunto, cuerpo: datos.cuerpo, demo, imagen, firma: CONFIG.mail.firma ? de.firma : '' });
        borrador = await G.guardarBorrador(raw, f?.borrador?.id);
      }
      const est = S.actualizar(slug, { accion: 'borrador', id: borrador.id, mensaje: borrador.message?.id, para: datos.para });
      if (est.csv && !M.esSimulado()) await M.actualizarCandidato(slug, { estado: est.csv });
      subir(`Mail: borrador en Gmail para ${slug} (visor)`);
      enviar('seguimiento', { slug });
      return json(res, { ok: true, reemplazado: !!borrador.reemplazado, link: G.linkBorrador(borrador.message?.id) });
    }
    if (req.method === 'GET' && (m = ruta.match(/^\/captura\/([\w-]+)$/))) return servir(res, ROOT, Mail.rutaCaptura(m[1]));
    if (req.method === 'GET' && ruta === '/api/costos') return json(res, { simulado: M.esSimulado(), corridas: M.corridas() });
    if (req.method === 'GET' && ruta === '/api/ejecuciones') return json(res, M.listar());
    if (req.method === 'GET' && (m = ruta.match(/^\/api\/ejecuciones\/([\w-]+)$/))) return json(res, M.detalle(m[1]));
    if (req.method === 'POST' && ruta === '/api/ejecuciones') {
      const b = await cuerpo(req);
      if (b.tarea) return json(res, [M.resumen(M.crearTarea(b.tarea, (b.arg || '').trim()))]);
      const creadas = [], errores = [];
      for (const s of b.slugs || []) {
        try {
          const desde = b.desde === 'auto' || !b.desde ? (b.sugeridos?.[s] || 'construir') : b.desde;
          if (!M.esSimulado() && desde === 'construir') await M.actualizarCandidato(s, { seleccionado: 'sí' });
          const nombre = M.leerCandidatos().filas.find(r => M.slugDe(r) === s)?.alojamiento;
          creadas.push(M.resumen(M.crearProspecto(s, desde, nombre, b.instrucciones)));
        } catch (err) { errores.push(`${s}: ${err.message}`); }
      }
      if (!creadas.length && errores.length) return fallo(res, errores.join('\n'));
      return json(res, { creadas, errores });
    }
    if (req.method === 'POST' && (m = ruta.match(/^\/api\/ejecuciones\/([\w-]+)\/(aprobar|cancelar|reintentar|borrar)$/))) {
      const b = await cuerpo(req);
      const r = m[2] === 'aprobar' ? M.aprobar(m[1]) : m[2] === 'cancelar' ? M.cancelar(m[1]) : m[2] === 'reintentar' ? M.reintentar(m[1], b.desde) : M.borrar(m[1]);
      return json(res, r ? M.resumen(r) : { ok: true });
    }
    if (req.method === 'GET' && ruta === '/api/eventos') {
      res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store', connection: 'keep-alive' });
      res.write('retry: 2000\n\n'); clientes.add(res);
      const ping = setInterval(() => res.write(': ping\n\n'), 20000);
      req.on('close', () => { clientes.delete(res); clearInterval(ping); });
      return;
    }
    if (req.method === 'GET' && ruta.startsWith('/demo/')) return servir(res, join(ROOT, 'sites'), ruta.slice(6));
    if (req.method === 'GET' && ruta === '/archivo') {
      const r = url.searchParams.get('ruta') || '';
      if (!/^(data|wiki)\//.test(r) || !/\.(md|json|csv|txt)$/.test(r)) return fallo(res, 'Solo archivos de data/ o wiki/', 403);
      return servir(res, ROOT, r);
    }
    if (req.method === 'GET') return servir(res, PUB, ruta === '/' ? 'index.html' : ruta.slice(1));
    fallo(res, 'No encontrado', 404);
  } catch (err) { fallo(res, err, err.message?.startsWith('No existe') ? 404 : 400); }
});

server.on('error', err => {
  if (err.code === 'EADDRINUSE') console.error(`✗ El puerto ${CONFIG.puerto} está ocupado: ¿ya está abierto el visor? Si no, usá VISOR_PUERTO=4322 npm run visor`);
  else console.error(err);
  process.exit(1);
});
// Solo escucha en esta Mac (127.0.0.1): el visor corre comandos, no tiene que verse desde la red.
server.listen(CONFIG.puerto, '127.0.0.1', () => {
  const u = `http://localhost:${CONFIG.puerto}`;
  console.log(`\nVisor del workflow → ${u}${M.esSimulado() ? '  (SIMULACIÓN: no se toca nada)' : ''}\nHasta ${CONFIG.paralelo} pasos en paralelo. Ctrl+C para cerrar.\n`);
  if (!process.argv.includes('--sin-abrir') && process.platform === 'darwin') exec(`open ${u}`);
});
const salir = () => { M.cerrarTodo(); process.exit(0); };
process.on('SIGINT', salir); process.on('SIGTERM', salir);
