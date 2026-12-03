// Utilidades compartidas por los scripts.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

export function slugify(s) {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

// Solo dígitos, sin prefijos argentinos que cambian según cómo se escriba (0, 15, 54 9).
export function phoneKey(s) {
  let d = String(s).replace(/\D/g, '');
  d = d.replace(/^549?/, '').replace(/^0/, '');
  // 2477 15 565869 -> 2477565869 (el 15 va después del código de área)
  const m = d.match(/^(\d{2,4})15(\d{6,8})$/);
  if (m && (m[1] + m[2]).length === 10) d = m[1] + m[2];
  return d.slice(-10);
}

export function readJSON(p, fallback) {
  if (!existsSync(p)) { if (fallback !== undefined) return fallback; throw new Error('No existe ' + p); }
  return JSON.parse(readFileSync(p, 'utf8'));
}
export const writeJSON = (p, o) => writeFileSync(p, JSON.stringify(o, null, 2) + '\n');

// CSV simple con comillas (RFC 4180), con BOM para que Excel/Sheets respeten acentos.
export function parseCSV(text) {
  text = text.replace(/^﻿/, '');
  const rows = []; let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') q = false; else cell += ch;
    } else if (ch === '"') q = true;
    else if (ch === ',') { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else cell += ch;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  const [head, ...body] = rows.filter(r => r.some(c => c.trim()));
  return body.map(r => Object.fromEntries(head.map((h, i) => [h.trim(), (r[i] ?? '').trim()])));
}
export function toCSV(rows, cols) {
  const esc = v => { v = v == null ? '' : String(v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
  return '﻿' + [cols.join(','), ...rows.map(r => cols.map(c => esc(r[c])).join(','))].join('\n') + '\n';
}
