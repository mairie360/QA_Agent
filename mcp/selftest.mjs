#!/usr/bin/env node
/**
 * Test de fumée du serveur MCP, sans staging: démarre le serveur en stdio, liste les outils et joue une session factice
 * (marqueur, journal, alias, instantanés, validation du rapport). `npm run selftest`.
 */
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { mkdtempSync, mkdirSync, rmSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { FEATURE_SECTIONS, MISSION_SECTIONS as REQUIRED_SECTIONS } from '../harness/run.mjs';
import path from 'node:path';
import { ROOT } from '../harness/config.mjs';

let failed = 0;
const check = (label, ok, detail = '') => {
  console.log(`  ${ok ? 'OK    ' : 'ECHEC '} ${label}${detail ? ` — ${detail}` : ''}`);
  if (!ok) failed += 1;
};

// Two isolated browsers (two Playwright MCP servers): a second account stays signed in while the first acts
// (live reception, mention alert). Both are pinned to the package.json version and write their automatic files under reports/.
const mcpConfig = JSON.parse(readFileSync(path.join(ROOT, '.mcp.json'), 'utf8')).mcpServers ?? {};
const pinned = JSON.parse(readFileSync(path.join(ROOT, 'package.json'), 'utf8')).dependencies['@playwright/mcp'];
const browsers = Object.entries(mcpConfig).filter(([, s]) => (s.args ?? []).some((a) => a.startsWith('@playwright/mcp@')));
const outputDir = (args) => args[args.indexOf('--output-dir') + 1];
check('.mcp.json: deux navigateurs playwright et playwright-2', JSON.stringify(browsers.map(([n]) => n).sort()) === JSON.stringify(['playwright', 'playwright-2']) && !!mcpConfig['qa-observer'], Object.keys(mcpConfig).join(', '));
check('navigateurs isolés, version épinglée, fichiers sous reports/captures', browsers.every(([, s]) => s.args.includes(`@playwright/mcp@${pinned}`) && s.args.includes('--isolated') && !s.args.includes('--user-data-dir') && /^reports\/captures(\/|$)/.test(outputDir(s.args) ?? '')), browsers.map(([n, s]) => `${n}: ${outputDir(s.args)}`).join(', '));
check('les deux navigateurs ne partagent pas de dossier de sortie', new Set(browsers.map(([, s]) => outputDir(s.args))).size === browsers.length);

// Les fichiers .env du poste (secrets réels de staging/dev) ne doivent pas changer le résultat: dossier .env vide.
const dotenvDir = mkdtempSync(path.join(tmpdir(), 'qa-dotenv-'));
const client = new Client({ name: 'selftest', version: '1.0.0' });
await client.connect(
  new StdioClientTransport({
    command: process.execPath,
    args: [path.join(ROOT, 'mcp', 'server.mjs')],
    env: { ...Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('QA_'))), QA_DOTENV_DIR: dotenvDir, QA_MAILBOX: 'testeur@example.com', QA_MAX_ACTIONS: '2', QA_SEED_PASSWORD: 'Seed-Password-1' },
  }),
);
const call = async (name, args = {}) => {
  const res = await client.callTool({ name, arguments: args });
  const text = res.content?.[0]?.text ?? '';
  let json; try { json = JSON.parse(text); } catch { json = text; }
  return { isError: !!res.isError, text, json };
};

