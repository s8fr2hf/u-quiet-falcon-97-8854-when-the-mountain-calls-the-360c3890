// Assembles this entry's output directory and writes its dossier.
//
// What it does, in order:
//   1. works out where the repository lives and where the output goes,
//   2. stages a fresh copy of game/ and screenshots/ into the output,
//   3. asks the kit's buildDossier to describe that staged copy, and
//   4. saves the dossier next to the staged files as dossier.json.
//
// It runs under Node 22 with nothing but the standard library, straight
// from the TypeScript source: `node main.ts`.

import { cpSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { buildDossier, DossierError } from './vendor/makefun-game.ts';
import type { DossierCaps } from './vendor/makefun-game.ts';

// The folder this file lives in is the repository root: the game and the
// screenshots sit beside it, and the output is built from those copies.
const repoRoot = dirname(fileURLToPath(import.meta.url));

// The scorer hands us its output directory through the environment; when
// nothing sets it, the platform default takes over.
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The bounty gate's caps, exactly as gate.json states them: how much text
// the dossier may hold, how many screenshots and how large each may be,
// and how many files, bytes and path length the game tree may hold.
const dossierCaps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

// The two trees the entry is made of, staged into the output directory.
const stagedTrees = ['game', 'screenshots'] as const;

/** Copies one tree from beside this file into the output directory. */
function stageTree(name: (typeof stagedTrees)[number]): void {
  cpSync(join(repoRoot, name), join(outputDir, name), { recursive: true });
}

/** Builds the dossier for the staged output and saves it beside the trees. */
function writeDossier(): void {
  const dossier = buildDossier(outputDir, dossierCaps);
  writeFileSync(join(outputDir, 'dossier.json'), dossier);
}

/** Runs the assembly, reporting a refused dossier and failing loudly. */
function run(): void {
  try {
    mkdirSync(outputDir, { recursive: true });
    for (const tree of stagedTrees) stageTree(tree);
    writeDossier();
  } catch (err) {
    if (err instanceof DossierError) {
      // A refusal is the dossier's verdict on the staged entry: a missing
      // game/, no index.html, a file or path over its cap, a screenshot
      // with a bad name, size or format. Say what it refused and stop.
      for (const line of err.message.split('\n')) console.error(line);
      process.exitCode = 1;
      return;
    }
    throw err;
  }
}

run();
