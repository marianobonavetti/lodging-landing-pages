// Motor de ejecuciones: cola, paralelismo, procesos, registro y estado persistido.
import { spawn } from 'node:child_process';
import { EventEmitter } from 'node:events';
import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, parseCSV, toCSV } from '../scripts/lib/util.mjs';
import { CONFIG } from './config.mjs';
import { PASOS_PROSPECTO, TAREAS, REGLAS_VISOR } from './workflow.mjs';
import { explicar } from './errores.mjs';
import { sincronizar } from './git.mjs';

export const eventos = new EventEmitter();
const DIR = join(ROOT, 'data/ejecuciones');
mkdirSync(DIR, { recursive: true });
const MAX_LOG = 3000;

const ejecuciones = new Map();   // id → ejecución
const procesos = new Map();      // id → child process del paso en curso
let simular = false;
export const setSimular = v => { simular = v; };
export const esSimulado = () => simular;

// ---------- Persistencia ----------
const guardarPend = new Set();
function guardar(e, ya = false) {
  if (ya) { writeFileSync(join(DIR, e.id + '.json'), JSON.stringify(e, null, 1)); guardarPend.delete(e.id); return; }
  if (guardarPend.has(e.id)) return;
  guardarPend.add(e.id);
  setTimeout(() => guardar(e, true), 500);
}
for (const f of readdirSync(DIR).filter(f => f.endsWith('.json'))) {
  try {
    const e = JSON.parse(readFileSync(join(DIR, f), 'utf8'));
    for (const p of e.pasos) if (p.estado === 'corriendo' || p.estado === 'en_cola') {
      p.estado = 'error'; p.fin = p.fin || Date.now();
      p.error = { titulo: 'El visor se cerró mientras corría este paso', solucion: 'Tocá "Reintentar" para correrlo de nuevo.' };
    }
    e.estado = calcularEstado(e);
    ejecuciones.set(e.id, e);
  } catch {}
}

// ---------- Candidatos (escritura serializada: nunca dos a la vez) ----------
const CSV = join(ROOT, 'data/candidatos.csv');
let cadenaCSV = Promise.resolve();
export function leerCandidatos() {
  if (existsSync(CSV)) {
    const txt = readFileSync(CSV, 'utf8');
    return { fuente: 'candidatos', cols: txt.replace(/^﻿/, '').split(/\r?\n/)[0].split(','), filas: parseCSV(txt) };
  }
  const s = join(ROOT, 'data/relevamiento/sitios.csv');
  if (!existsSync(s)) return { fuente: 'ninguna', cols: [], filas: [] };
  return { fuente: 'sitios', cols: [], filas: parseCSV(readFileSync(s, 'utf8')).map(r => ({ ...r, estado: 'Sin auditar' })) };
}
export function actualizarCandidato(slug, cambios) {
  cadenaCSV = cadenaCSV.then(() => {
    const { fuente, cols, filas } = leerCandidatos();
    if (fuente !== 'candidatos') throw new Error('data/candidatos.csv no existe: corré "Auditar" primero.');
    const f = filas.find(r => (r.slug || '') === slug) || filas.find(r => slugDe(r) === slug);
    if (!f) throw new Error(`"${slug}" no está en data/candidatos.csv`);
    Object.assign(f, cambios);
    writeFileSync(CSV, toCSV(filas, cols));
    eventos.emit('candidatos');
  });
  return cadenaCSV.catch(err => { cadenaCSV = Promise.resolve(); throw err; });
}
export const slugDe = r => r.slug || (r.web || '').replace(/^https?:\/\/(www\.)?/, '').split(/[./]/)[0];

// ---------- Crear ejecuciones ----------
function nuevaId() { return new Date().toISOString().replace(/\D/g, '').slice(0, 14) + '-' + Math.random().toString(36).slice(2, 6); }
function armarPaso(def) {
  return { id: def.id, nombre: def.nombre, icono: def.icono, tipo: def.tipo, descripcion: def.descripcion,
    estado: 'pendiente', inicio: null, fin: null, log: [], resumen: null, error: null, costo: null, resultado: null };
}

