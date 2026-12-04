// Visor del workflow (sin frameworks): candidatos, lanzador y ejecuciones en vivo por SSE.
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ESTADOS_EJ = { ok: 'Terminada', error: 'Con error', corriendo: 'Corriendo', en_cola: 'En cola', esperando: 'Esperando tu aprobación', cancelada: 'Cancelada' };
const ESTADOS_PASO = { pendiente: 'Pendiente', en_cola: 'En cola', corriendo: 'Corriendo…', ok: 'Listo', error: 'Error', esperando: 'Esperando aprobación', saltado: 'Salteado', cancelado: 'Cancelado' };
const MARCA = { ok: '✓', error: '!', cancelado: '×', corriendo: '…', esperando: '?' };

let info = { pasos: [] }, cands = [], fuente = '', elegidos = new Set();
let ejecs = new Map(), actual = null, pasoSel = null, detalleLog = null;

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

// ---------- Pestañas ----------
document.querySelectorAll('.tabs button').forEach(b => b.onclick = () => irA(b.dataset.tab));
function irA(tab) {
  document.querySelectorAll('.tabs button').forEach(x => x.classList.toggle('activo', x.dataset.tab === tab));
  document.querySelectorAll('.tab').forEach(x => x.classList.toggle('activo', x.id === 'tab-' + tab));
  location.hash = tab === 'ejecuciones' && actual ? 'ej=' + actual : tab;
}

