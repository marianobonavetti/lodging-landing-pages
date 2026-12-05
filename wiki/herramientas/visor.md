---
titulo: Visor del workflow
tipo: herramienta
fuentes: [pedido de Marian 2026-12-03 en el chat del proyecto]
actualizado: 2026-12-05
---
# Visor del workflow

Web local estilo n8n para manejar el workflow sin escribir comandos: ver candidatos, elegirlos, lanzar ejecuciones en paralelo y seguir cada paso con su registro en vivo.

## Pantallas (rediseño 2026-12-05)
Menú a la izquierda y una **ficha lateral** por alojamiento: tocar cualquier fila abre todo lo suyo (links, avance, mail, WhatsApp, respuesta, ejecuciones y lo que costó).
- **Para hacer hoy** (inicio): solo lo que espera a Marian, con el botón para resolverlo ahí: aprobar publicaciones, errores para reintentar, mails por escribir o pasar a Gmail, borradores sin mandar, WhatsApp que tocan y respuestas por cerrar.
- **Candidatos**: tabla con filtros con cantidades (Sin empezar, En proceso, Necesitan tu OK, Publicadas, Descartados), barra de **Avance** por etapa (Demo → Verificada → Publicada → Borrador → Mail enviado → Respuesta) y botón con el **próximo paso** de cada fila. Tildando varias se lanzan juntas como antes.
- **Seguimiento**: tabla (una fila por demo publicada) con filtros, métricas arriba y el registro de la respuesta en la ficha. Ver "Respuestas y métricas".
- **Actividad**: las ejecuciones (lo que antes era la pestaña Ejecuciones).
- **Costos**: tokens por demo y por paso. Ver "Costos".
- **Relevar = buscar con IA + medir sin IA** (Marian, 2026-12-05): al terminar el relevador corre solo `scripts/audit.mjs` (paso "Medir webs", no gasta tokens) y los nuevos aparecen en Candidatos con puntaje, en estado `Medido` (filtro **Sin auditar**).
- **Auditar = revisión con IA solo de los elegidos**: se tildan en Candidatos y "🔎 Auditar con IA" (o el botón de la fila) corre el agente auditor con esos slugs; al terminar pasan a `Auditado`. Es la parte que gasta tokens.
- "📏 Volver a medir" (menú) mide de nuevo todas las webs, sin IA.

## Respuestas y métricas (desde 2026-12-05)
En la ficha de una demo, bloque **Respuesta**: Respondió / Aceptó / No aceptó / Nunca respondió, más por dónde respondió (Mail, WhatsApp, Teléfono…), cómo viene (Interesado, Lo está pensando, Pide más info, No le interesa), qué dijeron (texto libre) y, si no aceptó, el **motivo** (obligatorio). Aceptó cierra como Vendido y No aceptó / Nunca respondió como Descartado (así sigue en `candidatos.csv`). Se guarda en `data/seguimiento.json` (`respuesta`, `motivo`). Las listas están en `visor/seguimiento.mjs` (`CANALES`, `INTERES`, `MOTIVOS`): primera versión, a iterar con Marian.
Arriba de la tabla: mails enviados, cuántos respondieron (%), cuántos aceptaron (%), días promedio hasta responder y por qué no aceptan.

## Costos (desde 2026-12-05)
Cada paso de agente guarda los tokens que informa `claude -p` (entrada, salida, caché) y su `total_cost_usd`. Todo corre con el plan de Claude Code de Marian: **no se paga aparte**; los US$ son lo que costaría por la API y sirven de referencia para ponerle precio al servicio. Se suman también los pasos con error (igual gastaron). Las corridas anteriores al cambio solo tienen US$. Las de `--simular` se guardan marcadas y no se mezclan con las reales. Endpoint: `GET /api/costos`.

## Cómo se abre
```bash
npm run visor                 # http://localhost:4321 (en la Mac se abre solo)
npm run visor -- --simular    # agentes de mentira: para probar sin gastar ni tocar archivos
```
Variables: `VISOR_PARALELO` (pasos a la vez, 3 por defecto), `VISOR_PUERTO`, `VISOR_MAX_TURNOS` (80).

## Arquitectura (por qué así)
- **Corre en la Mac de Marian** (`visor/server.mjs`, Node sin dependencias nuevas, escucha solo en 127.0.0.1). Las webs de los alojamientos no se ven desde la nube, y ahí ya están Claude Code, Wrangler y Playwright con sus sesiones.
- **Cada paso de agente es `claude -p --agent <agente>`** con los mismos agentes de `.claude/agents/`. Usa el plan de Claude Code que ya tiene Marian: no hay costo extra. El Agent SDK pide una API key con cobro por uso, por eso no se usó.
- **Publicar es `scripts/deploy.mjs`** directo (no hace falta un agente), y solo después del nodo **"Tu aprobación"**: nada se publica sin el clic de Marian.
- **El visor es el único que cambia `estado` en `data/candidatos.csv`**, con escrituras en fila, así varios agentes en paralelo no se pisan. A los agentes se les agrega una regla (`REGLAS_VISOR` en `visor/workflow.mjs`): no preguntar, no tocar `estado`/`seleccionado`, y terminar con `ERROR: ...` si se traban.
- **Auditar y Relevar corren solas** (esperan a que no haya nada corriendo), porque reescriben las listas.
- Las ejecuciones se guardan en `data/ejecuciones/` (fuera de git). Si el visor se cierra a mitad de un paso, ese paso queda en error con "Reintentar".

