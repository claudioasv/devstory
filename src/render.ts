import { readFile } from 'node:fs/promises';
import { Resvg } from '@resvg/resvg-js';
import satori from 'satori';
import type { StoryData } from './stats.js';
import { type Look, photoTree, STICKER, stickerTree, storyTree } from './template.js';

const FONTS = new URL('../assets/fonts/', import.meta.url);

async function font(file: string) {
  return readFile(new URL(file, FONTS));
}

export type Variant =
  | { kind: 'story' }
  | { kind: 'sticker' }
  | { kind: 'photo'; src: string; rotate: number };

export async function renderPng(data: StoryData, variant: Variant = { kind: 'story' }, look: Look = {}): Promise<Buffer> {
  const [sg5, sg7, jb5, jb7] = await Promise.all([
    font('space-grotesk-latin-500-normal.woff'), font('space-grotesk-latin-700-normal.woff'),
    font('jetbrains-mono-latin-500-normal.woff'), font('jetbrains-mono-latin-700-normal.woff'),
  ]);
  const tree = variant.kind === 'sticker' ? stickerTree(data, look)
    : variant.kind === 'photo' ? photoTree(data, variant, look)
    : storyTree(data, look);
  const { width, height } = variant.kind === 'sticker' ? STICKER : { width: 1080, height: 1920 };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const svg = await satori(tree as any, {
    width, height,
    fonts: [
      { name: 'Space Grotesk', data: sg5, weight: 500, style: 'normal' },
      { name: 'Space Grotesk', data: sg7, weight: 700, style: 'normal' },
      { name: 'JetBrains Mono', data: jb5, weight: 500, style: 'normal' },
      { name: 'JetBrains Mono', data: jb7, weight: 700, style: 'normal' },
    ],
  });
  // Sin `background`, resvg deja transparente lo que no se pinta (lo que necesita el sticker)
  return new Resvg(svg, { fitTo: { mode: 'width', value: width } }).render().asPng();
}