// ---------- Candidatos ----------
async function cargarCandidatos() {
  const d = await api('/api/candidatos'); cands = d.filas; fuente = d.fuente;
  const estados = [...new Set(cands.map(c => c.estado).filter(Boolean))];
  const fE = $('#fEstado'), v = fE.value;
  fE.innerHTML = '<option value="">Todos los estados</option>' + estados.map(e => `<option ${e === v ? 'selected' : ''}>${esc(e)}</option>`).join('');
  $('#fuenteAviso').textContent = fuente === 'sitios' ? 'Todavía no hay ranking: muestro data/relevamiento/sitios.csv. Tocá "Auditar" para armar candidatos.csv.' : fuente === 'ninguna' ? '' : `${cands.length} en data/candidatos.csv`;
  pintarCandidatos();
}
function filtrados() {
  const q = $('#buscar').value.toLowerCase(), pr = $('#fPrioridad').value, es = $('#fEstado').value, desc = $('#fDescartados').checked;
  return cands.filter(c => (!pr || c.prioridad === pr) && (!es || c.estado === es) && (desc || c.estado !== 'Descartado')
    && (!q || [c.alojamiento, c.localidad, c.problemas, c.slug, c.notas].join(' ').toLowerCase().includes(q)));
}
function pintarCandidatos() {
  const fs = filtrados();
  $('#vacio').hidden = cands.length > 0;
  $('#vacio').innerHTML = 'No hay alojamientos todavía. Escribí una zona arriba y tocá <b>🧭 Relevar</b>.';
  $('#tabla tbody').innerHTML = fs.map(c => {
    const a = c.archivos || {}, ej = c.ejecucion, u = c.ultima;
    const links = [c.web && `<a href="${esc(c.web)}" target="_blank" rel="noopener">web vieja</a>`,
      a.captura && `<a href="/captura/${esc(c.slug)}-compu.jpg" target="_blank">captura</a>`,
      a.demo && `<a href="/demo/${esc(c.slug)}/" target="_blank">demo</a>`,
      a.verificacion && `<a href="/archivo?ruta=data/prospectos/${esc(c.slug)}/verificacion.md" target="_blank">verificación</a>`,
      a.mail && `<a href="/archivo?ruta=data/prospectos/${esc(c.slug)}/mail.md" target="_blank">mail</a>`].filter(Boolean).join('');
    const ultima = ej ? `<a href="#ej=${ej}" data-ej="${ej}"><span class="pill corriendo">en curso</span></a>`
      : u ? `<a href="#ej=${u.id}" data-ej="${u.id}"><span class="pill ${u.estado}">${ESTADOS_EJ[u.estado] || u.estado}</span></a>` : '<span class="sub">—</span>';
    const estCls = (c.estado || '').split(' ')[0];
    return `<tr class="${elegidos.has(c.slug) ? 'elegido' : ''}" data-slug="${esc(c.slug)}">
      <td><input type="checkbox" ${elegidos.has(c.slug) ? 'checked' : ''} ${ej ? 'disabled title="Ya tiene una ejecución en curso"' : ''} aria-label="Elegir ${esc(c.alojamiento)}"></td>
      <td>${c.prioridad ? `<span class="prio ${esc(c.prioridad)}">${esc(c.prioridad)}</span>` : ''}</td>
      <td class="puntaje">${esc(c.puntaje ?? '')}</td>
      <td><b>${esc(c.alojamiento)}</b>${c.seleccionado === 'sí' ? ' <span class="pill ok" title="seleccionado = sí">elegido</span>' : ''}${c.reserva_online === 'Sí' ? ' <span class="pill" title="Ya tiene motor de reservas o calendario de disponibilidad: va al fondo hasta tener backend de reservas">reserva online</span>' : ''}<div class="sub">${esc(c.localidad)}</div></td>
      <td class="prob">${esc(c.problemas || c.notas || '')}</td>
      <td><span class="pill ${esc(estCls)}">${esc(c.estado || '')}</span></td>
      <td class="links">${links}</td>
      <td>${ultima}</td></tr>`;
  }).join('');
  pintarBarra();
}
$('#tabla tbody').addEventListener('change', e => {
  if (e.target.type !== 'checkbox') return;
  const slug = e.target.closest('tr').dataset.slug;
  e.target.checked ? elegidos.add(slug) : elegidos.delete(slug);
  e.target.closest('tr').classList.toggle('elegido', e.target.checked); pintarBarra();
});
$('#tabla tbody').addEventListener('click', e => { const a = e.target.closest('[data-ej]'); if (a) { e.preventDefault(); abrirEjecucion(a.dataset.ej); } });
$('#selTodos').onchange = e => { for (const c of filtrados()) if (!c.ejecucion) e.target.checked ? elegidos.add(c.slug) : elegidos.delete(c.slug); pintarCandidatos(); };
['#buscar', '#fPrioridad', '#fEstado', '#fDescartados'].forEach(s => $(s).addEventListener('input', pintarCandidatos));
function pintarBarra() {
  $('#barraLanzar').hidden = elegidos.size === 0;
  $('#nElegidos').innerHTML = `<b>${elegidos.size}</b> elegido${elegidos.size === 1 ? '' : 's'}`;
}
$('#btnLanzar').onclick = accion(async () => {
  const slugs = [...elegidos], desde = $('#desde').value;
  const sugeridos = Object.fromEntries(cands.filter(c => elegidos.has(c.slug)).map(c => [c.slug, c.sugerido]));
  $('#btnLanzar').disabled = true;
  try {
    const r = await api('/api/ejecuciones', { slugs, desde, sugeridos });
    elegidos.clear(); r.creadas.forEach(e => ejecs.set(e.id, e));
    toast(`Lanzadas ${r.creadas.length} ejecuciones` + (r.errores.length ? `\nNo se lanzaron:\n${r.errores.join('\n')}` : ''), r.errores.length > 0);
    await cargarCandidatos(); pintarLista();
    if (r.creadas.length) abrirEjecucion(r.creadas[0].id);
  } finally { $('#btnLanzar').disabled = false; }
});
$('#formRelevar').onsubmit = accion(async ev => {
  ev.preventDefault(); const zona = $('#zona').value.trim();
  if (!zona) { $('#zona').focus(); throw new Error('Escribí la zona a relevar, por ejemplo "Mar Azul".'); }
  const [e] = await api('/api/ejecuciones', { tarea: 'relevar', arg: zona }); $('#zona').value = '';
  ejecs.set(e.id, e); abrirEjecucion(e.id);
});
$('#btnAuditar').onclick = accion(async () => { const [e] = await api('/api/ejecuciones', { tarea: 'auditar' }); ejecs.set(e.id, e); abrirEjecucion(e.id); });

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
  actual = id; irA('ejecuciones');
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
  $('#detalleEjec').innerHTML = `
    <div class="cab-ejec">
      <h2>${esc(e.titulo)}</h2><span class="pill ${e.estado}">${ESTADOS_EJ[e.estado] || e.estado}</span>
      <span class="sub">${fecha(e.creada)}</span>
      <div class="der">
        ${e.slug && hayDemo ? `<a href="/demo/${esc(e.slug)}/" target="_blank"><button>Ver demo</button></a>` : ''}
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
      ${e.slug ? `<a href="/demo/${esc(e.slug)}/" target="_blank"><button>Ver demo</button></a>` : ''}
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
    if (!antes || antes.estado !== e.estado) cargarCandidatos();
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
  es.addEventListener('borrada', ev => { ejecs.delete(JSON.parse(ev.data)); pintarLista(); });
  es.addEventListener('candidatos', () => cargarCandidatos());
}
setInterval(() => { const e = ejecs.get(actual); if (e?.estado === 'corriendo' && !document.hidden) document.querySelectorAll('.nodo.corriendo .est').forEach(el => { const p = e.pasos.find(x => x.estado === 'corriendo'); if (p) el.textContent = 'Corriendo… · ' + dur(p.inicio); }); }, 1000);

(async function inicio() {
  info = await api('/api/estado');
  $('#simulado').hidden = !info.simulado;
  $('#desde').innerHTML = '<option value="auto">Según su estado</option>' + info.pasos.filter(p => p.tipo !== 'aprobacion').map(p => `<option value="${p.id}">${p.icono} ${p.nombre}</option>`).join('');
  await Promise.all([cargarCandidatos(), cargarEjecuciones()]);
  conectar();
  const h = location.hash.slice(1);
  if (h.startsWith('ej=')) abrirEjecucion(h.slice(3)); else if (h === 'ejecuciones') irA('ejecuciones');
})().catch(e => toast('No pude conectar con el visor: ' + e.message, true));
