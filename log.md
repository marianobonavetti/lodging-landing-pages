# Bitácora

## [2026-12-03] setup | Estructura inicial del LLM Wiki
Se crearon el esquema (`CLAUDE.md`), `index.md`, `log.md` y las carpetas `raw/`, `wiki/` y `site/`. Falta la primera fuente sobre el producto.

## [2026-12-03] ingest | Idea del proyecto de Marian
El proyecto no es una landing propia sino un servicio: detectar webs viejas de alojamientos de la costa, rehacerlas como demo y venderlas por mail. Se reorganizaron las categorías y se crearon visión, pipeline, criterios, zona inicial, mail y preguntas abiertas.

## [2026-12-03] ingest | Relevamiento de skills existentes
Ninguna skill pública cubre el flujo completo. Sirven homepage-audit y page-cro para diagnosticar, website-refactor como referencia para regenerar y cold-email para el contacto.

## [2026-12-03] decisión | Arranca la etapa 1 (relevamiento)
Marian aprobó empezar por el relevamiento. Prioridad: webs más antiguas o casi vacías primero; las que tienen reserva online se evalúan pero van después.

## [2026-12-03] ingest | Relevamiento de Mar de las Pampas, Mar Azul y Las Gaviotas
49 webs propias leídas y puntuadas. 12 quedan en prioridad A (las más viejas), 9 en B, 12 en C y 16 modernas. Planilla en `relevamiento-costa-2026-12.csv`, páginas de prospectos A creadas, zona y criterios actualizados. Quedan ~70 webs de los directorios sin leer y 11 que no cargaron.

## [2026-12-03] diagnóstico | Tanda 1: 12 webs prioridad A
Revisadas en celular y computadora con capturas (`raw/assets/capturas/`), peso y tiempo de carga. 7 siguen en prioridad A; Médano 29, Montyamar, Casabosque, Altos las Gaviotas y Cucalambe bajan a B. Propuesta de primera demo: Entremares, Ayres de Mar, Abuelo Berto (suplente Viva Zapata). Ver `wiki/prospectos/diagnostico-tanda-1.md`.

## [2026-12-03] build | Primera demo: Entremares
Se copiaron los textos de las 7 secciones de entremares.com.ar y 34 fotos (son de 375 px con marca de agua: se recortaron y agrandaron). Landing nueva en `site/entremares/` (zip en `site/entremares-demo.zip`), capturas y antes/después en `site/entremares-previews/`. Plantilla documentada en `wiki/plantilla/landing-alojamiento.md`. Pendiente: confirmar tarifas 2027 con el cliente. Marian decidió (2026-12-03) no publicarla todavía: queda como archivo.

## [2026-12-03] decisión | El proceso pasa a un repo con un agente por etapa
Marian pidió (2026-12-03) subir todo a un repo `lodging-landing-pages` con agentes separados: relevar, CSV de candidatos ordenado por problemas, elección manual, construcción, publicación gratis y un verificador que compare la web vieja con la nueva. Se armaron 6 agentes y 7 comandos en `.claude/`, la plantilla reutilizable `templates/lodging/` (Entremares se regenera igual desde `content.json`), los scripts `audit`, `extract`, `fotos`, `build`, `verify`, `deploy`, y el puntaje 0-100 en [[puntaje]]. Hosting: Cloudflare Pages gratis (Vercel Hobby no permite uso comercial). La verificación de Entremares da 0 errores y 1 aviso (no muestra el segundo mail, entremareslg@gmail.com).

## [2026-12-03] herramienta | Visor del workflow
Marian pidió (2026-12-03) una web estilo n8n para ver los pasos, elegir candidatos, lanzar varias ejecuciones a la vez y ver errores descriptivos. Se armó `visor/` (`npm run visor`): corre en la Mac, cada paso de agente es `claude -p --agent <agente>` (usa el plan de Claude Code, sin costo extra), publicar pasa por un nodo de aprobación, y el visor es el único que cambia `estado` en `candidatos.csv`. Detalle en [[visor]].

## [2026-12-03] herramienta | El visor sincroniza con GitHub
Marian pidió (2026-12-03) mantener todo sincronizado. Desde ahora el visor commitea y sube a GitHub los archivos de cada paso que termina bien (ver [[visor]]).

