#!/usr/bin/env node
// Controla que el mail y el WhatsApp de un prospecto no digan nada falso o sin comprobar sobre su web vieja
// ("no tiene WhatsApp", "sin precios", "no es segura", "no se adapta al celular"…).
// Uso: node scripts/verificar-mensajes.mjs <slug>
// Cruza data/prospectos/<slug>/mail.md y whatsapp.md con source.json y data/auditoria/<slug>.json
// (reglas en scripts/lib/afirmaciones.mjs). Sale con código 1 si hay afirmaciones sin respaldo.
// El visor corre lo mismo al terminar el paso Mail y antes de crear el borrador en Gmail.
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from './lib/util.mjs';
import { revisarAfirmaciones, evidencia } from './lib/afirmaciones.mjs';

const slug = process.argv[2];
if (!slug) { console.error('Uso: node scripts/verificar-mensajes.mjs <slug>'); process.exit(1); }
const dir = join(ROOT, 'data/prospectos', slug);
let errores = 0, revisados = 0;
for (const f of ['mail.md', 'whatsapp.md']) {
  const p = join(dir, f);
  if (!existsSync(p)) continue;
  revisados++;
  const avisos = revisarAfirmaciones(slug, readFileSync(p, 'utf8'));
  console.log(`\n${f}: ${avisos.length ? avisos.length + ' afirmación(es) sin respaldo' : 'OK, nada sin comprobar'}`);
  for (const a of avisos) { console.log('  ✗ ' + a.t.replace(/^El mail/, f === 'mail.md' ? 'El mail' : 'El WhatsApp')); errores++; }
}
if (!revisados) console.log('No hay mail.md ni whatsapp.md todavía.');
const ev = evidencia(slug);
console.log(`\nAuditoría: ${ev.recorrida ? `recorrió ${ev.paginas.length} página(s)` : ev.hayAuditoria ? 'vieja, solo la portada' : 'no hay'}.`);
process.exit(errores ? 1 : 0);
