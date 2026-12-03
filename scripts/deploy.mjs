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
const project = (readJSON(join(ROOT, 'data/prospectos', slug, 'content.json')).cloudflare_project || `${slug}-demo`).slice(0, 58);
const npx = process.platform === 'win32' ? 'npx.cmd' : 'npx';
const exists = spawnSync(npx, ['wrangler', 'pages', 'project', 'list'], { encoding: 'utf8' });
if (exists.status === 0 && !exists.stdout.includes(project)) {
  execFileSync(npx, ['wrangler', 'pages', 'project', 'create', project, '--production-branch', 'main'], { stdio: 'inherit' });
}
const out = execFileSync(npx, ['wrangler', 'pages', 'deploy', join(ROOT, 'sites', slug), '--project-name', project, '--branch', 'main', '--commit-dirty=true'],
  { encoding: 'utf8', stdio: ['inherit', 'pipe', 'inherit'] });
process.stdout.write(out);
const url = `https://${project}.pages.dev`;
appendFileSync(join(ROOT, 'log.md'), `\n## [${new Date().toISOString().slice(0, 10)}] publicar | ${slug} → ${url}${final ? ' (final)' : ' (demo, noindex)'}\n`);
console.log(`\n✓ Publicado: ${url}`);