## [2026-12-03] auditar | 49 sitios, A: 3, B: 13, C: 33
Primera auditoría automática con `scripts/audit.mjs` (hubo que instalar Chromium de Playwright). Ninguna web dio error de carga. A: Entremares 75, Abuelo Berto 55, Médano 29 55 (fichas actualizadas). Revisadas las capturas de los 16 A y B: notas del auditor en `candidatos.csv`. Falsos resultados del script: Puerto de Palos no se adapta al celular y pasó como adaptada (daría 55, A); Cafila y Punta 28 sí se adaptan (darían 25, C); Mi Lugar y Arrullos del Mar tienen WhatsApp flotante no detectado; Punta Pampa tiene "Reserva Online" y un pop-up de promo vencida. Propuestas de ajuste (sin aplicar) en [[puntaje]].

## [2026-12-04] criterio | Primero las webs sin reserva online
Marian pidió (2026-12-04, [raw](raw/2026-12-04-prioridad-sin-reserva-marian.md)) priorizar las landings simples que reservan por mail o WhatsApp, porque todavía no hay backend de reservas. En `scripts/lib/score.mjs`: "sin reserva online" pasa de 5 a 20 puntos, nueva regla −15 si tiene motor o calendario de disponibilidad, cortes A ≥ 70 · B ≥ 50. Un link a Booking.com ya no cuenta como motor. `audit.mjs` mira también la subpágina de "Reservar", agrega las columnas `reserva_detalle` y `reserva_revisada` (a mano, le gana a lo detectado) y `--repuntuar` (recalcula sin abrir webs). Revisadas en el navegador 6 dudosas (ver [[puntaje]]). Repuntuado: A 3 (Entremares 90, Abuelo Berto 70, Médano 29 70), B 11, C 35; Punta 28 y Cafila (Octorate) bajan de B a C. Pendiente para más adelante: [[segunda-iteracion-reservas]].

## [2026-12-04] publicar | entremares → https://entremares-demo.pages.dev (demo, noindex)

## [2026-12-04] publicar | entremares → https://entremares-demo.pages.dev (demo, noindex)

## [2026-12-04] mail | entremares: borrador de diagnóstico + demo
Borrador en `data/prospectos/entremares/mail.md` para María Cobarrubia y Gustavo Castells (entremares@gesell.com.ar). Tres problemas: en el celular no se lee, Chrome la marca "No segura", y no tiene WhatsApp ni precios. Link a https://entremares-demo.pages.dev, sin precio del servicio, con pie para darse de baja. No se envió: lo tiene que aprobar Marian.

## [2026-12-04] herramienta | Seguimiento por WhatsApp en el visor
Marian pidió (2026-12-04) seguir a los prospectos después del mail en una pestaña aparte. Nueva pestaña **Seguimiento** en el [[visor]]: Publicada → Mail enviado → Toca WhatsApp (a los 3 días sin respuesta) → WhatsApp enviado → Respondió → Cerrado. Botón "Abrir WhatsApp" con `wa.me` y el mensaje armado: Marian toca Enviar, no se manda nada solo. Estado y fechas en `data/seguimiento.json`. Columna chica **WA** en Candidatos. Agente y comando `/whatsapp` opcional. Reglas en [[whatsapp-seguimiento]]. La firma con el banner de la empresa va en Gmail, no en los borradores.

## [2026-12-04] plantilla | Ficha por unidad con galería deslizable
Marian eligió (2026-12-04) que cada unidad abra una ficha modal sobre la misma página. En `templates/lodging/`: carrusel liviano sin librerías (scroll-snap + flechas + teclado + contador), ficha `<dialog>` por unidad con todas sus fotos, descripción, `detalle[]`, `incluye[]` y WhatsApp con la unidad; `#<id>` la abre y atrás la cierra. Esquema en `templates/lodging/README.md`, constructor actualizado. [[entremares]] rehecho: fotos agrupadas por los epígrafes de su web (Mediana 4, Grande 5), verify sin errores. La demo principal no se toca hasta que Marian apruebe el preview.

## [2026-12-04] publicar | entremares → https://entremares-demo.pages.dev (demo, noindex)

