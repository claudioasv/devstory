#!/usr/bin/env node
import { execFile } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { homedir, platform } from 'node:os';
import { join, resolve } from 'node:path';
import { parseArgs, promisify } from 'node:util';
import { type Commit, findRepos, git, pool, readCommits } from './git.js';
import { renderPng } from './render.js';
import { computeStats, PERIOD_DAYS, type Period } from './stats.js';
import { fmt } from './template.js';

const exec = promisify(execFile);
const HOME = join(homedir(), '.devstory');
const CONFIG = join(HOME, 'config.json');

const HELP = `
devstory — tu actividad de código como historia de Instagram (1080x1920)

Uso:
  npx devstory [carpetas...] [opciones]

  Busca repos git dentro de las carpetas (por defecto, la carpeta actual o las
  que usaste la última vez), suma tus commits y genera un PNG listo para subir.

Opciones:
  --week              últimos 7 días (por defecto)
  --month             últimos 30 días
  --day               solo hoy
  --email <correo>    correo de autor extra (se puede repetir)
  --user <nombre>     nombre a mostrar (por defecto tu usuario de GitHub o git)
  --hide-repos        no mostrar nombres de repos
  --max-file-lines N  ignora cambios de más de N líneas en un archivo (def. 2500)
  --depth N           profundidad de búsqueda de repos (def. 3)
  -o, --out <ruta>    dónde guardar el PNG
  --photos            (macOS) agrega la imagen a Fotos para tenerla en el iPhone
  --no-open           no abrir la imagen al terminar
  --json              imprime los datos en JSON
  -h, --help          esta ayuda
`;

interface Config { roots?: string[]; emails?: string[]; user?: string }

async function loadConfig(): Promise<Config> {
  try { return JSON.parse(await readFile(CONFIG, 'utf8')); } catch { return {}; }
}

async function ghLogin(): Promise<string | null> {
  try {
    const { stdout } = await exec('gh', ['api', 'user', '--jq', '.login'], { timeout: 4000 });
    return stdout.trim() || null;
  } catch { return null; }
}

function openFile(path: string) {
  const cmd = platform() === 'darwin' ? 'open' : platform() === 'win32' ? 'explorer' : 'xdg-open';
  execFile(cmd, [path], () => {});
}

const dim = (s: string) => `\x1b[2m${s}\x1b[0m`;
const green = (s: string) => `\x1b[32m${s}\x1b[0m`;
const red = (s: string) => `\x1b[31m${s}\x1b[0m`;
const bold = (s: string) => `\x1b[1m${s}\x1b[0m`;

