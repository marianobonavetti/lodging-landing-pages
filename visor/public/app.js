// Visor del workflow (sin frameworks). Secciones: Para hacer hoy, Candidatos, Seguimiento, Actividad y Costos,
// más una ficha lateral por alojamiento. Todo en vivo por SSE.
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ESTADOS_EJ = { ok: 'Terminada', error: 'Con error', corriendo: 'Corriendo', en_cola: 'En cola', esperando: 'Esperando tu aprobación', cancelada: 'Cancelada' };
const ESTADOS_PASO = { pendiente: 'Pendiente', en_cola: 'En cola', corriendo: 'Corriendo…', ok: 'Listo', error: 'Error', esperando: 'Esperando aprobación', saltado: 'Salteado', cancelado: 'Cancelado' };
const MARCA = { ok: '✓', error: '!', cancelado: '×', corriendo: '…', esperando: '?' };

const ICONO_WA = '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path fill="currentColor" d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.2-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.8 11.8 0 0 0 4.5 4c1.7.7 2.3.8 3.2.6.5-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.2-1.2-.1-.1-.3-.2-.5-.3Z"/></svg>';
// 5492477565869 → +54 9 2477 56-5869 (área de 2, 3 o 4 dígitos, como en seguimiento.mjs)
const AREAS_3 = '220 221 223 230 236 237 249 260 261 263 264 266 280 291 294 297 299 341 342 343 345 348 351 353 358 362 364 370 376 379 380 381 383 385 387 388'.split(' ');
const fmtWA = n => { const d = String(n).slice(3), a = d.startsWith('11') ? 2 : AREAS_3.includes(d.slice(0, 3)) ? 3 : 4, r = d.slice(a); return `+54 9 ${d.slice(0, a)} ${r.slice(0, -4)}-${r.slice(-4)}`; };
const TIPO_WA = { celular: 'Celular', probable: 'Probablemente celular (no lo confirma el número: puede ser fijo)', fijo: 'Teléfono fijo: no tiene WhatsApp' };
const celdaWA = w => !w ? '' : w.tipo === 'fijo' ? `<span class="sub" title="${esc(TIPO_WA.fijo + ': ' + w.original)}">fijo</span>`
  : `<a class="wa-ico ${w.tipo}" href="https://wa.me/${esc(w.numero)}" target="_blank" rel="noopener" title="${esc(`${TIPO_WA[w.tipo]}: ${fmtWA(w.numero)}${w.fuente === 'web' ? ' (WhatsApp de su web)' : ''}`)}">${ICONO_WA}</a>`;

let info = { pasos: [] }, cands = [], fuente = '', elegidos = new Set();
let ejecs = new Map(), actual = null, pasoSel = null, detalleLog = null;
let seg = { filas: [], dias: 3, estados: [], canales: [], interes: [], motivos: [] };
let costos = null, vista = 'hoy', fichaSlug = null;
let filtroCand = 'todos', filtroSeg = 'abiertos', vistaCostos = 'demo';