## [2026-12-04] mail | entremares: borrador revisado después de la nueva publicación
Se revisó `data/prospectos/entremares/mail.md` contra la demo publicada (con fichas por unidad): sigue vigente, mismos tres problemas (celular, "No segura", sin WhatsApp ni precios), link a https://entremares-demo.pages.dev, unas 160 palabras, sin precio del servicio y con pie para darse de baja. Ojo: la demo muestra las tarifas de escapadas de octubre 2026; las de temporada 2027 siguen pendientes con el cliente. No se envió: lo tiene que aprobar Marian.

## [2026-12-04] plantilla | Tono de la web original
Marian pidió (2026-12-04) que la demo hable como la web original: Entremares dice "A la brevedad te contestaremos" y la demo decía "te respondemos al toque". Regla nueva en [[tono]]: mismo trato (vos/tú/usted) y registro; sin referencia, vos formal-cordial sin coloquialismos. Plantilla: campo `tono` y textos fijos por trato (`TONOS` en `render.mjs`), sin "al toque", "Hola," en vez de "Hola!". `verify.mjs` avisa diferencias de tono. [[entremares]]: "Escribinos y te respondemos a la brevedad", "niños" en vez de "chicos", texto de contacto más prolijo; contacto copiado en `raw/prospectos/entremares/contacto-2026-12-04.md`. Verify: 0 errores. No se publicó: lo publica Marian desde el visor.

## [2026-12-04] herramienta | Visor: "demo" abre la publicada
Marian pidió (2026-12-04) que el link de demo del [[visor]] lleve a la demo de Cloudflare y no a la local. Ahora "demo" y "Ver demo" abren `https://<slug>-demo.pages.dev` cuando está publicada; si no, aparece "vista local" (la copia de la Mac, para revisar antes de aprobar).

## [2026-12-04] herramienta | Visor: sin link "captura"
Marian pidió (2026-12-04) sacar el link "captura" de la tabla de candidatos del [[visor]]: abría la captura de compu de la web vieja que saca el auditor. Las capturas se siguen generando en `data/auditoria/capturas/` para el auditor y el diagnóstico; solo se quitó el link y su ruta en el visor.

## [2026-12-04] herramienta | Visor: mail editable y borrador en Gmail
Marian pidió (2026-12-04) tener el mail integrado al visor. En Seguimiento, "Ver mail y crear borrador" muestra `mail.md` editable, avisos anti-spam y la captura de la demo en celular; "Crear borrador en Gmail" lo deja en Borradores de aurabit.ia@gmail.com (API de Gmail, OAuth de escritorio, token en `.secretos/`), con Reply-To hola@aurabit.com.ar. Estado nuevo **Borrador creado**; "Mail enviado" lo sigue marcando Marian. Envío directo y escalonado preparados pero apagados. El redactor suma reglas anti-spam (texto plano, un link, una imagen, sin palabras de promo, línea de baja, pregunta al final). Ver [[gmail]].

## [2026-12-04] outreach | Mail firmado por Marian y Bruno, remitente Aurabits
Marian decidió (2026-12-04) que el mail lo escriban y firmen "Marian y Bruno, de Aurabits", en plural, porque con nombres queda más natural; lo que no quería era que el remitente dijera el nombre de la cuenta de Gmail. El visor ahora pone "Aurabits" como nombre del remitente (`CONFIG.mail.nombre`). Redactor y mail de Entremares actualizados. El WhatsApp sigue saliendo del teléfono de Marian con "Soy Marian". Ver [[mail-diagnostico]].

## [2026-12-04] outreach | El nombre es AuraBit
Marian aclaró (2026-12-04) que la empresa se llama **AuraBit**, no "Aurabits". Corregidos el remitente del visor ("AuraBit" <aurabit.ia@gmail.com>), el redactor, el mail de Entremares y el wiki. El WhatsApp no nombra a la empresa.

## [2026-12-04] herramienta | Borradores salen desde hola@aurabit.com.ar
Con Brevo configurado (hola@aurabit.com.ar como "Enviar como" verificado en Gmail, dominio autenticado), el visor arma el borrador con From "AuraBit" <hola@aurabit.com.ar> (`CONFIG.mail.desde`) y la firma de ese remitente; el Reply-To sobra y no se pone. Ver [[gmail]].

## [2026-12-04] herramienta | Se deja Brevo: los borradores vuelven a salir desde aurabit.ia@gmail.com
Brevo suspendió el envío de la cuenta por su política anti-spam y Marian decidió (2026-12-04) dejarlo y sacar su configuración de Gmail. El visor vuelve a armar el borrador con From "AuraBit" <aurabit.ia@gmail.com> y Reply-To hola@aurabit.com.ar (`CONFIG.mail.desde` vacío). Ver [[gmail]].

