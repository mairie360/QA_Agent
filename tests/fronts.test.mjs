#!/usr/bin/env node
/**
 * Fronts de la plateforme fusionnée et détection des anciens fronts par `doctor`. `node tests/fronts.test.mjs`, sans réseau.
 */
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

// Les .env du poste ne doivent pas changer le résultat.
const dotenvDir = mkdtempSync(path.join(tmpdir(), 'qa-dotenv-'));
process.env.QA_DOTENV_DIR = dotenvDir;
for (const k of Object.keys(process.env)) if (k.startsWith('QA_') && k !== 'QA_DOTENV_DIR') delete process.env[k];
const { FRONTS, SEED_FRONT, foreignRedirect, frontUrl, selectEnv, sourceDir } = await import('../harness/config.mjs');
const { mkdirSync } = await import('node:fs');

let failed = 0;
const check = (label, ok, detail = '') => { console.log(`  ${ok ? 'OK    ' : 'ECHEC '} ${label}${detail ? ` — ${detail}` : ''}`); if (!ok) failed += 1; };

check('deux fronts: login et le front unique', JSON.stringify(FRONTS) === '["login","app"]', FRONTS.join(', '));
check('le seed passe par le front unique', SEED_FRONT === 'app', SEED_FRONT);
selectEnv('dev');
check('URL du front unique sur dev', frontUrl('app') === 'https://app.dev.mairie360-eip.fr', frontUrl('app'));

const dash = 'https://dashboard.dev.mairie360-eip.fr';
check('ancien front redirigé vers app: signalé', foreignRedirect(dash, 301, 'https://app.dev.mairie360-eip.fr/') === 'app.dev.mairie360-eip.fr');
check('redirection sur le même hôte (reprise de session): normale', foreignRedirect('https://app.dev.mairie360-eip.fr', 307, '/api/auth/resume?next=%2F') === null);
check('redirection absolue sur le même hôte: normale', foreignRedirect('https://app.dev.mairie360-eip.fr', 307, 'https://app.dev.mairie360-eip.fr/api/auth/resume') === null);
check('réponse 200: pas de redirection', foreignRedirect('https://login.dev.mairie360-eip.fr', 200, null) === null);

// Dossier du code de l'app pour la vérification des bugs: seulement s'il contient des dépôts Mairie360.
process.env.QA_SOURCE_DIR = dotenvDir;
check('pas de code lisible: sourceDir null', sourceDir() === null, String(sourceDir()));
mkdirSync(path.join(dotenvDir, 'Fronts'));
check('checkout avec Fronts/: sourceDir donné', sourceDir() === dotenvDir, String(sourceDir()));

rmSync(dotenvDir, { recursive: true, force: true });
console.log(failed ? `\n${failed} échec(s)` : '\nTout est OK');
process.exit(failed ? 1 : 0);
