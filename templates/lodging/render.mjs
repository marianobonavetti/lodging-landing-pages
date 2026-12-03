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

function themeVars(tema = {}) {
  const map = { tinta: '--ink', principal: '--sea', principal2: '--sea-2', fondo: '--sand', claro: '--foam', verde: '--pine', acento: '--sun' };
  const vars = Object.entries(tema).filter(([k]) => map[k]).map(([k, v]) => `${map[k]}:${v}`).join(';');
  return vars ? `:root{${vars}}` : '';
}

export function render(c, css) {
  WA_NUM = (c.contacto && c.contacto.whatsapp) || '';
  const ct = c.contacto;
  const saludo = ct.mensaje_base || `Hola! Quería consultar disponibilidad en ${c.nombre}.`;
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
      <div><p class="eyebrow">Alojamientos</p><h2>${esc(a.titulo || 'Elegí tu lugar')}</h2></div>
      <p class="lead">${esc(a.intro)}</p>
    </div>
    <div class="units">
${a.unidades.map(u => `      <article class="unit reveal">
        <div class="slides">${u.fotos.map(f => img(f.src, f.alt, lazy)).join('')}</div>
        <div class="dots">${u.fotos.map((_, i) => `<i${i ? '' : ' class="on"'}></i>`).join('')}</div>
        <div class="unit-body">
          <span class="pax">${esc(u.capacidad)}</span>
          <h3>${esc(u.nombre)}</h3>
          <ul>${u.caracteristicas.map(x => `<li>${esc(x)}</li>`).join('')}</ul>
          ${waLink('btn btn-ghost', `Hola! Quería consultar disponibilidad de ${u.nombre_consulta || u.nombre}.`, esc(u.boton || 'Consultar'))}
        </div>
      </article>`).join('\n')}
    </div>
  </div>
</section>
`;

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
      <p class="lead">Tocá cualquier foto para verla más grande.</p>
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

  const unidadesSelect = ['Me da igual', ...a.unidades.map(x => x.nombre)].map(x => `<option>${esc(x)}</option>`).join('');
  const maxPax = ct.max_personas || 6;
  const personas = Array.from({ length: maxPax }, (_, i) => `<option${i === 1 ? ' selected' : ''}>${i + 1}</option>`).join('');

  const contact = `<section id="contacto" class="contact">
  <div class="wrap contact-grid">
    <div class="reveal">
      <p class="eyebrow">Reservas y consultas</p>
      <h2>${esc(ct.titulo || 'Escribinos y te respondemos al toque')}</h2>
      <p class="lead" style="margin-top:1rem">${esc(ct.texto)}</p>
      <ul class="ways">
        ${ways}
      </ul>
      ${ct.aviso ? `<p class="trust">${ct.aviso_destacado ? `<b>${esc(ct.aviso_destacado)}</b> ` : ''}${esc(ct.aviso)}</p>` : ''}
    </div>
    ${ct.whatsapp ? `<form class="form reveal" id="consulta" novalidate>
      <h3>Consultá disponibilidad</h3>
      <label>Nombre<input name="nombre" autocomplete="name" placeholder="Tu nombre" required></label>
      <div class="row">
        <label>Llegada<input type="date" name="llegada"></label>
        <label>Salida<input type="date" name="salida"></label>
      </div>
      <div class="row">
        <label>Personas<select name="personas">${personas}</select></label>
        <label>Alojamiento<select name="unidad">${unidadesSelect}</select></label>
      </div>
      <label>Comentarios<textarea name="comentarios" rows="3" placeholder="¿Viajás con chicos o mascotas? ¿Algo que debamos saber?"></textarea></label>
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
`;

  const script = `<script>
const WA = ${JSON.stringify(ct.whatsapp || '')};
const NOMBRE = ${JSON.stringify(c.nombre)};
const waUrl = msg => "https://wa.me/" + WA + "?text=" + encodeURIComponent(msg);
if (WA) document.querySelectorAll(".wa-link").forEach(a => { a.href = waUrl(a.dataset.msg || "Hola!"); a.target = "_blank"; a.rel = "noopener"; });
const form = document.getElementById("consulta");
if (form) form.addEventListener("submit", e => {
  e.preventDefault();
  const f = new FormData(e.target);
  const fmt = d => d ? d.split("-").reverse().join("/") : "a definir";
  const msg = "Hola! Soy " + (f.get("nombre") || "—") + ". Quería consultar disponibilidad en " + NOMBRE + ":\\n" +
    "• Llegada: " + fmt(f.get("llegada")) + "\\n• Salida: " + fmt(f.get("salida")) + "\\n" +
    "• Personas: " + f.get("personas") + "\\n• Alojamiento: " + f.get("unidad") +
    (f.get("comentarios") ? "\\n• Comentarios: " + f.get("comentarios") : "");
  window.open(waUrl(msg), "_blank", "noopener");
});
document.querySelectorAll(".unit").forEach(u => {
  const s = u.querySelector(".slides"), dots = [...u.querySelectorAll(".dots i")];
  s.addEventListener("scroll", () => { const i = Math.round(s.scrollLeft / s.clientWidth); dots.forEach((d, j) => d.classList.toggle("on", i === j)); }, { passive: true });
});
const lb = document.getElementById("lb");
const openLb = (src, cap) => { lb.querySelector("img").src = src; lb.querySelector("img").alt = cap; lb.querySelector("p").textContent = cap; lb.showModal(); };
document.querySelectorAll(".gallery button").forEach(b => b.addEventListener("click", () => openLb(b.querySelector("img").src, b.dataset.cap || b.querySelector("img").alt)));
document.querySelectorAll(".slides img").forEach(i => i.addEventListener("click", () => openLb(i.src, i.alt)));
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
