import type { StoryData } from './stats.js';

/** Plantilla de la historia (1080x1920) como árbol de elementos para Satori. Sin JSX ni React. */

type Child = El | string | number | null | false | undefined;
interface El { type: string; props: { style: Record<string, unknown>; children: (El | string)[] } }

const h = (style: Record<string, unknown>, ...children: (Child | Child[])[]): El => ({
  type: 'div',
  props: {
    style: { display: 'flex', ...style },
    children: children.flat().filter((c): c is El | string | number => c !== null && c !== false && c !== undefined)
      .map((c) => (typeof c === 'number' ? String(c) : c)),
  },
});

export interface Look { accent?: string }

const hexRgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const rgba = (hex: string, a: number) => `rgba(${hexRgb(hex).join(',')},${a})`;
const mix = (a: string, b: string, t: number) =>
  '#' + hexRgb(a).map((v, i) => Math.round(v + (hexRgb(b)[i] - v) * t).toString(16).padStart(2, '0')).join('');

/** Normaliza un color de acento ("#f60", "ff6600", "#FF6600") a "#rrggbb". Devuelve null si no es válido. */
export function parseAccent(input: string): string | null {
  const m = input.trim().replace(/^#/, '').toLowerCase();
  if (/^[0-9a-f]{3}$/.test(m)) return '#' + [...m].map((ch) => ch + ch).join('');
  return /^[0-9a-f]{6}$/.test(m) ? '#' + m : null;
}

function palette(look: Look = {}) {
  const base = { bg: '#0d1117', text: '#e6edf3', muted: '#8b949e', faint: '#30363d', red: '#f85149', card: 'rgba(255,255,255,0.045)', border: 'rgba(255,255,255,0.09)' };
  const a = look.accent;
  return {
    ...base,
    accent: a ?? '#3fb950', accentHi: a ?? '#56d364', accentBar: rgba(a ?? '#3fb950', 0.55),
    glow: a ? mix(base.bg, a, 0.12) : '#0f2418',
  };
}
type Pal = ReturnType<typeof palette>;

export const LANG_COLORS: Record<string, string> = {
  TypeScript: '#3178c6', JavaScript: '#f1e05a', Python: '#4b8bbe', Go: '#00ADD8', Rust: '#dea584', Java: '#b07219',
  Kotlin: '#A97BFF', Swift: '#F05138', Ruby: '#cc342d', PHP: '#777bb4', 'C#': '#68217a', C: '#a8b9cc', 'C++': '#f34b7d',
  Dart: '#00B4AB', Vue: '#41b883', Svelte: '#ff3e00', Astro: '#ff5a03', HTML: '#e34c26', CSS: '#a86fd6', SQL: '#e38c00',
  Shell: '#89e051', Markdown: '#b392f0', JSON: '#c9c9c9', YAML: '#cb171e', Docker: '#384d54', Prisma: '#5a67d8', Otros: '#6e7681',
};

const MONTHS = ['ENE', 'FEB', 'MAR', 'ABR', 'MAY', 'JUN', 'JUL', 'AGO', 'SEP', 'OCT', 'NOV', 'DIC'];
const WEEKDAYS = ['DO', 'LU', 'MA', 'MI', 'JU', 'VI', 'SA'];

export const fmt = (n: number) => String(Math.abs(Math.round(n))).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
const parse = (s: string) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };

function periodLabel(d: StoryData): string {
  const a = parse(d.from), b = parse(d.to);
  if (d.period === 'day') return `${b.getDate()} ${MONTHS[b.getMonth()]} ${b.getFullYear()}`;
  const left = a.getMonth() === b.getMonth() ? `${a.getDate()}` : `${a.getDate()} ${MONTHS[a.getMonth()]}`;
  return `${left} – ${b.getDate()} ${MONTHS[b.getMonth()]} ${b.getFullYear()}`;
}

const TITLES = { day: 'MI DÍA DE CÓDIGO', week: 'MI SEMANA DE CÓDIGO', month: 'MI MES DE CÓDIGO' };
const PERIOD_NAME = { day: 'ayer', week: 'la semana anterior', month: 'el mes anterior' };
const RECORD_UNIT = { day: 'un día', week: 'una semana', month: 'un mes' };

function persona(hour: number): string {
  if (hour >= 22 || hour < 5) return 'Búho nocturno';
  if (hour < 9) return 'Madrugador';
  if (hour < 13) return 'Turno mañana';
  if (hour < 18) return 'Turno tarde';
  return 'Turno noche';
}

