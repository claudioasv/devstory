import { execFile } from 'node:child_process';
import { readdir } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { promisify } from 'node:util';

const exec = promisify(execFile);

export interface FileChange { path: string; add: number; del: number }
export interface Commit { hash: string; email: string; time: number; subject: string; repo: string; files: FileChange[] }

const SKIP_DIRS = new Set(['node_modules', 'vendor', 'dist', 'build', 'target', 'venv', '__pycache__', 'Library', 'Pods']);

/** Busca repos git (carpetas con .git) bajo las raíces dadas. */
export async function findRepos(roots: string[], maxDepth = 3): Promise<string[]> {
  const found = new Set<string>();
  async function walk(dir: string, depth: number): Promise<void> {
    let entries;
    try { entries = await readdir(dir, { withFileTypes: true }); } catch { return; }
    if (entries.some((e) => e.name === '.git')) { found.add(dir); return; }
    if (depth >= maxDepth) return;
    await Promise.all(entries
      .filter((e) => e.isDirectory() && !e.name.startsWith('.') && !SKIP_DIRS.has(e.name))
      .map((e) => walk(join(dir, e.name), depth + 1)));
  }
  await Promise.all(roots.map((r) => walk(r, 0)));
  return [...found].sort();
}

export async function git(args: string[], cwd?: string): Promise<string> {
  try {
    const { stdout } = await exec('git', cwd ? ['-C', cwd, ...args] : args, { maxBuffer: 512 * 1024 * 1024 });
    return stdout;
  } catch { return ''; }
}

async function repoName(repo: string): Promise<string> {
  const url = (await git(['config', '--get', 'remote.origin.url'], repo)).trim();
  const m = url.match(/([^/:]+?)(\.git)?$/);
  return m?.[1] || basename(repo);
}

/** Ruta final de un rename de numstat: "src/{a => b}/x.ts" -> "src/b/x.ts". */
function finalPath(p: string): string {
  return p.replace(/\{[^{}]*? => ([^{}]*?)\}/g, '$1').replace(/^.* => /, '').replace(/\/\//g, '/');
}

export async function readCommits(repo: string, since: Date, numstat = true): Promise<Commit[]> {
  const out = await git(['log', '--all', '--no-merges', `--since=${since.toISOString()}`,
    '--format=%x1e%H%x1f%ae%x1f%at%x1f%s', ...(numstat ? ['--numstat'] : [])], repo);
  if (!out) return [];
  const name = await repoName(repo);
  const commits: Commit[] = [];
  for (const chunk of out.split('\x1e')) {
    if (!chunk.trim()) continue;
    const [header, ...lines] = chunk.split('\n');
    const [hash, email, at, subject] = header.split('\x1f');
    const files: FileChange[] = [];
    for (const l of lines) {
      const parts = l.split('\t');
      if (parts.length < 3 || parts[0] === '-') continue; // binarios
      files.push({ path: finalPath(parts.slice(2).join('\t')), add: Number(parts[0]), del: Number(parts[1]) });
    }
    commits.push({ hash, email: (email || '').toLowerCase(), time: Number(at) * 1000, subject: subject || '', repo: name, files });
  }
  return commits;
}

/** Ejecuta tareas con concurrencia limitada. */
export async function pool<T, R>(items: T[], n: number, fn: (x: T) => Promise<R>): Promise<R[]> {
  const res: R[] = new Array(items.length);
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => {
    while (i < items.length) { const k = i++; res[k] = await fn(items[k]); }
  }));
  return res;
}

// ---------- Filtros de archivos generados ----------

const LOCKFILES = /(^|\/)(package-lock\.json|npm-shrinkwrap\.json|yarn\.lock|pnpm-lock\.yaml|bun\.lockb?|Cargo\.lock|Gemfile\.lock|poetry\.lock|composer\.lock|go\.sum|Pipfile\.lock|uv\.lock|Podfile\.lock|pubspec\.lock|flake\.lock|packages\.lock\.json)$/i;
const GEN_DIRS = /(^|\/)(node_modules|dist|build|out|\.next|\.nuxt|\.output|\.svelte-kit|coverage|vendor|target|__pycache__|\.venv|venv|generated|__generated__|\.turbo|\.vercel|storybook-static|bin|obj|Pods)\//i;
const GEN_EXT = /(\.min\.(js|css)|\.map|\.snap|\.lock|\.d\.ts|\.pb\.go|\.g\.dart|\.freezed\.dart|\.svg|\.csv|\.tsv|\.ipynb|\.log|\.pdf|\.xlsx?)$/i;

// Los .json suelen ser datos/fixtures: solo cuentan los de configuración conocidos.
const CONFIG_JSON = /(^|\/)(package|tsconfig[^/]*|jsconfig|composer|app|manifest|deno|vercel|turbo|nx|angular|firebase|[^/]*\.config|\.[^/]*rc)\.json$/i;

export function isGenerated(path: string): boolean {
  if (/\.json$/i.test(path) && !CONFIG_JSON.test(path)) return true;
  return LOCKFILES.test(path) || GEN_DIRS.test(path) || GEN_EXT.test(path);
}

// ---------- Lenguajes ----------

const EXT_LANG: Record<string, string> = {
  ts: 'TypeScript', tsx: 'TypeScript', mts: 'TypeScript', cts: 'TypeScript',
  js: 'JavaScript', jsx: 'JavaScript', mjs: 'JavaScript', cjs: 'JavaScript',
  py: 'Python', go: 'Go', rs: 'Rust', java: 'Java', kt: 'Kotlin', kts: 'Kotlin', swift: 'Swift',
  rb: 'Ruby', php: 'PHP', cs: 'C#', c: 'C', h: 'C', cpp: 'C++', cc: 'C++', hpp: 'C++',
  dart: 'Dart', scala: 'Scala', ex: 'Elixir', exs: 'Elixir', lua: 'Lua', r: 'R',
  vue: 'Vue', svelte: 'Svelte', astro: 'Astro', html: 'HTML', css: 'CSS', scss: 'CSS', sass: 'CSS', less: 'CSS',
  sql: 'SQL', sh: 'Shell', bash: 'Shell', zsh: 'Shell', ps1: 'PowerShell',
  md: 'Markdown', mdx: 'Markdown', json: 'JSON', yml: 'YAML', yaml: 'YAML', toml: 'TOML', prisma: 'Prisma', graphql: 'GraphQL',
};

export function langOf(path: string): string {
  const name = path.split('/').pop() || '';
  if (/^Dockerfile/i.test(name)) return 'Docker';
  const ext = name.includes('.') ? name.split('.').pop()!.toLowerCase() : '';
  return EXT_LANG[ext] || 'Otros';
}
