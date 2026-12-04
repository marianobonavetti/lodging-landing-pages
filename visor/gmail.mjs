// Gmail: deja borradores en la casilla de Marian con la API de Gmail. Nunca envía (ver enviarBorrador abajo).
// Autorización OAuth "app de escritorio": el visor abre Google, Marian acepta y Google vuelve a
// http://127.0.0.1:<puerto>/api/gmail/oauth. Credenciales y token quedan en .secretos/ (fuera de git).
// Paso a paso para crear las credenciales: wiki/herramientas/gmail.md
import { readFileSync, writeFileSync, existsSync, mkdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { randomBytes, createHash } from 'node:crypto';
import { ROOT } from '../scripts/lib/util.mjs';
import { CONFIG } from './config.mjs';

const DIR = join(ROOT, '.secretos');
export const CLIENTE = join(DIR, 'gmail-cliente.json');   // el JSON que se baja de Google Cloud
const TOKEN = join(DIR, 'gmail-token.json');
// compose: crear y actualizar borradores (y, más adelante, enviarlos). settings.basic: leer la firma de Gmail
// para que el borrador la traiga (Gmail no la agrega sola a los borradores creados por la API).
const SCOPES = ['https://www.googleapis.com/auth/gmail.compose', 'https://www.googleapis.com/auth/gmail.settings.basic'];
const API = 'https://gmail.googleapis.com/gmail/v1/users/me';

const redirect = () => `http://127.0.0.1:${CONFIG.puerto}/api/gmail/oauth`;
function cliente() {
  if (!existsSync(CLIENTE)) return null;
  const j = JSON.parse(readFileSync(CLIENTE, 'utf8'));
  const c = j.installed || j.web || j;
  return c.client_id ? c : null;
}
const leerToken = () => existsSync(TOKEN) ? JSON.parse(readFileSync(TOKEN, 'utf8')) : null;
function guardarToken(t) { mkdirSync(DIR, { recursive: true }); writeFileSync(TOKEN, JSON.stringify(t, null, 2), { mode: 0o600 }); }
export function desconectar() { if (existsSync(TOKEN)) rmSync(TOKEN); }

export function estado() {
  const c = cliente(), t = leerToken();
  return { cliente: !!c, conectado: !!t?.refresh_token, cuenta: t?.cuenta || null, esperada: CONFIG.mail.cuenta, desde: CONFIG.mail.desde || CONFIG.mail.cuenta, replyTo: CONFIG.mail.replyTo };
}

// ---------- OAuth (con PKCE) ----------
const pendientes = new Map(); // state → code_verifier
export function urlAutorizar() {
  const c = cliente();
  if (!c) throw new Error('Faltan las credenciales de Google: guardá el JSON que bajaste como .secretos/gmail-cliente.json (ver wiki/herramientas/gmail.md).');
  const verifier = randomBytes(48).toString('base64url'), state = randomBytes(12).toString('hex');
  pendientes.set(state, verifier);
  const q = new URLSearchParams({
    client_id: c.client_id, redirect_uri: redirect(), response_type: 'code', scope: SCOPES.join(' '),
    access_type: 'offline', prompt: 'consent', state, login_hint: CONFIG.mail.cuenta,
    code_challenge: createHash('sha256').update(verifier).digest('base64url'), code_challenge_method: 'S256',
  });
  return 'https://accounts.google.com/o/oauth2/v2/auth?' + q;
}
async function pedirToken(params) {
  const c = cliente();
  const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: c.client_id, client_secret: c.client_secret || '', ...params }) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error(d.error_description || d.error || 'Google respondió ' + r.status); e.codigo = d.error; throw e; }
  return d;
}
export async function recibirCodigo(code, state) {
  const verifier = pendientes.get(state); pendientes.delete(state);
  if (!verifier) throw new Error('La autorización venció o vino de otra pestaña. Tocá "Conectar Gmail" de nuevo.');
  const d = await pedirToken({ code, code_verifier: verifier, grant_type: 'authorization_code', redirect_uri: redirect() });
  if (!d.refresh_token) throw new Error('Google no devolvió un permiso duradero. Sacá el acceso en myaccount.google.com/permissions y conectá de nuevo.');
  const t = { refresh_token: d.refresh_token, access_token: d.access_token, vence: Date.now() + (d.expires_in - 60) * 1000 };
  const perfil = await llamar('/profile', {}, t.access_token);
  if (perfil.emailAddress.toLowerCase() !== CONFIG.mail.cuenta.toLowerCase())
    throw new Error(`Autorizaste ${perfil.emailAddress}, pero los borradores van en ${CONFIG.mail.cuenta}. Conectá de nuevo eligiendo esa cuenta.`);
  guardarToken({ ...t, cuenta: perfil.emailAddress });
  return perfil.emailAddress;
}
async function accessToken() {
  const t = leerToken();
  if (!t?.refresh_token) throw new Error('Gmail no está conectado: tocá "Conectar Gmail".');
  if (t.access_token && t.vence > Date.now()) return t.access_token;
  try {
    const d = await pedirToken({ refresh_token: t.refresh_token, grant_type: 'refresh_token' });
    guardarToken({ ...t, access_token: d.access_token, vence: Date.now() + (d.expires_in - 60) * 1000 });
    return d.access_token;
  } catch (err) {
    if (err.codigo === 'invalid_grant') {
      desconectar();
      throw new Error('Google cortó la autorización (con la app en modo "Prueba" vence a los 7 días). Tocá "Conectar Gmail" de nuevo.');
    }
    throw err;
  }
}
async function llamar(ruta, opciones = {}, token) {
  const r = await fetch(API + ruta, { ...opciones, headers: { authorization: 'Bearer ' + (token || await accessToken()), 'content-type': 'application/json', ...opciones.headers } });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error(`Gmail: ${d.error?.message || 'error ' + r.status}`); e.status = r.status; throw e; }
  return d;
}

