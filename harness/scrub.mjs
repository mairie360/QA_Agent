/**
 * Removes known secrets from the text files a session leaves behind. Playwright MCP writes page snapshots, console
 * and network logs on its own (`reports/captures/`), and they keep the values typed into the fields: the seed
 * password, refused attempts. Binary files (screenshots, videos, PDF) are never rewritten.
 */
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';

export const SECRET_MARKER = '[secret retiré]';

const BINARY = /\.(png|jpe?g|gif|webp|bmp|ico|pdf|zip|gz|webm|mp4|mov|wav|mp3|woff2?|ttf|zst|trace)$/i;

/** Every form a secret takes in a text file: as typed, JSON-escaped, URL-encoded. Longest first. */
function forms(secrets) {
  const all = new Set();
  for (const secret of secrets) {
    if (!secret) continue;
    all.add(secret);
    all.add(JSON.stringify(secret).slice(1, -1));
    all.add(encodeURIComponent(secret));
  }
  return [...all].filter(Boolean).sort((a, b) => b.length - a.length);
}

function* files(dir) {
  if (!existsSync(dir)) return;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) yield* files(full);
    else if (entry.isFile()) yield full;
  }
}

/**
 * Replaces every secret with SECRET_MARKER in the text files under `dirs` (recursively). Returns counts only, never
 * the values: `{ files, replacements }` (files rewritten, occurrences replaced).
 */
export function scrubSecrets(dirs, secrets) {
  const needles = forms(secrets);
  const result = { files: 0, replacements: 0 };
  if (!needles.length) return result;
  const seen = new Set();
  for (const dir of dirs) {
    for (const file of files(dir)) {
      if (seen.has(file) || BINARY.test(file)) continue;
      seen.add(file);
      const buffer = readFileSync(file);
      if (buffer.includes(0)) continue; // binary content under a text-looking name
      let text = buffer.toString('utf8');
      let count = 0;
      for (const needle of needles) {
        const parts = text.split(needle);
        if (parts.length > 1) { count += parts.length - 1; text = parts.join(SECRET_MARKER); }
      }
      if (!count) continue;
      writeFileSync(file, text);
      result.files += 1;
      result.replacements += count;
    }
  }
  return result;
}
