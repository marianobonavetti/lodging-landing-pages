---
titulo: WhatsApp de seguimiento
tipo: outreach
fuentes: [pedido de Marian 2026-12-04 en el chat del proyecto]
actualizado: 2026-12-04
---
# WhatsApp de seguimiento

Si a los **3 días** del [[mail-diagnostico]] no respondieron, el prospecto pasa a **"Toca WhatsApp"** en la pestaña Seguimiento del [[visor]].

## Cómo se manda
- El visor arma el mensaje y el botón **"Abrir WhatsApp"** abre `https://wa.me/<549…>?text=<mensaje>` (WhatsApp Web o la app). **Marian toca Enviar**: no se manda nada solo y no se usa WhatsApp Business API.
- Después, "Marqué WhatsApp enviado" guarda la fecha en `data/seguimiento.json`.

## El mensaje
3 a 5 líneas, rioplatense, cercano, mismo trato que el mail:
1. Saludo (el mismo del mail: "Hola María y Gustavo, ¿cómo andan?") y que escribe Aurabits ("Les escribimos de Aurabits"), en plural.
2. Si les llegó el mail con el diseño nuevo para la web de <alojamiento>.
3. El link de la demo por si no la vieron.
4. ¿Qué les pareció?

Sin precios, sin repetir los problemas de la web, sin listas.

De dónde sale (gana el primero que exista): el texto que Marian editó en el visor (`mensaje` en `seguimiento.json`), `data/prospectos/<slug>/whatsapp.md` (lo escribe el agente `/whatsapp`), o la plantilla de `visor/seguimiento.mjs`.

## Teléfono
- Se usa el WhatsApp de la web vieja (`source.json`) y, si no hay, el `telefono` de `candidatos.csv`, pasado a `549 + área + número` (sin 0 ni 15).
- **Celular**: el número lo dice (+54 9… o 15). **Probable**: no lo dice y no parece fijo (ícono más claro). **Fijo**: el abonado empieza con 4 (ej. 02255 47…): no tiene WhatsApp; el botón abre WhatsApp para elegir el contacto a mano.
