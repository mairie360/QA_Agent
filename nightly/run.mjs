#!/usr/bin/env node
/**
 * Passage de nuit sur dev: détecte ce qui a été poussé sur main depuis le dernier passage testé, attend que ce soit
 * déployé, lance UNE session de l'agent (Claude Code en mode non interactif, navigateur sans fenêtre), vérifie son
 * résultat et avance le point de référence. Sans changement, il ne fait rien (sauf `--nightly`: un smoke par nuit).
 *
 *   node nightly/run.mjs                 interroge les dépôts; teste s'il y a du nouveau (appelé toutes les 10 min par systemd)
 *   node nightly/run.mjs --nightly       le passage de nuit: changements + smoke, ou smoke seul s'il n'y a rien de neuf (une fois par jour)
 *   node nightly/run.mjs --force         teste maintenant, quoi qu'il en soit (le « déclenche-moi ça tout de suite »)
 *   node nightly/run.mjs --detect        affiche ce qui a changé et s'arrête
 *   node nightly/run.mjs --dry-run       construit les consignes et s'arrête avant l'agent
 *   node nightly/run.mjs --baseline      enregistre les HEAD actuels comme point de référence, sans tester
 *   --no-settle                          ne pas attendre le délai de déploiement
 *
 * Codes de sortie: 0 rien à faire / passage terminé · 1 erreur inattendue · 2 dev injoignable (doctor en échec) · 3 le passage a échoué techniquement.
 */
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { ROOT } from '../harness/config.mjs';
import {
  acquireLock, buildPrompt, commitsBetween, computeOverall, diffHeads, loadState, remoteHeads, saveState, settleRemainingMinutes, ticketsOf, validateResult,
} from './lib.mjs';

const argv = new Set(process.argv.slice(2));
const flag = (name) => argv.has(`--${name}`);
const num = (key, fallback) => (Number.isFinite(Number(process.env[key])) && process.env[key] !== '' && process.env[key] !== undefined ? Number(process.env[key]) : fallback);

const SETTINGS = {
  settleMin: flag('no-settle') ? 0 : num('QA_NIGHTLY_SETTLE_MIN', 20),
  model: process.env.QA_NIGHTLY_MODEL || 'claude-sonnet-5-5',
  timeoutMin: num('QA_NIGHTLY_TIMEOUT_MIN', 90),
  maxActions: num('QA_NIGHTLY_MAX_ACTIONS', 120),
  maxTurns: num('QA_NIGHTLY_MAX_TURNS', 500),
  maxAttempts: num('QA_NIGHTLY_MAX_ATTEMPTS', 3),
  maxRunsPerDay: num('QA_NIGHTLY_MAX_RUNS_PER_DAY', 8),
};

// Jira, en lecture seule, par le connecteur Atlassian du compte claude.ai (aucun jeton sur le serveur). Les noms exacts des outils
// dépendent de la version de Claude Code: `claude mcp list` sur le serveur, puis QA_NIGHTLY_JIRA_TOOLS pour les corriger si besoin.
const JIRA_TOOLS = (process.env.QA_NIGHTLY_JIRA_TOOLS
  || ['claude_ai_Atlassian_Rovo', 'claude_ai_Atlassian'].flatMap((srv) => ['getJiraIssue', 'searchJiraIssuesUsingJql'].map((t) => `mcp__${srv}__${t}`)).join(' ')
).split(/\s+/).filter(Boolean);

