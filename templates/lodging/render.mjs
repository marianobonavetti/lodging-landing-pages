// Renderiza la landing de un alojamiento a partir de su content.json.
// Uso: import { render } from './render.mjs'; render(content, css) -> string HTML
import { icon, WA_SVG } from './icons.mjs';

const esc = (s = '') => String(s)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const attr = esc;
const img = (src, alt, extra = '') => `<img src="${attr(src)}" alt="${attr(alt)}"${extra}>`;
const lazy = ' loading="lazy"';

// Número de WhatsApp del render en curso: el link funciona aunque no cargue el JavaScript.
let WA_NUM = '';
function waLink(cls, msg, inner, extra = '') {
  const href = WA_NUM ? `https://wa.me/${WA_NUM}?text=${encodeURIComponent(msg)}` : '#contacto';
  const tgt = WA_NUM ? ' target="_blank" rel="noopener"' : '';
  return `<a class="${cls} wa-link" data-msg="${attr(msg)}" href="${attr(href)}"${tgt}${extra}>${inner}</a>`;
}

// id de la unidad para el hash (#loft-premium). Se puede fijar con "id" en content.json.
const unitId = u => u.id || String(u.nombre).normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const consultaUnidad = u => `Hola, quería consultar disponibilidad de ${u.nombre_consulta || u.nombre}.`;

// Textos fijos de la plantilla según el trato de la web original (content.json → tono.trato).
// Registro formal-cordial: cálido, sin coloquialismos ("al toque", "re", "bárbaro"). Ver wiki/plantilla/tono.md.
const TONOS = {
  vos: {
    contacto_titulo: 'Escribinos y te respondemos a la brevedad',
    alojamientos_titulo: 'Elegí tu lugar',
    form_titulo: 'Consultá disponibilidad',
    nombre_ph: 'Tu nombre',
    comentarios_ph: '¿Viajás con niños o mascotas? ¿Hay algo que debamos saber?',
    galeria_ayuda: 'Tocá cualquier foto para verla más grande.',
  },
  tu: {
    contacto_titulo: 'Escríbenos y te responderemos a la brevedad',
    alojamientos_titulo: 'Elige tu lugar',
    form_titulo: 'Consulta disponibilidad',
    nombre_ph: 'Tu nombre',
    comentarios_ph: '¿Viajas con niños o mascotas? ¿Hay algo que debamos saber?',
    galeria_ayuda: 'Toca cualquier foto para verla más grande.',
  },
  usted: {
    contacto_titulo: 'Escríbanos y le responderemos a la brevedad',
    alojamientos_titulo: 'Elija su alojamiento',
    form_titulo: 'Consulte disponibilidad',
    nombre_ph: 'Su nombre',
    comentarios_ph: '¿Viaja con niños o mascotas? ¿Hay algo que debamos saber?',
    galeria_ayuda: 'Toque cualquier foto para verla más grande.',
  },
};
export const textosTono = c => ({ ...TONOS[(c.tono && c.tono.trato) || 'vos'] || TONOS.vos, ...((c.tono && c.tono.textos) || {}) });

// Carrusel liviano: scroll-snap (swipe nativo en celular) + flechas, teclado y contador desde el JS de la página.
function carrusel(fotos, cls, link = '') {
  const n = fotos.length;
  const slides = fotos.map((f, i) => link
    ? `<a ${link} data-i="${i}">${img(f.src, f.alt, i ? lazy : '')}</a>`
    : `<figure>${img(f.src, f.alt, lazy)}${f.alt ? `<figcaption>${esc(f.alt)}</figcaption>` : ''}</figure>`).join('');
  return `<div class="car ${cls}">
          <div class="slides" tabindex="0">${slides}</div>
          ${n > 1 ? `<button class="car-b prev" type="button" aria-label="Foto anterior">‹</button><button class="car-b next" type="button" aria-label="Foto siguiente">›</button><span class="cnt" aria-live="polite">1 / ${n}</span>` : ''}
        </div>`;
}

