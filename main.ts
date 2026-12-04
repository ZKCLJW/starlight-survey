// Starlight Survey — the hand-in program.
//
// It copies game/ and screenshots/ from this repository into the
// output directory (MAKEFUN_OUTPUT_DIR when set, otherwise /output)
// and writes /output/dossier.json with buildDossier from the kit's
// vendor/makefun-game.ts. It uses only the Node standard library, and
// it is deterministic: two runs into two directories write the same
// bytes. Run it as: MAKEFUN_OUTPUT_DIR=out node main.ts

import { buildDossier } from './vendor/makefun-game.ts';
import { cpSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const outDir = resolve(process.env.MAKEFUN_OUTPUT_DIR ?? '/output');

// Start from an empty directory so a stale file can never ride along.
rmSync(outDir, { recursive: true, force: true });
mkdirSync(outDir, { recursive: true });

// The game and its screenshots, copied whole.
cpSync(join(here, 'game'), join(outDir, 'game'), { recursive: true });
cpSync(join(here, 'screenshots'), join(outDir, 'screenshots'), { recursive: true });

// The dossier: the one buildDossier writes from exactly these files.
const dossier = buildDossier(outDir, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
});
writeFileSync(join(outDir, 'dossier.json'), dossier);

console.log(`Starlight Survey handed in to ${outDir} (${dossier.length} dossier bytes)`);
