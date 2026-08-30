/**
 * ui/kb.js — browser-side knowledge-base loader.
 *
 * Reads the same manifest the Node test loader reads, so the two cannot drift.
 * These are the only network requests the page ever makes, they are same-origin,
 * and they happen once at load.
 */
import { KB_FILES } from '../engine/kb-manifest.js';

export async function loadKb() {
  const entries = await Promise.all(KB_FILES.map(async (name) => {
    const url = new URL('../knowledge_base/' + name + '.json', import.meta.url);
    const res = await fetch(url);
    if (!res.ok) throw new Error('Could not load knowledge_base/' + name + '.json (' + res.status + ')');
    return [name, await res.json()];
  }));
  return Object.fromEntries(entries);
}