// QA_NIGHTLY_STATE_DIR: les tests (tests/nightly.test.mjs) travaillent dans un dossier jetable.
const STATE_DIR = process.env.QA_NIGHTLY_STATE_DIR || path.join(ROOT, '.state');
const STATE_FILE = path.join(STATE_DIR, 'nightly.json');
const LOCK_FILE = path.join(STATE_DIR, 'nightly.lock');
const PENDING_NIGHT_FILE = path.join(STATE_DIR, 'nightly.pending'); // passage de nuit demandé mais pas encore joué (verrou occupé à 03:00)
const RESULTS_DIR = process.env.QA_NIGHTLY_STATE_DIR ? path.join(STATE_DIR, 'results') : path.join(ROOT, 'reports', 'nightly');
const parisDate = (d = new Date()) => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Paris' }).format(d); // AAAA-MM-JJ
const log = (msg) => console.log(`[${new Date().toISOString()}] ${msg}`);

// Garde-fou: ce mode ne vise que dev.
if ((process.env.QA_ENV && process.env.QA_ENV !== 'dev') || process.argv.some((a) => /^--env(=|$)/.test(a))) {
  console.error('Le passage de nuit ne vise que dev: ne pas définir QA_ENV ni --env.');
  process.exit(1);
}
process.env.QA_ENV = 'dev';

const cfg = JSON.parse(readFileSync(path.join(ROOT, 'nightly', 'services.json'), 'utf8'));
const state = loadState(STATE_FILE);
const today = parisDate();

async function detect() {
  const heads = await remoteHeads(cfg);
  if (!state.heads) return { heads, baseline: true, changes: [] };
  const moved = diffHeads(state.heads, heads);
  const changes = [];
  for (const m of moved) changes.push(await commitsBetween(m.repo, m.from, m.to, { branch: cfg.branch }));
  return { heads, baseline: false, changes };
}

if (flag('detect')) {
  const d = await detect();
  console.log(JSON.stringify({ baseline: d.baseline, heads: d.heads, changes: d.changes }, null, 2));
  process.exit(0);
}

const release = acquireLock(LOCK_FILE);
if (!release) {
  if (flag('nightly') && state.lastNightlyDate !== today) {
    // Le smoke de la nuit n'est pas perdu: les polls suivants le joueront dès que le verrou sera libre.
    mkdirSync(STATE_DIR, { recursive: true });
    writeFileSync(PENDING_NIGHT_FILE, today);
    log('Une session tourne déjà (verrou pris): le passage de nuit est mis en attente.');
  } else log('Une session tourne déjà (verrou pris): rien à faire.');
  process.exit(0);
}
process.on('exit', release);
let child = null;
let stopping = false;
// Arrêt demandé (SIGINT/SIGTERM): on arrête d'abord la session de l'agent, et le verrou n'est libéré qu'une fois elle finie.
for (const sig of ['SIGINT', 'SIGTERM']) {
  process.on(sig, async () => {
    if (stopping) return;
    stopping = true;
    if (child && child.exitCode === null && child.signalCode === null) {
      const closed = new Promise((resolve) => child.once('close', resolve));
      child.kill('SIGTERM');
      const killer = setTimeout(() => child.kill('SIGKILL'), 15000);
      await Promise.race([closed, new Promise((resolve) => setTimeout(resolve, 20000))]);
      clearTimeout(killer);
    }
    release();
    process.exit(130);
  });
}

const d = await detect();

// Première observation de chaque nouveau HEAD: le délai d'attente du déploiement part de là, pas de la date du commit.
state.observed ??= {};
for (const c of d.changes) {
  const o = state.observed[c.repo];
  if (!o || o.head !== c.to) state.observed[c.repo] = { head: c.to, at: Date.now() };
  c.observedAt = state.observed[c.repo].at;
}
for (const repo of Object.keys(state.observed)) if (!d.changes.some((c) => c.repo === repo)) delete state.observed[repo];
saveState(STATE_FILE, state);

if (d.baseline) {
  state.heads = d.heads;
  saveState(STATE_FILE, state);
  log('Premier passage: HEAD actuels enregistrés comme point de référence (rien n’est testé sur l’existant).');
  if (!flag('nightly') && !flag('force')) process.exit(0);
}

if (flag('baseline')) {
  state.heads = d.heads;
  saveState(STATE_FILE, state);
  log('Point de référence mis à jour.');
  process.exit(0);
}

