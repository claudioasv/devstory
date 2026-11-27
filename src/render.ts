import { readFile } from 'node:fs/promises';
import { Resvg } from '@resvg/resvg-js';
import satori from 'satori';
import type { StoryData } from './stats.js';
import { storyTree } from './template.js';

const FONTS = new URL('../assets/fonts/', import.meta.url);

async function font(file: string) {
  return readFile(new URL(file, FONTS));
}

export async function renderPng(data: StoryData): Promise<Buffer> {
  const [sg5, sg7, jb5, jb7] = await Promise.all([
    font('space-grotesk-latin-500-normal.woff'), font('space-grotesk-latin-700-normal.woff'),
    font('jetbrains-mono-latin-500-normal.woff'), font('jetbrains-mono-latin-700-normal.woff'),
  ]);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const svg = await satori(storyTree(data) as any, {
    width: 1080, height: 1920,
    fonts: [
      { name: 'Space Grotesk', data: sg5, weight: 500, style: 'normal' },
      { name: 'Space Grotesk', data: sg7, weight: 700, style: 'normal' },
      { name: 'JetBrains Mono', data: jb5, weight: 500, style: 'normal' },
      { name: 'JetBrains Mono', data: jb7, weight: 700, style: 'normal' },
    ],
  });
  return new Resvg(svg, { fitTo: { mode: 'width', value: 1080 } }).render().asPng();
}