const label = (C: Pal, t: string) => h({ fontSize: 26, letterSpacing: 4, color: C.muted, fontWeight: 500 }, t);

function tile(C: Pal, title: string, value: string, sub?: string): El {
  return h({ flexDirection: 'column', flex: 1, padding: '20px 24px', borderRadius: 28, backgroundColor: C.card, border: `2px solid ${C.border}` },
    h({ fontSize: 22, letterSpacing: 3, color: C.muted }, title),
    h({ fontSize: 60, fontFamily: 'JetBrains Mono', fontWeight: 700, marginTop: 8, color: C.text }, value),
    sub ? h({ fontSize: 22, color: C.muted, marginTop: 2 }, sub) : null);
}

function chart(C: Pal, d: StoryData): El {
  const n = d.buckets.length;
  const max = Math.max(1, ...d.buckets);
  const gap = n > 10 ? 6 : 18;
  const w = Math.floor((920 - gap * (n - 1)) / n);
  const top = d.buckets.indexOf(max);
  const start = parse(d.from);
  const labelFor = (i: number): string => {
    if (d.period === 'day') return i % 6 === 0 ? `${i}h` : '';
    const day = new Date(start); day.setDate(day.getDate() + i);
    if (d.period === 'week') return WEEKDAYS[day.getDay()];
    return i % 5 === 0 || i === n - 1 ? String(day.getDate()) : '';
  };
  return h({ flexDirection: 'column' },
    label(C, d.period === 'day' ? 'COMMITS POR HORA' : 'COMMITS POR DÍA'),
    h({ alignItems: 'flex-end', height: 170, gap, marginTop: 18 },
      d.buckets.map((v, i) => h({ flexDirection: 'column', alignItems: 'center', justifyContent: 'flex-end', width: w, height: 170 },
        n <= 10 && v > 0 ? h({ fontSize: 26, fontFamily: 'JetBrains Mono', fontWeight: 700, color: i === top ? C.accentHi : C.muted, marginBottom: 8 }, v) : null,
        h({ width: w, height: v > 0 ? Math.max(10, Math.round((v / max) * 125)) : 6, borderRadius: n > 10 ? 4 : 12,
          backgroundColor: v === 0 ? C.faint : i === top ? C.accentHi : C.accentBar })))),
    h({ gap, marginTop: 14 },
      d.buckets.map((_, i) => h({ width: w, justifyContent: 'center', fontSize: n > 10 ? 18 : 24, color: C.muted, fontFamily: 'JetBrains Mono' }, labelFor(i)))));
}

function langs(C: Pal, d: StoryData): El | null {
  if (!d.langs.length) return null;
  return h({ flexDirection: 'column' },
    label(C, 'LENGUAJES'),
    h({ height: 22, borderRadius: 11, overflow: 'hidden', marginTop: 16, width: 920 },
      d.langs.map(([l, p]) => h({ width: Math.max(4, Math.round((p / 100) * 920)), height: 22, backgroundColor: LANG_COLORS[l] || LANG_COLORS.Otros }))),
    h({ columnGap: 34, rowGap: 10, marginTop: 14, flexWrap: 'wrap' },
      d.langs.map(([l, p]) => h({ alignItems: 'center', fontSize: 28 },
        h({ width: 18, height: 18, borderRadius: 9, backgroundColor: LANG_COLORS[l] || LANG_COLORS.Otros, marginRight: 12 }),
        h({ color: C.text }, l),
        h({ color: C.muted, marginLeft: 10, fontFamily: 'JetBrains Mono' }, `${p}%`)))));
}

function repos(C: Pal, d: StoryData): El | null {
  if (!d.topRepos.length) return null;
  return h({ flexDirection: 'column' },
    label(C, 'REPOS TOP'),
    h({ flexDirection: 'column', marginTop: 14 },
      d.topRepos.map(([name, n], i) => h({ alignItems: 'center', justifyContent: 'space-between', paddingTop: 7, paddingBottom: 7, borderBottom: i < d.topRepos.length - 1 ? `2px solid ${C.faint}` : 'none' },
        h({ alignItems: 'center' },
          h({ fontFamily: 'JetBrains Mono', fontWeight: 700, fontSize: 30, color: i === 0 ? C.accentHi : C.muted, width: 56 }, `${i + 1}`),
          h({ fontSize: 32, color: C.text, fontWeight: 500 }, name.length > 26 ? name.slice(0, 25) + '…' : name)),
        h({ fontFamily: 'JetBrains Mono', fontSize: 28, color: C.muted }, `${n} commit${n === 1 ? '' : 's'}`)))));
}