async function main() {
  const { values: o, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      week: { type: 'boolean' }, month: { type: 'boolean' }, day: { type: 'boolean' },
      email: { type: 'string', multiple: true }, user: { type: 'string' }, 'hide-repos': { type: 'boolean' },
      'max-file-lines': { type: 'string' }, depth: { type: 'string' }, out: { type: 'string', short: 'o' },
      photos: { type: 'boolean' }, 'no-open': { type: 'boolean' }, json: { type: 'boolean' }, help: { type: 'boolean', short: 'h' },
    },
  });
  if (o.help) { console.log(HELP); return; }

  const period: Period = o.day ? 'day' : o.month ? 'month' : 'week';
  const cfg = await loadConfig();
  const roots = positionals.length ? positionals.map((p) => resolve(p)) : cfg.roots?.length ? cfg.roots : [process.cwd()];

  const t0 = Date.now();
  console.log(dim(`Buscando repos en ${roots.join(', ')}…`));
  const repos = await findRepos(roots, o.depth ? Number(o.depth) : 3);
  if (!repos.length) { console.error('No encontré repos git ahí. Prueba: npx devstory ~/dev'); process.exit(1); }

  // Correos del autor: global + los configurados en cada repo + flags/config
  const emails = new Set<string>([...(o.email ?? []), ...(cfg.emails ?? [])].map((e) => e.toLowerCase()));
  const globalEmail = (await git(['config', '--global', 'user.email'])).trim().toLowerCase();
  if (globalEmail) emails.add(globalEmail);
  const localEmails = await pool(repos, 8, async (r) => (await git(['config', 'user.email'], r)).trim().toLowerCase());
  localEmails.filter(Boolean).forEach((e) => emails.add(e));
  const login = o.user ? null : await ghLogin();
  const isMine = (e: string) => emails.has(e) || (!!login && e.endsWith(`${login.toLowerCase()}@users.noreply.github.com`));
  if (!emails.size && !login) { console.error('No sé cuál es tu correo de git. Usa --email tu@correo.com'); process.exit(1); }

  // Líneas (numstat, más lento) solo para ~13 períodos; fechas de commits para todo el año (racha y récords)
  const since = new Date(Date.now() - 367 * 864e5);
  const detailSince = new Date(Date.now() - Math.min(367, PERIOD_DAYS[period] * 13 + 1) * 864e5);
  const lists = await pool(repos, 8, async (r) => {
    const [detail, dates] = await Promise.all([readCommits(r, detailSince, true), readCommits(r, since, false)]);
    const have = new Set(detail.map((c) => c.hash));
    return [...detail, ...dates.filter((c) => !have.has(c.hash))];
  });
  // Filtra por autor y elimina duplicados (mismo commit en dos clones o reescrito por rebase)
  const seen = new Set<string>();
  const commits: Commit[] = [];
  for (const c of lists.flat()) {
    if (!isMine(c.email)) continue;
    const k1 = c.hash, k2 = `${c.time}|${c.subject}`;
    if (seen.has(k1) || seen.has(k2)) continue;
    seen.add(k1); seen.add(k2);
    commits.push(c);
  }

  const user = o.user ?? cfg.user ?? (login ? `@${login}` : (await git(['config', '--global', 'user.name'])).trim() || 'dev');
  const { data, extra } = computeStats(commits, {
    period, user, hideRepos: o['hide-repos'], detailSince, maxFileLines: o['max-file-lines'] ? Number(o['max-file-lines']) : 2500,
  });

  if (o.json) { console.log(JSON.stringify(data, null, 2)); }

  const png = await renderPng(data);
  const out = o.out ? resolve(o.out) : join(HOME, 'stories', `devstory-${data.to}-${period}.png`);
  await mkdir(join(out, '..'), { recursive: true });
  await writeFile(out, png);

  // Guarda el estado (snapshot) y recuerda las carpetas para la próxima vez
  await mkdir(join(HOME, 'history'), { recursive: true });
  await writeFile(join(HOME, 'history', `${data.to}-${period}.json`), JSON.stringify({ savedAt: new Date().toISOString(), ...data }, null, 2));
  await writeFile(CONFIG, JSON.stringify({ ...cfg, roots }, null, 2));

  console.log('');
  console.log(bold(`  ${data.user} · ${data.from} → ${data.to}`));
  console.log(`  ${green('+' + fmt(data.add))}  ${red('−' + fmt(data.del))} líneas   ${bold(String(data.commits))} commits   ${data.repos} repos   racha ${data.streak}d`);
  if (data.topRepos.length) console.log(dim(`  top: ${data.topRepos.map(([r, n]) => `${r} (${n})`).join(', ')}`));
  if (extra.ignoredLines) console.log(dim(`  ignoré ${fmt(extra.ignoredLines)} líneas de archivos generados (lockfiles, dist, >${fmt(extra.maxFileLines)} líneas…)`));
  console.log(dim(`  ${repos.length} repos revisados en ${((Date.now() - t0) / 1000).toFixed(1)}s`));
  console.log('');
  console.log(`  Historia lista: ${bold(out)}`);

  if (o.photos) {
    if (platform() !== 'darwin') console.log(dim('  --photos solo funciona en macOS'));
    else {
      try {
        await exec('osascript', ['-e', `tell application "Photos" to import POSIX file "${out}"`]);
        console.log(green('  ✓ Agregada a Fotos: en unos segundos la tendrás en el iPhone (iCloud).'));
      } catch { console.log(red('  No pude agregarla a Fotos (revisa permisos de Automatización).')); }
    }
  }
  if (!o['no-open']) openFile(out);
}

main().catch((e) => { console.error(e); process.exit(1); });
