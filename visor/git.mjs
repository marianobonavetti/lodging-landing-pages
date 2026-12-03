// Sincronización con GitHub: después de cada paso que termina bien, commitea sus archivos y hace push.
// Se apaga con VISOR_GIT=0. Las operaciones van en fila (nunca dos git a la vez).
// Si algo falla (sin internet, conflicto), el paso igual queda OK y el registro dice qué hacer.
import { execFile } from 'node:child_process';
import { ROOT } from '../scripts/lib/util.mjs';

const correr = args => new Promise((ok, mal) => execFile('git', args, { cwd: ROOT, maxBuffer: 1 << 24 },
  (err, stdout, stderr) => err ? mal(new Error((stderr || stdout || err.message).trim())) : ok(stdout.trim())));

let cadena = Promise.resolve();
export function sincronizar(rutas, mensaje, log = () => {}) {
  const tarea = cadena.then(async () => {
    try { await correr(['rev-parse', '--git-dir']); } catch { return log('err', 'Git: esta carpeta no es un repo, no se sincroniza.'); }
    const existentes = [];
    for (const r of rutas) { try { await correr(['ls-files', '--error-unmatch', '--', r]); existentes.push(r); } catch { if (await existe(r)) existentes.push(r); } }
    if (!existentes.length) return log('info', 'Git: no hay archivos para subir.');
    await correr(['add', '-A', '--', ...existentes]);
    const cambios = await correr(['diff', '--cached', '--name-only', '--', ...existentes]);
    if (!cambios) return log('info', 'Git: sin cambios para subir.');
    await correr(['commit', '-q', '-m', mensaje, '--', ...existentes]);
    const n = cambios.split('\n').length;
    const rama = await correr(['rev-parse', '--abbrev-ref', 'HEAD']);
    try {
      await correr(['push', '-q', 'origin', rama]);
    } catch (err) {
      if (!/rejected|fetch first|non-fast-forward/i.test(err.message)) throw err;
      await correr(['pull', '-q', '--rebase', '--autostash', 'origin', rama]);
      await correr(['push', '-q', 'origin', rama]);
    }
    log('info', `Git: subidos ${n} archivo${n === 1 ? '' : 's'} a ${rama} ("${mensaje}")`);
  }).catch(err => log('err', `Git: no pude subir los cambios (quedan commiteados en la Mac). ${explicarGit(err.message)}\n${err.message.slice(0, 400)}`));
  cadena = tarea;
  return tarea;
}
async function existe(r) { const { existsSync } = await import('node:fs'); const { join } = await import('node:path'); return existsSync(join(ROOT, r)); }
function explicarGit(m) {
  if (/could not resolve host|unable to access|network/i.test(m)) return 'Parece que no hay internet: el próximo paso que termine los sube junto, o corré `git push`.';
  if (/conflict/i.test(m)) return 'Hay un conflicto con GitHub: corré `git status` en la carpeta del repo y resolvelo (o pedíselo a Claude).';
  if (/authentication|permission denied|403/i.test(m)) return 'GitHub no aceptó las credenciales: revisá `gh auth status` o tu acceso al repo.';
  return 'Corré `git status` y `git push` en la carpeta del repo para ver qué pasa.';
}