function themeVars(tema = {}) {
  const map = { tinta: '--ink', principal: '--sea', principal2: '--sea-2', fondo: '--sand', claro: '--foam', verde: '--pine', acento: '--sun' };
  const vars = Object.entries(tema).filter(([k]) => map[k]).map(([k, v]) => `${map[k]}:${v}`).join(';');
  return vars ? `:root{${vars}}` : '';
}

export function render(c, css) {
  WA_NUM = (c.contacto && c.contacto.whatsapp) || '';
  const ct = c.contacto;
  const T = textosTono(c);
  const saludo = ct.mensaje_base || `Hola, quería consultar disponibilidad en ${c.nombre}.`;
  const mapsQ = encodeURIComponent(c.ubicacion.direccion_mapa);

  const head = `<!doctype html>
<html lang="es-AR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(c.seo.title)}</title>
<meta name="description" content="${attr(c.seo.description)}">
${c.demo ? '<!-- DEMO: quitar noindex al publicar en el dominio del cliente -->\n<meta name="robots" content="noindex, nofollow">' : ''}
<meta property="og:title" content="${attr(c.seo.og_title || c.seo.title)}">
<meta property="og:description" content="${attr(c.seo.og_description || c.seo.description)}">
<meta property="og:image" content="${attr(c.hero.fotos[0].src)}">
<meta property="og:type" content="website">
<meta name="theme-color" content="${attr((c.tema && c.tema.principal) || '#0f3b4c')}">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,400;9..144,600&family=Inter:wght@400;500;600&display=swap" rel="stylesheet">
<script type="application/ld+json">
${JSON.stringify({
    '@context': 'https://schema.org', '@type': 'LodgingBusiness', name: c.nombre_completo || c.nombre,
    description: c.seo.description,
    address: { '@type': 'PostalAddress', streetAddress: c.ubicacion.direccion, addressLocality: c.localidad, addressRegion: c.provincia || 'Buenos Aires', addressCountry: 'AR' },
    telephone: ct.whatsapp_visible || ct.telefono_visible, email: ct.email || undefined, image: c.hero.fotos[0].src,
  }, null, 2)}
</script>
<style>
${css}
${themeVars(c.tema)}
</style>
</head>
<body>
`;

  const ribbon = c.demo ? `<div class="demo"><b>Propuesta de rediseño</b> · Vista previa armada con el contenido actual de ${esc(c.dominio_original || 'su web actual')}</div>\n` : '';

  const menu = [
    ['#alojamientos', 'Alojamientos'], c.tarifas && ['#tarifas', 'Tarifas'], ['#servicios', 'Servicios'],
    c.galeria?.length && ['#galeria', 'Galería'], ['#ubicacion', 'Ubicación'], ['#contacto', 'Contacto'],
  ].filter(Boolean).map(([h, t]) => `<li><a href="${h}">${t}</a></li>`).join('');

  const header = `<header id="top">
  <div class="wrap nav">
    <a class="brand" href="#top" aria-label="${attr(c.nombre)}, inicio">
      <svg viewBox="0 0 40 40" fill="none" aria-hidden="true"><circle cx="20" cy="20" r="19" fill="var(--sea)"/><circle cx="20" cy="15" r="5" fill="var(--sun)"/><path d="M7 25c4-3 9-3 13 0s9 3 13 0" stroke="#9fd0db" stroke-width="2.4" stroke-linecap="round"/><path d="M9 30c3.5-2 7.5-2 11 0s7.5 2 11 0" stroke="#fff" stroke-width="2" stroke-linecap="round" opacity=".7"/></svg>
      <div><span>${esc(c.nombre)}</span><small>${esc(c.rubro || 'Alojamiento')}</small></div>
    </a>
    <ul class="menu">${menu}</ul>
    ${waLink('btn btn-wa', saludo, WA_SVG + ' Consultar')}
  </div>
</header>
<main>
`;

  const h = c.hero;
  const hero = `<section class="hero">
  <div class="wrap hero-grid">
    <div class="reveal">
      <p class="eyebrow">${esc(h.eyebrow)}</p>
      <h1>${esc(h.titulo)}${h.titulo_destacado ? ` <em>${esc(h.titulo_destacado)}</em>` : ''}</h1>
      <p class="lead">${esc(h.bajada)}</p>
      <div class="cta">
        ${waLink('btn btn-wa', saludo, WA_SVG + ' Consultar disponibilidad')}
        <a class="btn btn-ghost" href="#alojamientos">Ver alojamientos</a>
      </div>
      <ul class="chips">${(h.chips || []).map(x => `<li>${esc(x)}</li>`).join('')}</ul>
    </div>
    <div class="mosaic reveal">
      ${h.fotos.slice(0, 3).map((f, i) => `<figure>${img(f.src, f.alt, i === 0 ? ' fetchpriority="high"' : '')}${i === 0 && h.badge ? `<div class="badge"><strong>${esc(h.badge.valor)}</strong>${esc(h.badge.texto)}</div>` : ''}</figure>`).join('\n      ')}
    </div>
  </div>
</section>
`;

  const facts = c.datos?.length ? `<div class="facts"><div class="wrap"><ul>
${c.datos.map(d => `  <li>${icon(d.icono)}<span><b>${esc(d.titulo)}</b>${esc(d.texto)}</span></li>`).join('\n')}
</ul></div></div>
` : '';

  const a = c.alojamientos;
  const units = `<section id="alojamientos">
  <div class="wrap">
    <div class="head reveal">
      <div><p class="eyebrow">Alojamientos</p><h2>${esc(a.titulo || T.alojamientos_titulo)}</h2></div>
      <p class="lead">${esc(a.intro)}</p>
    </div>
    <div class="units">
${a.unidades.map(u => `      <article class="unit reveal">
        ${carrusel(u.fotos, 'car-card', `href="#${attr(unitId(u))}" aria-label="Ver ${attr(u.nombre)}"`)}
        <div class="unit-body">
          <span class="pax">${esc(u.capacidad)}</span>
          <h3><a href="#${attr(unitId(u))}">${esc(u.nombre)}</a></h3>
          <ul>${u.caracteristicas.map(x => `<li>${esc(x)}</li>`).join('')}</ul>
          <a class="more" href="#${attr(unitId(u))}">Ver fotos y detalles <span aria-hidden="true">→</span></a>
          ${waLink('btn btn-ghost', consultaUnidad(u), esc(u.boton || 'Consultar'))}
        </div>
      </article>`).join('\n')}
    </div>
  </div>
</section>
`;

  // Ficha por unidad: modal sobre la misma página, se abre con #<id> (link compartible y botón atrás).
  const fichas = a.unidades.map(u => `<dialog class="ficha" data-ficha="${attr(unitId(u))}" aria-label="${attr(u.nombre)}">
  <div class="ficha-in">
    <button class="ficha-x" type="button" aria-label="Cerrar">×</button>
    ${carrusel(u.fotos, 'car-ficha')}
    <div class="ficha-body">
      <span class="pax">${esc(u.capacidad)}</span>
      <h3>${esc(u.nombre)}</h3>
      ${u.descripcion ? `<p class="ficha-desc">${esc(u.descripcion)}</p>` : ''}
      ${(u.detalle || []).length
        ? u.detalle.map(d => `<div class="ficha-det"><h4>${esc(d.titulo)}</h4><ul>${d.items.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>`).join('')
        : `<ul class="ficha-list">${u.caracteristicas.map(x => `<li>${esc(x)}</li>`).join('')}</ul>`}
      ${(a.incluye || []).length ? `<div class="ficha-det"><h4>${esc(a.incluye_titulo || 'Incluye')}</h4><ul class="ficha-inc">${a.incluye.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>` : ''}
      <div class="ficha-cta">${waLink('btn btn-wa', consultaUnidad(u), WA_SVG + ' ' + esc(u.boton_ficha || 'Consultar por WhatsApp'))}</div>
    </div>
  </div>
</dialog>`).join('\n');

  const t = c.tarifas;
  const rates = t ? `<section id="tarifas" class="rates">
  <div class="wrap rates-grid">
    <div class="reveal">
      <p class="eyebrow">Tarifas</p>
      <h2>${esc(t.titulo)}</h2>
      <p class="lead" style="margin-top:1rem">${esc(t.texto)}</p>
      ${t.pill ? `<span class="pill">${esc(t.pill)}</span>` : ''}
    </div>
    <div class="reveal">
      <div class="price-cards">
${(t.precios || []).map(p => `        <div class="price"><div><h3>${esc(p.nombre)}</h3><span>${esc(p.detalle)}</span></div><strong>${esc(p.precio)}</strong></div>`).join('\n')}
      </div>
      ${t.nota ? `<p class="note">${esc(t.nota)}</p>` : ''}
    </div>
  </div>
</section>
` : '';

  const s = c.servicios;
  const services = `<section id="servicios">
  <div class="wrap">
    <div class="head reveal"><div><p class="eyebrow">Servicios</p><h2>${esc(s.titulo)}</h2></div></div>
    <div class="svc">
${s.items.map(x => `      <div class="reveal">${icon(x.icono)}<h3>${esc(x.titulo)}</h3><p>${esc(x.texto)}</p></div>`).join('\n')}
    </div>
  </div>
</section>
`;

  const gallery = c.galeria?.length ? `<section id="galeria" style="background:#fff">
  <div class="wrap">
    <div class="head reveal">
      <div><p class="eyebrow">Galería</p><h2>${esc(c.galeria_titulo || 'El complejo y su entorno')}</h2></div>
      <p class="lead">${esc(T.galeria_ayuda)}</p>
    </div>
    <div class="gallery">
${c.galeria.map(g => `      <button${g.tam ? ` class="${attr(g.tam)}"` : ''} data-cap="${attr(g.cap || g.alt)}">${img(g.src, g.alt, lazy)}${g.etiqueta ? `<figcaption>${esc(g.etiqueta)}</figcaption>` : ''}</button>`).join('\n')}
    </div>
  </div>
</section>
` : '';

  const u = c.ubicacion;
  const loc = `<section id="ubicacion">
  <div class="wrap loc">
    <div class="reveal">
      <p class="eyebrow">Ubicación</p>
      <h2>${esc(u.titulo)}</h2>
      <p class="lead" style="margin-top:1rem">${esc(u.texto)}</p>
      <ul class="dist">${u.distancias.map(d => `<li><b>${esc(d.valor)}</b><span>${esc(d.texto)}</span></li>`).join('')}</ul>
    </div>
    <div class="map reveal">
      <iframe title="Mapa de ${attr(c.nombre)}" loading="lazy" referrerpolicy="no-referrer-when-downgrade" src="https://www.google.com/maps?q=${mapsQ}&output=embed"></iframe>
    </div>
  </div>
</section>
`;

  const ac = c.actividades;
  const acts = ac ? `<section style="padding-top:0">
  <div class="wrap">
    <div class="head reveal"><div><p class="eyebrow">Qué hacer</p><h2>${esc(ac.titulo)}</h2></div>${ac.texto ? `<p class="lead">${esc(ac.texto)}</p>` : ''}</div>
    <div class="acts">
${ac.items.map(x => `      <div class="act reveal">${img(x.foto.src, x.foto.alt, lazy)}<div><h3>${esc(x.titulo)}</h3><p>${esc(x.texto)}</p></div></div>`).join('\n')}
    </div>
  </div>
</section>
` : '';

  const ways = [
    ct.whatsapp && `<li>${waLink('', saludo, `${icon('chat')}<span>WhatsApp<small>${esc(ct.whatsapp_visible)}</small></span>`)}</li>`,
    ct.telefono && `<li><a href="tel:${attr(ct.telefono)}">${icon('telefono')}<span>${esc(ct.telefono_etiqueta || 'Teléfono')}<small>${esc(ct.telefono_visible)}</small></span></a></li>`,
    ct.email && `<li><a href="mailto:${attr(ct.email)}">${icon('email')}<span>Email<small>${esc(ct.email)}</small></span></a></li>`,
  ].filter(Boolean).join('\n        ');

  const unidadesSelect = ['Sin preferencia', ...a.unidades.map(x => x.nombre)].map(x => `<option>${esc(x)}</option>`).join('');
  const maxPax = ct.max_personas || 6;
  const personas = Array.from({ length: maxPax }, (_, i) => `<option${i === 1 ? ' selected' : ''}>${i + 1}</option>`).join('');

  const contact = `<section id="contacto" class="contact">
  <div class="wrap contact-grid">
    <div class="reveal">
      <p class="eyebrow">Reservas y consultas</p>
      <h2>${esc(ct.titulo || T.contacto_titulo)}</h2>
      <p class="lead" style="margin-top:1rem">${esc(ct.texto)}</p>
      <ul class="ways">
        ${ways}
      </ul>
      ${ct.aviso ? `<p class="trust">${ct.aviso_destacado ? `<b>${esc(ct.aviso_destacado)}</b> ` : ''}${esc(ct.aviso)}</p>` : ''}
    </div>
    ${ct.whatsapp ? `<form class="form reveal" id="consulta" novalidate>
      <h3>${esc(T.form_titulo)}</h3>
      <label>Nombre<input name="nombre" autocomplete="name" placeholder="${attr(T.nombre_ph)}" required></label>
      <div class="row">
        <label>Llegada<input type="date" name="llegada"></label>
        <label>Salida<input type="date" name="salida"></label>
      </div>
      <div class="row">
        <label>Personas<select name="personas">${personas}</select></label>
        <label>Alojamiento<select name="unidad">${unidadesSelect}</select></label>
      </div>
      <label>Comentarios<textarea name="comentarios" rows="3" placeholder="${attr(T.comentarios_ph)}"></textarea></label>
      <button class="btn btn-wa" type="submit">${WA_SVG} Enviar consulta por WhatsApp</button>
    </form>` : ''}
  </div>
</section>
</main>
`;

  const footer = `<footer>
  <div class="wrap">
    <span>© ${esc(c.nombre_completo || c.nombre)} · ${esc(u.direccion)}, ${esc(c.localidad)}</span>
    <span>${[ct.telefono_visible && 'Tel. ' + ct.telefono_visible, ct.email].filter(Boolean).map(esc).join(' · ')}</span>
  </div>
</footer>
${ct.whatsapp ? waLink('fab', saludo, WA_SVG.replace('fill="currentColor"', 'fill="#fff"'), ' aria-label="Escribir por WhatsApp"') : ''}
<div class="mbar">
  ${ct.telefono ? `<a class="btn btn-ghost" href="tel:${attr(ct.telefono)}">Llamar</a>` : ''}
  ${ct.whatsapp ? waLink('btn btn-wa', saludo, 'WhatsApp') : ''}
</div>
<dialog id="lb"><button class="x" aria-label="Cerrar">×</button><img alt=""><p></p></dialog>
${fichas}
`;

  const script = `<script>
const WA = ${JSON.stringify(ct.whatsapp || '')};
const NOMBRE = ${JSON.stringify(c.nombre)};
const waUrl = msg => "https://wa.me/" + WA + "?text=" + encodeURIComponent(msg);
if (WA) document.querySelectorAll(".wa-link").forEach(a => { a.href = waUrl(a.dataset.msg || "Hola"); a.target = "_blank"; a.rel = "noopener"; });
const form = document.getElementById("consulta");
if (form) form.addEventListener("submit", e => {
  e.preventDefault();
  const f = new FormData(e.target);
  const fmt = d => d ? d.split("-").reverse().join("/") : "a definir";
  const msg = "Hola, soy " + (f.get("nombre") || "—") + ". Quería consultar disponibilidad en " + NOMBRE + ":\\n" +
    "• Llegada: " + fmt(f.get("llegada")) + "\\n• Salida: " + fmt(f.get("salida")) + "\\n" +
    "• Personas: " + f.get("personas") + "\\n• Alojamiento: " + f.get("unidad") +
    (f.get("comentarios") ? "\\n• Comentarios: " + f.get("comentarios") : "");
  window.open(waUrl(msg), "_blank", "noopener");
});
// Carruseles: swipe nativo (scroll-snap) + flechas + contador
const carIdx = s => s._t ?? Math.round(s.scrollLeft / (s.clientWidth || 1));
const carGo = (s, i, smooth = true) => { const n = s.children.length; s._t = (i + n) % n; s.scrollTo({ left: s._t * s.clientWidth, behavior: smooth ? "smooth" : "auto" }); clearTimeout(s._k); s._k = setTimeout(() => { s._t = undefined; }, smooth ? 600 : 50); };
document.querySelectorAll(".car").forEach(car => {
  const s = car.querySelector(".slides"), cnt = car.querySelector(".cnt"), n = s.children.length;
  car.querySelector(".prev")?.addEventListener("click", e => { e.preventDefault(); carGo(s, carIdx(s) - 1); });
  car.querySelector(".next")?.addEventListener("click", e => { e.preventDefault(); carGo(s, carIdx(s) + 1); });
  if (cnt) s.addEventListener("scroll", () => { cnt.textContent = (Math.round(s.scrollLeft / (s.clientWidth || 1)) + 1) + " / " + n; }, { passive: true });
  s.addEventListener("keydown", e => { if (e.key === "ArrowLeft" || e.key === "ArrowRight") { e.preventDefault(); e.stopPropagation(); carGo(s, carIdx(s) + (e.key === "ArrowLeft" ? -1 : 1)); } });
});
// Fichas por unidad: #<id> abre la ficha; atrás o cerrar vuelve al mismo lugar
const fichas = {};
document.querySelectorAll("dialog.ficha").forEach(d => { fichas[d.dataset.ficha] = d; });
let fichaPush = false, fichaFoto = 0;
const fichaSync = () => {
  const id = decodeURIComponent(location.hash.slice(1)), d = fichas[id];
  Object.values(fichas).forEach(x => { if (x !== d && x.open) x.close(); });
  if (d && !d.open) {
    d.showModal(); document.documentElement.classList.add("ficha-on");
    const s = d.querySelector(".slides"); s.focus({ preventScroll: true }); carGo(s, fichaFoto, false); fichaFoto = 0;
    d.scrollTop = 0; d.querySelectorAll(".ficha-in,.ficha-body").forEach(x => { x.scrollTop = 0; });
  }
  if (!d) document.documentElement.classList.remove("ficha-on");
};
const fichaCerrar = () => {
  if (fichaPush) { fichaPush = false; history.back(); return; }
  history.replaceState(null, "", location.pathname + location.search); fichaSync();
};
document.querySelectorAll('a[href^="#"]').forEach(a => {
  const id = a.getAttribute("href").slice(1);
  if (!fichas[id]) return;
  a.addEventListener("click", e => { e.preventDefault(); fichaFoto = +(a.dataset.i || 0); history.pushState(null, "", "#" + id); fichaPush = true; fichaSync(); });
});
Object.values(fichas).forEach(d => {
  d.querySelector(".ficha-x").addEventListener("click", fichaCerrar);
  d.addEventListener("cancel", e => { e.preventDefault(); fichaCerrar(); });
  d.addEventListener("click", e => { if (e.target === d) fichaCerrar(); });
  d.addEventListener("keydown", e => { if (e.key === "ArrowLeft" || e.key === "ArrowRight") { const s = d.querySelector(".slides"); carGo(s, carIdx(s) + (e.key === "ArrowLeft" ? -1 : 1)); } });
});
addEventListener("popstate", () => { fichaPush = false; fichaSync(); });
addEventListener("hashchange", fichaSync);
fichaSync();
const lb = document.getElementById("lb");
const openLb = (src, cap) => { lb.querySelector("img").src = src; lb.querySelector("img").alt = cap; lb.querySelector("p").textContent = cap; lb.showModal(); };
document.querySelectorAll(".gallery button").forEach(b => b.addEventListener("click", () => openLb(b.querySelector("img").src, b.dataset.cap || b.querySelector("img").alt)));
lb.addEventListener("click", e => { if (e.target === lb || e.target.classList.contains("x")) lb.close(); });
const hd = document.querySelector("header");
addEventListener("scroll", () => hd.classList.toggle("scrolled", scrollY > 8), { passive: true });
const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } }), { threshold: .12 });
document.querySelectorAll(".reveal").forEach(el => io.observe(el));
</script>
</body>
</html>
`;

  return head + ribbon + header + hero + facts + units + rates + services + gallery + loc + acts + contact + footer + script;
}