function chips(C: Pal, d: StoryData): El | null {
  const items: { t: string; gold: boolean }[] = [];
  for (const r of d.records) {
    if (r === 'commits') items.push({ gold: true, t: `Récord del año: más commits en ${RECORD_UNIT[d.period]}` });
    if (r === 'lines') items.push({ gold: true, t: `Récord del año: más líneas en ${RECORD_UNIT[d.period]}` });
    if (r === 'streak') items.push({ gold: true, t: `Mejor racha del año: ${d.streak} días` });
  }
  if (d.peakHour !== null) items.push({ gold: false, t: `Hora peak ${String(d.peakHour).padStart(2, '0')}:00 · ${persona(d.peakHour)}` });
  if (!items.length) return null;
  const shown = [...items.filter((i) => i.gold).slice(0, 1), ...items.filter((i) => !i.gold)].slice(0, 2);
  return h({ flexDirection: 'column', gap: 12 },
    shown.map(({ t, gold }) => h({ alignSelf: 'flex-start', alignItems: 'center', fontSize: 28, padding: '12px 26px', borderRadius: 40,
      color: gold ? '#0d1117' : C.text, backgroundColor: gold ? '#e3b341' : C.card,
      border: gold ? 'none' : `2px solid ${C.border}`, fontWeight: 500 },
      gold ? h({ width: 14, height: 14, borderRadius: 7, backgroundColor: '#0d1117', marginRight: 14 }) : null, t)));
}

export function storyTree(d: StoryData, look: Look = {}): El {
  const C = palette(look);
  const addTxt = `+${fmt(d.add)}`;
  const delTxt = `−${fmt(d.del)}`;
  const hero = Math.min(150, Math.floor(920 / (addTxt.length * 0.6)));
  const net = d.add - d.del;
  const deltaTxt = d.delta === null || d.delta < 5 ? null : `${d.delta >= 0 ? '↑' : '↓'} ${Math.abs(d.delta)}% líneas vs ${PERIOD_NAME[d.period]}`;
  const daysTotal = d.period === 'day' ? 1 : d.buckets.length;

  return h({
    width: 1080, height: 1920, flexDirection: 'column', paddingTop: 150, color: C.text, fontFamily: 'Space Grotesk',
    backgroundColor: C.bg, backgroundImage: `linear-gradient(165deg, ${C.bg} 0%, ${C.bg} 45%, ${C.glow} 100%)`,
  },
   h({ flexDirection: 'column', width: 920, marginLeft: 80 },
    // Encabezado
    h({ alignItems: 'center', justifyContent: 'space-between' },
      h({ alignItems: 'center' },
        h({ width: 34, height: 34, borderRadius: 9, backgroundColor: C.accent, marginRight: 14 }),
        h({ fontSize: 34, fontWeight: 700, letterSpacing: -0.5 }, 'devstory')),
      h({ fontSize: 26, color: C.muted, fontFamily: 'JetBrains Mono', fontWeight: 500 }, periodLabel(d))),
    h({ flexDirection: 'column', marginTop: 40 },
      label(C, TITLES[d.period]),
      h({ fontSize: 56, fontWeight: 700, marginTop: 8 }, d.user)),

    // Héroe: líneas
    h({ flexDirection: 'column', marginTop: 28 },
      h({ fontSize: hero, fontFamily: 'JetBrains Mono', fontWeight: 700, color: C.accentHi, lineHeight: 1, letterSpacing: -4 }, addTxt),
      h({ alignItems: 'baseline', marginTop: 16 },
        h({ fontSize: 80, fontFamily: 'JetBrains Mono', fontWeight: 700, color: C.red, lineHeight: 1, letterSpacing: -2 }, delTxt),
        h({ fontSize: 30, color: C.muted, marginLeft: 26 }, 'líneas')),
      h({ fontSize: 28, color: C.muted, marginTop: 18 },
        `neto ${net >= 0 ? '+' : '−'}${fmt(net)}${deltaTxt ? `  ·  ${deltaTxt}` : ''}`)),

    // Tarjetas
    h({ gap: 20, marginTop: 36 },
      tile(C, 'COMMITS', fmt(d.commits)),
      tile(C, 'REPOS', fmt(d.repos)),
      tile(C, 'DÍAS', `${d.activeDays}/${daysTotal}`),
      tile(C, 'RACHA', `${d.streak}d`)),

    h({ marginTop: 40 }, chart(C, d)),
    h({ flexDirection: 'column', marginTop: 30, gap: 26 }, langs(C, d), repos(C, d)),
    h({ marginTop: 26 }, chips(C, d))),

    h({ position: 'absolute', bottom: 60, left: 80, width: 920, justifyContent: 'space-between', fontSize: 24, color: C.muted, fontFamily: 'JetBrains Mono' },
      h({}, `${fmt(d.files)} archivos tocados`), h({}, 'npx devstory')));
}

