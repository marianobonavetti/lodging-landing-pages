#!/usr/bin/env node
// Genera sites/<slug>/index.html a partir de data/prospectos/<slug>/content.json
// Uso: node scripts/build.mjs <slug> [--final]   (--final quita la cinta de demo y el noindex)
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { render } from '../templates/lodging/render.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const slug = process.argv[2];
if (!slug) { console.error('Uso: node scripts/build.mjs <slug> [--final]'); process.exit(1); }

const content = JSON.parse(readFileSync(join(root, 'data/prospectos', slug, 'content.json'), 'utf8'));
if (process.argv.includes('--final')) content.demo = false;
const css = readFileSync(join(root, 'templates/lodging/styles.css'), 'utf8');

const out = join(root, 'sites', slug);
mkdirSync(out, { recursive: true });
writeFileSync(join(out, 'index.html'), render(content, css));
// Cabecera para que Cloudflare Pages no deje indexar la demo
writeFileSync(join(out, '_headers'), content.demo ? '/*\n  X-Robots-Tag: noindex, nofollow\n' : '');

// Avisar si falta alguna imagen referenciada
const refs = new Set(JSON.stringify(content).match(/img\/[\w.-]+/g) || []);
const missing = [...refs].filter(r => !existsSync(join(out, r)));
if (missing.length) console.warn('⚠ Imágenes faltantes en sites/' + slug + ':', missing.join(', '));
console.log(`✓ sites/${slug}/index.html (${content.demo ? 'demo' : 'final'})`);