const nightlyPending = existsSync(PENDING_NIGHT_FILE) && readFileSync(PENDING_NIGHT_FILE, 'utf8').trim() === today;
const nightly = flag('nightly') || nightlyPending;
const hasChanges = d.changes.length > 0;
const dueNightly = nightly && state.lastNightlyDate !== today;
if (!hasChanges && !flag('force') && !dueNightly) {
  log('Rien de neuf depuis le dernier passage.');
  process.exit(0);
}

if (hasChanges && !flag('force')) {
  const wait = settleRemainingMinutes(d.changes, new Date(), SETTINGS.settleMin);
  if (wait > 0) {
    log(`Dernier commit trop récent: j’attends encore ~${wait} min que le déploiement ait eu lieu (prochain passage).`);
    process.exit(0);
  }
}

const runsToday = state.runsToday?.date === today ? state.runsToday.count : 0;
if (runsToday >= SETTINGS.maxRunsPerDay && !flag('force')) {
  log(`Plafond de ${SETTINGS.maxRunsPerDay} passages par jour atteint: les changements restent en attente (ils seront testés ensemble au prochain passage).`);
  process.exit(0);
}

// dev est-il debout ? (fronts, boîte mail; base et Redis seulement s'ils sont branchés)
// QA_NIGHTLY_SKIP_PREFLIGHT=1: réservé aux tests hors réseau (ni doctor ni seed).
const SKIP_PREFLIGHT = process.env.QA_NIGHTLY_SKIP_PREFLIGHT === '1';
const doctor = SKIP_PREFLIGHT ? { status: 0 } : spawnSync(process.execPath, [path.join(ROOT, 'harness', 'doctor.mjs'), '--env', 'dev'], { cwd: ROOT, encoding: 'utf8', timeout: 180000 });
if (doctor.status !== 0) {
  state.lastRun = { at: new Date().toISOString(), status: 'infra', detail: (doctor.stdout || doctor.stderr || '').split('\n').filter((l) => /ECHEC|KO|✗/i.test(l)).slice(0, 6).join(' | ') || 'doctor en échec' };
  saveState(STATE_FILE, state);
  log(`dev n’est pas prêt (doctor en échec): ${state.lastRun.detail}`);
  process.exit(2);
}

// Le seed (comptes atp-*, groupes, cours) doit exister; il est additif et idempotent: seulement quand sa version change.
const seedVersion = Number(readFileSync(path.join(ROOT, 'seed', 'data', 'manifest.yaml'), 'utf8').match(/^version:\s*(\d+)/m)?.[1]);
if (!SKIP_PREFLIGHT && state.seededVersion !== seedVersion) {
  log(`Seed v${seedVersion} à appliquer sur dev…`);
  const seed = spawnSync(process.execPath, [path.join(ROOT, 'seed', 'seed.mjs'), 'apply', '--env', 'dev'], { cwd: ROOT, encoding: 'utf8', timeout: 600000 });
  if (seed.status !== 0) {
    state.lastRun = { at: new Date().toISOString(), status: 'infra', detail: `seed en échec: ${(seed.stderr || seed.stdout || '').split('\n').slice(-3).join(' | ')}` };
    saveState(STATE_FILE, state);
    log(state.lastRun.detail);
    process.exit(2);
  }
  state.seededVersion = seedVersion;
  saveState(STATE_FILE, state);
}

