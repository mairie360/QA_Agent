#!/usr/bin/env node
/**
 * Secrets typed in the browser must not stay in the files a session leaves (Playwright page snapshots, console logs):
 * the scrub replaces them in text files and leaves screenshots untouched. `node tests/scrub.test.mjs`, no network.
 */
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

let failed = 0;
const check = (label, ok, detail = '') => { console.log(`  ${ok ? 'OK    ' : 'ECHEC '} ${label}${detail ? ` — ${detail}` : ''}`); if (!ok) failed += 1; };

// Fake secrets only, in a .env folder of the test: the workstation's real .env files are never read.
const SEED = 'Fake-Seed-Pass"word/42';
const ADMIN = 'Fake-Admin-Password-9';
const RESEND = 're_fake_key_0123456789';
const dotenv = mkdtempSync(path.join(tmpdir(), 'qa-scrub-env-'));
writeFileSync(path.join(dotenv, '.env'), `QA_ENV=dev\nRESEND_API_KEY=${RESEND}\nQA_MAILBOX=testeur@example.com\n`);
writeFileSync(path.join(dotenv, '.env.dev'), `QA_SEED_PASSWORD='${SEED}'\nQA_ADMIN_PASSWORD=${ADMIN}\nQA_ADMIN_EMAIL=admin@example.com\nQA_DB_PASSWORD=short\nQA_REDIS_PASSWORD=\n`);
for (const k of Object.keys(process.env)) if (k.startsWith('QA_')) delete process.env[k];
process.env.QA_DOTENV_DIR = dotenv;
const { secretValues, selectEnv } = await import('../harness/config.mjs');
const { scrubSecrets, SECRET_MARKER } = await import('../harness/scrub.mjs');

selectEnv('dev');
const secrets = secretValues();
check('secrets de l’environnement: mots de passe et clés', [SEED, ADMIN, RESEND].every((s) => secrets.includes(s)));
check('valeurs vides ou trop courtes ignorées', !secrets.includes('short') && !secrets.includes(''));
check('pas d’adresse e-mail prise pour un secret', !secrets.includes('admin@example.com') && !secrets.includes('testeur@example.com'));

// Fixture: what Playwright MCP leaves in reports/captures/ and a session folder.
const root = mkdtempSync(path.join(tmpdir(), 'qa-scrub-'));
const captures = path.join(root, 'captures');
const session = path.join(root, '202612141840-dev-ab12');
mkdirSync(path.join(captures, 'navigateur-2'), { recursive: true });
mkdirSync(path.join(session, 'captures'), { recursive: true });
const files = {
  [path.join(captures, 'page-2026-12-14T18-41-00.yml')]: `- textbox "Mot de passe" [ref=e12]: ${SEED}\n- textbox "Ancien" [ref=e13]: ${ADMIN}\n`,
  [path.join(captures, 'navigateur-2', 'page-2026-12-14T18-42-00.md')]: `### Page state\n- textbox: ${SEED}\n`,
  [path.join(captures, 'console-2026-12-14T18-41-00.log')]: `POST body {"password":${JSON.stringify(SEED)}} url=?p=${encodeURIComponent(SEED)} key=${RESEND}\n`,
  [path.join(session, 'journal.md')]: `- action — saisi ${ADMIN} par erreur\n`,
};
for (const [f, text] of Object.entries(files)) writeFileSync(f, text);
// A screenshot whose bytes happen to contain a secret: it must stay byte for byte identical.
const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]), Buffer.from(SEED), Buffer.from([0x00, 0xff])]);
const pngFile = path.join(session, 'captures', '01-connexion.png');
writeFileSync(pngFile, png);
// Binary content under a text-looking name is left alone too.
const binLog = path.join(captures, 'trace.network');
const bin = Buffer.concat([Buffer.from([0x00, 0x01]), Buffer.from(SEED)]);
writeFileSync(binLog, bin);

const result = scrubSecrets([captures, session], secrets);
const texts = Object.keys(files).map((f) => readFileSync(f, 'utf8'));
const leaks = texts.filter((t) => [SEED, ADMIN, RESEND, JSON.stringify(SEED).slice(1, -1), encodeURIComponent(SEED)].some((s) => t.includes(s)));
check('aucun secret ne reste dans les fichiers texte (brut, JSON, URL)', leaks.length === 0, `${leaks.length} fichier(s) avec un secret`);
check('marqueur à la place du secret', texts.every((t) => t.includes(SECRET_MARKER)));
check('capture .png inchangée', readFileSync(pngFile).equals(png));
check('contenu binaire inchangé', readFileSync(binLog).equals(bin));
check('compte rendu sans valeur: fichiers et remplacements seulement', result.files === 4 && result.replacements >= 6 && JSON.stringify(result) === JSON.stringify({ files: result.files, replacements: result.replacements }), JSON.stringify(result));
const again = scrubSecrets([captures, session], secrets);
check('2e passage: plus rien à retirer', again.files === 0 && again.replacements === 0);
check('sans secret: aucune réécriture', scrubSecrets([captures], []).files === 0);

rmSync(root, { recursive: true, force: true });
rmSync(dotenv, { recursive: true, force: true });
console.log(failed ? `\n${failed} échec(s)` : '\nTout est OK');
process.exit(failed ? 1 : 0);
