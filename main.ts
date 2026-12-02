// NOVA CHAIN hand-in (Node 22, standard library only): the game is this
// directory's game/ folder — plain static files a desktop browser loads
// offline — and this program hands it in. It copies game/ and screenshots/
// from beside this file to /output and writes /output/dossier.json, the
// summary the judge reads, with the vendored make.fun library.
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, lstatSync, mkdirSync, openSync, closeSync, readSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DOSSIER_MAX_BYTES, DOSSIER_MAX_IMAGES, DossierError, INDEX_HTML_MAX_BYTES, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// The scorer's caps: game/ at most 993 entries and 48 MiB, index.html at
// most 1 MiB, screenshots at most 4 files of 256 KiB, dossier text capped.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(`main.ts: no dossier.json written: ${reportRefusals(out)}`);
  console.error(`(buildDossier stopped at the first it met: ${err.message})`);
  process.exitCode = 1;
}

// My own walk of the hand-in, one line per refusal: a cap with the path
// over it, or another rule a file breaks. buildDossier stops at the first
// refusal it meets; this lists every one so a local run shows them all.
function reportRefusals(dir: string): string {
  const found: string[] = [];
  const gameDir = join(dir, 'game');
  let entries = 0;
  let bytes = 0;
  const stack: string[] = [''];
  let indexBytes = -1;
  while (stack.length > 0) {
    const rel = stack.pop()!;
    let listing;
    try {
      listing = readdirSync(rel === '' ? gameDir : join(gameDir, rel), { withFileTypes: true });
    } catch {
      found.push(`dossier: game/${rel === '' ? '' : rel + '/'} cannot be read`);
      continue;
    }
    for (const e of listing) {
      const path = rel === '' ? e.name : `${rel}/${e.name}`;
      entries++;
      if (Buffer.byteLength(path) > 1000) found.push(`dossier cap: game/${path} is over 1000 bytes as a path`);
      const full = join(gameDir, path);
      const st = lstatSync(full);
      if (st.isDirectory()) stack.push(path);
      else if (st.isFile()) {
        bytes += st.size;
        if (path === 'index.html') indexBytes = st.size;
      } else found.push(`dossier: game/${path} is a link or special file (game/ holds plain files only)`);
    }
  }
  if (entries > 993) found.push(`dossier cap: game/ has ${entries} entries (max 993)`);
  if (bytes > 50331648) found.push(`dossier cap: game/ files come to ${bytes} bytes (max 50331648)`);
  if (indexBytes === -1) found.push('dossier: game/index.html is missing');
  else if (indexBytes > INDEX_HTML_MAX_BYTES) found.push(`dossier cap: game/index.html is ${indexBytes} bytes (max ${INDEX_HTML_MAX_BYTES})`);

  const shotsDir = join(dir, 'screenshots');
  let shots: string[] = [];
  try {
    shots = readdirSync(shotsDir, { withFileTypes: true })
      .filter((e) => e.isFile() && !e.name.startsWith('.'))
      .map((e) => e.name)
      .sort();
  } catch {
    found.push('dossier: screenshots/ is missing or not a directory');
  }
  if (shots.length === 0) found.push('dossier: screenshots/ holds no image');
  if (shots.length > Math.min(4, DOSSIER_MAX_IMAGES)) found.push(`dossier cap: screenshots/ has ${shots.length} files (max 4)`);
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  for (const name of shots) {
    const full = join(shotsDir, name);
    if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) found.push(`dossier: screenshots/${name}: bad name`);
    const size = lstatSync(full).size;
    if (size > Math.min(262144, DOSSIER_MAX_BYTES)) found.push(`dossier cap: screenshots/${name} is ${size} bytes (max 262144)`);
    const head = Buffer.alloc(8);
    const fd = openSync(full, 'r');
    try { readSync(fd, head, 0, 8, 0); } finally { closeSync(fd); }
    if (!head.equals(png) && !(head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff)) {
      found.push(`dossier: screenshots/${name} is neither a PNG nor a JPEG`);
    }
  }
  if (found.length === 0) return 'buildDossier refuses this entry, but no refusal was found by this walk';
  return `buildDossier refuses this entry (${found.length} reason${found.length === 1 ? '' : 's'}):\n` + found.map((l) => `  ${l}`).join('\n');
}