const mode = hasChanges ? 'changes' : 'smoke';
const context = {
  date: today,
  mode,
  trigger: flag('force') ? 'manuel' : nightly ? 'nuit' : 'déploiement',
  maxActions: SETTINGS.maxActions,
  tickets: ticketsOf(d.changes),
  jira: { site: 'mairie-360.atlassian.net', cloudId: '9a49ace3-487c-44ea-8b7f-4fe97a4d7087', project: 'MAIR', access: 'lecture seule', tools: JIRA_TOOLS },
  changes: d.changes.map((c) => ({ repo: c.repo, from: c.from, to: c.to, fromMissing: c.fromMissing, truncated: c.truncated, commits: c.commits })),
  note: hasChanges ? undefined : 'Aucun changement depuis le dernier passage: joue seulement le smoke (volet 2), "changes" vaut [].',
};
const prompt = buildPrompt(readFileSync(path.join(ROOT, 'nightly', 'prompt.md'), 'utf8'), context);

if (flag('dry-run')) {
  console.log(`# Outils autorisés (hors lecture): mcp__playwright, mcp__playwright-2, mcp__qa-observer, ${JIRA_TOOLS.join(', ')}\n`);
  console.log(prompt);
  process.exit(0);
}

const startedMs = Date.now();
log(`Passage ${mode} lancé (${d.changes.length} dépôt(s) changé(s), modèle ${SETTINGS.model}, ${SETTINGS.timeoutMin} min max).`);

const claudeArgs = [
  '-p', '--output-format', 'json',
  '--model', SETTINGS.model,
  // Pas de --strict-mcp-config: les connecteurs du compte claude.ai (Atlassian) doivent rester joignables. Le .mcp.json du dépôt (navigateurs avec fenêtre)
  // ne doit pas se charger en plus: .mcp.nightly.json le remplace, et les serveurs de projet restent non approuvés.
  '--mcp-config', '.mcp.nightly.json', '--settings', JSON.stringify({ enableAllProjectMcpServers: false }),
  '--max-turns', String(SETTINGS.maxTurns),
  // L'agent n'agit que par le navigateur et les outils qa-observer (+ lecture de tickets Jira): ni shell, ni écriture de fichier, ni web,
  // ni JavaScript dans la page. En mode non interactif, tout outil absent de cette liste est refusé (donc aucune écriture dans Jira, Gmail, Drive…).
  '--allowedTools', 'mcp__playwright', 'mcp__playwright-2', 'mcp__qa-observer', 'Read', 'Glob', 'Grep', ...JIRA_TOOLS,
  '--disallowedTools', 'Bash', 'Write', 'Edit', 'NotebookEdit', 'WebFetch', 'WebSearch', 'mcp__playwright__browser_evaluate', 'mcp__playwright-2__browser_evaluate',
  // Même contournement par un autre outil: du JavaScript arbitraire exécuté par Playwright.
  'mcp__playwright__browser_run_code_unsafe', 'mcp__playwright-2__browser_run_code_unsafe',
];
child = spawn(process.env.QA_CLAUDE_BIN || 'claude', claudeArgs, {
  cwd: ROOT,
  env: { ...process.env, QA_ENV: 'dev', QA_MAX_ACTIONS: String(SETTINGS.maxActions) },
  stdio: ['pipe', 'pipe', 'pipe'],
});
let out = '';
let err = '';
child.stdout.on('data', (b) => { out += b; });
child.stderr.on('data', (b) => { err += b; });
child.stdin.end(prompt);
const timer = setTimeout(() => { log('Délai dépassé: arrêt de l’agent.'); child.kill('SIGTERM'); setTimeout(() => child.kill('SIGKILL'), 15000); }, SETTINGS.timeoutMin * 60000);
const exit = await new Promise((resolve) => { child.on('error', (e) => resolve({ error: e })); child.on('close', (code, signal) => resolve({ code, signal })); });
clearTimeout(timer);

// Le dernier nightly.json écrit pendant ce passage (outil nightly_result).
function findResult() {
  const dirs = existsSync(path.join(ROOT, 'reports')) ? readdirSync(path.join(ROOT, 'reports')) : [];
  return dirs
    .map((n) => path.join(ROOT, 'reports', n, 'nightly.json'))
    .filter((f) => existsSync(f) && statSync(f).mtimeMs >= startedMs - 1000)
    .sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs)[0];
}

