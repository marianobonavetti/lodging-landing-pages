// Visor del workflow (sin frameworks): candidatos, lanzador y ejecuciones en vivo por SSE.
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ESTADOS_EJ = { ok: 'Terminada', error: 'Con error', corriendo: 'Corriendo', en_cola: 'En cola', esperando: 'Esperando tu aprobación', cancelada: 'Cancelada' };
const ESTADOS_PASO = { pendiente: 'Pendiente', en_cola: 'En cola', corriendo: 'Corriendo…', ok: 'Listo', error: 'Error', esperando: 'Esperando aprobación', saltado: 'Salteado', cancelado: 'Cancelado' };
const MARCA = { ok: '✓', error: '!', cancelado: '×', corriendo: '…', esperando: '?' };

const ICONO_WA = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.2-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.8 11.8 0 0 0 4.5 4c1.7.7 2.3.8 3.2.6.5-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.2-1.2-.1-.1-.3-.2-.5-.3Z"/></svg>';
// 5492477565869 → +54 9 2477 56-5869 (área de 2, 3 o 4 dígitos, como en seguimiento.mjs)
const AREAS_3 = '220 221 223 230 236 237 249 260 261 263 264 266 280 291 294 297 299 341 342 343 345 348 351 353 358 362 364 370 376 379 380 381 383 385 387 388'.split(' ');
const fmtWA = n => { const d = String(n).slice(3), a = d.startsWith('11') ? 2 : AREAS_3.includes(d.slice(0, 3)) ? 3 : 4, r = d.slice(a); return `+54 9 ${d.slice(0, a)} ${r.slice(0, -4)}-${r.slice(-4)}`; };
const TIPO_WA = { celular: 'Celular', probable: 'Probablemente celular (no lo confirma el número: puede ser fijo)', fijo: 'Teléfono fijo: no tiene WhatsApp' };
const celdaWA = w => !w ? '' : w.tipo === 'fijo' ? `<span class="sub" title="${esc(TIPO_WA.fijo + ': ' + w.original)}">fijo</span>`
  : `<a class="wa-ico ${w.tipo}" href="https://wa.me/${esc(w.numero)}" target="_blank" rel="noopener" title="${esc(`${TIPO_WA[w.tipo]}: ${fmtWA(w.numero)}${w.fuente === 'web' ? ' (WhatsApp de su web)' : ''}`)}">${ICONO_WA}</a>`;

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
  if (tab === 'seguimiento') cargarSeguimiento();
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
      c.demo_publicada ? `<a href="${esc(c.demo_publicada)}" target="_blank" rel="noopener" title="Demo publicada en Cloudflare">demo</a>`
        : a.demo && `<a href="/demo/${esc(c.slug)}/" target="_blank" title="Todavía no está publicada: es la copia de tu Mac">vista local</a>`,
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
      <td class="c-wa">${celdaWA(c.wa)}</td>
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

