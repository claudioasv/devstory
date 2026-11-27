// Genera la imagen de ejemplo con datos ficticios (para README y la web).
import { writeFile } from 'node:fs/promises';
import { renderPng } from '../src/render.js';
import type { StoryData } from '../src/stats.js';

const demo: StoryData = {
  v: 1, user: '@tu-usuario', period: 'week', from: '2026-11-21', to: '2026-11-27',
  commits: 42, add: 12480, del: 3302, files: 214, repos: 5, activeDays: 6,
  topRepos: [['api-pagos', 15], ['app-movil', 12], ['dashboard', 9]],
  langs: [['TypeScript', 46], ['Python', 22], ['SQL', 12], ['Otros', 20]],
  buckets: [9, 0, 3, 5, 8, 6, 11], streak: 9, peakHour: 23, delta: 23, records: ['commits'],
};
const png = await renderPng(demo);
for (const out of process.argv.slice(2)) await writeFile(out, png);