export function crearProspecto(slug, desde = 'construir', nombre = slug, instrucciones = '') {
  const activa = [...ejecuciones.values()].find(e => e.slug === slug && ['corriendo', 'en_cola', 'esperando'].includes(e.estado));
  if (activa) throw new Error(`"${slug}" ya tiene una ejecución en curso.`);
  const i = Math.max(0, PASOS_PROSPECTO.findIndex(p => p.id === desde));
  const e = { id: nuevaId(), tipo: 'prospecto', slug, simulada: simular || undefined, titulo: nombre || slug, creada: Date.now(), estado: 'en_cola',
    pasos: PASOS_PROSPECTO.map(armarPaso), ...(instrucciones ? { instrucciones: String(instrucciones).slice(0, 3000) } : {}) };
  e.pasos.forEach((p, j) => { if (j < i) p.estado = 'saltado'; });
  return registrar(e);
}
export function crearTarea(tipo, arg) {
  const t = TAREAS[tipo]; if (!t) throw new Error('Tarea desconocida: ' + tipo);
  if (tipo === 'relevar' && !arg) throw new Error('Decime qué zona relevar.');
  const defs = t.pasos(arg);
  const n = String(arg || '').split(',').filter(Boolean).length;
  const titulo = { relevar: `Relevar ${arg}`, medir: arg === '--rehacer' ? 'Volver a medir todas' : 'Medir webs',
    auditar: n === 1 ? `Auditar ${arg}` : n ? `Auditar ${n} alojamientos` : 'Auditar los medidos' }[tipo];
  const e = { id: nuevaId(), tipo, arg, exclusiva: true, simulada: simular || undefined, titulo,
    creada: Date.now(), estado: 'en_cola', pasos: defs.map(armarPaso) };
  return registrar(e);
}
function registrar(e) { ejecuciones.set(e.id, e); avanzar(e); guardar(e, true); emitir(e); planificar(); return e; }

function definicion(e, pasoId) {
  if (e.tipo === 'prospecto') return PASOS_PROSPECTO.find(p => p.id === pasoId);
  return TAREAS[e.tipo].pasos(e.arg).find(p => p.id === pasoId);
}

// ---------- Estado ----------
function calcularEstado(e) {
  const ps = e.pasos;
  if (ps.some(p => p.estado === 'cancelado')) return 'cancelada';
  if (ps.some(p => p.estado === 'error')) return 'error';
  if (ps.some(p => p.estado === 'corriendo')) return 'corriendo';
  if (ps.some(p => p.estado === 'esperando')) return 'esperando';
  if (ps.some(p => p.estado === 'en_cola')) return 'en_cola';
  if (ps.every(p => ['ok', 'saltado'].includes(p.estado))) return 'ok';
  return 'en_cola';
}
// Pone el próximo paso pendiente en cola (o esperando aprobación).
function avanzar(e) {
  if (e.pasos.some(p => ['corriendo', 'en_cola', 'esperando', 'error', 'cancelado'].includes(p.estado))) { e.estado = calcularEstado(e); return; }
  const p = e.pasos.find(p => p.estado === 'pendiente');
  if (p) p.estado = p.tipo === 'aprobacion' ? 'esperando' : 'en_cola';
  e.estado = calcularEstado(e);
}
function emitir(e) { eventos.emit('ejecucion', resumen(e)); }
export function resumen(e) {
  return { ...e, pasos: e.pasos.map(({ log, ...p }) => ({ ...p, lineas: log.length, ultima: log.at(-1)?.t || null })) };
}
function logPaso(e, p, tipo, t) {
  for (const linea of String(t).split('\n')) {
    if (!linea.trim()) continue;
    const l = { h: Date.now(), tipo, t: linea.slice(0, 2000) };
    p.log.push(l); if (p.log.length > MAX_LOG) p.log.splice(0, p.log.length - MAX_LOG);
    eventos.emit('log', { id: e.id, paso: p.id, linea: l });
  }
  guardar(e);
}

// ---------- Planificador ----------
function corriendo() { return [...ejecuciones.values()].filter(e => e.pasos.some(p => p.estado === 'corriendo')); }
function planificar() {
  const activas = corriendo();
  const cola = [...ejecuciones.values()].filter(e => e.pasos.some(p => p.estado === 'en_cola')).sort((a, b) => a.creada - b.creada);
  let libres = CONFIG.paralelo - activas.length;
  if (activas.some(e => e.exclusiva)) return; // auditar/relevar corren solas
  for (const e of cola) {
    if (libres <= 0) break;
    if (e.exclusiva) { if (activas.length === 0 && libres === CONFIG.paralelo) { correr(e); return; } break; }
    correr(e); libres--;
  }
}

