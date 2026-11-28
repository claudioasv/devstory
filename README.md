# devstory

Tu semana de código como historia de Instagram. Como el resumen de Strava, pero para devs.

```bash
npx devstory ~/dev
```

<img src="https://devstory.casv.dev/ejemplo.png" width="320" alt="Ejemplo de historia generada por devstory">

## Qué hace

1. Busca los repos git dentro de las carpetas que le indiques (la próxima vez las recuerda).
2. Lee **tus** commits (por tu correo de git) con `git log`, también en repos privados o de empresa. Nada sale de tu computador.
3. Calcula líneas agregadas/eliminadas, commits, repos, días activos, racha, lenguajes, repos top, hora peak y récords del año.
4. Genera un PNG de 1080×1920 listo para subir como historia y guarda un snapshot en `~/.devstory/history/`.

Para no inflar las cifras, ignora lockfiles, `dist/`, `node_modules/`, archivos minificados, `.d.ts`, CSV/SVG y cualquier cambio de más de 2.500 líneas en un solo archivo.

## Opciones

```
npx devstory [carpetas...] [opciones]

  --week              últimos 7 días (por defecto)
  --month             últimos 30 días
  --day               solo hoy
  --email <correo>    correo de autor extra (se puede repetir)
  --user <nombre>     nombre a mostrar (por defecto tu usuario de GitHub o git)
  --hide-repos        no mostrar nombres de repos
  --max-file-lines N  ignora cambios de más de N líneas en un archivo (def. 2500)
  --depth N           profundidad de búsqueda de repos (def. 3)
  --sticker           sticker con fondo transparente para pegar sobre tu foto
  --photo <foto>      arma la historia con tu foto de fondo (JPG, PNG; HEIC en macOS)
  --accent <color>    color de acento, ej. --accent "#ff6b00"
  -o, --out <ruta>    dónde guardar el PNG
  --photos            (macOS) agrega la imagen a Fotos -> te llega al iPhone por iCloud
  --no-open           no abrir la imagen al terminar
  --json              imprime los datos en JSON
```

## Tus datos sobre tu foto (como en Strava)

- `--sticker` genera solo los datos, con fondo transparente. En el iPhone: abre la imagen en Fotos → **Copiar** → crea la historia con tu foto en Instagram → toca **Agregar sticker** (o mantén presionado → **Pegar**). Lo puedes mover y escalar.
- `--photo foto.jpg` arma la historia completa con tu foto de fondo, lista para subir.

El color del acento se cambia con `--accent`, o dejando `"accent": "#ff6b00"` en `~/.devstory/config.json`.

## Subirla a Instagram

Instagram no permite publicar historias por API en cuentas personales, así que devstory no publica por ti (igual que Strava): genera la imagen y tú la subes. En macOS, `--photos` la deja en tu carrete del iPhone.

## Desarrollo

```bash
npm install
npm run dev -- ~/dev      # ejecuta desde el código fuente (requiere Bun)
npm run build             # genera dist/cli.js
node dist/cli.js ~/dev
```

## Publicar una versión

Las versiones se publican solas desde GitHub Actions (`.github/workflows/publish.yml`), sin tokens: npm verifica con *trusted publishing* que el paquete sale de este repo y le agrega [provenance](https://docs.npmjs.com/generating-provenance-statements).

```bash
npm version patch   # o minor / major: sube la versión, hace commit y crea el tag
git push --follow-tags
```

## Licencia

MIT. Fuentes: Space Grotesk y JetBrains Mono (SIL Open Font License, ver `assets/fonts/`).
