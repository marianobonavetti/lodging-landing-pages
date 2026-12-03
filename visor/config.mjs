// Configuración del visor. Se puede cambiar acá o con variables de entorno.
export const CONFIG = {
  puerto: +(process.env.VISOR_PUERTO || 4321),
  // Cuántos pasos pesados (agentes de Claude o deploys) corren a la vez.
  // Cada agente usa tu plan de Claude Code: más paralelo = más rápido, pero gasta el límite de uso antes.
  paralelo: +(process.env.VISOR_PARALELO || 3),
  // Comando de Claude Code. Con --simular el visor usa un Claude de mentira (no gasta nada).
  claude: process.env.VISOR_CLAUDE || 'claude',
  // Herramientas que puede usar cada agente sin preguntar (corre sin nadie mirando).
  // Si un agente se traba porque le falta un permiso, el error lo dice: agregalo acá.
  herramientas: [
    'Read', 'Edit', 'Write', 'Grep', 'Glob', 'WebSearch', 'WebFetch',
    'Bash(node *)', 'Bash(npm *)', 'Bash(npx *)', 'Bash(python3 *)', 'Bash(pip3 *)',
    'Bash(ls *)', 'Bash(mkdir *)', 'Bash(mv *)', 'Bash(cp *)', 'Bash(cat *)', 'Bash(head *)',
    'Bash(tail *)', 'Bash(wc *)', 'Bash(file *)', 'Bash(find *)', 'Bash(grep *)', 'Bash(sips *)', 'Bash(curl *)',
  ],
  // Después de cada paso que sale bien, commitear sus archivos y hacer push (VISOR_GIT=0 lo apaga).
  git: process.env.VISOR_GIT !== '0',
  // Tope de vueltas por agente, para que uno trabado no consuma el plan entero.
  maxTurnos: +(process.env.VISOR_MAX_TURNOS || 80),
};