const listed = (await client.listTools()).tools;
const tools = listed.map((t) => t.name);
// Les outils servent sur staging, dev et local: aucune description ne doit fixer l'environnement à staging.
check('descriptions d’outils sans environnement figé', !listed.some((t) => /(base( de)?|envoyé par|du seed) \(?staging/.test(t.description)), listed.filter((t) => /(base( de)?|envoyé par|du seed) \(?staging/.test(t.description)).map((t) => t.name).join(', '));
// Plus de route d'administration pour changer un mot de passe: l'agent passe par « Mot de passe oublié ».
const seedTool = listed.find((t) => t.name === 'seed_account');
check('seed_account: récupération par « mot de passe oublié »', /oublié/.test(seedTool.description) && !/réinitialise le mot de passe depuis l’écran d’administration/.test(seedTool.description));
check('outils exposés', ['run_start', 'run_alias', 'journal', 'db_query', 'redis_read', 'mail_wait', 'snapshot', 'snapshot_diff', 'report_write', 'nightly_result'].every((t) => tools.includes(t)), tools.join(', '));
check('aucun outil d’écriture applicative', !tools.some((t) => /create|update|delete|write_db|exec/.test(t.replace('report_write', ''))));

const start = await call('run_start', { persona: 'Agent d’accueil', mission: 'Test de fumée', behavior: 'pressé' });
check('run_start', !start.isError && /^\[QA-[0-9a-f]{4}\]$/.test(start.json.marker), start.json.marker);
check('date du jour fournie', /\d{4}-\d{2}-\d{2}/.test(start.json.today), start.json.today);

const al = await call('run_alias', { label: 'Nouvel Arrivant' });
check('alias unique', al.json === `testeur+qa-${start.json.runId}-nouvel-arrivant@example.com`, al.json);

const j1 = await call('journal', { kind: 'action', text: 'Ouvre la page de connexion' });
check('journal compte les actions', j1.json.actions === 1 && j1.json.remaining === 1);
const j2 = await call('journal', { kind: 'action', text: 'Clique sur Se connecter', evidence: 'captures/01.png' });
check('avertissement de budget', /Budget/.test(j2.json.warning ?? ''), j2.json.warning);

const atpAdmin = await call('seed_account', { key: 'atp-admin' });
check('compte ATP du seed', atpAdmin.json.email === 'testeur+seed-atp-admin@example.com', atpAdmin.isError ? atpAdmin.text : atpAdmin.json.email);
const acc = await call('seed_account', { key: 'accueil-1' });
check('identifiants de persona', acc.json.email === 'testeur+seed-accueil-1@example.com' && acc.json.password === 'Seed-Password-1', acc.isError ? acc.text : acc.json.email);

const multi = await call('db_query', { sql: 'SELECT 1; DROP TABLE users' });
check('db_query refuse plusieurs instructions', multi.isError && /Une seule instruction/.test(multi.text));

const bad = await call('report_write', { markdown: `# Rapport\n\n## Verdict\n${'x'.repeat(250)}` });
check('report_write refuse un rapport incomplet', !bad.isError && bad.json.ok === false && bad.json.missing.length === REQUIRED_SECTIONS.length - 1);

const body = (s) => (s === 'Bugs et incohérences' ? 'Aucun bug constaté.' : 'Contenu de test.');
const full = REQUIRED_SECTIONS.map((s) => `## ${s}\n${body(s)}`).join('\n\n') + '\n'.repeat(1) + 'x'.repeat(200);
// The browser's automatic snapshots keep typed passwords: report_write scrubs them (here the seed password of the server).
const capturesDir = path.join(ROOT, 'reports', 'captures', 'navigateur-2');
mkdirSync(capturesDir, { recursive: true });
const pageSnapshot = path.join(capturesDir, 'page-selftest.yml');
writeFileSync(pageSnapshot, '- textbox "Mot de passe": Seed-Password-1\n');
const shot = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x00, ...Buffer.from('Seed-Password-1')]);
const shotFile = path.join(ROOT, start.json.reportDir, 'captures', '01-selftest.png');
writeFileSync(shotFile, shot);
const good = await call('report_write', { markdown: full });
check('report_write accepte un rapport complet', good.json.ok === true, good.json.path);
check('report_write retire les mots de passe des captures automatiques', !readFileSync(pageSnapshot, 'utf8').includes('Seed-Password-1') && readFileSync(pageSnapshot, 'utf8').includes('[secret retiré]') && good.json.scrubbed?.files >= 1, JSON.stringify(good.json.scrubbed));
check('report_write ne touche pas aux captures .png', readFileSync(shotFile).equals(shot));

