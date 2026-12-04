---
titulo: Tono de los textos de la landing
tipo: plantilla
fuentes: [raw/prospectos/entremares/contacto-2026-12-04.md]
actualizado: 2026-12-04
---
# Tono de los textos de la landing

**Regla (Marian, 2026-12-04):** los textos que escribimos nosotros (títulos, CTAs, contacto, microcopy del formulario, mensajes de WhatsApp prearmados) **imitan el tono de la web original** del alojamiento. La demo tiene que sonar como el dueño, no como nosotros.

Salió de [[entremares]]: su página de contacto dice "Para más información completá con tus datos y envialo. A la brevedad te contestaremos." y la demo decía "Escribinos y te respondemos al toque". Ahora dice **"Escribinos y te respondemos a la brevedad"**.

## Qué mirar en la web original
- **Trato**: vos (completá, escribinos, querés), tú (escríbenos, puedes) o usted (consulte, comuníquese, su estadía). Si mezclan, manda el que más usan; Entremares es vos aunque tenga un "No se deje estafar".
- **Registro**: formal-cordial, cálido-cercano o institucional. Frases típicas que podemos reusar ("a la brevedad", "lo esperamos", "muchas gracias por contactarnos").
- **Cómo firman y saludan**: nombres de los dueños, "la administración", "el equipo de...".

## Sin web de referencia
Vos formal-cordial: cálido, claro, que llegue, **sin coloquialismos** ("al toque", "re lindo", "bárbaro", "copado", "dale"). "Chicos" → "niños" si la web no dice otra cosa.

## Cómo se aplica
- `content.json` → `tono: { trato: "vos"|"tu"|"usted", registro, referencia }` (la referencia es una cita textual de la web). Opcional `tono.textos` para pisar un texto fijo.
- La plantilla (`templates/lodging/render.mjs`, `TONOS`) cambia sus textos fijos según `trato`: título de contacto, "Elegí tu lugar", título y placeholders del formulario, ayuda de la galería. Los mensajes de WhatsApp van en primera persona del huésped ("Hola, quería consultar disponibilidad...") y sirven para los tres tratos.
- El constructor redacta el resto del `content.json` en ese mismo trato y registro.
- `scripts/verify.mjs` deja **avisos** (no errores) si la landing usa coloquialismos que la original no usa, si usa otro trato que la original o si `content.json` no declara `tono`.

No aplica a los mails y WhatsApp de Marian a los dueños ([[mail-diagnostico]], [[whatsapp-seguimiento]]): esos son la voz de Marian.
