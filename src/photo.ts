import { execFile } from 'node:child_process';
import { access, mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir, platform } from 'node:os';
import { extname, join } from 'node:path';
import { promisify } from 'node:util';

const exec = promisify(execFile);

/** Grados a rotar según el tag EXIF Orientation de un JPEG (1 = normal, 3 = 180°, 6 = 90°, 8 = 270°). */
export function jpegRotation(buf: Buffer): number {
  if (buf.readUInt16BE(0) !== 0xffd8) return 0;
  let i = 2;
  while (i + 4 <= buf.length) {
    if (buf[i] !== 0xff) return 0;
    const marker = buf[i + 1];
    const len = buf.readUInt16BE(i + 2);
    if (marker === 0xda) return 0; // empieza la imagen: no hubo EXIF
    if (marker === 0xe1 && buf.toString('latin1', i + 4, i + 10) === 'Exif\0\0') {
      const t = i + 10; // inicio del encabezado TIFF
      const le = buf.toString('latin1', t, t + 2) === 'II';
      const u16 = (o: number) => (le ? buf.readUInt16LE(o) : buf.readUInt16BE(o));
      const u32 = (o: number) => (le ? buf.readUInt32LE(o) : buf.readUInt32BE(o));
      const ifd = t + u32(t + 4);
      for (let k = 0, n = u16(ifd); k < n; k++) {
        const e = ifd + 2 + k * 12;
        if (u16(e) === 0x0112) return ({ 3: 180, 6: 90, 8: 270 } as Record<number, number>)[u16(e + 8)] ?? 0;
      }
      return 0;
    }
    i += 2 + len;
  }
  return 0;
}

const MIME: Record<string, string> = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png' };

/** Lee la foto de fondo como data URI. En macOS convierte HEIC/WebP/etc. a JPEG con `sips`. */
export async function loadPhoto(path: string): Promise<{ src: string; rotate: number }> {
  await access(path).catch(() => { throw new Error(`No encontré la foto: ${path}`); });
  const ext = extname(path).toLowerCase();
  let buf: Buffer;
  let mime = MIME[ext];
  if (mime) buf = await readFile(path);
  else if (platform() === 'darwin') {
    const dir = await mkdtemp(join(tmpdir(), 'devstory-'));
    try {
      const out = join(dir, 'foto.jpg');
      await exec('sips', ['-s', 'format', 'jpeg', path, '--out', out]);
      buf = await readFile(out);
      mime = 'image/jpeg';
    } catch {
      throw new Error(`No pude leer la foto ${path}. Prueba exportándola como JPG.`);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  } else throw new Error(`Formato no soportado (${ext || 'sin extensión'}). Usa una foto JPG o PNG.`);
  return { src: `data:${mime};base64,${buf.toString('base64')}`, rotate: mime === 'image/jpeg' ? jpegRotation(buf) : 0 };
}
