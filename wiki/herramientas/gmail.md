---
titulo: Borradores de mail en Gmail desde el visor
tipo: herramienta
fuentes: [pedido de Marian 2026-12-04 en el chat del proyecto]
actualizado: 2026-12-04
---
# Borradores de mail en Gmail desde el visor

En la pestaña **Seguimiento** del [[visor]], "✉️ Ver mail y crear borrador" abre el mail que escribió el redactor (`data/prospectos/<slug>/mail.md`), editable, con la captura de la demo en celular. **"Crear borrador en Gmail"** lo deja en Borradores de **aurabit.ia@gmail.com**. **No se envía nada**: Marian lo abre en Gmail, lo revisa, toca Enviar y después marca "Mail enviado" en el visor.

## Cómo le llega al dueño
- **De:** "AuraBit" <hola@aurabit.com.ar> (desde 2026-12-04). hola@ está configurada en Gmail como "Enviar como" y sale por el SMTP de **Brevo** (gratis, dominio autenticado con DKIM/SPF/DMARC). El visor pone esa dirección y ese nombre en el borrador (`VISOR_MAIL_DESDE`, `VISOR_MAIL_NOMBRE`); si hola@ deja de estar verificada en Gmail, el visor avisa en vez de crear el borrador. Con `VISOR_MAIL_DESDE=` vacío vuelve a salir desde aurabit.ia@gmail.com.
- **Responder a:** hola@aurabit.com.ar. Si el remitente ya es hola@, no se agrega `Reply-To`; si se sale desde la cuenta de Gmail, sí. Cuando el dueño toca "Responder", le escribe a hola@ y llega a Marian por el reenvío del dominio. Se cambia con `VISOR_MAIL_REPLY_TO` (vacío = no se pone).
- **Formato:** texto casi plano (párrafos y un link), y debajo del link la **captura de la demo en celular** (embebida, no adjunto) que al tocarla abre la demo. Lleva también la firma de Gmail de la cuenta (con `VISOR_MAIL_FIRMA=0` no).
- **Para:** el email de `mail.md`; si falta, el de la web (`source.json`) o el de `candidatos.csv`. Si no hay ninguno, el visor no deja crear el borrador y lo dice.

## Estado
Al crear el borrador: `Publicada → Borrador creado` (en `data/seguimiento.json` y `candidatos.csv`). "Mail enviado" lo marca Marian. Si ya hay un borrador, el diálogo lo muestra (fecha, destinatario, "Abrir en Gmail") y el botón pasa a **"Crear de nuevo en Gmail"**: saca el anterior de Borradores y crea uno nuevo con lo que está en pantalla (si ya lo mandaste o lo borraste, solo crea el nuevo). Pedido de Marian 2026-12-04.

## Reglas anti-spam (el visor avisa si no se cumplen)
Texto plano, **un solo link** (la demo), **una imagen**, nada de "gratis", "oferta", "promo", "descuento", MAYÚSCULAS o "!!"; línea de baja ("Si no les interesa, avísennos y no les escribimos más"); cierre con una pregunta simple; menos de 180 palabras. Faltan email, asunto o link → no deja crear el borrador. Detalle en [[mail-diagnostico]].

## Configurar Gmail (una sola vez, gratis, ~5 minutos)
1. Entrá a https://console.cloud.google.com con **aurabit.ia@gmail.com**. Arriba, selector de proyecto → **Proyecto nuevo** → nombre `Aurabit visor` → Crear.
2. Menú → **APIs y servicios → Biblioteca** → buscá **Gmail API** → **Habilitar**.
3. Menú → **Google Auth Platform** (o "Pantalla de consentimiento de OAuth") → **Comenzar**: nombre de la app `Aurabit visor`, correo de asistencia aurabit.ia@gmail.com → Público: **Externo** → correo de contacto el mismo → aceptar y **Crear**.
4. **Público → Usuarios de prueba → Agregar usuarios** → aurabit.ia@gmail.com → Guardar.
5. **Clientes → Crear cliente** → Tipo: **App de escritorio** → nombre `visor` → Crear → **Descargar JSON**.
6. En la Terminal, en la carpeta del repo:
   ```bash
   mkdir -p .secretos && mv ~/Downloads/client_secret_*.json .secretos/gmail-cliente.json
   ```
   (`.secretos/` está en `.gitignore`: nunca se sube a GitHub.)
7. `npm run visor` → **Seguimiento** → "Ver mail y crear borrador" → **Conectar Gmail**. Elegí aurabit.ia@gmail.com. Google avisa "Google no verificó esta app": **Avanzado → Ir a Aurabit visor** (es tu propia app). Tildá los permisos → Continuar. Vuelve al visor con "Gmail conectado".

El token queda en `.secretos/gmail-token.json` (solo en la Mac). Si conectás otra cuenta, el visor la rechaza.

**Aviso de 7 días:** con la app en modo "Prueba", Google corta la autorización cada 7 días y el visor pide "Conectar Gmail" de nuevo (un clic). Para que no pase: **Google Auth Platform → Público → Publicar app**. Al ser de uso personal (menos de 100 usuarios) no hace falta la verificación de Google; solo sigue apareciendo el aviso de "app no verificada" al conectar.

## Permisos que pide
- `gmail.compose`: crear y actualizar borradores (y enviarlos, cuando se active).
- `gmail.settings.basic`: leer la firma y el nombre de la cuenta, para que el borrador salga igual que uno escrito a mano. No lee mails.

## Preparado, no activo
`enviarBorrador()` en `visor/gmail.mjs` y `CONFIG.mail.envioDirecto` (en `false`) dejan listo el botón **Enviar** directo y el **envío escalonado** (de a uno, con pausa, máximo ~20 por día). El botón aparece deshabilitado como "Enviar (pronto)".

## Código
`visor/gmail.mjs` (OAuth y API, sin dependencias), `visor/mail.mjs` (mail.md, avisos, captura con Playwright, armado del mensaje), rutas `/api/gmail/*` y `/api/mail/<slug>` en `visor/server.mjs`, diálogo en `visor/public/app.js`. Configuración en `visor/config.mjs` (`mail`).