## [2026-12-04] herramienta | Visor: la captura llegaba como el logo de la firma
En el mail recibido, en lugar de la captura de la demo se veía el logo AB de la firma de Gmail. La firma trae el logo como imagen data: y Gmail la convierte en adjunto con Content-ID propio al guardar el borrador. Ahora el visor separa cada imagen data: de la firma como parte inline con Content-ID único, y la captura también usa un Content-ID único por mail.

## [2026-12-04] outreach | El mail aclara que la demo no es la página definitiva
Marian pidió (2026-12-04) dejar claro que es una demo y que detalles como logo o colores se ajustan juntos: ajustes simples sobre la plantilla, no un diseño a medida (eso tendría otro costo, sin decirlo en el mail). Regla nueva en el redactor y en [[mail-diagnostico]]; mail de Entremares actualizado.

## [2026-12-04] herramienta | El mail solo dice cosas verídicas de la web del prospecto
Marian vio que el mail de Entremares decía "No hay WhatsApp ni precios" y su web tiene las dos cosas en Promociones: `audit.mjs` miraba solo la portada. Ahora el auditor recorre hasta 8 secciones del menú y guarda dónde encontró WhatsApp (link o escrito), precios y reserva (`metricas.evidencia`, `paginasRevisadas`); el puntaje separa "sin WhatsApp" de "WhatsApp escrito sin link". Nuevo `scripts/lib/afirmaciones.mjs` + `scripts/verificar-mensajes.mjs`: frenan "no tiene WhatsApp", "sin precios", "no es segura", etc. si la web dice otra cosa o no está comprobado (paso Mail del visor, borrador de Gmail y WhatsApp de seguimiento). Redactor, verificador, auditor y whatsapp actualizados. Mail de Entremares corregido. Falta re-auditar todo desde la Mac. Ver [[puntaje]] y [[mail-diagnostico]].

## [2026-12-04] auditar | Auditoría borrada para rehacerla con el auditor nuevo
Marian pidió (2026-12-04) borrar la auditoría hecha con el auditor viejo (solo miraba la portada) para que la próxima corrida sea precisa. Se borraron `data/auditoria/*.json` y las capturas, y `candidatos.csv` quedó solo con Entremares (en curso: demo, mail y seguimiento), sin puntaje. Se pierden las notas del auditor y `reserva_revisada` de la tanda 1; las revisiones de reserva quedan documentadas en [[puntaje]]. `sitios.csv` (relevamiento) no se tocó. `audit.mjs` ahora conserva las filas sin auditoría que ya avanzaron en el workflow. Próximo paso: "Auditar" en el visor (audita las 49 desde cero).

## [2026-12-05] outreach | Mail más corto y chequeo de afirmaciones que avisa sin bloquear
Marian (2026-12-05) no quiere que el chequeo de afirmaciones frene el borrador en Gmail ni tanta fricción en el mail. Ahora las afirmaciones sin respaldo son avisos en amarillo en Seguimiento (y advertencias del verificador); solo frenan la falta de destinatario, asunto o link. El mail baja a menos de 120 palabras: problema y mejora en dos frases, sin lista. Mail de Entremares reescrito así. Ver [[mail-diagnostico]].

## [2026-12-05] herramienta | Visor rediseñado: Para hacer hoy, Seguimiento en tabla, respuestas y costos
Menú lateral, ficha por alojamiento, Candidatos con avance y próximo paso, Seguimiento en tabla con respuesta/motivo y métricas, y sección Costos (tokens por demo y por paso). Ver [[visor]]. En la rama claude/project-thread-hw1hy5 hasta que Marian lo apruebe.

## [2026-12-05] herramienta | Auditoría más rápida: 4 sitios a la vez, topes y sin videos ni mapas
6 sitios se colgaban 4 min cada uno leyendo iframes (mapas, YouTube) sin límite. Ahora: 5 s por lectura de página o frame, 90 s por sitio, 4 sitios a la vez (`--paralelo`), `--solo` con varios slugs, no se descargan videos y se saltean frames de video y mapa. Se anota si tiene video (columna `video`) y la ubicación del mapa (columna `ubicacion`) para usar Google Maps en la landing. Incluye el arreglo de `\bhbook` que hizo el auditor en la Mac.