// Chaque bug doit permettre au développeur de le rejouer: URL de départ, étapes, captures, vérification dans le code.
const withBug = (bug) => full.replace('## Bugs et incohérences\nAucun bug constaté.', `## Bugs et incohérences\n${bug}`);
const looseBug = await call('report_write', { markdown: withBug('- Premier clic perdu sur le menu (majeur)') });
check('bug en vrac refusé', looseBug.json.ok === false && looseBug.json.bugs?.length === 1, JSON.stringify(looseBug.json.bugs));
const thinBug = await call('report_write', { markdown: withBug('### Premier clic perdu (majeur)\n- **Attendu**: navigue\n- **Observé**: rien') });
check('bug sans URL, étapes, captures ni vérification du code refusé', thinBug.json.ok === false && ['URL de départ', 'Étapes pour reproduire', 'Captures', 'Vérification dans le code'].every((f) => thinBug.json.bugs[0].missing.includes(f)), thinBug.json.bugs?.[0]?.missing.join(', '));
const fullBug = await call('report_write', { markdown: withBug('### Premier clic perdu (majeur)\n- **Compte**: nouvel-arrivant (User)\n- **URL de départ**: https://app.dev.mairie360-eip.fr/\n- **Étapes pour reproduire**:\n  1. Cliquer sur « Messagerie » dans le menu\n- **Attendu**: /messagerie s’ouvre\n- **Observé**: rien au premier clic\n- **Captures**: `reports/x/04-clic-messagerie.png`\n- **Vérification dans le code**: non retrouvé') });
check('bug complet accepté', fullBug.json.ok === true, JSON.stringify(fullBug.json.bugs ?? fullBug.json.path));
check('run_start donne les champs d’un bug', JSON.stringify(start.json.bugFields) === JSON.stringify(['Compte', 'URL de départ', 'Étapes pour reproduire', 'Attendu', 'Observé', 'Captures', 'Vérification dans le code']), start.json.bugFields?.join(', '));


// --- Environnement au choix et mode « feature » ---
const dev = await call('run_start', { env: 'dev', persona: 'Agent d’accueil', mission: 'Test dev' });
check('run_start sur dev', dev.json.env === 'dev' && dev.json.urls.login === 'https://login.dev.mairie360-eip.fr', dev.json.urls?.login);
check('fronts de la plateforme fusionnée: login + front unique', JSON.stringify(dev.json.urls) === JSON.stringify({ login: 'https://login.dev.mairie360-eip.fr', app: 'https://app.dev.mairie360-eip.fr' }), Object.keys(dev.json.urls ?? {}).join(', '));
const loc = await call('run_start', { env: 'local', persona: 'Agent d’accueil', mission: 'Test local' });
check('run_start sur local', loc.json.env === 'local' && loc.json.urls.login === 'https://login.mairie360.localtest.me', loc.json.urls?.login);
const locAdmin = await call('seed_account', { key: 'admin' });
check('admin local = compte modèle de la migration', locAdmin.json.email === 'admin@example.invalid' && locAdmin.json.password === 'password_template', locAdmin.json.email);
// Serveur MCP redémarré en pleine session locale (sans QA_ENV): les outils restent sur l'environnement de la session.
const restarted = new Client({ name: 'selftest-restart', version: '1.0.0' });
await restarted.connect(new StdioClientTransport({
  command: process.execPath,
  args: [path.join(ROOT, 'mcp', 'server.mjs')],
  env: { ...Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('QA_'))), QA_DOTENV_DIR: dotenvDir, QA_MAILBOX: 'testeur@example.com', QA_SEED_PASSWORD: 'Seed-Password-1' },
}));
const afterRestart = await restarted.callTool({ name: 'seed_account', arguments: { key: 'admin' } });
const afterRestartText = afterRestart.content?.[0]?.text ?? '';
check('redémarrage du serveur: seed_account reste sur l’environnement de la session', !afterRestart.isError && JSON.parse(afterRestartText).email === 'admin@example.invalid', afterRestart.isError ? afterRestartText.slice(0, 80) : JSON.parse(afterRestartText).email);
await restarted.close();
const locAlias = await call('run_alias', { label: 'visiteur' });
check('alias local lisible dans Mailpit', /^testeur\+qa-[0-9a-f]{4}-visiteur@example\.com$/.test(locAlias.json), locAlias.json);
const stgAdmin = await call('run_start', { env: 'staging', persona: 'x', mission: 'y' }).then(() => call('seed_account', { key: 'admin' }));
check('admin staging non configuré: erreur explicite, pas de valeur par défaut', stgAdmin.isError && /QA_ADMIN_EMAIL/.test(stgAdmin.text), stgAdmin.text.slice(0, 60));
const unknownEnv = await client.callTool({ name: 'run_start', arguments: { env: 'prod', persona: 'x', mission: 'y' } });
check('environnement inconnu refusé (prod)', unknownEnv.isError === true);
const noFeature = await call('run_start', { mode: 'feature' });
check('mode feature sans description refusé', noFeature.isError && /fonctionnalité/.test(noFeature.text));