// ── Sticker: fondo transparente para pegar sobre tu propia foto (texto blanco con sombra) ──

export const STICKER = { width: 1080, height: 620 };
const SHADOW = '0 2px 10px rgba(0,0,0,0.55)';
const plural = (n: number, one: string, many: string) => `${fmt(n)} ${n === 1 ? one : many}`;

export function stickerTree(d: StoryData, look: Look = {}): El {
  const C = palette(look);
  const addTxt = `+${fmt(d.add)}`;
  const hero = Math.min(170, Math.floor(920 / (addTxt.length * 0.56)));
  const facts = [plural(d.commits, 'commit', 'commits'), plural(d.repos, 'repo', 'repos'), d.streak > 0 ? `${d.streak}d racha` : null]
    .filter(Boolean).join(' · ');
  const user = d.user.length > 20 ? d.user.slice(0, 19) + '…' : d.user;
  const txt = (style: Record<string, unknown>, ...c: Child[]) => h({ textShadow: SHADOW, ...style }, ...c);

  return h({ width: STICKER.width, height: STICKER.height, flexDirection: 'column', justifyContent: 'center', paddingLeft: 80, color: '#ffffff', fontFamily: 'Space Grotesk' },
    txt({ fontSize: 30, letterSpacing: 4, fontWeight: 500 }, TITLES[d.period]),
    txt({ fontSize: hero, fontFamily: 'JetBrains Mono', fontWeight: 700, letterSpacing: -6, lineHeight: 1, marginTop: 10 }, addTxt),
    h({ alignItems: 'baseline', marginTop: 6 },
      txt({ fontSize: 72, fontFamily: 'JetBrains Mono', fontWeight: 700, color: '#ff7b72' }, `−${fmt(d.del)}`),
      txt({ fontSize: 34, marginLeft: 20 }, 'líneas')),
    txt({ fontSize: 40, fontFamily: 'JetBrains Mono', fontWeight: 700, marginTop: 30 }, facts),
    h({ alignItems: 'center', marginTop: 34 },
      h({ width: 30, height: 30, borderRadius: 8, backgroundColor: C.accent, marginRight: 12, boxShadow: '0 2px 10px rgba(0,0,0,0.4)' }),
      txt({ fontSize: 34, fontWeight: 700 }, 'devstory'),
      txt({ fontSize: 28, fontFamily: 'JetBrains Mono', marginLeft: 22 }, `${user} · ${periodLabel(d)}`)));
}

/**
 * Historia completa con tu foto de fondo y el sticker encima.
 * `rotate` corrige la orientación EXIF de las fotos de celular (0, 90, 180 o 270).
 */
export function photoTree(d: StoryData, photo: { src: string; rotate: number }, look: Look = {}): El {
  const side = photo.rotate === 90 || photo.rotate === 270;
  const [w, hgt] = side ? [1920, 1080] : [1080, 1920];
  const img = {
    type: 'img',
    props: {
      src: photo.src, width: w, height: hgt,
      style: { position: 'absolute', left: (1080 - w) / 2, top: (1920 - hgt) / 2, width: w, height: hgt, objectFit: 'cover',
        ...(photo.rotate ? { transform: `rotate(${photo.rotate}deg)` } : {}) },
    },
  } as unknown as El;
  return h({ width: 1080, height: 1920, position: 'relative', backgroundColor: '#000' },
    img,
    // Oscurece un poco la parte de abajo para que el texto blanco se lea sobre fotos claras
    h({ position: 'absolute', left: 0, top: 0, width: 1080, height: 1920,
      backgroundImage: 'linear-gradient(180deg, rgba(0,0,0,0) 45%, rgba(0,0,0,0.5) 100%)' }),
    // Sobre la barra de respuesta de Instagram (~250px abajo)
    h({ position: 'absolute', left: 0, top: 1920 - 280 - STICKER.height }, stickerTree(d, look)));
}
