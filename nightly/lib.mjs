/**
 * Mode nocturne: ce qui est testable sans réseau ni modèle (détection des changements poussés sur main,
 * verrou, validation du résultat de l'agent). Le pilote est run.mjs; les tests sont tests/nightly.test.mjs.
 */
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { existsSync, linkSync, readFileSync, statSync, unlinkSync, writeFileSync, renameSync, mkdirSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

const exec = promisify(execFile);

export const MAIR_KEY = /\bMAIR-\d+\b/g;
export const VERDICTS = ['fonctionne', 'fonctionne avec réserves', 'ne fonctionne pas', 'introuvable ou non déployée', 'non concluant', 'non testable'];
export const SEVERITIES = ['Critique', 'Élevée', 'Moyenne', 'Faible'];
export const SMOKE_FEATURES = ['F1', 'F18', 'F21', 'F38', 'F46', 'F53'];
export const FEATURE_STATUSES = ['passé', 'échoué', 'bloqué', 'non joué'];
export const OVERALL = ['ok', 'attention', 'bloque'];

/** URL de base des dépôts. `QA_GIT_BASE` sert aux tests; un `GITHUB_TOKEN` n'est ajouté qu'à une URL github.com. */
export function gitBase(env = process.env) {
  if (env.QA_GIT_BASE) return env.QA_GIT_BASE.replace(/\/+$/, '');
  const org = env.QA_GIT_ORG || 'mairie360';
  return env.GITHUB_TOKEN ? `https://x-access-token:${env.GITHUB_TOKEN}@github.com/${org}` : `https://github.com/${org}`;
}

/** Une erreur git ne doit jamais afficher un jeton. */
const scrubToken = (text, env = process.env) => (env.GITHUB_TOKEN ? String(text).split(env.GITHUB_TOKEN).join('[jeton retiré]') : String(text));

async function git(args, opts = {}) {
  try {
    return await exec('git', args, { timeout: 300000, maxBuffer: 16 * 1024 * 1024, ...opts });
  } catch (e) {
    throw new Error(scrubToken(`git ${args[0]} a échoué: ${e.stderr || e.message}`).trim());
  }
}

/** HEAD de la branche de chaque service suivi. */
export async function remoteHeads(cfg, { base = gitBase() } = {}) {
  const heads = {};
  for (const s of cfg.services) {
    const { stdout } = await git(['ls-remote', `${base}/${s.repo}`, `refs/heads/${cfg.branch}`], { timeout: 60000 });
    const sha = stdout.split(/\s+/)[0];
    if (!/^[0-9a-f]{40}$/.test(sha)) throw new Error(`HEAD de ${s.repo}@${cfg.branch} introuvable`);
    heads[s.repo] = sha;
  }
  return heads;
}

/** Dépôts dont le HEAD a bougé depuis le dernier passage testé. Un dépôt nouvellement suivi compte comme changé (from = null). */
export function diffHeads(previous, current) {
  return Object.entries(current)
    .filter(([repo, sha]) => previous?.[repo] !== sha)
    .map(([repo, to]) => ({ repo, from: previous?.[repo] ?? null, to }));
}

const CONVENTIONAL = /^(\w+)(?:\(([^)]+)\))?(!)?:\s*(.*)$/;
const NOT_VISIBLE_TYPES = new Set(['chore', 'ci', 'docs', 'test', 'build', 'style', 'refactor', 'perf']);

