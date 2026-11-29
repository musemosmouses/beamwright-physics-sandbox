// BEAMWRIGHT 2 — entry assembler.
//
// This script turns the repository into the hand-in directory the bounty
// scorer reads: it stages the game and its screenshots, then asks the kit's
// buildDossier to describe the result and saves that description as
// dossier.json.
//
// It only creates, copies and writes. It never removes the output directory
// or anything inside it.

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { buildDossier, DossierError } from './vendor/makefun-game.ts';

// The folder this file lives in: game/ and screenshots/ sit beside it.
const repoDir = dirname(fileURLToPath(import.meta.url));

// Where the hand-in goes: the environment's choice, or /output by default.
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The caps the bounty sets for the dossier (see the kit's buildDossier).
const dossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

// A dotfile filter: anything whose name starts with '.' stays behind,
// whether it is a file or a whole directory.
function isPublicEntry(sourcePath: string): boolean {
  return !basename(sourcePath).startsWith('.');
}

function stageEntry(): void {
  mkdirSync(outDir, { recursive: true });

  // The playable game, copied whole apart from dotfiles.
  cpSync(join(repoDir, 'game'), join(outDir, 'game'), {
    recursive: true,
    filter: isPublicEntry,
  });

  // The screenshots, staged the same way whenever that folder is there.
  const shotsTarget = join(outDir, 'screenshots');
  mkdirSync(shotsTarget, { recursive: true });
  const shotsIn = join(repoDir, 'screenshots');
  if (existsSync(shotsIn)) {
    cpSync(shotsIn, shotsTarget, { recursive: true, filter: isPublicEntry });
  }

  writeFileSync(join(outDir, 'dossier.json'), buildDossier(outDir, dossierCaps));
}

try {
  stageEntry();
} catch (error) {
  if (error instanceof DossierError) {
    console.error(`dossier ditolak: ${error.message}`);
    process.exit(1);
  }
  throw error;
}