const feat = await call('run_start', { mode: 'feature', env: 'staging', feature: 'Un agent peut filtrer la liste des groupes par nom' });
check('run_start mode feature', feat.json.mode === 'feature' && feat.json.env === 'staging' && feat.json.reportSections.includes('Cas testés'), feat.json.reportSections?.length + ' sections');
const wrong = await call('report_write', { markdown: REQUIRED_SECTIONS.map((s) => `## ${s}\nx`).join('\n\n') + 'x'.repeat(250) });
check('rapport « mission » refusé en mode feature', wrong.json.ok === false && wrong.json.missing.includes('Cas testés'), wrong.json.missing?.join(', '));
const okFeature = await call('report_write', { markdown: FEATURE_SECTIONS.map((s) => `## ${s}\n${body(s)}`).join('\n\n') + 'x'.repeat(250) });
check('rapport « feature » accepté', okFeature.json.ok === true && okFeature.json.env === 'staging', okFeature.json.path);
const st = await call('run_status');
check('run_status indique env et mode', st.json.env === 'staging' && st.json.mode === 'feature');

// Passage de nuit: le résultat structuré est validé à l'écriture et ne peut pas porter de secret.
const nightlyOk = { version: 1, date: '2026-12-15', env: 'dev', reportDir: 'reports/x', summary: 'Rien à signaler.', changes: [], smoke: { verdict: 'fonctionne', features: ['F1', 'F18', 'F21', 'F38', 'F46', 'F53'].map((id) => ({ id, status: 'passé', note: '' })) }, bugs: [] };
const nrBad = await call('nightly_result', { result: { ...nightlyOk, smoke: { verdict: 'super', features: [] } } });
check('nightly_result refuse un résultat mal formé et dit pourquoi', nrBad.json.ok === false && nrBad.json.problems.some((p) => /smoke\.verdict/.test(p)), nrBad.json.problems?.join('; '));
const nrSecret = await call('nightly_result', { result: { ...nightlyOk, summary: 'mot de passe: Seed-Password-1' } });
check('nightly_result refuse un résultat qui contient un secret', nrSecret.json.ok === false && nrSecret.json.problems.some((p) => /secr/.test(p)), nrSecret.json.problems?.join('; '));
const nrOk = await call('nightly_result', { result: nightlyOk });
check('nightly_result écrit nightly.json dans le dossier de la session', nrOk.json.ok === true && existsSync(path.join(ROOT, nrOk.json.path)) && /nightly\.json$/.test(nrOk.json.path), nrOk.json.path);

await client.close();
for (const f of [good.json.path, okFeature.json.path]) if (f) rmSync(path.join(ROOT, path.dirname(f)), { recursive: true, force: true });
rmSync(path.join(ROOT, 'reports'), { recursive: true, force: true }); (await import('node:fs')).mkdirSync(path.join(ROOT, 'reports'), { recursive: true }); (await import('node:fs')).writeFileSync(path.join(ROOT, 'reports', '.gitkeep'), '');
if (existsSync(path.join(ROOT, '.state', 'current.json'))) rmSync(path.join(ROOT, '.state', 'current.json'));
rmSync(dotenvDir, { recursive: true, force: true });
console.log(failed ? `\n${failed} échec(s)` : '\nTout est OK');
process.exit(failed ? 1 : 0);
