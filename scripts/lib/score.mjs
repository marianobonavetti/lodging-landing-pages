// Puntaje de "cuánto necesita una web nueva" (0-100). Más alto = peor web = mejor candidato.
// Cada regla suma puntos y aporta un problema (para el dueño) y una mejora (lo que trae la demo).
// Ajustar pesos acá y documentar el cambio en wiki/criterios/puntaje.md.
const THIS_YEAR = new Date().getFullYear();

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
  { id: 'sin_whatsapp', pts: 10, test: m => !m.whatsapp,
    problema: 'No tiene botón de WhatsApp', mejora: 'Botón de WhatsApp fijo con mensaje armado' },
  { id: 'sin_precios', pts: 5, test: m => !m.prices,
    problema: 'No muestra tarifas', mejora: 'Tarifas o "desde $" a la vista' },
  { id: 'sin_reserva', pts: 5, test: m => !m.bookingEngine,
    problema: 'No se puede reservar ni consultar disponibilidad', mejora: 'Formulario de consulta con fechas y personas' },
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
    problemas.push(typeof r.problema === 'function' ? r.problema(m) : r.problema);
    mejoras.push(r.mejora);
  }
  total = Math.min(100, total);
  const prioridad = total >= 55 ? 'A' : total >= 35 ? 'B' : 'C';
  return { puntaje: total, prioridad, problemas, mejoras, reglas };
}