function correr(e) {
  const p = e.pasos.find(p => p.estado === 'en_cola');
  const def = definicion(e, p.id);
  Object.assign(p, { estado: 'corriendo', inicio: Date.now(), fin: null, error: null, resumen: null, costo: null, log: [] });
  e.estado = 'corriendo'; emitir(e); guardar(e);

  let cmd, args, salidaTexto = '', textoFinal = '', resultadoClaude = null;
  if (def.tipo === 'agente') {
    // Indicaciones de Marian para esta corrida (por ejemplo, "Rehacer con IA" del mail con los avisos del análisis).
    const prompt = def.prompt(e.slug) + (e.instrucciones ? `\n\nIndicaciones para esta versión:\n${e.instrucciones}` : '');
    if (simular) { cmd = process.execPath; args = [join(ROOT, 'visor/simulador.mjs'), def.agente, e.slug || '-', e.arg || '']; }
    else {
      cmd = CONFIG.claude;
      args = ['-p', prompt, '--agent', def.agente, '--output-format', 'stream-json', '--verbose',
        '--permission-mode', 'acceptEdits', '--allowedTools', CONFIG.herramientas.join(','),
        '--max-turns', String(CONFIG.maxTurnos), '--append-system-prompt', REGLAS_VISOR];
    }
    logPaso(e, p, 'info', `▶ Agente ${def.agente}: ${prompt}`);
  } else {
    [cmd, ...args] = def.comando(e.slug);
    if (simular) args = [join(ROOT, 'visor/simulador.mjs'), 'comando', e.slug || '-', p.id];
    if (simular) cmd = process.execPath;
    logPaso(e, p, 'info', `▶ ${[cmd.split('/').pop(), ...args.map(a => a.replace(ROOT + '/', ''))].join(' ')}`);
  }

  // detached: el paso corre en su propio grupo de procesos, así al cortarlo caen también los hijos
  // que haya dejado vivos (p. ej. un `npm run preview` que el agente no pudo apagar).
  const hijo = spawn(cmd, args, { cwd: ROOT, env: { ...process.env, FORCE_COLOR: '0' }, stdio: ['ignore', 'pipe', 'pipe'], detached: true });
  procesos.set(e.id, hijo);
  let buf = '', cortadoTrasResultado = false, timerCorte = null;
  hijo.stdout.on('data', d => {
    const s = d.toString(); salidaTexto += s;
    if (def.tipo !== 'agente') return logPaso(e, p, 'out', s);
    buf += s; let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const linea = buf.slice(0, i); buf = buf.slice(i + 1);
      let ev; try { ev = JSON.parse(linea); } catch { logPaso(e, p, 'out', linea); continue; }
      if (ev.type === 'assistant') for (const c of ev.message?.content || []) {
        if (c.type === 'text' && c.text.trim()) { logPaso(e, p, 'texto', c.text); textoFinal = c.text; }
        if (c.type === 'tool_use') logPaso(e, p, 'tool', `${c.name}: ${describirTool(c)}`);
      }
      if (ev.type === 'user') for (const c of ev.message?.content || []) {
        if (c.type === 'tool_result' && c.is_error) logPaso(e, p, 'err', '↳ ' + textoDe(c.content).slice(0, 600));
      }
      if (ev.type === 'result') {
        resultadoClaude = ev;
        if (ev.result) textoFinal = ev.result;
        p.costo = { usd: ev.total_cost_usd, turnos: ev.num_turns, ms: ev.duration_ms, tokens: tokensDe(ev.usage) };
        for (const d of ev.permission_denials || []) logPaso(e, p, 'err', `Permiso negado: ${d.tool_name} ${JSON.stringify(d.tool_input || {}).slice(0, 200)}`);
        // El agente ya terminó. Si en 10 s el proceso no se cierra es porque quedó colgado de algo que
        // lanzó (un servidor, un watcher): se corta el grupo entero y el paso cuenta como terminado.
        timerCorte = setTimeout(() => {
          cortadoTrasResultado = true;
          logPaso(e, p, 'info', 'El agente terminó pero dejó un proceso abierto (ej. un servidor de prueba): lo cierro.');
          matar(hijo);
        }, 10000);
      }
    }
  });
  hijo.stderr.on('data', d => { salidaTexto += d.toString(); logPaso(e, p, 'err', d.toString()); });
  hijo.on('error', err => { salidaTexto += '\n' + err.message; logPaso(e, p, 'err', err.message); });
  hijo.on('close', async code => {
    procesos.delete(e.id); clearTimeout(timerCorte);
    if (cortadoTrasResultado) code = 0;
    if (p.estado === 'cancelado') { finalizar(e); return; }
    p.fin = Date.now();
    if (textoFinal) p.resumen = textoFinal.trim().slice(-1500);
    const lineaError = ((def.tipo === 'agente' ? textoFinal : salidaTexto).match(/^ERROR:\s*(.+)$/m) || [])[1];
    const errorClaude = resultadoClaude && (resultadoClaude.is_error || resultadoClaude.subtype !== 'success');
    let fallo = null;
    if (code !== 0 || errorClaude) {
      const ex = explicar(salidaTexto + ' ' + (resultadoClaude?.subtype || '') + ' ' + textoFinal);
      fallo = { ...ex, detalle: lineaError || ultimas(p.log), codigo: code };
      if (permisos(resultadoClaude) && !/permiso|herramienta/i.test(ex.titulo)) fallo = { ...explicar('permission denied'), detalle: ultimas(p.log), codigo: code };
    } else {
      let chk = null;
      if (def.chequear && !simular) {
        try { chk = def.chequear(e.slug, p.inicio, textoFinal) || null; }
        catch (err) { chk = { titulo: 'No pude comprobar el resultado del paso', detalle: err.message, solucion: 'Reintentá el paso.' }; }
      }
      const volver = /RESULTADO:\s*VOLVER/i.test(textoFinal);
      const ex = explicar(lineaError || '', '');
      if (lineaError) fallo = {
        titulo: chk?.titulo || (volver ? 'La verificación encontró diferencias con la web original' : ex.titulo || 'El agente no pudo terminar'),
        detalle: lineaError + (chk?.detalle ? '\n' + chk.detalle : ''),
        solucion: chk?.solucion || (volver ? 'Tocá "Reintentar desde Construir": el constructor lee verificacion.md y corrige.' : ex.titulo ? ex.solucion : 'Resolvé lo que dice arriba y tocá "Reintentar".') };
      else fallo = chk;
    }
    if (!fallo && def.resultado) p.resultado = def.resultado(salidaTexto);
    if (fallo) { p.estado = 'error'; p.error = fallo; logPaso(e, p, 'err', '✗ ' + fallo.titulo); }
    else {
      p.estado = 'ok'; logPaso(e, p, 'info', '✓ Paso terminado');
      if (e.tipo === 'prospecto' && def.estadoAlTerminar && !simular) {
        const cambios = { estado: def.estadoAlTerminar };
        if (p.resultado?.url) cambios.notas = notaConUrl(e.slug, p.resultado.url);
        try { await actualizarCandidato(e.slug, cambios); logPaso(e, p, 'info', `candidatos.csv → estado "${def.estadoAlTerminar}"`); }
        catch (err) { logPaso(e, p, 'err', 'No pude actualizar candidatos.csv: ' + err.message); }
      }
    }
    if (p.estado === 'ok' && def.alTerminar && !simular) {
      try { const n = await def.alTerminar({ leerCandidatos, actualizarCandidato, slugDe }); logPaso(e, p, 'info', `candidatos.csv → ${n} en estado "Auditado"`); }
      catch (err) { logPaso(e, p, 'err', 'No pude actualizar candidatos.csv: ' + err.message); }
    }
    if (p.estado === 'ok' && CONFIG.git && !simular && def.sincronizar) {
      const rutas = [...def.sincronizar(e.slug), 'data/candidatos.csv', 'log.md', 'index.md'];
      const msg = e.tipo === 'prospecto' ? `${def.nombre}: ${e.slug} (visor)` : `${e.titulo} (visor)`;
      await sincronizar(rutas, msg, (tipo, t) => logPaso(e, p, tipo, t));
    }
    finalizar(e);
  });
}
// Tokens de una corrida de `claude -p` (el evento "result" trae usage). Corre con el plan de Marian: no se paga aparte.
function tokensDe(u) {
  if (!u) return null;
  const t = { entrada: u.input_tokens || 0, salida: u.output_tokens || 0,
    cache_escritura: u.cache_creation_input_tokens || 0, cache_lectura: u.cache_read_input_tokens || 0 };
  t.total = t.entrada + t.salida + t.cache_escritura + t.cache_lectura;
  return t;
}
const permisos = r => (r?.permission_denials || []).length > 0;
const ultimas = log => log.filter(l => l.tipo !== 'info').slice(-6).map(l => l.t).join('\n');
const textoDe = c => typeof c === 'string' ? c : Array.isArray(c) ? c.map(x => x.text || '').join(' ') : JSON.stringify(c);
function describirTool(c) {
  const i = c.input || {};
  return (i.command || i.file_path || i.pattern || i.query || i.url || i.description || JSON.stringify(i)).toString().replace(ROOT + '/', '').slice(0, 300);
}
function notaConUrl(slug, url) {
  const f = leerCandidatos().filas.find(r => slugDe(r) === slug);
  const n = f?.notas || '';
  return n.includes(url) ? n : (n ? n + ' · ' : '') + 'Demo: ' + url;
}
function finalizar(e) { avanzar(e); guardar(e, true); emitir(e); planificar(); }

