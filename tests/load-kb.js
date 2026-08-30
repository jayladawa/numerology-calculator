/**
 * tests/load-kb.js
 *
 * Node-side knowledge-base loader. Reads the same manifest the browser loader
 * reads, so the two cannot drift.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { KB_FILES } from '../engine/kb-manifest.js';

const here = dirname(fileURLToPath(import.meta.url));
export const KB_DIR = join(here, '..', 'knowledge_base');

export function loadKb() {
  const kb = {};
  for (const name of KB_FILES) {
    kb[name] = JSON.parse(readFileSync(join(KB_DIR, name + '.json'), 'utf8'));
  }
  return kb;
}
