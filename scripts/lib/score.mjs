// Puntaje de "cuánto necesita una web nueva" (0-100). Más alto = peor web = mejor candidato.
// Cada regla suma puntos y aporta un problema (para el dueño) y una mejora (lo que trae la demo).
// Ajustar pesos acá y documentar el cambio en wiki/criterios/puntaje.md.
const THIS_YEAR = new Date().getFullYear();

// ¿La web tiene reserva online propia (motor, calendario de disponibilidad, checkout)?
// `reservaRevisada` (Sí/No que pone el auditor en candidatos.csv mirando la web) le gana a lo que detectó el script.
// Un link a Booking.com/Airbnb NO cuenta: el sitio en sí sigue reservando por mail/WhatsApp.
export const reservaOnline = m => (m.reservaRevisada ?? m.bookingEngine) === true;

export const RULES = [
  { id: 'sin_celular', pts: 20, test: m => !m.mobileFriendly,
    problema: 'No se adapta al celular', mejora: 'Diseño pensado primero para el teléfono' },
  { id: 'sin_https', pts: 10, test: m => !m.https,
    problema: 'Sin HTTPS (el navegador la marca "No segura")', mejora: 'HTTPS incluido' },
  { id: 'copyright_viejo', pts: m => (THIS_YEAR - m.copyrightYear >= 5 ? 10 : 5),
    test: m => m.copyrightYear && THIS_YEAR - m.copyrightYear >= 2,
    problema: m => `Copyright © ${m.copyrightYear}: se ve abandonada`, mejora: 'Contenido y fechas al día' },
  { id: 'tecnologia_vieja', pts: 10, test: m => m.oldTech.length > 0,
    problema: m => 'Tecnología vieja: ' + m.oldTech.join(', '), mejora: 'Página liviana y actual, sin dependencias' },
  { id: 'errores_visibles', pts: 15, test: m => m.visibleErrors.length > 0,
    problema: m => 'Errores visibles: ' + m.visibleErrors.join('; '), mejora: 'Textos revisados, sin errores' },
  // Desde 2026-12-04 el auditor recorre las secciones del menú y distingue WhatsApp con link (se toca y abre el chat)
  // de WhatsApp escrito como texto. Auditorías viejas: `whatsapp` era "hay link en la portada".
  { id: 'sin_whatsapp', pts: 10, test: m => !m.whatsapp,
    problema: m => m.paginasRevisadas ? 'No tiene WhatsApp en ninguna sección' : 'No tiene botón de WhatsApp en la portada', mejora: 'Botón de WhatsApp fijo con mensaje armado' },
  { id: 'whatsapp_sin_boton', pts: 5, test: m => m.whatsapp && m.whatsappLink === false,
    problema: 'El WhatsApp está escrito pero no se puede tocar para abrir el chat', mejora: 'Botón de WhatsApp fijo con mensaje armado' },
  { id: 'sin_precios', pts: 5, test: m => !m.prices && !m.preciosEnImagen,
    problema: m => m.paginasRevisadas ? 'No muestra tarifas en ninguna sección' : 'No muestra tarifas en la portada', mejora: 'Tarifas o "desde $" a la vista' },
  // Prioridad de Marian (2026-12-04): todavía no hay backend de reservas, así que primero van las webs
  // que reservan por mail/WhatsApp/formulario, y las que ya tienen motor o calendario bajan. Ver wiki/criterios/puntaje.md.
  { id: 'sin_reserva', pts: 20, test: m => !reservaOnline(m),
    problema: 'No se puede reservar ni ver disponibilidad: todo por mail, WhatsApp o formulario',
    mejora: 'Formulario de consulta con fechas y personas que llega armado al WhatsApp o al mail' },
  { id: 'con_reserva_online', pts: -15, test: m => reservaOnline(m),
    problema: null, mejora: null }, // no es un problema para el dueño: solo baja la prioridad
  { id: 'pesada_lenta', pts: 10, test: m => m.bytes > 5e6 || m.loadMs > 4000,
    problema: m => `Pesada o lenta (${(m.bytes / 1e6).toFixed(1)} MB, ${(m.loadMs / 1000).toFixed(1)} s)`,
    mejora: 'Carga en menos de 2 s, imágenes optimizadas' },
  { id: 'poco_contenido', pts: 5, test: m => m.words < 250 || m.images < 4,
    problema: 'Muy poco contenido o fotos', mejora: 'Secciones completas: unidades, servicios, ubicación, galería' },
];

export function score(m) {
  let total = 0; const problemas = [], mejoras = [], reglas = [];
  for (const r of RULES) {
    if (!r.test(m)) continue;
    const pts = typeof r.pts === 'function' ? r.pts(m) : r.pts;
    total += pts; reglas.push(r.id);
    if (r.problema) problemas.push(typeof r.problema === 'function' ? r.problema(m) : r.problema);
    if (r.mejora) mejoras.push(r.mejora);
  }
  total = Math.max(0, Math.min(100, total));
  // Cortes subidos 15 puntos junto con el peso de sin_reserva (2026-12-04): una web sin reserva online
  // mantiene la letra que tenía antes; una con motor baja.
  const prioridad = total >= 70 ? 'A' : total >= 50 ? 'B' : 'C';
  return { puntaje: total, prioridad, problemas, mejoras, reglas };
}