## [2026-12-05] herramienta | Relevar mide solo; Auditar = revisión con IA de los elegidos
Marian: el relevamiento termina con la medición sin IA (audit.mjs, estado Medido) y la auditoría con IA corre solo sobre los que elige en Candidatos (estado Auditado). Visor: filtro Sin auditar, botón Auditar con IA, Volver a medir. Agentes auditor y relevador actualizados.

## [2026-12-05] construir | Demo de Médano 29 armada
`source.json` con las 7 secciones (copia de `extract.mjs` que saltea `wapp.html`, que redirige a WhatsApp y cortaba el recorrido; completado a mano con nota). 32 fotos WebP de 980 px, tono tú cordial (saludo de su WhatsApp), colores del logo, una ficha `#apart` con 20 fotos porque la web no nombra unidades. Sin tarifas ni distancias en la web: van a `pendientes_con_cliente`. `verify.mjs` 0 errores, 1 aviso (Facebook). Revisado en 1280 y 390 con Playwright. Sigue `/verificar medano-29`. Ver [[medano-29]].

## [2026-12-05] construir | Demo de Abuelo Berto armada
`source.json` de `extract.mjs` más la galería FooGallery (49 fotos con carga diferida), que se bajó a mano y lleva nota. 77 fotos WebP y 4 fichas `#apartamento-N` agrupadas según los carruseles de la web. Tono usted formal-cordial y colores de su web (#47425d, #d65050). La web no publica WhatsApp ni tarifas: van a `pendientes_con_cliente`. Sin WhatsApp, la plantilla no muestra el formulario y los botones verdes llevan a #contacto. `verify.mjs` 0 errores, 0 avisos. Revisado en 1280 y 390 con Playwright. Sigue `/verificar abuelo-berto`. Ver [[abuelo-berto]].

## [2026-12-05] verificar | Abuelo Berto verificada: lista para publicar
`verify.mjs` 0 errores, 0 avisos. Revisión a mano de `source.json` contra la landing: 4 apartamentos, camas, capacidades, comodidades, servicios, distancias, 3 teléfonos y email coinciden; trato de usted. 4 advertencias de redacción que no frenan ("Relax en cada rincón del bosque", estar "amplio" del Apto 2, "vista a la pileta" del Apto 4 —se ve en la foto de la original—, "le responderemos a la brevedad"). Sigue `/publicar abuelo-berto`. Ver [[abuelo-berto]].

## [2026-12-05] verificar | medano-29
Verificador: build + verify sin errores (1 aviso: Facebook no enlazado). Revisión a mano: contactos, dirección, GPS y servicios OK; no hay precios ni capacidades inventados. Dos errores chicos: "Estacionamiento privado — Dentro del complejo" (la web no lo dice) y estacionamiento listado como "por unidad". Volver al constructor. Detalle en data/prospectos/medano-29/verificacion.md.

## [2026-12-05] verificar | medano-29 (segunda pasada): volver al constructor
`verify.mjs` 0 errores, 1 aviso (Facebook no enlazado). Revisión a mano: email, WhatsApp, dirección, GPS, servicios, tono (tuteo) y fotos OK; sin precios ni capacidades inventados. Siguen los 2 errores de la pasada anterior: "Estacionamiento privado — Dentro del complejo" y estacionamiento listado bajo "Cada unidad cuenta con". Advertencias: el texto de contacto promete responder "con tarifa"; selector de hasta 6 personas. Detalle en data/prospectos/medano-29/verificacion.md.

## [2026-12-05] construir | medano-29 (correcciones del verificador)
Se corrigieron los 2 errores de la verificación: el estacionamiento ya no dice "Dentro del complejo" (queda "Estacionamiento — Privado.", como en la web) y salió de "Cada unidad cuenta con"; en la ficha se agregó "En el complejo" (piscina, solárium, estacionamiento, cámaras). El texto de contacto ya no promete "tarifa" y vuelve a su saludo de WhatsApp. Build + `verify.mjs` 0 errores, 1 aviso (Facebook). Revisado en 1280 y 390 con Playwright: sin scroll horizontal, WhatsApp, formulario, mapa y ficha `#apart` OK. Sigue `/verificar medano-29`. Ver [[medano-29]].