async function api(ruta, body) {
  const r = await fetch(ruta, body !== undefined ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {});
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || 'Error ' + r.status);
  return d;
}
function toast(msg, error = false) {
  const t = $('#toast'); t.textContent = msg; t.className = 'toast' + (error ? ' error' : ''); t.hidden = false;
  clearTimeout(toast.t); toast.t = setTimeout(() => t.hidden = true, error ? 8000 : 3500);
}
const accion = fn => async (...a) => { try { await fn(...a); } catch (e) { toast(e.message, true); } };
const dur = (a, b) => { if (!a) return ''; const s = Math.round(((b || Date.now()) - a) / 1000); return s < 60 ? s + ' s' : Math.floor(s / 60) + ' min ' + (s % 60) + ' s'; };
const hora = t => new Date(t).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
const fecha = t => new Date(t).toLocaleString('es-AR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
const fechaCorta = f => f ? new Date(f).toLocaleDateString('es-AR', { day: 'numeric', month: 'short' }) : '';
const isoDia = f => { const d = f ? new Date(f) : new Date(); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
const hace = n => n == null ? '' : n === 0 ? 'hoy' : n === 1 ? 'ayer' : `hace ${n} días`;
const pct = (a, b) => b ? Math.round(100 * a / b) + '%' : '—';
const nf = (n, d = 0) => n.toLocaleString('es-AR', { minimumFractionDigits: d, maximumFractionDigits: d });
const fmtTok = n => n == null ? '—' : n >= 1e6 ? nf(n / 1e6, 1) + ' M' : n >= 1e3 ? nf(n / 1e3) + ' k' : nf(n);
const fmtUSD = n => n == null ? '—' : 'US$ ' + nf(n, 2);
const boton = (txt, attrs, cls = '') => `<button class="${cls}" ${attrs}>${txt}</button>`;

// ---------- Navegación ----------
const VISTAS = ['hoy', 'candidatos', 'seguimiento', 'actividad', 'costos'];
function irA(v, { hash = true } = {}) {
  if (v === 'ejecuciones') v = 'actividad';
  if (!VISTAS.includes(v)) v = 'hoy';
  vista = v;
  document.querySelectorAll('.nav-item').forEach(x => x.classList.toggle('activo', x.dataset.vista === v));
  document.querySelectorAll('.vista').forEach(x => x.classList.toggle('activo', x.id === 'v-' + v));
  if (hash) history.replaceState(null, '', '#' + (v === 'actividad' && actual ? 'ej=' + actual : v));
  if (v === 'costos') cargarCostos();
  if (v === 'hoy') pintarHoy();
  pintarBarra();
}
document.querySelectorAll('.nav-item[data-vista]').forEach(b => b.onclick = () => { if (fichaSlug) cerrarFicha(); irA(b.dataset.vista); });
window.addEventListener('hashchange', () => { const h = location.hash.slice(1); if (h.startsWith('ej=')) abrirEjecucion(h.slice(3)); else irA(h, { hash: false }); });

// ---------- Etapas y próximo paso ----------
const ETAPAS = ['Auditada', 'Demo', 'Verificada', 'Publicada', 'Borrador', 'Mail enviado', 'Respuesta'];
const NIVEL = { Auditado: 1, 'Demo armada': 2, Verificada: 3, Publicada: 4, 'Borrador creado': 5, 'Mail enviado': 6, 'Toca WhatsApp': 6, 'WhatsApp enviado': 6, 'Respondió': 7, Vendido: 7, Cerrado: 7 };
const POST_DEMO = ['Publicada', 'Borrador creado', 'Mail enviado', 'Respondió', 'Vendido', 'Descartado'];
const segDe = slug => seg.filas.find(f => f.slug === slug);
const ejecDe = c => c.ejecucion ? ejecs.get(c.ejecucion) : null;
// Auditoría con IA en curso que incluye a este alojamiento (es una tarea general, no del prospecto).
const auditandoDe = c => [...ejecs.values()].find(e => e.tipo === 'auditar' && ['corriendo', 'en_cola'].includes(e.estado) && (!e.arg ? c.estado === 'Medido' : e.arg.split(',').includes(c.slug)));
function nivelDe(c) {
  const f = segDe(c.slug);
  if (f) return f.estado === 'Cerrado' ? (f.fechas.respondio ? 7 : f.fechas.mail_enviado ? 6 : 4) : NIVEL[f.estado] ?? 4;
  return NIVEL[c.estado] || 0;
}
// Grupo de un candidato para los filtros.
function grupoCand(c) {
  const ex = ejecDe(c);
  if (ex?.estado === 'esperando' || (!ex && c.ultima?.estado === 'error')) return 'tuok';
  if (c.estado === 'Descartado') return 'descartados';
  if (c.estado === 'Medido' || c.estado === 'Sin auditar') return auditandoDe(c) ? 'proceso' : 'medidos';
  if (ex || ['Demo armada', 'Verificada'].includes(c.estado)) return 'proceso';
  if (POST_DEMO.includes(c.estado)) return 'publicadas';
  return 'sin';
}
function avance(c) {
  const n = nivelDe(c), ex = ejecDe(c), err = !ex && c.ultima?.estado === 'error';
  return `<div class="avance" title="${ETAPAS.map((e, i) => (i < n ? '✓ ' : '· ') + e).join('\n')}">${ETAPAS.map((e, i) =>
    `<i class="${i < n ? 'hecho' : i === n && ex ? (ex.estado === 'esperando' ? 'espera' : 'corre') : i === n && err ? 'falla' : ''}"></i>`).join('')}</div>`;
}
// Qué conviene hacer ahora con un candidato: { txt, attrs, cls }.
function proximo(c) {
  const ex = ejecDe(c);
  if (ex?.estado === 'esperando') return { txt: '✋ Revisar y aprobar', attrs: `data-act="ej" data-id="${ex.id}"`, cls: 'pri' };
  if (ex) return { txt: 'Ver en curso…', attrs: `data-act="ej" data-id="${ex.id}"` };
  if (c.ultima?.estado === 'error') return { txt: 'Ver error', attrs: `data-act="ej" data-id="${c.ultima.id}"`, cls: 'peligro' };
  if (fuente === 'sitios') return null;
  const au = auditandoDe(c);
  if (au) return { txt: 'Auditando…', attrs: `data-act="ej" data-id="${au.id}"` };
  const lanzar = (txt, desde, cls = 'pri') => ({ txt, attrs: `data-act="lanzar" data-slug="${esc(c.slug)}" data-desde="${desde}"`, cls });
  switch (c.estado) {
    case 'Demo armada': return lanzar('🔎 Verificar', 'verificar');
    case 'Verificada': return lanzar('✋ Revisar y aprobar', 'aprobar');
    case 'Publicada': return c.archivos?.mail ? { txt: '✉️ Ver mail', attrs: `data-act="mail" data-slug="${esc(c.slug)}"`, cls: 'pri' } : lanzar('✉️ Escribir mail', 'mail');
    case 'Borrador creado': case 'Mail enviado': case 'Respondió': return { txt: 'Seguimiento →', attrs: `data-act="seguir" data-slug="${esc(c.slug)}"` };
    case 'Vendido': case 'Descartado': return null;
    case 'Medido': return { txt: '🔎 Auditar', attrs: `data-act="auditar" data-slug="${esc(c.slug)}"`, cls: 'pri' };
    default: return lanzar('🛠 Construir', 'construir', '');
  }
}
const estTxt = c => { const ex = ejecDe(c); if (!ex && auditandoDe(c)) return 'Auditando con IA…'; if (!ex && c.estado === 'Medido') return 'Medido, sin auditar'; return ex ? (ex.estado === 'esperando' ? 'Esperando tu OK' : (ex.pasos.find(p => p.estado === 'corriendo')?.nombre || 'En cola') + '…') : !ex && c.ultima?.estado === 'error' ? 'Con error' : c.estado || ''; };
const btnProximo = c => { const p = proximo(c); return p ? boton(p.txt, p.attrs, p.cls) : ''; };

// ---------- Candidatos ----------
async function cargarCandidatos() {
  const d = await api('/api/candidatos'); cands = d.filas; fuente = d.fuente;
  $('#nCand').textContent = cands.filter(c => c.estado !== 'Descartado').length || '';
  $('#fuenteAviso').textContent = fuente === 'sitios' ? 'Todavía no hay puntajes: muestro data/relevamiento/sitios.csv. Tocá "📏 Medir webs" (abajo a la izquierda) para medirlas.' : '';
  pintarCandidatos(); pintarHoy(); repintarFicha();
}
const CHIPS_CAND = [['todos', 'Todos'], ['medidos', 'Sin auditar'], ['sin', 'Auditados'], ['proceso', 'En proceso'], ['tuok', 'Necesitan tu OK'], ['publicadas', 'Publicadas'], ['descartados', 'Descartados']];
function filtrados() {
  const q = $('#buscar').value.toLowerCase(), pr = $('#fPrioridad').value;
  return cands.filter(c => (filtroCand === 'todos' ? grupoCand(c) !== 'descartados' : grupoCand(c) === filtroCand) && (!pr || c.prioridad === pr)
    && (!q || [c.alojamiento, c.localidad, c.problemas, c.slug, c.notas].join(' ').toLowerCase().includes(q)));
}
function pintarCandidatos() {
  const n = {}; for (const c of cands) { const g = grupoCand(c); n[g] = (n[g] || 0) + 1; } n.todos = cands.length - (n.descartados || 0);
  $('#chipsCand').innerHTML = CHIPS_CAND.map(([k, t]) => `<button class="chip ${filtroCand === k ? 'on' : ''} ${k === 'tuok' && n[k] ? 'alerta' : ''}" data-chip="${k}">${t}<b>${n[k] || 0}</b></button>`).join('');
  const fs = filtrados();
  $('#vacio').hidden = cands.length > 0;
  $('#vacio').innerHTML = 'No hay alojamientos todavía. Escribí una zona en <b>🧭 Relevar zona</b> (abajo a la izquierda).';
  $('#tabla tbody').innerHTML = fs.length ? fs.map(c => {
    const ex = ejecDe(c);
    return `<tr class="fila ${elegidos.has(c.slug) ? 'elegido' : ''} ${fichaSlug === c.slug ? 'abierta' : ''}" data-slug="${esc(c.slug)}">
      <td class="c-sel"><input type="checkbox" ${elegidos.has(c.slug) ? 'checked' : ''} ${ex ? 'disabled title="Ya tiene una ejecución en curso"' : ''} aria-label="Elegir ${esc(c.alojamiento)}"></td>
      <td class="c-prio">${c.prioridad ? `<span class="prio ${esc(c.prioridad)}">${esc(c.prioridad)}</span>` : ''} <span class="puntaje">${esc(c.puntaje ?? '')}</span></td>
      <td><b>${esc(c.alojamiento)}</b>${c.reserva_online === 'Sí' ? ' <span class="pill" title="Ya tiene motor de reservas o calendario: va al fondo hasta tener backend de reservas">reserva online</span>' : ''}<div class="sub">${esc(c.localidad)}</div></td>
      <td class="prob"><div class="clamp">${esc(c.problemas || c.notas || '')}</div></td>
      <td class="c-wa">${celdaWA(c.wa)}</td>
      <td>${avance(c)}<div class="sub est-txt">${esc(estTxt(c))}</div></td>
      <td class="c-acc">${btnProximo(c)}</td></tr>`;
  }).join('') : `<tr><td colspan="7" class="vacio">Nada en este filtro.</td></tr>`;
  pintarBarra();
}
$('#chipsCand').onclick = e => { const b = e.target.closest('[data-chip]'); if (b) { filtroCand = b.dataset.chip; pintarCandidatos(); } };
$('#tabla tbody').addEventListener('change', e => {
  if (e.target.type !== 'checkbox') return;
  const slug = e.target.closest('tr').dataset.slug;
  e.target.checked ? elegidos.add(slug) : elegidos.delete(slug);
  e.target.closest('tr').classList.toggle('elegido', e.target.checked); pintarBarra();
});
$('#selTodos').onchange = e => { for (const c of filtrados()) if (!c.ejecucion) e.target.checked ? elegidos.add(c.slug) : elegidos.delete(c.slug); pintarCandidatos(); };
['#buscar', '#fPrioridad'].forEach(s => $(s).addEventListener('input', pintarCandidatos));
function pintarBarra() {
  $('#barraLanzar').hidden = elegidos.size === 0 || vista !== 'candidatos';
  const medidos = cands.filter(c => elegidos.has(c.slug) && c.estado === 'Medido').length;
  $('#btnAuditarSel').textContent = `🔎 Auditar con IA${medidos && medidos !== elegidos.size ? ` (${medidos} sin auditar)` : ''}`;
  $('#btnAuditarSel').className = medidos === elegidos.size ? 'pri' : '';
  $('#btnLanzar').className = medidos === elegidos.size ? '' : 'pri';
  $('#nElegidos').innerHTML = `<b>${elegidos.size}</b> elegido${elegidos.size === 1 ? '' : 's'}`;
}
$('#btnAuditarSel').onclick = accion(async () => {
  const slugs = [...elegidos];
  const [e] = await api('/api/ejecuciones', { tarea: 'auditar', arg: slugs.join(',') });
  ejecs.set(e.id, e); elegidos.clear();
  toast(`Auditando con IA ${slugs.length === 1 ? '1 alojamiento' : slugs.length + ' alojamientos'}. Lo ves en Actividad.`);
  pintarCandidatos(); pintarLista(); pintarHoy();
});
$('#btnLanzar').onclick = accion(async () => {
  const slugs = [...elegidos], desde = $('#desde').value;
  const sugeridos = Object.fromEntries(cands.filter(c => elegidos.has(c.slug)).map(c => [c.slug, c.sugerido]));
  $('#btnLanzar').disabled = true;
  try {
    const r = await api('/api/ejecuciones', { slugs, desde, sugeridos });
    elegidos.clear(); r.creadas.forEach(e => ejecs.set(e.id, e));
    toast(`Lanzadas ${r.creadas.length} ejecuciones. Las ves avanzar en la columna Avance y en Actividad.` + (r.errores.length ? `\nNo se lanzaron:\n${r.errores.join('\n')}` : ''), r.errores.length > 0);
    await cargarCandidatos(); pintarLista();
  } finally { $('#btnLanzar').disabled = false; }
});
async function lanzar(slug, desde) {
  const r = await api('/api/ejecuciones', { slugs: [slug], desde });
  r.creadas.forEach(e => ejecs.set(e.id, e));
  if (r.errores.length) throw new Error(r.errores.join('\n'));
  const c = cands.find(x => x.slug === slug);
  if (desde === 'aprobar') abrirEjecucion(r.creadas[0].id);
  else toast(`${c?.alojamiento || slug}: arrancó ${info.pasos.find(p => p.id === desde)?.nombre || desde}.`);
  await cargarCandidatos(); pintarLista();
}
$('#formRelevar').onsubmit = accion(async ev => {
  ev.preventDefault(); const zona = $('#zona').value.trim();
  if (!zona) { $('#zona').focus(); throw new Error('Escribí la zona a relevar, por ejemplo "Mar Azul".'); }
  const [e] = await api('/api/ejecuciones', { tarea: 'relevar', arg: zona }); $('#zona').value = '';
  ejecs.set(e.id, e); abrirEjecucion(e.id);
});
$('#btnMedir').onclick = accion(async () => { const [e] = await api('/api/ejecuciones', { tarea: 'medir', arg: fuente === 'candidatos' ? '--rehacer' : '' }); ejecs.set(e.id, e); abrirEjecucion(e.id); });

// ---------- Para hacer hoy ----------
// Lo que espera algo de Marian. Cada ítem trae el botón para resolverlo ahí mismo.
function pendientes() {
  const decision = [], mensajes = [], cierres = [];
  const ult = new Map(); // última ejecución por alojamiento (o por tarea)
  for (const e of [...ejecs.values()].sort((a, b) => a.creada - b.creada)) ult.set(e.slug || e.tipo, e);
  for (const e of ult.values()) {
    if (e.estado === 'esperando') decision.push({ ico: '✋', cls: 'espera', tit: e.titulo, txt: 'demo verificada: falta tu OK para publicar',
      sub: 'Mirá la vista local y la verificación antes de aprobar.', slug: e.slug,
      bt: (e.slug ? `<a href="/demo/${esc(e.slug)}/" target="_blank"><button>Vista local</button></a>` : '') + boton('Ver detalle', `data-act="ej" data-id="${e.id}"`) + boton('✓ Aprobar y publicar', `data-act="aprobar" data-id="${e.id}"`, 'pri') });
    if (e.estado === 'error') { const p = e.pasos.find(p => p.estado === 'error');
      decision.push({ ico: '!', cls: 'falla', tit: e.titulo, txt: `falló ${p?.nombre || 'un paso'}`, sub: p?.error?.titulo || '', slug: e.slug,
        bt: boton('Ver detalle', `data-act="ej" data-id="${e.id}"`) + boton('↻ Reintentar', `data-act="reintentar" data-id="${e.id}" data-desde="${p?.id || ''}"`, 'pri') }); }
  }
  for (const f of seg.filas) {
    const fc = `data-act="ficha" data-slug="${esc(f.slug)}"`;
    if (f.estado === 'Toca WhatsApp') mensajes.push({ ico: '💬', cls: 'wa', tit: f.alojamiento, txt: `toca WhatsApp: ${f.diasDesdeMail} días del mail sin respuesta`,
      sub: f.wa && f.wa.tipo !== 'fijo' ? (f.wa.tipo === 'probable' ? '¿celular? ' : '') + fmtWA(f.wa.numero) : 'Sin celular: elegís el contacto al abrir WhatsApp', slug: f.slug,
      bt: boton('Ver mensaje', fc) + boton(ICONO_WA + ' Abrir WhatsApp', `data-act="wa" data-slug="${esc(f.slug)}"`, 'wa-btn') });
    if (f.estado === 'Publicada') mensajes.push(f.archivos.mail
      ? { ico: '✉️', cls: 'run', tit: f.alojamiento, txt: 'mail listo: revisalo y pasalo a Gmail', sub: 'Queda como borrador, no se envía nada.', slug: f.slug, bt: boton('Ver mail y crear borrador', `data-act="mail" data-slug="${esc(f.slug)}"`, 'pri') }
      : { ico: '✉️', cls: 'run', tit: f.alojamiento, txt: 'demo publicada, falta escribir el mail', sub: 'Lo escribe el agente redactor; después lo revisás.', slug: f.slug, bt: boton('✉️ Escribir mail', `data-act="lanzar" data-slug="${esc(f.slug)}" data-desde="mail"`, 'pri') });
    if (f.estado === 'Borrador creado') mensajes.push({ ico: '📝', cls: 'run', tit: f.alojamiento, txt: 'borrador en Gmail: falta mandarlo',
      sub: f.fechas.borrador_creado ? `Creado ${hace(Math.floor((Date.now() - new Date(f.fechas.borrador_creado)) / 864e5))}` : '', slug: f.slug,
      bt: '<a href="https://mail.google.com/mail/#drafts" target="_blank" rel="noopener"><button>Abrir Gmail</button></a>' + boton('✓ Marqué mail enviado', `data-act="seg" data-slug="${esc(f.slug)}" data-accion="mail"`, 'pri') });
    if (f.estado === 'Respondió') cierres.push({ ico: '↩︎', cls: 'ok', tit: f.alojamiento, txt: 'respondió: ¿cómo terminó?',
      sub: f.respuesta?.resumen || 'Anotá qué dijeron para poder medir después.', slug: f.slug, bt: boton('Registrar resultado', fc, 'pri') });
  }
  return { decision, mensajes, cierres };
}
function pintarHoy() {
  const { decision, mensajes, cierres } = pendientes(), total = decision.length + mensajes.length + cierres.length;
  $('#nHoy').hidden = !total; $('#nHoy').textContent = total;
  if (vista !== 'hoy') return;
  const sinEmpezarA = cands.filter(c => grupoCand(c) === 'sin' && c.prioridad === 'A').length;
  const sinAuditarAB = cands.filter(c => grupoCand(c) === 'medidos' && ['A', 'B'].includes(c.prioridad)).length;
  const corriendo = [...ejecs.values()].filter(e => ['corriendo', 'en_cola'].includes(e.estado));
  const esperando = seg.filas.filter(f => ['Mail enviado', 'WhatsApp enviado', 'Toca WhatsApp'].includes(f.estado)).length;
  const kpi = (t, n, act) => `<button class="kpi" ${act}><span class="sub">${t}</span><b>${n}</b></button>`;
  const item = i => `<div class="item ${i.cls}"><div class="ic">${i.ico}</div><div class="txt"><b ${i.slug ? `data-act="ficha" data-slug="${esc(i.slug)}" class="link"` : ''}>${esc(i.tit)}</b> · ${esc(i.txt)}${i.sub ? `<div class="sub">${esc(i.sub)}</div>` : ''}</div><div class="bt">${i.bt}</div></div>`;
  const bloque = (t, xs) => xs.length ? `<h2>${t}</h2><div class="items">${xs.map(item).join('')}</div>` : '';
  $('#hoyCuerpo').innerHTML = `
    <div class="kpis">
      ${kpi('A y B sin auditar', sinAuditarAB, 'data-act="ir" data-vista="candidatos" data-chip="medidos"')}
      ${kpi('Auditados A sin empezar', sinEmpezarA, 'data-act="ir" data-vista="candidatos" data-chip="sin"')}
      ${kpi('Corriendo ahora', corriendo.length, 'data-act="ir" data-vista="actividad"')}
      ${kpi('Demos publicadas', seg.filas.length, 'data-act="ir" data-vista="seguimiento" data-chip="todos"')}
      ${kpi('Esperando respuesta', esperando, 'data-act="ir" data-vista="seguimiento" data-chip="esperando"')}
    </div>
    ${total ? bloque('Tu decisión', decision) + bloque('Mensajes para mandar', mensajes) + bloque('Respuestas para cerrar', cierres)
      : `<div class="vacio grande">✓ No hay nada esperándote.${sinAuditarAB ? `<br><button class="pri" data-act="ir" data-vista="candidatos" data-chip="medidos">Elegir cuáles auditar (${sinAuditarAB} A y B sin auditar)</button>` : sinEmpezarA ? `<br><button class="pri" data-act="ir" data-vista="candidatos" data-chip="sin">Ver los ${sinEmpezarA} auditados A sin empezar</button>` : ''}</div>`}
    ${corriendo.length ? `<h2>Corriendo ahora</h2><div class="items">${corriendo.map(e => { const p = e.pasos.find(p => p.estado === 'corriendo');
      return `<div class="item run"><div class="ic">${p?.icono || '⏳'}</div><div class="txt"><b>${esc(e.titulo)}</b> · ${p ? esc(p.nombre) + ' · ' + dur(p.inicio) : 'en cola'}<div class="sub">${esc(p?.ultima || '')}</div></div><div class="bt">${boton('Ver', `data-act="ej" data-id="${e.id}"`)}</div></div>`; }).join('')}</div>` : ''}`;
}

// ---------- Seguimiento (mail → WhatsApp → respuesta → cierre) ----------
const ORDEN_SEG = { 'Toca WhatsApp': 0, 'Respondió': 1, 'Publicada': 2, 'Borrador creado': 2.5, 'Mail enviado': 3, 'WhatsApp enviado': 4, 'Cerrado': 9 };
const GRUPO_SEG = { 'Toca WhatsApp': 'hacer', Publicada: 'hacer', 'Borrador creado': 'hacer', 'Mail enviado': 'esperando', 'WhatsApp enviado': 'esperando', 'Respondió': 'respondieron', Cerrado: 'cerrados' };
const CHIPS_SEG = [['abiertos', 'Abiertos'], ['hacer', 'Para hacer'], ['esperando', 'Esperando respuesta'], ['respondieron', 'Respondieron'], ['cerrados', 'Cerrados'], ['todos', 'Todos']];
const PILL_SEG = { 'Toca WhatsApp': 'wa', 'Respondió': 'ok', Publicada: '', 'Borrador creado': 'run', 'Mail enviado': 'espera', 'WhatsApp enviado': 'espera', Cerrado: '' };
const etapaSeg = f => f.estado === 'Cerrado' ? (f.resultado === 'Vendido' ? 'Aceptó' : f.motivo === 'Nunca respondió' ? 'Sin respuesta' : 'No aceptó') : f.estado;
const pillSeg = f => `<span class="pill ${f.estado === 'Cerrado' ? (f.resultado === 'Vendido' ? 'ok' : 'gris') : PILL_SEG[f.estado] || ''}">${esc(etapaSeg(f))}</span>`;
async function cargarSeguimiento() {
  seg = await api('/api/seguimiento');
  const n = seg.filas.filter(f => f.estado === 'Toca WhatsApp').length;
  $('#nToca').hidden = !n; $('#nToca').textContent = n;
  pintarSeguimiento(); pintarHoy(); repintarFicha();
}
function proximoSeg(f) {
  const s = `data-slug="${esc(f.slug)}"`;
  return {
    Publicada: f.archivos.mail ? boton('✉️ Ver mail y crear borrador', `data-act="mail" ${s}`, 'pri') : boton('✉️ Escribir mail', `data-act="lanzar" ${s} data-desde="mail"`, 'pri'),
    'Borrador creado': boton('✓ Marqué mail enviado', `data-act="seg" ${s} data-accion="mail"`, 'pri'),
    'Mail enviado': boton('Registrar respuesta', `data-act="ficha" ${s} data-foco="respuesta"`),
    'Toca WhatsApp': boton(ICONO_WA + ' Abrir WhatsApp', `data-act="wa" ${s}`, 'wa-btn'),
    'WhatsApp enviado': boton('Registrar respuesta', `data-act="ficha" ${s} data-foco="respuesta"`),
    'Respondió': boton('¿Cómo terminó?', `data-act="ficha" ${s} data-foco="respuesta"`, 'pri'),
  }[f.estado] || '';
}
function celdaWAseg(f) {
  if (f.fechas.whatsapp_enviado) return `${fechaCorta(f.fechas.whatsapp_enviado)}`;
  if (f.estado === 'Toca WhatsApp') return '<b class="verde">Toca hoy</b>';
  if (f.estado === 'Mail enviado' && f.faltanParaWhatsApp != null) return `<span class="sub">en ${f.faltanParaWhatsApp === 1 ? '1 día' : f.faltanParaWhatsApp + ' días'}</span>`;
  return '<span class="sub">—</span>';
}
function celdaRespuesta(f) {
  const r = f.respuesta || {};
  const etiqueta = f.estado === 'Cerrado' ? (f.resultado === 'Vendido' ? '' : f.motivo ? `<span class="pill gris">${esc(f.motivo)}</span>` : '') : r.interes ? `<span class="pill">${esc(r.interes)}</span>` : '';
  if (!etiqueta && !r.resumen) return '<span class="sub">—</span>';
  return `${etiqueta} <span class="sub resumen-corto" title="${esc(r.resumen || '')}">${esc(r.resumen || '')}</span>`;
}
// Métricas para medir: respuesta, aceptación y por qué no aceptan.
function metricas() {
  const fs = seg.filas, enviados = fs.filter(f => f.fechas.mail_enviado);
  const respondieron = fs.filter(f => f.fechas.respondio || f.resultado === 'Vendido' || (f.estado === 'Cerrado' && f.motivo && f.motivo !== 'Nunca respondió'));
  const aceptaron = fs.filter(f => f.resultado === 'Vendido');
  const dias = respondieron.filter(f => f.fechas.respondio && f.fechas.mail_enviado).map(f => (new Date(f.fechas.respondio) - new Date(f.fechas.mail_enviado)) / 864e5);
  const motivos = {}; for (const f of fs) if (f.estado === 'Cerrado' && f.resultado !== 'Vendido' && f.motivo) motivos[f.motivo] = (motivos[f.motivo] || 0) + 1;
  return { enviados: enviados.length, respondieron: respondieron.length, aceptaron: aceptaron.length,
    dias: dias.length ? dias.reduce((a, b) => a + b, 0) / dias.length : null, motivos: Object.entries(motivos).sort((a, b) => b[1] - a[1]) };
}
function pintarSeguimiento() {
  const n = { abiertos: 0, todos: seg.filas.length }; for (const f of seg.filas) { const g = GRUPO_SEG[f.estado]; n[g] = (n[g] || 0) + 1; if (f.estado !== 'Cerrado') n.abiertos++; }
  $('#chipsSeg').innerHTML = CHIPS_SEG.map(([k, t]) => `<button class="chip ${filtroSeg === k ? 'on' : ''}" data-chip="${k}">${t}<b>${n[k] || 0}</b></button>`).join('');
  const m = metricas(), maxM = Math.max(1, ...m.motivos.map(x => x[1]));
  $('#segMetricas').innerHTML = seg.filas.length ? `
    <div class="kpi"><span class="sub">Mails enviados</span><b>${m.enviados}</b></div>
    <div class="kpi"><span class="sub">Respondieron</span><b>${m.respondieron} <small>${pct(m.respondieron, m.enviados)}</small></b></div>
    <div class="kpi"><span class="sub">Aceptaron</span><b>${m.aceptaron} <small>${pct(m.aceptaron, m.enviados)}</small></b></div>
    <div class="kpi"><span class="sub">Tardan en responder</span><b>${m.dias == null ? '—' : nf(m.dias, 1) + ' días'}</b></div>
    <div class="kpi motivos"><span class="sub">Por qué no aceptan</span>${m.motivos.length ? m.motivos.map(([t, c]) => `<div class="barra-m"><span>${esc(t)}</span><i style="width:${Math.round(100 * c / maxM)}%"></i><b>${c}</b></div>`).join('') : '<div class="sub">Todavía nada cerrado.</div>'}</div>` : '';
  const q = $('#buscarSeg').value.toLowerCase();
  const fs = seg.filas.filter(f => (filtroSeg === 'todos' || (filtroSeg === 'abiertos' ? f.estado !== 'Cerrado' : GRUPO_SEG[f.estado] === filtroSeg))
    && (!q || [f.alojamiento, f.localidad, f.respuesta?.resumen, f.motivo].join(' ').toLowerCase().includes(q)))
    .sort((a, b) => ORDEN_SEG[a.estado] - ORDEN_SEG[b.estado] || a.alojamiento.localeCompare(b.alojamiento));
  $('#segAviso').textContent = seg.filas.length ? `A los ${seg.dias} días del mail sin respuesta pasan a "Toca WhatsApp". Nada se envía solo: vos tocás Enviar en Gmail y en WhatsApp.` : '';
  $('#tablaSeg tbody').innerHTML = !seg.filas.length ? '<tr><td colspan="6" class="vacio">Todavía no hay demos publicadas. Cuando publiques una, aparece acá.</td></tr>'
    : fs.length ? fs.map(f => `<tr class="fila ${fichaSlug === f.slug ? 'abierta' : ''} ${f.estado === 'Toca WhatsApp' ? 'toca' : ''}" data-slug="${esc(f.slug)}">
      <td><b>${esc(f.alojamiento)}</b><div class="sub">${esc(f.localidad || '')}</div></td>
      <td>${pillSeg(f)}</td>
      <td>${f.fechas.mail_enviado ? `${fechaCorta(f.fechas.mail_enviado)} <span class="sub">· ${hace(f.diasDesdeMail)}</span>` : '<span class="sub">—</span>'}</td>
      <td>${celdaWAseg(f)}</td>
      <td class="c-resp">${celdaRespuesta(f)}</td>
      <td class="c-acc">${proximoSeg(f)}</td></tr>`).join('') : '<tr><td colspan="6" class="vacio">Nada en este filtro.</td></tr>';
}
$('#chipsSeg').onclick = e => { const b = e.target.closest('[data-chip]'); if (b) { filtroSeg = b.dataset.chip; pintarSeguimiento(); } };
$('#buscarSeg').addEventListener('input', pintarSeguimiento);
async function accionSeg(slug, body) { await api('/api/seguimiento/' + slug, body); await cargarSeguimiento(); }
async function abrirWhatsApp(slug, texto) {
  const f = segDe(slug); texto = texto ?? f.mensaje;
  if (texto && texto !== f.mensaje) await api('/api/seguimiento/' + slug, { accion: 'mensaje', mensaje: texto === f.mensajeSugerido ? '' : texto });
  const num = f.wa && f.wa.tipo !== 'fijo' ? f.wa.numero : '';
  window.open(`https://wa.me/${num}?text=${encodeURIComponent(texto)}`, '_blank', 'noopener');
  toast('Se abrió WhatsApp con el mensaje. Cuando lo mandes, tocá "Marqué WhatsApp enviado".');
}

// ---------- Ficha lateral de un alojamiento ----------
function abrirFicha(slug, foco) {
  fichaSlug = slug; $('#ficha').hidden = false; document.body.classList.add('con-ficha');
  pintarFicha(); pintarCandidatos(); pintarSeguimiento();
  if (!costos) cargarCostos();
  if (foco) setTimeout(() => $('#ficha [data-foco="' + foco + '"]')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
}
function cerrarFicha() { fichaSlug = null; $('#ficha').hidden = true; document.body.classList.remove('con-ficha'); pintarCandidatos(); pintarSeguimiento(); }
$('#fichaCerrar').onclick = cerrarFicha;
document.addEventListener('keydown', e => { if (e.key === 'Escape' && fichaSlug && !$('#dlgMail').open) cerrarFicha(); });
// No repintar mientras se escribe en la ficha (se perdería lo tipeado).
function repintarFicha() { if (fichaSlug && !$('#ficha').contains(document.activeElement)) pintarFicha(); }
function pintarFicha() {
  const slug = fichaSlug, c = cands.find(x => x.slug === slug), f = segDe(slug);
  if (!c && !f) { $('#fichaCuerpo').innerHTML = '<div class="vacio">Ese alojamiento ya no está en la lista.</div>'; return; }
  const a = c?.archivos || {}, nom = c?.alojamiento || f.alojamiento;
  const demo = c?.demo_publicada || f?.demo;
  const accesos = fichaAccesos(slug, c, f, a, demo);
  const extra = a.wiki ? `<a class="sub" href="/archivo?ruta=wiki/prospectos/${esc(slug)}.md" target="_blank">ficha wiki</a>` : '';
  const mias = [...ejecs.values()].filter(e => e.slug === slug).sort((x, y) => y.creada - x.creada);
  const gasto = costos ? costos.corridas.filter(r => r.slug === slug) : [];
  const tok = gasto.reduce((s, r) => s + (r.tokens?.total || 0), 0), usd = gasto.reduce((s, r) => s + (r.usd || 0), 0);
  $('#fichaCuerpo').innerHTML = `
    <h2>${esc(nom)}</h2>
    <div class="sub">${esc(c?.localidad || f?.localidad || '')}${c?.prioridad ? ` · prioridad ${esc(c.prioridad)} (${esc(c.puntaje)})` : ''}</div>
    ${accesos}${extra ? `<div class="links">${extra}</div>` : ''}
    ${c ? `<div class="bloque"><div class="fila-est">${avance(c)}<span class="sub">${esc(estTxt(c))}</span></div><div class="etapas-txt">${ETAPAS.map(esc).join(' → ')}</div>${f && !ejecDe(c) && c.ultima?.estado !== 'error' ? '' : `<div class="botones">${btnProximo(c)}</div>`}</div>` : ''}
    ${f ? fichaSeguimiento(f) : ''}
    ${c?.problemas ? `<div class="bloque"><h3>Qué le falta a su web</h3><p class="sub">${esc(c.problemas)}</p></div>` : ''}
    <div class="bloque"><h3>Actividad</h3>${mias.length ? mias.slice(0, 6).map(e => `<button class="mini-ej" data-act="ej" data-id="${e.id}"><span>${fecha(e.creada)}</span><span class="mini">${e.pasos.map(p => `<i class="${p.estado}" title="${esc(p.nombre)}"></i>`).join('')}</span><span class="pill ${e.estado}">${ESTADOS_EJ[e.estado] || e.estado}</span></button>`).join('') : '<div class="sub">Todavía no corrió nada.</div>'}
      ${gasto.length ? `<div class="sub" style="margin-top:8px">Costo de esta demo: <b>${fmtTok(tok)} tokens</b> · ≈ ${fmtUSD(usd)} si fuera por API (con tu plan no se paga aparte).</div>` : ''}</div>`;
}
// Cuatro accesos grandes arriba de la ficha: web vieja, demo, verificación y mail.
function fichaAccesos(slug, c, f, a, demo) {
  const web = c?.web || f?.web, v = c?.verif, est = f?.estado || c?.estado || '';
  const dominio = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return u; } };
  const tarjeta = (cls, ico, tit, sub, attrs) => attrs
    ? `<a class="acceso ${cls}" ${attrs}><span class="ico">${ico}</span><b>${tit}</b><span>${sub}</span></a>`
    : `<div class="acceso apagado"><span class="ico">${ico}</span><b>${tit}</b><span>${sub}</span></div>`;
  const ext = u => `href="${esc(u)}" target="_blank" rel="noopener"`;
  const tieneMail = a.mail || f?.archivos?.mail, F = f?.fechas || {};
  const mailSub = F.mail_enviado ? `Enviado · ${fechaCorta(F.mail_enviado)}`
    : F.borrador_creado ? `Borrador en Gmail · ${fechaCorta(F.borrador_creado)}<br><i>Falta marcar enviado</i>`
    : tieneMail ? 'Escrito: revisalo y creá el borrador' : demo ? 'Sin escribir todavía' : 'Después de publicar';
  const mailToca = ['Publicada', 'Borrador creado'].includes(est) || (!!demo && !F.mail_enviado);
  return `<div class="accesos">
    ${tarjeta('', '🕸️', 'Web vieja', web ? esc(dominio(web)) : 'Sin web', web && ext(web))}
    ${demo ? tarjeta('demo', '✨', 'Demo publicada', esc(dominio(demo)), ext(demo))
      : tarjeta('', '✨', 'Demo', a.demo ? 'Vista local (sin publicar)' : 'Todavía no está', a.demo && ext(`/demo/${slug}/`))}
    ${tarjeta(v ? (v.ok === false ? 'mal' : 'bien') : '', v?.ok === false ? '⚠️' : '✅', 'Verificación', v ? esc(v.texto) : 'Todavía no se hizo',
      v && ext(`/archivo?ruta=data/prospectos/${slug}/verificacion.md`))}
    ${tarjeta('mail' + (mailToca ? ' toca' : ''), '✉️', 'Mail', mailSub, (tieneMail || demo) && `href="#" data-act="mail" data-slug="${esc(slug)}"`)}
  </div>`;
}
function fichaSeguimiento(f) {
  const F = f.fechas, w = f.wa, r = f.respuesta || {};
  const linea = [['Publicada', true, ''], ['Borrador en Gmail', F.borrador_creado], ['Mail enviado', F.mail_enviado], ['WhatsApp', F.whatsapp_enviado], ['Respondió', F.respondio], [f.estado === 'Cerrado' ? etapaSeg(f) : 'Cierre', F.cerrado]]
    .map(([t, d]) => `<div class="${d ? 'hecho' : ''}">${esc(t)}${d && d !== true ? ' · ' + fechaCorta(d) : ''}</div>`).join('');
  const contacto = w ? (w.tipo === 'fijo' ? `☎ ${esc(w.original)} (fijo, sin WhatsApp)` : `${w.tipo === 'probable' ? '¿celular? ' : ''}${esc(fmtWA(w.numero))}`) : 'Sin teléfono';
  const fuenteMsg = { 'whatsapp.md': 'redactado por /whatsapp', editado: 'editado por vos', plantilla: 'sugerido' }[f.mensajeFuente];
  const sinNumero = !w || w.tipo === 'fijo';
  const conWA = !['Publicada', 'Borrador creado', 'Cerrado'].includes(f.estado);
  const tipoAct = f.estado === 'Cerrado' ? (f.resultado === 'Vendido' ? 'acepto' : f.motivo === 'Nunca respondió' ? 'sin_respuesta' : 'rechazo') : f.estado === 'Respondió' ? 'respondio' : '';
  const opc = (xs, v, vacio) => `<option value="">${vacio}</option>` + xs.map(x => `<option ${x === v ? 'selected' : ''}>${esc(x)}</option>`).join('');
  const puedeResp = !['Publicada', 'Borrador creado'].includes(f.estado);
  return `
  <div class="bloque" data-slug="${esc(f.slug)}">
    <h3>Seguimiento ${pillSeg(f)}</h3>
    <div class="timeline">${linea}</div>
    <div class="sub">${f.email ? '✉ ' + esc(f.email) + ' · ' : ''}${contacto}</div>
    ${F.mail_enviado && f.estado !== 'Cerrado' ? `<label class="sub">Mail enviado el <input type="date" data-f="fecha_mail" value="${isoDia(F.mail_enviado)}"></label>` : ''}
    ${f.estado === 'Toca WhatsApp' ? `<div class="aviso-wa">Pasaron ${f.diasDesdeMail} días del mail y no respondieron: toca escribirles por WhatsApp.</div>` : ''}
    <div class="botones">${proximoSeg(f).replace(/data-act="ficha"[^>]*>/, 'data-act="foco-resp">')}</div>
  </div>
  ${conWA ? `<div class="bloque" data-slug="${esc(f.slug)}">
    <h3>💬 WhatsApp <span class="sub">(${fuenteMsg})</span></h3>
    <textarea rows="5" data-f="msg">${esc(f.mensaje)}</textarea>
    ${(f.avisosMensaje || []).length ? `<ul class="avisos-mail">${f.avisosMensaje.map(t => `<li class="revisar">${esc(t)}</li>`).join('')}</ul>` : ''}
    <div class="botones">
      <button class="wa-btn" data-f="abrir-wa">${ICONO_WA} ${sinNumero ? 'Abrir y elegir contacto' : 'Abrir WhatsApp'}</button>
      <button data-f="copiar">Copiar</button>
      ${['Toca WhatsApp', 'Mail enviado'].includes(f.estado) ? '<button data-f="whatsapp">✓ Marqué WhatsApp enviado</button>' : ''}
      ${f.mensajeFuente === 'editado' ? '<button data-f="restaurar">Volver al sugerido</button>' : ''}
    </div>
    ${sinNumero ? `<div class="sub">${w ? 'El teléfono que tenemos es fijo.' : 'No tenemos teléfono.'} Si conseguís un celular, elegilo al abrir WhatsApp.</div>` : w.tipo === 'probable' ? '<div class="sub">El número no dice si es celular: si WhatsApp no lo encuentra, es fijo.</div>' : ''}
  </div>` : ''}
  ${puedeResp ? `<div class="bloque resp" data-slug="${esc(f.slug)}" data-foco="respuesta" data-tipo-act="${tipoAct}" data-tipo="${tipoAct}">
    <h3>Respuesta</h3>
    <div class="segmentado" role="radiogroup">
      ${[['respondio', '↩︎ Respondió'], ['acepto', '🎉 Aceptó'], ['rechazo', 'No aceptó'], ['sin_respuesta', 'Nunca respondió']].map(([v, t]) =>
        `<label><input type="radio" name="tipo-${esc(f.slug)}" value="${v}" ${v === tipoAct ? 'checked' : ''}><span>${t}</span></label>`).join('')}
    </div>
    <div class="campos">
      <label class="si-resp">Por dónde <select data-f="canal">${opc(seg.canales, r.canal, '—')}</select></label>
      <label class="si-respondio">Cómo viene <select data-f="interes">${opc(seg.interes, r.interes, '—')}</select></label>
      <label class="si-motivo">Motivo <select data-f="motivo">${opc(seg.motivos.filter(m => m !== 'Nunca respondió'), f.motivo, 'Elegí el motivo')}</select></label>
      <label class="si-resp ancho">Qué dijeron <textarea rows="3" data-f="resumen" placeholder="Ej.: les gustó pero quieren saber el precio; ya tienen a alguien que les hace la web…">${esc(r.resumen || '')}</textarea></label>
    </div>
    <div class="botones"><button class="pri" data-f="guardar-resp">Guardar</button>
      <select data-f="estado" title="Corregir el estado a mano" class="chico">
        <option value="">Corregir estado a mano…</option>
        ${seg.estados.filter(e => e !== 'Cerrado').map(e => `<option value="${e}">${e}</option>`).join('')}
      </select></div>
    <div class="sub">Sirve para medir después: cuántos responden, cuántos aceptan y por qué no.</div>
  </div>` : ''}`;
}
function ajustarResp(bloque) {
  const t = bloque.querySelector('input[type=radio]:checked')?.value || '';
  bloque.dataset.tipo = t;
}
$('#ficha').addEventListener('change', accion(async ev => {
  const el = ev.target, bl = el.closest('.bloque'); if (!bl) return;
  const slug = bl.dataset.slug, f = segDe(slug); if (!f) return;
  if (el.type === 'radio') return ajustarResp(bl);
  const k = el.dataset.f;
  if (k === 'fecha_mail' && el.value) await accionSeg(slug, { accion: 'fecha_mail', fecha: el.value });
  if (k === 'estado' && el.value) await accionSeg(slug, { accion: 'estado', estado: el.value });
  if (k === 'msg') {
    const t = el.value.trim(), propio = t && t !== f.mensajeSugerido;
    await api('/api/seguimiento/' + slug, { accion: 'mensaje', mensaje: propio ? t : '' });
    f.mensaje = propio ? t : f.mensajeSugerido; f.mensajeFuente = propio ? 'editado' : f.mensajeFuente;
  }
}));
$('#ficha').addEventListener('click', accion(async ev => {
  const b = ev.target.closest('[data-f]'); if (!b || !['BUTTON', 'A'].includes(b.tagName)) return;
  const bl = b.closest('.bloque'), slug = bl.dataset.slug, f = segDe(slug), k = b.dataset.f;
  const texto = bl.querySelector('[data-f="msg"]')?.value.trim();
  if (k === 'abrir-wa') return abrirWhatsApp(slug, texto || f.mensaje);
  if (k === 'copiar') { await navigator.clipboard.writeText(texto || f.mensaje); toast('Mensaje copiado.'); return; }
  if (k === 'restaurar') return accionSeg(slug, { accion: 'mensaje', mensaje: '' });
  if (k === 'whatsapp') return accionSeg(slug, { accion: 'whatsapp' });
  if (k === 'guardar-resp') {
    const tipo = bl.querySelector('input[type=radio]:checked')?.value || '';
    const val = n => bl.querySelector(`[data-f="${n}"]`)?.value ?? '';
    const body = { accion: 'respuesta', canal: val('canal'), resumen: val('resumen'), interes: tipo === 'respondio' || tipo === 'acepto' || tipo === 'rechazo' ? val('interes') : '' };
    if (tipo === 'rechazo') body.motivo = val('motivo');
    if (tipo === 'acepto') body.motivo = '';
    if (tipo && tipo !== bl.dataset.tipoAct) body.tipo = tipo;
    b.disabled = true;
    try { document.activeElement?.blur(); await accionSeg(slug, body); } finally { b.disabled = false; }
    toast(body.tipo === 'acepto' ? `🎉 ${f.alojamiento}: aceptó.` : body.tipo ? `${f.alojamiento}: ${etapaSeg(segDe(slug))}.` : 'Guardado.');
  }
}));

// ---------- Costos (tokens por demo y por paso) ----------
async function cargarCostos() {
  costos = await api('/api/costos');
  if (vista === 'costos') pintarCostos();
  if (fichaSlug) repintarFicha();
}
const sumar = rs => rs.reduce((s, r) => ({ tok: s.tok + (r.tokens?.total || 0), usd: s.usd + (r.usd || 0), conTok: s.conTok || !!r.tokens }), { tok: 0, usd: 0, conTok: false });
function pintarCostos() {
  if (!costos) return;
  const rs = costos.corridas, pros = rs.filter(r => r.tipo === 'prospecto');
  const porSlug = new Map(); for (const r of pros) { if (!porSlug.has(r.slug)) porSlug.set(r.slug, []); porSlug.get(r.slug).push(r); }
  // "Demo" = alojamiento con un Construir que salió bien.
  const demos = [...porSlug.entries()].filter(([, xs]) => xs.some(r => r.paso === 'construir' && r.estado === 'ok'));
  const prom = demos.length ? demos.map(([, xs]) => sumar(xs)).reduce((a, b) => ({ tok: a.tok + b.tok, usd: a.usd + b.usd }), { tok: 0, usd: 0 }) : null;
  const mes = new Date(); mes.setDate(1); mes.setHours(0, 0, 0, 0);
  const delMes = sumar(rs.filter(r => r.inicio >= mes.getTime()));
  const pasos = ['construir', 'verificar', 'mail'];
  const porPaso = pasos.map(p => [p, pros.filter(r => r.paso === p)]);
  const totPros = sumar(pros).tok, caro = porPaso.map(([p, xs]) => [p, sumar(xs).tok]).sort((a, b) => b[1] - a[1])[0];
  const nombre = id => info.pasos.find(p => p.id === id)?.nombre || id;
  const sinTok = rs.filter(r => !r.tokens).length;
  $('#costosKpis').innerHTML = `
    <div class="kpi"><span class="sub">Promedio por demo</span><b>${prom ? fmtTok(prom.tok / demos.length) + ' tokens' : '—'}</b></div>
    <div class="kpi"><span class="sub">≈ por demo si fuera API</span><b>${prom ? fmtUSD(prom.usd / demos.length) : '—'}</b></div>
    <div class="kpi"><span class="sub">Este mes (todo)</span><b>${fmtTok(delMes.tok)} <small>${fmtUSD(delMes.usd)}</small></b></div>
    <div class="kpi"><span class="sub">Paso más pesado</span><b>${caro && caro[1] ? nombre(caro[0]) + ' · ' + pct(caro[1], totPros) : '—'}</b></div>`;
  $('#chipsCostos').innerHTML = [['demo', 'Por demo'], ['paso', 'Por paso'], ['tareas', 'Relevar y auditar']].map(([k, t]) => `<button class="chip ${vistaCostos === k ? 'on' : ''}" data-chip="${k}">${t}</button>`).join('');
  let cab, filas;
  if (vistaCostos === 'demo') {
    cab = ['Alojamiento', ...pasos.map(nombre), 'Total tokens', '≈ US$ API', 'Corridas'];
    filas = [...porSlug.entries()].sort((a, b) => sumar(b[1]).tok - sumar(a[1]).tok).map(([slug, xs]) => {
      const c = cands.find(x => x.slug === slug), t = sumar(xs), fallas = xs.filter(r => r.estado === 'error').length;
      return `<tr class="fila" data-slug="${esc(slug)}"><td><b>${esc(c?.alojamiento || xs[0].titulo || slug)}</b></td>${pasos.map(p => { const s = sumar(xs.filter(r => r.paso === p)); return `<td>${s.conTok ? fmtTok(s.tok) : xs.some(r => r.paso === p) ? '<span class="sub">sin dato</span>' : '<span class="sub">—</span>'}</td>`; }).join('')}
        <td><b>${t.conTok ? fmtTok(t.tok) : '—'}</b></td><td>${fmtUSD(t.usd)}</td><td>${xs.length}${fallas ? ` <span class="sub">(${fallas} con error)</span>` : ''}</td></tr>`;
    });
  } else if (vistaCostos === 'paso') {
    cab = ['Paso', 'Corridas', 'Promedio por corrida', 'Total tokens', '≈ US$ API', '% del total'];
    filas = porPaso.map(([p, xs]) => { const s = sumar(xs), con = xs.filter(r => r.tokens).length;
      return `<tr><td><b>${esc(nombre(p))}</b></td><td>${xs.length}</td><td>${con ? fmtTok(s.tok / con) : '—'}</td><td>${s.conTok ? fmtTok(s.tok) : '—'}</td><td>${fmtUSD(s.usd)}</td><td>${pct(s.tok, totPros)}</td></tr>`; });
  } else {
    cab = ['Tarea', 'Fecha', 'Estado', 'Tokens', '≈ US$ API'];
    filas = rs.filter(r => r.tipo !== 'prospecto').reverse().map(r => `<tr><td><b>${esc(r.titulo)}</b></td><td>${fecha(r.inicio)}</td><td><span class="pill ${r.estado}">${ESTADOS_PASO[r.estado] || r.estado}</span></td><td>${fmtTok(r.tokens?.total)}</td><td>${fmtUSD(r.usd)}</td></tr>`);
  }
  $('#tablaCostos').innerHTML = `<thead><tr>${cab.map(t => `<th>${t}</th>`).join('')}</tr></thead><tbody>${filas.join('') || `<tr><td colspan="${cab.length}" class="vacio">Todavía no hay corridas con datos.</td></tr>`}</tbody>`;
  $('#costosNota').textContent = (costos.simulado ? 'Modo simulación: los números son de mentira. ' : '') + (sinTok ? `${sinTok} corrida${sinTok === 1 ? '' : 's'} de antes de este cambio no guardaron tokens (solo US$). ` : '') + 'Los pasos con error también cuentan: igual gastaron.';
}
$('#chipsCostos').onclick = e => { const b = e.target.closest('[data-chip]'); if (b) { vistaCostos = b.dataset.chip; pintarCostos(); } };

// ---------- Clics comunes (data-act) ----------
document.addEventListener('click', accion(async ev => {
  const t = ev.target.closest('[data-act]');
  if (!t) {
    // Clic en una fila de tabla (fuera de botones, links y checkboxes) → abre la ficha.
    const tr = ev.target.closest('tr.fila[data-slug]');
    if (tr && !ev.target.closest('a, button, input, select, label')) abrirFicha(tr.dataset.slug);
    return;
  }
  if (t.tagName === 'A') ev.preventDefault();
  const { act, slug, id } = t.dataset;
  if (act === 'ficha') return abrirFicha(slug, t.dataset.foco);
  // Desde Candidatos: ir a la solapa Seguimiento con la ficha de ese alojamiento abierta y su fila a la vista.
  if (act === 'seguir') {
    const f = segDe(slug);
    if (f && !(filtroSeg === 'todos' || (filtroSeg === 'abiertos' ? f.estado !== 'Cerrado' : GRUPO_SEG[f.estado] === filtroSeg))) filtroSeg = f.estado === 'Cerrado' ? 'todos' : 'abiertos';
    $('#buscarSeg').value = '';
    irA('seguimiento'); abrirFicha(slug);
    $(`#tablaSeg tr.fila[data-slug="${CSS.escape(slug)}"]`)?.scrollIntoView({ block: 'center' });
    return;
  }
  if (act === 'foco-resp') return $('#ficha [data-foco="respuesta"]')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  if (act === 'ej') { if (fichaSlug) cerrarFicha(); return abrirEjecucion(id); }
  if (act === 'mail') return abrirMail(slug);
  if (act === 'wa') return abrirWhatsApp(slug);
  if (act === 'seg') { await accionSeg(slug, { accion: t.dataset.accion }); return; }
  if (act === 'ir') { if (t.dataset.chip) { if (t.dataset.vista === 'candidatos') filtroCand = t.dataset.chip; else filtroSeg = t.dataset.chip; pintarCandidatos(); pintarSeguimiento(); } return irA(t.dataset.vista); }
  t.disabled = true;
  try {
    if (act === 'lanzar') await lanzar(slug, t.dataset.desde);
    if (act === 'auditar') { const [e] = await api('/api/ejecuciones', { tarea: 'auditar', arg: slug }); ejecs.set(e.id, e); toast(`${cands.find(c => c.slug === slug)?.alojamiento || slug}: auditando con IA.`); pintarCandidatos(); pintarLista(); pintarHoy(); }
    if (act === 'aprobar') { const r = await api(`/api/ejecuciones/${id}/aprobar`, {}); ejecs.set(r.id, r); toast('Aprobada: arranca la publicación.'); pintarLista(); pintarHoy(); }
    if (act === 'reintentar') { const r = await api(`/api/ejecuciones/${id}/reintentar`, t.dataset.desde ? { desde: t.dataset.desde } : {}); ejecs.set(r.id, r); toast('Reintentando.'); pintarLista(); pintarHoy(); }
  } finally { if (document.contains(t)) t.disabled = false; }
}));

// ---------- Mail: ver/editar mail.md y crear el borrador en Gmail (no envía nada) ----------
let mailActual = null;
// Ejecución del redactor en curso para este alojamiento (botón "Rehacer con IA").
const redactando = slug => [...ejecs.values()].find(e => e.slug === slug && ['corriendo', 'en_cola'].includes(e.estado) && e.pasos.some(p => p.id === 'mail' && ['corriendo', 'en_cola'].includes(p.estado)));
const avisoRedactor = slug => redactando(slug) ? `<div class="aviso-mail">✍️ El agente redactor está escribiendo el mail de nuevo… Cuando termine, el texto se actualiza solo acá.</div>` : '';
async function abrirMail(slug) {
  mailActual = await api('/api/mail/' + slug);
  pintarMail(); const d = $('#dlgMail'); if (!d.open) d.showModal();
}
function pintarMail() {
  const m = mailActual, g = m.gmail;
  $('#dlgMailTit').textContent = 'Mail para ' + m.alojamiento;
  const gm = !g.cliente ? `<div class="aviso-mail">Gmail no está configurado todavía: seguí la guía <a href="/archivo?ruta=wiki/herramientas/gmail.md" target="_blank">wiki/herramientas/gmail.md</a> (5 minutos, gratis).</div>`
    : !g.conectado ? `<div class="aviso-mail">Gmail no está conectado. <a href="/api/gmail/conectar"><button class="pri">Conectar Gmail (${esc(g.esperada)})</button></a></div>`
    : `<div class="sub">Borradores en <b>${esc(g.cuenta)}</b> · salen desde <b>${esc(g.desde)}</b>${g.replyTo && g.replyTo !== g.desde ? ` · las respuestas van a <b>${esc(g.replyTo)}</b>` : ''} · <a href="#" data-m="desconectar">desconectar</a></div>`;
  if (!m.existe) { $('#dlgMailCuerpo').innerHTML = `${gm}${avisoRedactor(m.slug)}<div class="vacio">Todavía no hay mail para este alojamiento.<br><br>${redactando(m.slug) ? '' : '<button class="pri" data-m="rehacer">✍️ Escribirlo con IA</button>'}</div>`; return; }
  const fs = segDe(m.slug), enviado = fs?.fechas?.mail_enviado;
  const yaCreado = enviado ? `<div class="mail-estado hecho"><span>✓ <b>Mail enviado</b> el ${fechaCorta(enviado)}</span>${m.borrador ? `<a href="${esc(m.borrador.link)}" target="_blank" rel="noopener"><button>Abrir en Gmail</button></a>` : ''}</div>`
    : m.borrador ? `<div class="mail-estado"><span>📝 <b>Borrador en Gmail</b> desde el ${fecha(m.borrador.fecha)}, para ${esc(m.borrador.para || '')}.<br><span class="sub">Revisalo en Gmail, mandalo vos y después marcalo acá.</span></span>
        <a href="${esc(m.borrador.link)}" target="_blank" rel="noopener"><button>Abrir en Gmail</button></a>
        ${fs?.estado === 'Borrador creado' ? '<button class="pri" data-m="enviado">✓ Marqué mail enviado</button>' : ''}</div>`
    : `<div class="mail-estado"><span>✍️ <b>Todavía no está en Gmail.</b> <span class="sub">Revisá el texto y tocá "Crear borrador en Gmail" abajo.</span></span></div>`;
  const avisos = m.avisos.map(a => `<li class="${a.grave ? 'grave' : a.revisar ? 'revisar' : ''}">${esc(a.t)}</li>`).join('');
  $('#dlgMailCuerpo').innerHTML = `${gm}${avisoRedactor(m.slug)}${yaCreado}
    <div class="mail-grid">
      <div class="mail-form">
        <label>Para <input data-m="para" list="mailOpciones" value="${esc(m.para)}" placeholder="email del alojamiento"></label>
        <datalist id="mailOpciones">${m.opciones.map(o => `<option value="${esc(o)}">`).join('')}</datalist>
        ${m.opciones.length > 1 ? `<div class="sub">En su web figuran: ${m.opciones.map(esc).join(', ')}</div>` : ''}
        <label>Asunto <input data-m="asunto" value="${esc(m.asunto)}"></label>
        <label>Texto <textarea data-m="cuerpo" rows="17">${esc(m.cuerpo)}</textarea></label>
        ${avisos ? `<ul class="avisos-mail">${avisos}</ul>` : '<div class="sub ok-mail">✓ Pasa las reglas anti-spam (un link, una imagen, sin palabras de promo, línea de baja, pregunta al final) y no dice nada de su web que no esté comprobado.</div>'}
      </div>
      <div class="mail-img">
        <div class="sub">Va debajo del link, y al tocarla abre la demo:</div>
        ${m.captura ? `<a href="${esc(m.demo)}" target="_blank" rel="noopener"><img src="/captura/${esc(m.slug)}?t=${Date.now()}" alt="Captura de la demo en celular"></a>` : '<div class="vacio">Sin captura todavía: se saca sola al crear el borrador.</div>'}
        <button data-m="captura">${m.captura ? '↻ Rehacer captura' : '📸 Sacar captura'}</button>
      </div>
    </div>
    <div class="botones">
      <button data-m="guardar">Guardar cambios</button>
      <button data-m="rehacer" ${redactando(m.slug) ? 'disabled' : ''} title="El agente redactor lo escribe de nuevo teniendo en cuenta los avisos de arriba y tu indicación. Reemplaza el texto de acá.">↻ Rehacer con IA</button>
      <input data-m="indicaciones" class="indicaciones" placeholder="Indicación para rehacerlo (opcional), ej.: más cálido, mencioná las fotos">
      <button class="pri" data-m="borrador" ${g.conectado ? '' : 'disabled title="Primero conectá Gmail"'} ${m.borrador ? 'title="Saca el borrador anterior de Gmail y crea uno nuevo con lo que ves acá"' : ''}>${m.borrador ? '↻ Crear de nuevo en Gmail' : '📝 Crear borrador en Gmail'}</button>
      <button disabled title="Más adelante: por ahora lo mandás vos desde Gmail">Enviar (pronto)</button>
    </div>
    <div class="sub">Nada se envía desde acá: el borrador queda en Gmail, lo revisás y tocás Enviar vos. Después marcá "Mail enviado".</div>`;
}
const datosMail = () => Object.fromEntries(['para', 'asunto', 'cuerpo'].map(k => [k, $(`#dlgMailCuerpo [data-m="${k}"]`)?.value ?? '']));
$('#dlgMailCuerpo').addEventListener('click', accion(async ev => {
  const b = ev.target.closest('[data-m]'); if (!b || b.tagName === 'INPUT' || b.tagName === 'TEXTAREA') return;
  ev.preventDefault();
  const slug = mailActual.slug, acc = b.dataset.m, m0 = mailActual;
  const recargar = async () => { const d = datosMail(); mailActual = await api('/api/mail/' + slug); if (mailActual.existe) Object.assign(mailActual, d); pintarMail(); };
  b.disabled = true;
  try {
    if (acc === 'desconectar') { await api('/api/gmail/desconectar', {}); await recargar(); }
    if (acc === 'rehacer') {
      if (m0.existe && !confirm('El agente redactor va a escribir el mail de nuevo y reemplaza este texto (los cambios que no guardaste se pierden). ¿Sigo?')) return;
      const ind = $('#dlgMailCuerpo [data-m="indicaciones"]')?.value.trim() || '';
      const avisos = (m0.avisos || []).map(a => '- ' + a.t);
      const instrucciones = [ind && 'Pedido de Marian: ' + ind, avisos.length && 'Avisos del análisis del mail anterior, corregilos:\n' + avisos.join('\n')].filter(Boolean).join('\n\n');
      const r = await api('/api/ejecuciones', { slugs: [slug], desde: 'mail', instrucciones });
      if (r.errores.length) throw new Error(r.errores.join('\n'));
      r.creadas.forEach(e => ejecs.set(e.id, e)); pintarMail(); pintarLista();
      toast('El redactor está escribiendo el mail de nuevo. Tarda uno o dos minutos; podés cerrar esta ventana.');
    }
    if (acc === 'enviado') { await accionSeg(slug, { accion: 'mail' }); pintarMail(); repintarFicha(); toast('Marcado como enviado.'); }
    if (acc === 'guardar') { const r = await api('/api/mail/' + slug, datosMail()); mailActual = { ...mailActual, ...datosMail(), avisos: r.avisos }; pintarMail(); toast('Guardado en mail.md.'); }
    if (acc === 'captura') { toast('Sacando la captura de la demo en celular…'); await api(`/api/mail/${slug}/captura`, {}); await recargar(); toast('Captura lista.'); }
    if (acc === 'borrador') {
      toast('Creando el borrador en Gmail…');
      const r = await api(`/api/mail/${slug}/borrador`, datosMail());
      mailActual = await api('/api/mail/' + slug); pintarMail(); cargarSeguimiento();
      toast(`${r.reemplazado ? 'Borrador nuevo creado (el anterior se sacó de Borradores)' : 'Borrador creado'} en Gmail. Revisalo ahí y mandalo vos; después marcá "Mail enviado".`);
    }
  } finally { if (document.contains(b)) b.disabled = false; }
}));
// Al volver de autorizar en Google.
(() => {
  const g = new URLSearchParams(location.search).get('gmail'); if (!g) return;
  history.replaceState(null, '', location.pathname + location.hash);
  setTimeout(() => g.startsWith('ok:') ? toast('Gmail conectado: ' + g.slice(3)) : toast('Gmail: ' + g, true), 300);
})();

// ---------- Ejecuciones ----------
async function cargarEjecuciones() { (await api('/api/ejecuciones')).forEach(e => ejecs.set(e.id, e)); pintarLista(); }
function pintarLista() {
  const lista = [...ejecs.values()].sort((a, b) => b.creada - a.creada);
  const n = lista.filter(e => ['corriendo', 'en_cola'].includes(e.estado)).length, w = lista.filter(e => e.estado === 'esperando').length;
  $('#nCorriendo').hidden = !(n + w); $('#nCorriendo').textContent = n + w;
  $('#listaEjec').innerHTML = lista.length ? lista.map(e => `
    <button class="item-ejec ${e.id === actual ? 'activo' : ''}" data-id="${e.id}">
      <div class="fila"><b>${esc(e.titulo)}</b><span class="pill ${e.estado}">${ESTADOS_EJ[e.estado] || e.estado}</span></div>
      <div class="mini">${e.pasos.map(p => `<i class="${p.estado}" title="${esc(p.nombre)}: ${ESTADOS_PASO[p.estado]}"></i>`).join('')}</div>
      <small>${fecha(e.creada)}</small>
    </button>`).join('') : '<div class="vacio">Todavía no hay ejecuciones.</div>';
}
$('#listaEjec').onclick = e => { const b = e.target.closest('.item-ejec'); if (b) abrirEjecucion(b.dataset.id); };

async function abrirEjecucion(id) {
  actual = id; irA('actividad');
  const e = await api('/api/ejecuciones/' + id).catch(() => null);
  if (!e) { $('#detalleEjec').innerHTML = '<div class="vacio">Esa ejecución ya no existe.</div>'; return; }
  detalleLog = e;
  const r = { ...e, pasos: e.pasos.map(({ log, ...p }) => p) }; ejecs.set(id, r);
  const foco = e.pasos.find(p => ['error', 'corriendo', 'esperando'].includes(p.estado)) || [...e.pasos].reverse().find(p => p.estado === 'ok') || e.pasos[0];
  pasoSel = foco.id; pintarLista(); pintarDetalle();
}
function pintarDetalle() {
  const e = ejecs.get(actual); if (!e) return;
  const vivo = ['corriendo', 'en_cola', 'esperando'].includes(e.estado);
  const hayDemo = e.slug && e.pasos.some(p => p.id === 'construir' && p.estado === 'ok' || p.estado === 'saltado');
  // Demo publicada: la URL que dejó el paso Publicar, o la que ya figura en candidatos.
  const demoPub = e.slug && (e.pasos.find(p => p.id === 'publicar' && p.estado === 'ok')?.resultado?.url
    || cands.find(c => c.slug === e.slug)?.demo_publicada);
  $('#detalleEjec').innerHTML = `
    <div class="cab-ejec">
      <h2>${esc(e.titulo)}</h2><span class="pill ${e.estado}">${ESTADOS_EJ[e.estado] || e.estado}</span>
      <span class="sub">${fecha(e.creada)}</span>
      <div class="der">
        ${e.slug && demoPub ? `<a href="${esc(demoPub)}" target="_blank" rel="noopener"><button>Ver demo</button></a>`
          : e.slug && hayDemo ? `<a href="/demo/${esc(e.slug)}/" target="_blank" title="Todavía no está publicada: es la copia de tu Mac"><button>Vista local</button></a>` : ''}
        ${vivo ? '<button class="peligro" data-acc="cancelar">Cancelar</button>' : '<button data-acc="borrar" title="Saca la ejecución de la lista (no borra archivos)">Quitar de la lista</button>'}
      </div>
    </div>
    <div class="lienzo"><div class="flujo">${e.pasos.map((p, i) => `
      ${i ? `<div class="cable ${e.pasos[i - 1].estado === 'ok' || e.pasos[i - 1].estado === 'saltado' ? 'ok' : ''}"></div>` : ''}
      <button class="nodo ${p.estado} ${p.id === pasoSel ? 'sel' : ''}" data-paso="${p.id}">
        ${MARCA[p.estado] ? `<span class="marca-est">${MARCA[p.estado]}</span>` : ''}
        <span class="ico">${p.icono}</span><span class="nom">${esc(p.nombre)}</span>
        <span class="est">${ESTADOS_PASO[p.estado]}${p.inicio && p.estado !== 'esperando' ? ' · ' + dur(p.inicio, p.fin) : ''}</span>
      </button>`).join('')}</div></div>
    <div id="panelPaso"></div>`;
  pintarPaso();
}
$('#detalleEjec').addEventListener('click', accion(async ev => {
  const n = ev.target.closest('[data-paso]'); if (n) { pasoSel = n.dataset.paso; pintarDetalle(); return; }
  const b = ev.target.closest('[data-acc]'); if (!b) return;
  const acc = b.dataset.acc;
  if (acc === 'borrar') { await api(`/api/ejecuciones/${actual}/borrar`, {}); ejecs.delete(actual); actual = null; pintarLista(); $('#detalleEjec').innerHTML = '<div class="vacio">Quitada.</div>'; return; }
  const body = acc === 'reintentar' ? { desde: b.dataset.desde } : {};
  const r = await api(`/api/ejecuciones/${actual}/${acc}`, body);
  ejecs.set(r.id, r); await abrirEjecucion(r.id);
  if (acc === 'aprobar') toast('Aprobada: arranca la publicación.');
}));

function pintarPaso() {
  const e = ejecs.get(actual), p = e?.pasos.find(x => x.id === pasoSel); if (!p) return;
  const lp = detalleLog?.id === actual ? detalleLog.pasos.find(x => x.id === p.id) : null;
  const log = lp?.log || [];
  const arch = { construir: ['content.json', 'source.json'], verificar: ['verificacion.md'], aprobar: ['verificacion.md'], mail: ['mail.md'] }[p.id] || [];
  const archivos = e.slug ? arch.map(f => `<a href="/archivo?ruta=data/prospectos/${esc(e.slug)}/${f}" target="_blank">${f}</a>`) : p.id === 'auditar' ? ['<a href="/archivo?ruta=data/candidatos.csv" target="_blank">candidatos.csv</a>'] : [];
  if (p.resultado?.url) archivos.unshift(`<a href="${esc(p.resultado.url)}" target="_blank">${esc(p.resultado.url)}</a>`);
  const puedeReintentar = !['corriendo', 'en_cola'].includes(e.estado) && p.tipo !== 'aprobacion' && !['pendiente'].includes(p.estado);
  $('#panelPaso').innerHTML = `<div class="panel">
    <h3>${p.icono} ${esc(p.nombre)} <span class="pill ${p.estado}">${ESTADOS_PASO[p.estado]}</span></h3>
    <p class="desc">${esc(p.descripcion || '')}</p>
    ${p.error ? `<div class="caja-error"><b>✗ ${esc(p.error.titulo)}</b>
      ${p.error.detalle ? `<pre>${esc(p.error.detalle)}</pre>` : ''}
      <div class="sol"><b style="display:inline;color:inherit">Qué hacer:</b> ${md(p.error.solucion)}</div></div>` : ''}
    ${p.estado === 'esperando' ? `<div class="caja-espera"><span>Revisá la demo y la verificación. <b>Nada se publica hasta que apruebes.</b></span>
      ${e.slug ? `<a href="/demo/${esc(e.slug)}/" target="_blank"><button>Vista local</button></a>` : ''}
      <button class="pri" data-acc="aprobar">✓ Aprobar y publicar</button></div>` : ''}
    <div class="botones">
      ${puedeReintentar && p.estado === 'error' ? `<button class="pri" data-acc="reintentar" data-desde="${p.id}">↻ Reintentar este paso</button>` : ''}
      ${puedeReintentar && p.estado !== 'error' ? `<button data-acc="reintentar" data-desde="${p.id}">↻ Volver a correr desde acá</button>` : ''}
      ${p.estado === 'error' && p.id === 'verificar' ? '<button data-acc="reintentar" data-desde="construir">↻ Reintentar desde Construir</button>' : ''}
      ${archivos.join(' ')}
    </div>
    <div class="meta">${p.inicio ? `<span>Empezó ${hora(p.inicio)}</span>` : ''}${p.fin ? `<span>Terminó ${hora(p.fin)} (${dur(p.inicio, p.fin)})</span>` : ''}
      ${p.costo?.turnos ? `<span>${p.costo.turnos} vueltas del agente</span>` : ''}</div>
    ${p.resumen ? `<div class="resumen">${esc(p.resumen)}</div>` : ''}
    ${log.length || p.estado === 'corriendo' ? `<div class="log" id="log">${log.map(lineaHTML).join('')}</div>` : ''}
  </div>`;
  const l = $('#log'); if (l) l.scrollTop = l.scrollHeight;
}
const md = s => esc(s || '').replace(/`([^`]+)`/g, '<code>$1</code>');
const lineaHTML = l => `<div class="${l.tipo}"><span class="h">${hora(l.h)}</span>${l.tipo === 'tool' ? '🔧 ' : ''}${esc(l.t)}</div>`;

// ---------- En vivo ----------
function conectar() {
  const es = new EventSource('/api/eventos');
  es.addEventListener('ejecucion', ev => {
    const e = JSON.parse(ev.data), antes = ejecs.get(e.id); ejecs.set(e.id, e); pintarLista();
    if (e.id === actual) {
      if (detalleLog?.id === e.id) e.pasos.forEach(p => { const d = detalleLog.pasos.find(x => x.id === p.id); if (d) { const log = d.log; Object.assign(d, p); d.log = p.estado === 'corriendo' && antes?.pasos.find(x => x.id === p.id)?.estado !== 'corriendo' ? [] : log; } });
      const corriendo = e.pasos.find(p => p.estado === 'corriendo' || p.estado === 'esperando' || p.estado === 'error');
      if (corriendo && antes?.pasos.find(x => x.id === corriendo.id)?.estado !== corriendo.estado) pasoSel = corriendo.id;
      pintarDetalle();
    }
    pintarHoy(); if (!e.slug) pintarCandidatos();
    // Si el mail de este alojamiento está abierto y el redactor terminó (o falló), se actualiza el diálogo.
    const pm = e.pasos.find(p => p.id === 'mail'), pmAntes = antes?.pasos.find(p => p.id === 'mail');
    if (mailActual && e.slug === mailActual.slug && pm && pmAntes && pm.estado !== pmAntes.estado && $('#dlgMail').open) {
      if (pm.estado === 'ok') { abrirMail(e.slug); toast('El mail nuevo está listo: revisalo antes de crear el borrador.'); }
      else if (pm.estado === 'error') { pintarMail(); toast('El redactor no pudo rehacer el mail: ' + (pm.error?.titulo || 'mirá Actividad'), true); }
      else pintarMail();
    }
    const cambioPasos = !antes || antes.estado !== e.estado || antes.pasos.map(p => p.estado).join() !== e.pasos.map(p => p.estado).join();
    if (cambioPasos) {
      cargarCandidatos();
      if (costos && e.pasos.some(p => p.costo)) cargarCostos();
    }
  });
  es.addEventListener('log', ev => {
    const { id, paso, linea } = JSON.parse(ev.data);
    if (id !== actual || detalleLog?.id !== id) return;
    const d = detalleLog.pasos.find(x => x.id === paso); if (!d) return;
    (d.log ||= []).push(linea);
    if (paso === pasoSel) {
      let l = $('#log'); if (!l) { pintarPaso(); return; }
      const abajo = l.scrollTop + l.clientHeight >= l.scrollHeight - 30;
      l.insertAdjacentHTML('beforeend', lineaHTML(linea)); if (abajo) l.scrollTop = l.scrollHeight;
    }
  });
  es.addEventListener('borrada', ev => { ejecs.delete(JSON.parse(ev.data)); pintarLista(); pintarHoy(); });
  es.addEventListener('candidatos', () => { cargarCandidatos(); cargarSeguimiento(); });
  es.addEventListener('seguimiento', () => cargarSeguimiento());
}
setInterval(() => { const e = ejecs.get(actual); if (e?.estado === 'corriendo' && !document.hidden) document.querySelectorAll('.nodo.corriendo .est').forEach(el => { const p = e.pasos.find(x => x.estado === 'corriendo'); if (p) el.textContent = 'Corriendo… · ' + dur(p.inicio); }); }, 1000);

(async function inicio() {
  info = await api('/api/estado');
  $('#simulado').hidden = !info.simulado;
  $('#desde').innerHTML = '<option value="auto">Según su estado</option>' + info.pasos.filter(p => p.tipo !== 'aprobacion').map(p => `<option value="${p.id}">${p.icono} ${p.nombre}</option>`).join('');
  await Promise.all([cargarEjecuciones(), cargarSeguimiento()]);
  await cargarCandidatos();
  conectar();
  const h = location.hash.slice(1);
  if (h.startsWith('ej=')) abrirEjecucion(h.slice(3)); else irA(h || 'hoy');
})().catch(e => toast('No pude conectar con el visor: ' + e.message, true));
