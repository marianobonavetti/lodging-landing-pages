#!/usr/bin/env node
// Claude de mentira para probar el visor sin gastar nada: `npm run visor -- --simular`.
// Imita la salida stream-json de `claude -p`. VISOR_SIMULAR_FALLA=<paso | slug | slug:paso>[,...] hace fallar esos pasos.
const [agente, slug, extra] = process.argv.slice(2);
const falla = (process.env.VISOR_SIMULAR_FALLA || '').split(',').filter(Boolean);
const espera = ms => new Promise(r => setTimeout(r, ms * (+process.env.VISOR_SIMULAR_VELOCIDAD || 1)));
const out = o => process.stdout.write(JSON.stringify(o) + '\n');
// Tokens de mentira, con el orden de magnitud real (construir es el paso más pesado).
const PESO = { constructor: 1, verificador: .3, redactor: .08, auditor: 1.6, relevador: .5 }[agente] || .2;
const r1 = n => Math.round(n * PESO * (0.8 + Math.random() * 0.4));
const usage = () => ({ input_tokens: r1(9000), output_tokens: r1(28000), cache_creation_input_tokens: r1(160000), cache_read_input_tokens: r1(1300000) });
const costo = u => +((u.input_tokens * 3 + u.output_tokens * 15 + u.cache_creation_input_tokens * 3.75 + u.cache_read_input_tokens * .3) / 1e6).toFixed(4);
const texto = t => out({ type: 'assistant', message: { content: [{ type: 'text', text: t }] } });
const tool = (name, input) => out({ type: 'assistant', message: { content: [{ type: 'tool_use', name, input }] } });

const GUIONES = {
  constructor: [['Bash', { command: `node scripts/extract.mjs ${slug}` }], ['Read', { file_path: `data/prospectos/${slug}/source.json` }],
    ['Bash', { command: `python3 scripts/fotos.py ${slug}` }], ['Write', { file_path: `data/prospectos/${slug}/content.json` }], ['Bash', { command: `node scripts/build.mjs ${slug}` }]],
  verificador: [['Bash', { command: `node scripts/verify.mjs ${slug}` }], ['Read', { file_path: `data/prospectos/${slug}/content.json` }], ['Write', { file_path: `data/prospectos/${slug}/verificacion.md` }]],
  redactor: [['Read', { file_path: `wiki/prospectos/${slug}.md` }], ['Write', { file_path: `data/prospectos/${slug}/mail.md` }]],
  auditor: [['Bash', { command: 'node scripts/audit.mjs' }], ['Read', { file_path: 'data/auditoria/capturas/' }], ['Edit', { file_path: 'data/candidatos.csv' }]],
  relevador: [['WebSearch', { query: `cabañas ${extra}` }], ['WebFetch', { url: 'https://www.gesell.gob.ar' }], ['Edit', { file_path: 'data/relevamiento/sitios.csv' }]],
};

if (agente === 'comando' && extra === 'medir') { // audit.mjs simulado (medición sin IA)
  console.log('Auditando 9 sitios, 4 a la vez (tope 90 s por sitio)…');
  for (let i = 1; i <= 9; i++) { await espera(400); console.log(`[${i}] Alojamiento ${i} (http://ejemplo-${i}.com.ar) → ${30 + i * 6} (${i > 6 ? 'A' : i > 3 ? 'B' : 'C'}) · ${8 + i} s`); }
  console.log('✓ data/candidatos.csv (simulado)'); process.exit(0);
}
if (agente === 'comando') { // deploy.mjs simulado
  console.log(`[simulado] node scripts/build.mjs ${slug}`); await espera(600);
  console.log(`[simulado] node scripts/verify.mjs ${slug}\n✓ Lista para publicar: 0 errores`); await espera(800);
  if (falla.includes(extra) || falla.includes(`${slug}:${extra}`)) { console.error('✘ [ERROR] You are not authenticated. Please run `wrangler login`.'); process.exit(1); }
  console.log(`[simulado] wrangler pages deploy sites/${slug}`); await espera(900);
  console.log(`\n✓ Publicado: https://${slug}-demo.pages.dev`); process.exit(0);
}

out({ type: 'system', subtype: 'init', model: 'simulado' });
texto(`Arranco con ${slug !== '-' ? slug : extra || 'la tarea'} (simulación: no se toca ningún archivo).`);
for (const [n, i] of GUIONES[agente] || []) { await espera(700 + Math.random() * 900); tool(n, i); }
await espera(600);
const paso = { constructor: 'construir', verificador: 'verificar', redactor: 'mail', auditor: 'auditar', relevador: 'relevar' }[agente];
if (falla.includes(paso) || falla.includes(slug) || falla.includes(`${slug}:${paso}`)) {
  const r = paso === 'verificar'
    ? 'Encontré 2 diferencias: el teléfono de la landing no coincide con la web original y el precio de enero no aparece en la original.\nRESULTADO: VOLVER AL CONSTRUCTOR\nERROR: La landing tiene un teléfono (0225 541-1234) y un precio ($180.000) que no están en la web original. Hay que volver a construir.'
    : `ERROR: La web original de ${slug} no carga (net::ERR_NAME_NOT_RESOLVED). Puede estar caída.`;
  texto(r);
  { const u = usage(); out({ type: 'result', subtype: 'success', is_error: false, result: r, num_turns: 6, total_cost_usd: costo(u), usage: u, duration_ms: 5000 }); }
  process.exit(0);
}
const r = `Listo. ${{ construir: 'Landing armada en sites/' + slug + '/ con 18 fotos.', verificar: '0 errores, 1 aviso.\nRESULTADO: LISTA PARA PUBLICAR', mail: 'Borrador en data/prospectos/' + slug + '/mail.md.', auditar: '42 sitios auditados: A 12, B 18, C 12.', relevar: '9 alojamientos nuevos.' }[paso] || ''}`;
texto(r);
{ const u = usage(); out({ type: 'result', subtype: 'success', is_error: false, result: r, num_turns: 8, total_cost_usd: costo(u), usage: u, duration_ms: 6000 }); }
