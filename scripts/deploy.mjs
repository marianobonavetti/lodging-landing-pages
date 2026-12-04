#!/usr/bin/env node
// Publica sites/<slug> en Cloudflare Pages (plan gratis) como <slug>-demo.pages.dev
// Uso: node scripts/deploy.mjs <slug> [--final]
// Requisitos (una sola vez): `npx wrangler login` en la Mac, o las variables
//   CLOUDFLARE_API_TOKEN (permiso "Cloudflare Pages: Edit") y CLOUDFLARE_ACCOUNT_ID.
// No publica si la verificación (verify.mjs) tiene errores.
import { execFileSync, spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { appendFileSync } from 'node:fs';
import { ROOT, readJSON } from './lib/util.mjs';

const slug = process.argv[2];
const final = process.argv.includes('--final');
if (!slug) { console.error('Uso: node scripts/deploy.mjs <slug> [--final]'); process.exit(1); }
const node = process.execPath;

// 1. Build (demo con noindex, o final sin cinta) y 2. verificación obligatoria
execFileSync(node, [join(ROOT, 'scripts/build.mjs'), slug, ...(final ? ['--final'] : [])], { stdio: 'inherit' });
const v = spawnSync(node, [join(ROOT, 'scripts/verify.mjs'), slug], { stdio: 'inherit' });
if (v.status !== 0) { console.error(`\n✗ No publico: revisar data/prospectos/${slug}/verificacion.md`); process.exit(1); }

// 3. Deploy. El proyecto se crea solo la primera vez.
// Si algo falla, la última línea es "ERROR: ..." en castellano: el visor la muestra como detalle.
const project = (readJSON(join(ROOT, 'data/prospectos', slug, 'content.json')).cloudflare_project || `${slug}-demo`).slice(0, 58);
const npx = process.platform === 'win32' ? 'npx.cmd' : 'npx';
const sinColor = t => t.replace(/\x1b\[[0-9;]*m/g, '');

function wrangler(args, { mostrar = true } = {}) {
  const r = spawnSync(npx, ['wrangler', ...args], { encoding: 'utf8', env: { ...process.env, FORCE_COLOR: '0', NO_COLOR: '1' } });
  const salida = sinColor(`${r.stdout || ''}\n${r.stderr || ''}${r.error ? '\n' + r.error.message : ''}`).trim();
  if (mostrar) { process.stdout.write(sinColor(r.stdout || '')); process.stderr.write(sinColor(r.stderr || '')); }
  return { ok: r.status === 0, salida };
}

function fallar(queHacia, salida) {
  const ultimas = salida.split('\n').map(l => l.trim()).filter(l => l && !/^[─⛅]|Logs were written/.test(l)).slice(-12);
  console.error(`\n--- Respuesta de wrangler (${queHacia}) ---\n${ultimas.join('\n')}\n`);
  let causa;
  if (/not authenticated|wrangler login|Authentication error|code: 10000|CLOUDFLARE_API_TOKEN|Invalid access token/i.test(salida))
    causa = 'Wrangler no tiene sesión en Cloudflare. Corré `npx wrangler login` en la carpeta del repo y reintentá.';
  else if (/More than one account|account_id|CLOUDFLARE_ACCOUNT_ID/i.test(salida))
    causa = 'Tu usuario de Cloudflare tiene varias cuentas y wrangler no sabe cuál usar. Definí CLOUDFLARE_ACCOUNT_ID y reintentá.';
  else if (/Could not detect a directory containing static files|delegation|Cloudflare Workers/i.test(salida))
    causa = 'La versión nueva de wrangler intentó crear el proyecto en Workers y falló. Probá `npx wrangler pages project create ' + project + ' --production-branch main --force` y reintentá.';
  else if (/ENOTFOUND|ETIMEDOUT|ECONNRESET|fetch failed|network/i.test(salida))
    causa = 'No hay conexión con Cloudflare. Revisá internet y reintentá.';
  else causa = `Cloudflare rechazó el paso "${queHacia}": ${ultimas.filter(l => /error|✘/i.test(l)).pop() || ultimas.pop() || 'sin detalle'}`;
  console.error(`ERROR: ${causa}`);
  process.exit(1);
}

const lista = wrangler(['pages', 'project', 'list', '--json'], { mostrar: false });
if (!lista.ok) fallar('listar proyectos', lista.salida);
let existe;
try { existe = JSON.parse(lista.salida.slice(lista.salida.indexOf('['))).some(p => (p['Project Name'] || p.name) === project); }
catch { existe = lista.salida.includes(project); }

if (!existe) {
  console.log(`Creando el proyecto ${project} en Cloudflare Pages…`);
  // --force: desde wrangler 4.17x "pages project create" intenta delegar en Workers y falla con sitios
  // estáticos; --force lo crea directo en Pages. Las versiones viejas no conocen el flag: se reintenta sin él.
  let c = wrangler(['pages', 'project', 'create', project, '--production-branch', 'main', '--force']);
  if (!c.ok && /Unknown argument/i.test(c.salida)) c = wrangler(['pages', 'project', 'create', project, '--production-branch', 'main']);
  if (!c.ok && !/already exists|already in use|8000002/i.test(c.salida)) fallar('crear el proyecto', c.salida);
}

const d = wrangler(['pages', 'deploy', join(ROOT, 'sites', slug), '--project-name', project, '--branch', 'main', '--commit-dirty=true']);
if (!d.ok) fallar('subir la landing', d.salida);
const url = `https://${project}.pages.dev`;
appendFileSync(join(ROOT, 'log.md'), `\n## [${new Date().toISOString().slice(0, 10)}] publicar | ${slug} → ${url}${final ? ' (final)' : ' (demo, noindex)'}\n`);
console.log(`\n✓ Publicado: ${url}`);