let agent = {};
try { agent = JSON.parse(out); } catch { /* sortie non JSON: on garde le texte brut dans l'erreur */ }
const file = findResult();
let result = null;
let failure = null;
if (exit.error) failure = `claude introuvable ou non lançable: ${exit.error.message}`;
else if (!file) failure = `l’agent n’a pas enregistré de résultat (nightly_result)${agent.is_error ? `: ${String(agent.result).slice(0, 300)}` : ''}${exit.signal ? ` — arrêté par ${exit.signal}` : ''}`;
else {
  try {
    result = JSON.parse(readFileSync(file, 'utf8'));
    const problems = validateResult(result);
    if (problems.length) failure = `résultat invalide: ${problems.slice(0, 4).join('; ')}`;
  } catch (e) { failure = `résultat illisible: ${e.message}`; }
}

const finishedAt = new Date().toISOString();
const base = { startedAt: new Date(startedMs).toISOString(), finishedAt, trigger: context.trigger, mode, model: SETTINGS.model, turns: agent.num_turns ?? null };

if (failure) {
  state.attempts = (state.attempts ?? 0) + 1;
  const giveUp = state.attempts >= SETTINGS.maxAttempts;
  log(`Passage en échec technique (${state.attempts}/${SETTINGS.maxAttempts}): ${failure}${err ? ` | stderr: ${err.trim().split('\n').slice(-2).join(' | ')}` : ''}`);
  state.lastRun = { ...base, status: 'echec', detail: failure, overall: 'bloque' };
  if (giveUp) {
    // On n'insiste pas indéfiniment sur les mêmes commits: le résultat dit « bloqué » et le point de référence avance.
    state.heads = d.heads;
    state.attempts = 0;
    mkdirSync(RESULTS_DIR, { recursive: true });
    writeFileSync(path.join(RESULTS_DIR, `${today}-${Date.now()}.json`), `${JSON.stringify({ ...state.lastRun, changes: d.changes.map((c) => ({ repo: c.repo, to: c.to, commits: c.commits.length })) }, null, 2)}\n`);
  }
  state.runsToday = { date: today, count: runsToday + 1 };
  saveState(STATE_FILE, state);
  process.exit(3);
}

result.overall = computeOverall(result); // calculé ici, jamais pris tel quel dans ce qu'a écrit l'agent
mkdirSync(RESULTS_DIR, { recursive: true });
const saved = path.join(RESULTS_DIR, `${today}-${new Date().toISOString().slice(11, 16).replace(':', 'h')}.json`);
writeFileSync(saved, `${JSON.stringify({ ...base, ...result, tested: d.changes.map((c) => ({ repo: c.repo, from: c.from, to: c.to })) }, null, 2)}\n`);

state.heads = d.heads;
state.attempts = 0;
state.runsToday = { date: today, count: runsToday + 1 };
if (nightly) {
  state.lastNightlyDate = today;
  try { unlinkSync(PENDING_NIGHT_FILE); } catch { /* pas de demande en attente */ }
}
state.lastRun = { ...base, status: 'ok', overall: result.overall, result: path.relative(ROOT, saved) };
saveState(STATE_FILE, state);

log(`Passage terminé: ${result.overall}. Résultat: ${path.relative(ROOT, saved)}`);
console.log(result.summary);

// Branchement de la publication (artefact, Jira, e-mail…): une commande locale reçoit le chemin du résultat. Facultatif.
if (process.env.QA_PUBLISH_CMD) {
  const pub = spawnSync(process.env.QA_PUBLISH_CMD, [saved], { cwd: ROOT, shell: true, encoding: 'utf8', timeout: 600000 });
  log(pub.status === 0 ? 'Publication faite.' : `Publication en échec (code ${pub.status}): ${(pub.stderr || '').trim().split('\n').slice(-2).join(' | ')}`);
}
process.exit(0);
