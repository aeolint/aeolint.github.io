#!/usr/bin/env node
/**
 * Fail the build when `rules.json` no longer matches the engine registry.
 *
 * The landing page renders the rule catalog from the committed
 * `rules.json`. That file is generated from `@aeolint/core` — the same
 * registry the CLI and the Rust binary run. If the engine gains, drops or
 * renames a rule, this script notices and exits non-zero, so CI can stop a
 * stale catalog from reaching production.
 *
 * It re-runs the generator in-memory and compares the bytes. No writes
 * happen here — this script only reports.
 *
 * Usage:
 *   node scripts/check-rules.mjs
 */

import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));

const result = spawnSync(
  process.execPath,
  [path.join(HERE, 'gen-rules.mjs'), '--check'],
  { stdio: 'inherit' }
);

if (result.error) {
  console.error(result.error.message);
  process.exit(1);
}

process.exit(result.status ?? 1);