// ---------- Seguimiento (mail → WhatsApp → respuesta → cierre) ----------
let seg = { filas: [], dias: 3, estados: [] };
const fechaCorta = f => f ? new Date(f).toLocaleDateString('es-AR', { day: 'numeric', month: 'short' }) : '';
const isoDia = f => { const d = f ? new Date(f) : new Date(); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
const hace = n => n == null ? '' : n === 0 ? 'hoy' : n === 1 ? 'ayer' : `hace ${n} días`;
const ORDEN_SEG = { 'Toca WhatsApp': 0, 'Respondió': 1, 'Publicada': 2, 'Borrador creado': 2.5, 'Mail enviado': 3, 'WhatsApp enviado': 4, 'Cerrado': 9 };
async function cargarSeguimiento() {
  seg = await api('/api/seguimiento');
  const n = seg.filas.filter(f => f.estado === 'Toca WhatsApp').length;
  $('#nToca').hidden = !n; $('#nToca').textContent = n;
  pintarSeguimiento();
}
function pintarSeguimiento() {
  const ver = $('#fCerrados').checked;
  const fs = seg.filas.filter(f => ver || f.estado !== 'Cerrado').sort((a, b) => ORDEN_SEG[a.estado] - ORDEN_SEG[b.estado] || a.alojamiento.localeCompare(b.alojamiento));
  $('#segAviso').textContent = seg.filas.length ? `Prospectos con demo publicada. A los ${seg.dias} días del mail sin respuesta, pasan a "Toca WhatsApp". Nada se envía solo: el botón abre WhatsApp con el mensaje y vos tocás Enviar.` : '';
  $('#segLista').innerHTML = !seg.filas.length ? '<div class="vacio">Todavía no hay demos publicadas. Cuando publiques una, aparece acá para seguirla.</div>'
    : fs.length ? fs.map(tarjetaSeg).join('') : '<div class="vacio">No hay nada abierto. Tildá "Ver cerrados" para ver los cerrados.</div>';
}
function tarjetaSeg(f) {
  const est = f.estado, F = f.fechas, w = f.wa;
  const cls = { 'Toca WhatsApp': 'toca', 'Respondió': 'ok', Cerrado: 'cerrado' }[est] || '';
  const linea = [F.borrador_creado && !F.mail_enviado && `📝 Borrador en Gmail ${fechaCorta(F.borrador_creado)}`, F.mail_enviado && `✉️ Mail ${fechaCorta(F.mail_enviado)} (${hace(f.diasDesdeMail)})`,
    F.whatsapp_enviado && `💬 WhatsApp ${fechaCorta(F.whatsapp_enviado)}`, F.respondio && `↩︎ Respondió ${fechaCorta(F.respondio)}`,
    F.cerrado && `🏁 Cerrado ${fechaCorta(F.cerrado)}${f.resultado ? ' · ' + f.resultado : ''}`].filter(Boolean).join(' · ');
  const espera = est === 'Mail enviado' && f.faltanParaWhatsApp != null ? `Si no responden, el WhatsApp toca ${f.faltanParaWhatsApp === 1 ? 'mañana' : `en ${f.faltanParaWhatsApp} días`}.` : '';
  const contacto = w ? (w.tipo === 'fijo' ? `<span class="sub">☎ ${esc(w.original)} (fijo, sin WhatsApp)</span>` : `<span class="sub" title="${esc(TIPO_WA[w.tipo])}">${w.tipo === 'probable' ? '¿celular? ' : ''}${esc(fmtWA(w.numero))}</span>`) : '<span class="sub">Sin teléfono</span>';
  const botones = {
    'Publicada': `<button class="pri" data-seg="ver-mail">✉️ Ver mail y crear borrador</button><button data-seg="mail">Marqué mail enviado</button>`,
    'Borrador creado': `<button data-seg="ver-mail">✉️ Ver mail / borrador</button>${f.borrador ? `<a href="https://mail.google.com/mail/#drafts" target="_blank" rel="noopener">Abrir Gmail</a>` : ''}<button class="pri" data-seg="mail">✓ Marqué mail enviado</button>`,
    'Mail enviado': `<button data-seg="respondio">↩︎ Respondió</button>`,
    'Toca WhatsApp': `<button data-seg="whatsapp">✓ Marqué WhatsApp enviado</button><button data-seg="respondio">↩︎ Respondió</button>`,
    'WhatsApp enviado': `<button data-seg="respondio">↩︎ Respondió</button><button data-seg="cerrar" data-res="Descartado">Sin respuesta: descartar</button>`,
    'Respondió': `<button class="pri" data-seg="cerrar" data-res="Vendido">🎉 Vendido</button><button data-seg="cerrar" data-res="Descartado">Descartado</button>`,
    'Cerrado': '',
  }[est];
  const conWA = !['Publicada', 'Cerrado'].includes(est);
  const sinNumero = !w || w.tipo === 'fijo';
  const fuenteMsg = { 'whatsapp.md': 'redactado por /whatsapp', editado: 'editado por vos', plantilla: 'sugerido' }[f.mensajeFuente];
  const bloqueWA = conWA ? `
    <details class="wa-msg" ${est === 'Toca WhatsApp' ? 'open' : ''}>
      <summary>💬 Mensaje de WhatsApp <span class="sub">(${fuenteMsg})</span></summary>
      <textarea rows="5" data-msg>${esc(f.mensaje)}</textarea>
      ${(f.avisosMensaje || []).length ? `<ul class="avisos-mail">${f.avisosMensaje.map(t => `<li class="revisar">${esc(t)}</li>`).join('')}</ul>` : ''}
      <div class="botones">
        <button class="wa-btn" data-seg="abrir-wa">${ICONO_WA} ${sinNumero ? 'Abrir WhatsApp y elegir contacto' : 'Abrir WhatsApp'}</button>
        <button data-seg="copiar">Copiar</button>
        ${f.mensajeFuente === 'editado' ? '<button data-seg="restaurar">Volver al sugerido</button>' : ''}
        ${sinNumero ? `<span class="sub">${w ? 'El teléfono que tenemos es fijo.' : 'No tenemos teléfono.'} Si conseguís un celular, elegilo al abrir WhatsApp.</span>` : w.tipo === 'probable' ? '<span class="sub">El número no dice si es celular: si WhatsApp no lo encuentra, es fijo.</span>' : ''}
      </div>
    </details>` : '';
  return `<article class="seg ${cls}" data-slug="${esc(f.slug)}">
    <div class="seg-cab">
      <div><b>${esc(f.alojamiento)}</b> <span class="sub">${esc(f.localidad || '')}</span></div>
      <span class="pill est-${cls || 'x'}">${esc(est)}${est === 'Cerrado' && f.resultado ? ' · ' + esc(f.resultado) : ''}</span>
      <select data-seg="estado" aria-label="Cambiar estado a mano" title="Cambiar estado a mano">
        ${[...seg.estados.filter(e => e !== 'Cerrado'), 'Vendido', 'Descartado'].map(e => `<option value="${e}" ${e === (f.estadoGuardado === 'Cerrado' ? f.resultado : f.estadoGuardado) ? 'selected' : ''}>${['Vendido', 'Descartado'].includes(e) ? 'Cerrado · ' + e : e}</option>`).join('')}
      </select>
    </div>
    <div class="seg-datos">
      <a href="${esc(f.demo)}" target="_blank" rel="noopener">demo</a>
      ${f.archivos.mail ? `<a href="#" data-seg="ver-mail">mail</a>` : ''}
      ${f.email ? `<span class="sub">✉ ${esc(f.email)}</span>` : ''} ${contacto}
      ${F.mail_enviado && est !== 'Cerrado' ? `<label class="sub">Mail enviado el <input type="date" data-seg="fecha_mail" value="${isoDia(F.mail_enviado)}"></label>` : ''}
    </div>
    ${linea ? `<div class="seg-linea">${linea}</div>` : ''}
    ${est === 'Toca WhatsApp' ? `<div class="aviso-wa">Pasaron ${f.diasDesdeMail} días del mail y no respondieron: toca escribirles por WhatsApp.</div>` : espera ? `<div class="sub">${espera}</div>` : ''}
    ${bloqueWA}
    ${botones ? `<div class="botones">${botones}</div>` : ''}
  </article>`;
}
async function accionSeg(slug, body) { await api('/api/seguimiento/' + slug, body); await cargarSeguimiento(); }
$('#segLista').addEventListener('click', accion(async ev => {
  const b = ev.target.closest('button[data-seg], a[data-seg]'); if (!b) return;
  const card = b.closest('.seg'), slug = card.dataset.slug, f = seg.filas.find(x => x.slug === slug), acc = b.dataset.seg;
  if (acc === 'ver-mail') { ev.preventDefault(); await abrirMail(slug); return; }
  const texto = card.querySelector('[data-msg]')?.value.trim();
  if (acc === 'abrir-wa') {
    if (texto && texto !== f.mensaje) await api('/api/seguimiento/' + slug, { accion: 'mensaje', mensaje: texto === f.mensajeSugerido ? '' : texto });
    const num = f.wa && f.wa.tipo !== 'fijo' ? f.wa.numero : '';
    window.open(`https://wa.me/${num}?text=${encodeURIComponent(texto || f.mensaje)}`, '_blank', 'noopener');
    toast('Se abrió WhatsApp con el mensaje. Cuando lo mandes, tocá "Marqué WhatsApp enviado".');
    return;
  }
  if (acc === 'copiar') { await navigator.clipboard.writeText(texto || f.mensaje); toast('Mensaje copiado.'); return; }
  if (acc === 'restaurar') { await accionSeg(slug, { accion: 'mensaje', mensaje: '' }); return; }
  if (acc === 'mail' || acc === 'whatsapp' || acc === 'respondio') { await accionSeg(slug, { accion: acc }); return; }
  if (acc === 'cerrar') { await accionSeg(slug, { accion: 'cerrar', resultado: b.dataset.res }); toast(`${f.alojamiento}: cerrado como ${b.dataset.res}.`); }
}));
$('#segLista').addEventListener('change', accion(async ev => {
  const el = ev.target, card = el.closest('.seg'); if (!card) return;
  const slug = card.dataset.slug, f = seg.filas.find(x => x.slug === slug);
  if (el.dataset.seg === 'estado') {
    await accionSeg(slug, ['Vendido', 'Descartado'].includes(el.value) ? { accion: 'cerrar', resultado: el.value } : { accion: 'estado', estado: el.value });
  } else if (el.dataset.seg === 'fecha_mail' && el.value) await accionSeg(slug, { accion: 'fecha_mail', fecha: el.value });
  else if (el.matches('[data-msg]')) {
    // Sin repintar: si el cambio vino de tocar "Abrir WhatsApp", el botón tiene que seguir ahí.
    const t = el.value.trim(), propio = t && t !== f.mensajeSugerido;
    await api('/api/seguimiento/' + slug, { accion: 'mensaje', mensaje: propio ? t : '' });
    f.mensaje = propio ? t : f.mensajeSugerido; f.mensajeFuente = propio ? 'editado' : f.mensajeFuente;
  }
}));
$('#fCerrados').addEventListener('input', pintarSeguimiento);

// ---------- Mail: ver/editar mail.md y crear el borrador en Gmail (no envía nada) ----------
let mailActual = null;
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
  if (!m.existe) { $('#dlgMailCuerpo').innerHTML = `${gm}<div class="vacio">Todavía no hay borrador para este prospecto. Lanzá el paso <b>✉️ Mail</b> desde Candidatos (el agente redactor lo escribe).</div>`; return; }
  const yaCreado = m.borrador ? `<div class="ya-creado">✓ Ya creaste el borrador el ${fecha(m.borrador.fecha)} para ${esc(m.borrador.para || '')}. <a href="${esc(m.borrador.link)}" target="_blank" rel="noopener">Abrir en Gmail</a><br><span class="sub">Si lo querés rehacer, tocá "Crear de nuevo": saca el anterior de Borradores y deja uno nuevo (si ya lo mandaste o lo borraste, solo crea el nuevo).</span></div>` : '';
  const avisos = m.avisos.map(a => `<li class="${a.grave ? 'grave' : a.revisar ? 'revisar' : ''}">${esc(a.t)}</li>`).join('');
  $('#dlgMailCuerpo').innerHTML = `${gm}${yaCreado}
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
      <button class="pri" data-m="borrador" ${g.conectado ? '' : 'disabled title="Primero conectá Gmail"'} ${m.borrador ? 'title="Saca el borrador anterior de Gmail y crea uno nuevo con lo que ves acá"' : ''}>${m.borrador ? '↻ Crear de nuevo en Gmail' : '📝 Crear borrador en Gmail'}</button>
      <button disabled title="Más adelante: por ahora lo mandás vos desde Gmail">Enviar (pronto)</button>
    </div>
    <div class="sub">Nada se envía desde acá: el borrador queda en Gmail, lo revisás y tocás Enviar vos. Después marcá "Mail enviado".</div>`;
}
const datosMail = () => Object.fromEntries(['para', 'asunto', 'cuerpo'].map(k => [k, $(`#dlgMailCuerpo [data-m="${k}"]`)?.value ?? '']));
$('#dlgMailCuerpo').addEventListener('click', accion(async ev => {
  const b = ev.target.closest('[data-m]'); if (!b || b.tagName === 'INPUT' || b.tagName === 'TEXTAREA') return;
  ev.preventDefault();
  const slug = mailActual.slug, acc = b.dataset.m;
  const recargar = async () => { const d = datosMail(); mailActual = await api('/api/mail/' + slug); if (mailActual.existe) Object.assign(mailActual, d); pintarMail(); };
  b.disabled = true;
  try {
    if (acc === 'desconectar') { await api('/api/gmail/desconectar', {}); await recargar(); }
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
  es.addEventListener('candidatos', () => { cargarCandidatos(); cargarSeguimiento(); });
  es.addEventListener('seguimiento', () => cargarSeguimiento());
}
setInterval(() => { const e = ejecs.get(actual); if (e?.estado === 'corriendo' && !document.hidden) document.querySelectorAll('.nodo.corriendo .est').forEach(el => { const p = e.pasos.find(x => x.estado === 'corriendo'); if (p) el.textContent = 'Corriendo… · ' + dur(p.inicio); }); }, 1000);

(async function inicio() {
  info = await api('/api/estado');
  $('#simulado').hidden = !info.simulado;
  $('#desde').innerHTML = '<option value="auto">Según su estado</option>' + info.pasos.filter(p => p.tipo !== 'aprobacion').map(p => `<option value="${p.id}">${p.icono} ${p.nombre}</option>`).join('');
  await Promise.all([cargarCandidatos(), cargarEjecuciones(), cargarSeguimiento()]);
  conectar();
  const h = location.hash.slice(1);
  if (h.startsWith('ej=')) abrirEjecucion(h.slice(3)); else if (h === 'ejecuciones' || h === 'seguimiento') irA(h);
})().catch(e => toast('No pude conectar con el visor: ' + e.message, true));
