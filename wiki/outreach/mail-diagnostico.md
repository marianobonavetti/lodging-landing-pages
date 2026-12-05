---
titulo: Mail de diagnóstico + demo
tipo: outreach
fuentes: [raw/2026-12-03-idea-marian.md, pedido de Marian 2026-12-04 en el chat del proyecto]
actualizado: 2026-12-04
---
# Mail de diagnóstico + demo (estructura)

1. Asunto personalizado con el nombre del alojamiento.
2. Gancho: "Rehicimos la web de <alojamiento> para que veas cómo podría quedar" + link a la demo.
3. Qué tiene de viejo su página hoy: 1 o 2 problemas de [[landing-vieja]] en una sola frase, sin lista.
4. Qué cambia en la nueva, en otra frase. Desde 2026-12-05 el mail es corto (menos de 120 palabras): Marian prefiere poca fricción y menos detalle.
4b. Que es una demo y no la página definitiva: detalles como logo o colores se ajustan juntos (ajustes simples sobre la plantilla, no un diseño a medida, que tendría otro costo). Pedido de Marian 2026-12-04.
5. Oferta y precio (pendiente de definir).
6. Cierre simple: responder el mail o escribir por WhatsApp.
7. Pie con opción de no recibir más mails (requisito de la Ley 25.326 para comunicaciones comerciales).

Cada mail lo aprueba Marian antes de enviarse.

La firma con el banner de la empresa la pone Gmail (Marian la configura como firma): el borrador termina en "Saludos, Marian y Bruno" y no la repite. El visor la copia de Gmail al crear el borrador.

## Voz (desde 2026-12-04)
Escriben **Marian y Bruno, de AuraBit**, en plural ("Somos Marian y Bruno, de AuraBit", "rehicimos") y firman "Marian y Bruno": con nombres de personas queda más natural. El remitente que ve el dueño es "AuraBit" <aurabit.ia@gmail.com>, no el nombre de la cuenta. Lo decidió Marian el 2026-12-04.

## Reglas anti-spam (desde 2026-12-04)
El mail sale de una casilla de Gmail nueva (aurabit.ia@gmail.com), así que tiene que parecer escrito a mano:
- Texto plano, sin negritas ni HTML. Un solo link (la demo) y una sola imagen (la captura de la demo en celular, que agrega el visor debajo del link y abre la demo).
- Sin "gratis", "oferta", "promo", "descuento", "sin costo", "urgente", MAYÚSCULAS ni "!!".
- Línea de baja: "Si no les interesa, avísennos y no les escribimos más."
- Cierre con una pregunta simple de sí o no.
- Menos de 120 palabras.

## Solo cosas verídicas (desde 2026-12-04)
El primer mail de Entremares decía "No hay WhatsApp ni precios" y su web tenía las dos cosas en Promociones: la auditoría había mirado solo la portada. Desde ahí:
- El auditor recorre las secciones del menú y guarda dónde encontró cada cosa ([[puntaje]]).
- El redactor no afirma que algo falta sin evidencia en la auditoría y en `source.json`; ante la duda, elige otro problema.
- `scripts/verificar-mensajes.mjs` y el visor (Seguimiento) avisan, sin frenar el borrador (Marian, 2026-12-05), sobre frases como "no tiene WhatsApp", "sin precios", "no es segura" o "no se adapta al celular" si la web dice otra cosa o no está comprobado. Lo mismo para el WhatsApp de seguimiento.

## Envío
Desde la pestaña Seguimiento del visor se edita y se crea el **borrador en Gmail** (ver [[gmail]]): sale de aurabit.ia@gmail.com con "Responder a" hola@aurabit.com.ar. Marian lo manda desde Gmail y marca "Mail enviado".

Si no responden en 3 días, sigue el [[whatsapp-seguimiento]].