// Nombre y firma de la casilla (los mismos que pone Gmail al redactar a mano).
// Si CONFIG.mail.desde es un "Enviar como" verificado (hola@aurabit.com.ar por Brevo), el mail sale desde ahí.
export async function remitente() {
  const cuenta = leerToken()?.cuenta || CONFIG.mail.cuenta, email = CONFIG.mail.desde || cuenta;
  let s;
  try { s = await llamar('/settings/sendAs/' + encodeURIComponent(email)); }
  catch (err) {
    if (email !== cuenta) throw new Error(`${email} no está configurada en Gmail como "Enviar como" (Ajustes → Cuentas). Configurala o vaciá VISOR_MAIL_DESDE.`);
    return { email, nombre: '', firma: '' };
  }
  if (s.verificationStatus && s.verificationStatus !== 'accepted') throw new Error(`Gmail todavía no verificó ${email} como "Enviar como".`);
  return { email, nombre: s.displayName || '', firma: s.signature || '' };
}

// Crea un borrador nuevo. Si ya habíamos creado uno, primero lo saca de Borradores (así no quedan duplicados);
// si Marian ya lo borró o lo mandó, Gmail no lo encuentra y se sigue igual.
export async function guardarBorrador(raw, idAnterior) {
  let reemplazado = false;
  if (idAnterior) {
    try { await llamar('/drafts/' + idAnterior, { method: 'DELETE' }); reemplazado = true; }
    catch (err) { if (![400, 404].includes(err.status)) throw err; }
  }
  const d = await llamar('/drafts', { method: 'POST', body: JSON.stringify({ message: { raw } }) });
  return { ...d, reemplazado };
}

// PREPARADO, NO SE USA TODAVÍA: mandar un borrador ya creado (botón "Enviar" y envío escalonado).
// Para activarlo: ruta en server.mjs + botón en app.js, con confirmación de Marian por cada mail,
// y para el escalonado una cola que mande de a uno con pausa (p. ej. 1 cada 10-20 min, máx. ~20 por día).
export async function enviarBorrador(id) {
  if (!CONFIG.mail.envioDirecto) throw new Error('El envío directo todavía no está activado: mandalo desde Gmail.');
  return llamar('/drafts/send', { method: 'POST', body: JSON.stringify({ id }) });
}

export const linkBorrador = messageId => `https://mail.google.com/mail/u/${leerToken()?.cuenta || CONFIG.mail.cuenta}/#drafts${messageId ? '?compose=' + messageId : ''}`;