## Sincronización con GitHub
Cada paso que termina bien se commitea y se sube solo (`visor/git.mjs`), con un mensaje como `Construir: entremares (visor)`. Sube solo los archivos de ese paso (`data/prospectos/<slug>`, `sites/<slug>`, `wiki/prospectos/<slug>.md`, o `data/auditoria` y `data/relevamiento` en las tareas generales), más `data/candidatos.csv`, `log.md` e `index.md`. Nunca toca código.
- Los git van en fila. Si GitHub tiene commits nuevos, hace `pull --rebase` y vuelve a subir (nunca force).
- Si no hay internet o hay un conflicto, el paso igual queda bien, el commit queda en la Mac y el registro del paso dice qué hacer.
- Los pasos con error no se suben: se suben cuando se reintentan y salen bien.
- Se apaga con `VISOR_GIT=0 npm run visor`. En `--simular` nunca sube nada.
- Conviene tener la Mac en `main`, que es la rama a la que sube.

## Pasos de un prospecto
Construir → Verificar → Tu aprobación → Publicar → Mail. Se puede arrancar desde cualquiera ("Según su estado" elige solo: Demo armada → Verificar, Verificada → aprobación, Publicada → Mail).
Cada paso se da por bueno con un chequeo propio (`chequear` en `visor/workflow.mjs`): por ejemplo, Verificar falla si `verificacion.md` dice "NO LISTA" o el verificador pide volver al constructor.

## Links de demo
"demo" (tabla de candidatos) y "Ver demo" (ejecución) abren la **demo publicada** en Cloudflare (`https://<slug>-demo.pages.dev`, o la URL que guardó el paso Publicar en las notas). Si todavía no se publicó, el link se llama **"vista local"** y abre la copia de la Mac (`/demo/<slug>/`), que es la que se revisa antes de aprobar. Marian lo pidió el 2026-12-04.

## Errores descriptivos
`visor/errores.mjs` traduce fallas conocidas a "qué pasó" y "qué hacer": Claude sin sesión, límite de uso del plan, Wrangler sin login, web caída, faltan dependencias o Pillow, permiso de herramienta negado, tope de vueltas. Si el agente termina con `ERROR: ...`, eso se muestra tal cual. Para sumar un caso nuevo, agregar una regla ahí.

## Seguimiento (desde 2026-12-04; tabla desde 2026-12-05)
Una fila por prospecto con demo publicada: `Publicada → Borrador creado → Mail enviado → Toca WhatsApp → WhatsApp enviado → Respondió → Cerrado (Vendido / Descartado)`.
- "Marqué mail enviado" guarda la fecha (se puede corregir con el selector de fecha). A los 3 días sin respuesta (`VISOR_DIAS_WHATSAPP`) pasa a **Toca WhatsApp**: la fila se marca en verde, el menú muestra cuántos hay y el mensaje armado queda en la ficha.
- "Abrir WhatsApp" abre `wa.me` con el mensaje: **Marian toca Enviar**, el visor no manda nada. El texto se puede editar ahí mismo y queda guardado.
- El selector de la derecha cambia el estado a mano (volver atrás borra las fechas posteriores).
- Se guarda en `data/seguimiento.json` y se sube a GitHub como el resto; `estado` de `candidatos.csv` se actualiza (Mail enviado, Respondió, Vendido, Descartado). En `--simular` queda solo en memoria.
- Reglas del mensaje y del teléfono en [[whatsapp-seguimiento]]. Código: `visor/seguimiento.mjs`.

En **Candidatos** hay una columna chica **WA** con el ícono de WhatsApp (link `wa.me` al alojamiento) si el teléfono es celular; más claro si es "probable"; "fijo" si no tiene WhatsApp.

## Mail y borrador en Gmail (desde 2026-12-04)
En Seguimiento (y en Para hacer hoy), **"✉️ Ver mail y crear borrador"** abre el `mail.md` editable (para, asunto, texto), los avisos anti-spam y la captura de la demo en celular. **"Crear borrador en Gmail"** lo deja en Borradores de aurabit.ia@gmail.com (con Reply-To hola@aurabit.com.ar) y pasa el estado a **Borrador creado**; no se envía nada. Configuración y paso a paso de Google en [[gmail]].

**"↻ Rehacer con IA"** (en el mismo diálogo, desde 2026-12-05): vuelve a correr el agente redactor para ese alojamiento y reemplaza el texto. Le pasa los avisos del análisis del mail actual y, si Marian escribe una, su indicación (campo al lado del botón). Si el diálogo está abierto, el texto nuevo aparece solo al terminar. Por dentro es una ejecución del paso Mail con `instrucciones`.

## Pendiente / ideas
- Ver `verificacion.md` dentro del visor con formato (hoy se abre como texto).
- Botón "Enviar" directo y envío escalonado: preparados en `visor/gmail.mjs`, apagados.
