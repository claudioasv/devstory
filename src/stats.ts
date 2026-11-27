import { type Commit, isGenerated, langOf } from './git.js';

export type Period = 'day' | 'week' | 'month';
export const PERIOD_DAYS: Record<Period, number> = { day: 1, week: 7, month: 30 };

/** Todo lo que necesita la plantilla. Es compacto a propósito: viaja también en el link/QR. */
export interface StoryData {
  v: 1;
  user: string;
  period: Period;
  from: string; // YYYY-MM-DD (local)
  to: string;
  commits: number;
  add: number;
  del: number;
  files: number;
  repos: number;
  activeDays: number;
  topRepos: [string, number][]; // [nombre, commits]
  langs: [string, number][]; // [lenguaje, % de líneas]
  buckets: number[]; // commits por día (o por hora si period = day)
  streak: number;
  peakHour: number | null;
  delta: number | null; // % de cambio en líneas vs período anterior
  records: ('commits' | 'lines' | 'streak')[];
}

export interface StatsExtra { ignoredLines: number; maxFileLines: number }

const pad = (n: number) => String(n).padStart(2, '0');
export const dayKey = (t: number | Date) => { const d = new Date(t); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const startOfDay = (t: number | Date) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d; };
const addDays = (d: Date, n: number) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };

/** detailSince: desde cuándo hay líneas (numstat); antes de eso solo hay fechas de commits. */
export interface Options { period: Period; user: string; maxFileLines: number; hideRepos?: boolean; now?: Date; detailSince?: Date }

export function computeStats(all: Commit[], opt: Options): { data: StoryData; extra: StatsExtra } {
  const now = opt.now ?? new Date();
  const len = PERIOD_DAYS[opt.period];
  const end = addDays(startOfDay(now), 1);
  const start = addDays(end, -len);
  const in_ = (c: Commit, a: Date, b: Date) => c.time >= a.getTime() && c.time < b.getTime();

  let ignoredLines = 0;
  const lineSum = (c: Commit, track = false) => {
    let add = 0, del = 0;
    for (const f of c.files) {
      if (isGenerated(f.path) || f.add + f.del > opt.maxFileLines) { if (track) ignoredLines += f.add + f.del; continue; }
      add += f.add; del += f.del;
    }
    return { add, del };
  };

  const cur = all.filter((c) => in_(c, start, end));
  let add = 0, del = 0;
  const files = new Set<string>();
  const repoCommits = new Map<string, number>();
  const langLines = new Map<string, number>();
  const hours = new Array(24).fill(0);
  const buckets = new Array(opt.period === 'day' ? 24 : len).fill(0);
  const active = new Set<string>();

  for (const c of cur) {
    const s = lineSum(c, true);
    add += s.add; del += s.del;
    for (const f of c.files) {
      if (isGenerated(f.path) || f.add + f.del > opt.maxFileLines) continue;
      files.add(`${c.repo}/${f.path}`);
      const l = langOf(f.path);
      langLines.set(l, (langLines.get(l) || 0) + f.add + f.del);
    }
    repoCommits.set(c.repo, (repoCommits.get(c.repo) || 0) + 1);
    const d = new Date(c.time);
    hours[d.getHours()]++;
    active.add(dayKey(c.time));
    const idx = opt.period === 'day' ? d.getHours() : Math.round((startOfDay(d).getTime() - start.getTime()) / 864e5);
    if (idx >= 0 && idx < buckets.length) buckets[idx]++;
  }

  // Lenguajes: top 3 + "Otros"
  // % sobre los lenguajes reconocidos (las extensiones desconocidas no cuentan)
  const sorted = [...langLines.entries()].filter(([l]) => l !== 'Otros').sort((a, b) => b[1] - a[1]);
  const totalLang = sorted.reduce((a, [, n]) => a + n, 0) || 1;
  const langs: [string, number][] = sorted.slice(0, 3).map(([l, n]) => [l, Math.round((n / totalLang) * 100)]);
  const rest = 100 - langs.reduce((a, [, p]) => a + p, 0);
  if (rest > 0 && langs.length) langs.push(['Otros', rest]);

  const topRepos: [string, number][] = [...repoCommits.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3)
    .map(([r, n], i) => [opt.hideRepos ? `Repo privado ${i + 1}` : r, n]);

  // Racha (sobre todo el historial cargado)
  const allDays = new Set(all.map((c) => dayKey(c.time)));
  let streak = 0;
  let cursor = startOfDay(now);
  if (!allDays.has(dayKey(cursor))) cursor = addDays(cursor, -1);
  while (allDays.has(dayKey(cursor))) { streak++; cursor = addDays(cursor, -1); }
  let best = 0, run = 0;
  const first = all.length ? startOfDay(Math.min(...all.map((c) => c.time))) : startOfDay(now);
  for (let d = first; d <= now; d = addDays(d, 1)) { run = allDays.has(dayKey(d)) ? run + 1 : 0; best = Math.max(best, run); }

  // Ventanas anteriores (para "vs período anterior" y récords del año)
  const yearAgo = addDays(end, -366);
  const prev: { commits: number; lines: number }[] = [];
  for (let k = 1; ; k++) {
    const a = addDays(start, -k * len), b = addDays(start, -(k - 1) * len);
    if (a < yearAgo) break;
    const w = all.filter((c) => in_(c, a, b));
    const known = !opt.detailSince || a >= opt.detailSince;
    prev.push({ commits: w.length, lines: known ? w.reduce((s, c) => { const x = lineSum(c); return s + x.add + x.del; }, 0) : -1 });
  }
  const lines = add + del;
  const delta = prev[0] && prev[0].lines > 0 ? Math.round(((lines - prev[0].lines) / prev[0].lines) * 100) : null;
  const records: StoryData['records'] = [];
  const hasHistory = prev.some((p) => p.commits > 0);
  if (hasHistory && cur.length > 0 && cur.length > Math.max(...prev.map((p) => p.commits))) records.push('commits');
  const prevLines = prev.filter((p) => p.lines >= 0);
  if (prevLines.some((p) => p.lines > 0) && lines > Math.max(...prevLines.map((p) => p.lines))) records.push('lines');
  if (streak >= 3 && streak >= best) records.push('streak');

  const peak = hours.indexOf(Math.max(...hours));
  return {
    data: {
      v: 1, user: opt.user, period: opt.period,
      from: dayKey(start), to: dayKey(addDays(end, -1)),
      commits: cur.length, add, del, files: files.size, repos: repoCommits.size, activeDays: active.size,
      topRepos, langs, buckets, streak, peakHour: cur.length ? peak : null, delta, records,
    },
    extra: { ignoredLines, maxFileLines: opt.maxFileLines },
  };
}