// ---------- Acciones ----------
const buscar = id => { const e = ejecuciones.get(id); if (!e) throw new Error('No existe la ejecución ' + id); return e; };
export function aprobar(id) {
  const e = buscar(id); const p = e.pasos.find(p => p.estado === 'esperando');
  if (!p) throw new Error('Esta ejecución no está esperando aprobación.');
  Object.assign(p, { estado: 'ok', inicio: p.inicio || Date.now(), fin: Date.now(), resumen: 'Aprobado por Marian desde el visor.' });
  finalizar(e); return e;
}
export function cancelar(id) {
  const e = buscar(id);
  for (const p of e.pasos) if (['corriendo', 'en_cola', 'esperando', 'pendiente'].includes(p.estado)) {
    if (p.estado !== 'pendiente') { p.estado = 'cancelado'; p.fin = Date.now(); } else p.estado = 'saltado';
  }
  const h = procesos.get(id); if (h) matar(h);
  e.estado = 'cancelada'; guardar(e, true); emitir(e); planificar(); return e;
}
// Reintenta desde un paso (por defecto, el que falló). Los siguientes vuelven a pendiente.
export function reintentar(id, desde) {
  const e = buscar(id);
  if (e.pasos.some(p => p.estado === 'corriendo')) throw new Error('Hay un paso corriendo: cancelalo primero.');
  let i = desde ? e.pasos.findIndex(p => p.id === desde) : e.pasos.findIndex(p => ['error', 'cancelado'].includes(p.estado));
  if (i < 0) i = e.pasos.findIndex(p => p.estado !== 'ok' && p.estado !== 'saltado');
  if (i < 0) throw new Error('No hay nada para reintentar.');
  e.pasos.forEach((p, j) => { if (j >= i) Object.assign(p, { estado: 'pendiente', error: null, fin: null }); });
  avanzar(e); guardar(e, true); emitir(e); planificar(); return e;
}
export function borrar(id) {
  const e = buscar(id);
  if (['corriendo', 'en_cola'].includes(e.estado)) throw new Error('Cancelala antes de borrarla.');
  ejecuciones.delete(id);
  rmSync(join(DIR, id + '.json'), { force: true });
  eventos.emit('borrada', id);
}
// Para la sección Costos: cada paso corrido (también los que fallaron, porque igual gastaron).
export function corridas() {
  const out = [];
  for (const e of ejecuciones.values()) for (const p of e.pasos) {
    if (!!e.simulada !== simular) continue; // las de --simular no se mezclan con las reales
    if (!p.costo || !p.inicio) continue;
    out.push({ ejecucion: e.id, tipo: e.tipo, slug: e.slug || null, titulo: e.titulo, paso: p.id, nombre: p.nombre,
      estado: p.estado, inicio: p.inicio, usd: p.costo.usd ?? null, tokens: p.costo.tokens || null, turnos: p.costo.turnos ?? null });
  }
  return out.sort((a, b) => a.inicio - b.inicio);
}
export const listar = () => [...ejecuciones.values()].sort((a, b) => b.creada - a.creada).map(resumen);
export const detalle = id => buscar(id);
export const enCurso = () => [...ejecuciones.values()].filter(e => ['corriendo', 'en_cola', 'esperando'].includes(e.estado));
// Corta el paso y todo lo que lanzó (su grupo de procesos); si no se puede, al menos el proceso.
function matar(h) { try { process.kill(-h.pid, 'SIGTERM'); } catch { try { h.kill('SIGTERM'); } catch {} } }
export function cerrarTodo() { for (const h of procesos.values()) matar(h); for (const e of ejecuciones.values()) guardar(e, true); }