/** Lit un enregistrement `git log` (voir FORMAT) en commit exploitable par l'agent. */
export function parseCommit(record) {
  const [sha, author, date, subject, body = ''] = record.split('\x1f');
  const m = subject.match(CONVENTIONAL);
  const type = m?.[1] ?? null;
  const scope = m?.[2] ?? null;
  const tickets = [...new Set(`${subject}\n${body}`.match(MAIR_KEY) ?? [])];
  const pr = subject.match(/\(#(\d+)\)\s*$/)?.[1] ?? null;
  // Indice seulement: l'agent décide, une dépendance mise à jour peut aussi casser l'écran.
  const likelyUserVisible = !(type && NOT_VISIBLE_TYPES.has(type)) && scope !== 'deps' && !/^(Merge|Update|Bump|Pin|Configure|Migrate) /.test(subject);
  return { sha, author, date, subject, type, scope, tickets, pr: pr ? Number(pr) : null, likelyUserVisible };
}

const FORMAT = '%H%x1f%an%x1f%aI%x1f%s%x1f%b%x1e';

/** Commits entre deux HEAD d'un dépôt (clone partiel, sans les fichiers). Sans `from` ou si `from` est hors historique: les 20 derniers. */
export async function commitsBetween(repo, from, to, { base = gitBase(), branch = 'main', depth = 200, limit = 40 } = {}) {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'qa-nightly-'));
  try {
    await git(['clone', '--bare', '--quiet', '--no-tags', '--single-branch', '--branch', branch, '--depth', String(depth), '--filter=blob:none', `${base}/${repo}`, dir]);
    const has = async (sha) => git(['--git-dir', dir, 'cat-file', '-e', `${sha}^{commit}`]).then(() => true, () => false);
    const head = (await has(to)) ? to : 'HEAD'; // la branche a pu avancer entre ls-remote et le clone
    const fromKnown = from && (await has(from));
    const range = fromKnown ? [`${from}..${head}`] : [head];
    const { stdout } = await git(['--git-dir', dir, 'log', ...range, '-n', String(fromKnown ? limit : Math.min(limit, 20)), `--format=${FORMAT}`]);
    const resolved = (await git(['--git-dir', dir, 'rev-parse', head])).stdout.trim();
    const commits = stdout.split('\x1e').map((r) => r.replace(/^\n/, '')).filter((r) => r.trim()).map(parseCommit);
    return { repo, from, to: resolved, commits, fromMissing: Boolean(from) && !fromKnown, truncated: commits.length >= limit };
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

/** Tickets MAIR cités par les commits de ce passage, sans doublon, avec les dépôts où ils apparaissent. */
export function ticketsOf(changes) {
  const byKey = new Map();
  for (const c of changes) for (const k of c.commits) for (const key of k.tickets) {
    const e = byKey.get(key) ?? { key, repos: new Set(), commits: 0 };
    e.repos.add(c.repo);
    e.commits += 1;
    byKey.set(key, e);
  }
  return [...byKey.values()].map((e) => ({ key: e.key, repos: [...e.repos].sort(), commits: e.commits })).sort((a, b) => Number(a.key.slice(5)) - Number(b.key.slice(5)));
}

/** Minutes à attendre avant de tester: le dernier commit doit avoir laissé le temps à l'image de se construire et de se déployer. */
export function settleRemainingMinutes(changes, now = new Date(), settleMin = 20) {
  // `observedAt` (ms): première fois que le pilote a vu ce HEAD. La date du commit ne dit pas quand il a été poussé
  // (un commit d'hier poussé maintenant n'a pas encore été déployé); elle ne sert que si aucune observation n'est connue.
  const times = changes.flatMap((c) => (Number.isFinite(c.observedAt) ? [c.observedAt] : c.commits.map((k) => Date.parse(k.date)))).filter(Number.isFinite);
  if (!times.length) return 0;
  const ageMin = (now.getTime() - Math.max(...times)) / 60000;
  return Math.max(0, Math.ceil(settleMin - ageMin));
}

export const emptyState = () => ({ version: 1, heads: null, lastRun: null, attempts: 0, seededVersion: null, lastNightlyDate: null });

export function loadState(file) {
  if (!existsSync(file)) return emptyState();
  try {
    return { ...emptyState(), ...JSON.parse(readFileSync(file, 'utf8')) };
  } catch {
    throw new Error(`État illisible: ${file} (le supprimer repart d'un nouveau point de référence)`);
  }
}

export function saveState(file, state) {
  mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.tmp`;
  writeFileSync(tmp, `${JSON.stringify(state, null, 2)}\n`);
  renameSync(tmp, file);
}

/**
 * Verrou à fichier: une seule session à la fois (la machine de dev n'a pas de marge). Rend `release`, ou null si une session tourne.
 * Le fichier est créé complet d'un coup (écriture d'un fichier temporaire puis `link`, atomique): jamais de verrou vide visible.
 * Reprise d'un verrou périmé: déplacement atomique du fichier, puis contrôle que c'est bien celui qu'on avait lu.
 */
export function acquireLock(file, { staleMs = 4 * 3600 * 1000, now = Date.now() } = {}) {
  mkdirSync(path.dirname(file), { recursive: true });
  const mine = JSON.stringify({ pid: process.pid, since: now });
  const tmp = `${file}.${process.pid}.tmp`;
  const alive = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };
  const release = () => {
    try { if (readFileSync(file, 'utf8') === mine) unlinkSync(file); } catch { /* déjà retiré, ou repris par un autre */ }
  };
  try {
    writeFileSync(tmp, mine);
    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        linkSync(tmp, file);
        return release;
      } catch (e) {
        if (e.code !== 'EEXIST') throw e;
      }
      let raw;
      try { raw = readFileSync(file, 'utf8'); } catch (e) {
        if (e.code === 'ENOENT') continue; // libéré entre-temps: on réessaie
        return null; // lecture incertaine: on ne reprend jamais
      }
      let holder = null;
      try { holder = JSON.parse(raw); } catch { /* illisible */ }
      let stale;
      if (holder?.pid) stale = !alive(holder.pid) || now - (holder.since ?? 0) >= staleMs;
      else { try { stale = now - statSync(file).mtimeMs >= staleMs; } catch { stale = false; } } // contenu illisible: seulement s'il est vieux
      if (!stale) return null;
      const aside = `${file}.stale-${process.pid}`;
      try { renameSync(file, aside); } catch { continue; } // un autre l'a repris
      let moved = null;
      try { moved = readFileSync(aside, 'utf8'); } catch { /* ignoré */ }
      if (moved !== raw) { // ce n'était plus le verrou périmé lu: on le remet s'il n'y en a pas de nouveau
        try { linkSync(aside, file); } catch { /* un autre verrou existe déjà */ }
        try { unlinkSync(aside); } catch { /* ignoré */ }
        return null;
      }
      try { unlinkSync(aside); } catch { /* ignoré */ }
    }
    return null;
  } finally {
    try { unlinkSync(tmp); } catch { /* ignoré */ }
  }
}

const isStr = (v) => typeof v === 'string' && v.trim() !== '';
const isStrArray = (v) => Array.isArray(v) && v.every((x) => typeof x === 'string');

/** Problèmes d'un résultat `nightly.json` écrit par l'agent; liste vide = valide. */
export function validateResult(r) {
  const problems = [];
  const need = (ok, msg) => { if (!ok) problems.push(msg); };
  if (!r || typeof r !== 'object') return ['le résultat n’est pas un objet JSON'];
  need(r.version === 1, 'version: 1 attendue');
  need(/^\d{4}-\d{2}-\d{2}$/.test(r.date ?? ''), 'date AAAA-MM-JJ');
  need(r.env === 'dev', 'env: "dev" attendu');
  need(isStr(r.summary), 'summary (texte) manquant');
  need(isStr(r.reportDir), 'reportDir manquant');
  need(Array.isArray(r.changes), 'changes doit être un tableau');
  for (const [i, c] of (Array.isArray(r.changes) ? r.changes : []).entries()) {
    need(isStr(c?.id) && isStr(c?.title), `changes[${i}]: id et title`);
    need(isStrArray(c?.repos) && c.repos.length > 0, `changes[${i}]: repos`);
    need(isStrArray(c?.tickets), `changes[${i}]: tickets (tableau, éventuellement vide)`);
    need(VERDICTS.includes(c?.verdict), `changes[${i}]: verdict parmi ${VERDICTS.join(' | ')}`);
    need(isStr(c?.reason), `changes[${i}]: reason`);
  }
  const s = r.smoke;
  need(s && typeof s === 'object', 'smoke manquant');
  if (s && typeof s === 'object') {
    need(VERDICTS.filter((v) => v !== 'non testable').includes(s.verdict), 'smoke.verdict invalide');
    need(Array.isArray(s.features), 'smoke.features doit être un tableau');
    for (const [i, f] of (Array.isArray(s.features) ? s.features : []).entries()) {
      need(SMOKE_FEATURES.includes(f?.id) && FEATURE_STATUSES.includes(f?.status), `smoke.features[${i}]: id parmi ${SMOKE_FEATURES.join(' | ')} et status parmi ${FEATURE_STATUSES.join(' | ')}`);
    }
    const ids = (Array.isArray(s.features) ? s.features : []).map((f) => f?.id);
    for (const id of SMOKE_FEATURES) need(ids.filter((x) => x === id).length === 1, `smoke.features: exactement une entrée pour ${id} (« non joué » si le parcours n’a pas été couvert)`);
  }
  need(Array.isArray(r.bugs), 'bugs doit être un tableau');
  for (const [i, b] of (Array.isArray(r.bugs) ? r.bugs : []).entries()) {
    need(isStr(b?.title) && SEVERITIES.includes(b?.severity), `bugs[${i}]: title et severity parmi ${SEVERITIES.join(' | ')}`);
    need(isStrArray(b?.steps) && b.steps.length > 0, `bugs[${i}]: steps (étapes pour reproduire)`);
    need(isStr(b?.expected) && isStr(b?.observed), `bugs[${i}]: expected et observed`);
  }
  return problems;
}

/** Verdict d'ensemble calculé par le pilote, jamais pris tel quel dans ce que l'agent écrit. */
export function computeOverall(r) {
  const verdicts = [...r.changes.map((c) => c.verdict), r.smoke.verdict];
  if (verdicts.includes('non concluant') && !r.changes.some((c) => c.verdict === 'ne fonctionne pas')) {
    // Un passage où rien n'a pu être jugé n'est ni vert ni rouge.
    if (verdicts.every((v) => v === 'non concluant' || v === 'non testable')) return 'bloque';
  }
  const blocking = verdicts.includes('ne fonctionne pas') || r.bugs.some((b) => b.severity === 'Critique' || b.severity === 'Élevée');
  const reserved = verdicts.some((v) => ['fonctionne avec réserves', 'non concluant', 'introuvable ou non déployée'].includes(v)) || r.bugs.length > 0;
  return blocking || reserved ? 'attention' : 'ok';
}

/** Consignes de l'agent + les entrées de ce passage. */
export function buildPrompt(template, ctx) {
  return `${template.trim()}\n\n## Entrées de ce passage\n\n\`\`\`json\n${JSON.stringify(ctx, null, 2)}\n\`\`\`\n`;
}
