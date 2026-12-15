#!/usr/bin/env node
/**
 * Le passage de nuit (nightly/), sans réseau ni modèle: détection des changements sur de faux dépôts git locaux,
 * classement des commits, délai de déploiement, verrou, validation du résultat, et le pilote de bout en bout avec un faux `claude`.
 * `node tests/nightly.test.mjs`.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  acquireLock, commitsBetween, computeOverall, diffHeads, parseCommit, remoteHeads, settleRemainingMinutes, ticketsOf, validateResult,
} from '../nightly/lib.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let failed = 0;
const check = (label, ok, detail = '') => { console.log(`  ${ok ? 'OK    ' : 'ECHEC '} ${label}${detail ? ` — ${detail}` : ''}`); if (!ok) failed += 1; };

const cfg = JSON.parse(readFileSync(path.join(ROOT, 'nightly', 'services.json'), 'utf8'));
check('services.json: six services suivis, sur main', cfg.services.length === 6 && cfg.branch === 'main' && cfg.services.every((s) => s.repo && s.image), cfg.services.map((s) => s.repo).join(', '));

// --- De faux dépôts git (un par service) -----------------------------------------------------------------------------
const tmp = mkdtempSync(path.join(tmpdir(), 'qa-nightly-test-'));
const gitIn = (dir, ...args) => execFileSync('git', args, { cwd: dir, encoding: 'utf8', env: { ...process.env, GIT_AUTHOR_NAME: 'T', GIT_AUTHOR_EMAIL: 't@example.com', GIT_COMMITTER_NAME: 'T', GIT_COMMITTER_EMAIL: 't@example.com' } }).trim();
const commit = (repo, subject, body = '', when = new Date()) => {
  const dir = path.join(tmp, repo);
  writeFileSync(path.join(dir, 'f.txt'), `${Math.random()}\n`);
  gitIn(dir, 'add', '.');
  const env = { ...process.env, GIT_AUTHOR_NAME: 'T', GIT_AUTHOR_EMAIL: 't@example.com', GIT_COMMITTER_NAME: 'T', GIT_COMMITTER_EMAIL: 't@example.com', GIT_AUTHOR_DATE: when.toISOString(), GIT_COMMITTER_DATE: when.toISOString() };
  execFileSync('git', ['commit', '-q', '-m', body ? `${subject}\n\n${body}` : subject], { cwd: dir, env });
  return gitIn(dir, 'rev-parse', 'HEAD');
};
for (const { repo } of cfg.services) {
  const dir = path.join(tmp, repo);
  mkdirSync(dir);
  gitIn(dir, 'init', '-q', '-b', 'main');
  gitIn(dir, 'config', 'uploadpack.allowFilter', 'true');
  gitIn(dir, 'config', 'uploadpack.allowAnySHA1InWant', 'true');
  commit(repo, 'chore: initial');
}
const base = `file://${tmp}`;

const heads0 = await remoteHeads(cfg, { base });
check('remoteHeads: un HEAD sha1 par service', Object.keys(heads0).length === 6 && Object.values(heads0).every((h) => /^[0-9a-f]{40}$/.test(h)));
check('diffHeads: sans référence, tout est nouveau; identique, rien', diffHeads(null, heads0).length === 6 && diffHeads(heads0, heads0).length === 0);

// Deux commits sur le BFF (un ticket, une PR), un sur le front
commit('Mairie360_BFF', 'feat(groups): MAIR-1500 Add a member to a group from the agent page (#41)', 'Refs MAIR-1501');
const bffTo = commit('Mairie360_BFF', 'ci: MAIR-1409 Run gates on every main push');
commit('Mairie360_Web_Service', 'fix(deps): update dependency react to v19.1');
const heads1 = await remoteHeads(cfg, { base });
const moved = diffHeads(heads0, heads1);
check('diffHeads: seuls les dépôts qui ont bougé', JSON.stringify(moved.map((m) => m.repo).sort()) === JSON.stringify(['Mairie360_BFF', 'Mairie360_Web_Service']), moved.map((m) => m.repo).join(', '));

const bff = moved.find((m) => m.repo === 'Mairie360_BFF');
const r = await commitsBetween('Mairie360_BFF', bff.from, bff.to, { base });
check('commitsBetween: les deux commits depuis le dernier passage, le plus récent d’abord', r.commits.length === 2 && r.commits[0].subject.startsWith('ci:') && r.to === bffTo, r.commits.map((c) => c.subject.slice(0, 20)).join(' | '));
const feat = r.commits[1];
check('commit: tickets MAIR du sujet et du corps, numéro de PR, type et portée', JSON.stringify(feat.tickets) === JSON.stringify(['MAIR-1500', 'MAIR-1501']) && feat.pr === 41 && feat.type === 'feat' && feat.scope === 'groups', JSON.stringify({ t: feat.tickets, pr: feat.pr }));
check('commit: visible pour un utilisateur ou non (indice)', feat.likelyUserVisible === true && r.commits[0].likelyUserVisible === false);
const unknown = await commitsBetween('Mairie360_BFF', '0'.repeat(40), bff.to, { base });
check('from hors historique: les derniers commits et fromMissing', unknown.fromMissing === true && unknown.commits.length >= 2);
const fresh = await commitsBetween('Mairie360_BFF', null, bff.to, { base });
check('sans from (dépôt nouvellement suivi): les derniers commits', fresh.fromMissing === false && fresh.commits.length === 3);

const tk = ticketsOf([r, { repo: 'Mairie360_Web_Service', commits: [{ tickets: ['MAIR-1500'] }] }]);
check('ticketsOf: tickets sans doublon, avec leurs dépôts, triés par numéro', JSON.stringify(tk.map((t) => t.key)) === JSON.stringify(['MAIR-1409', 'MAIR-1500', 'MAIR-1501']) && JSON.stringify(tk.find((t) => t.key === 'MAIR-1500').repos) === JSON.stringify(['Mairie360_BFF', 'Mairie360_Web_Service']), JSON.stringify(tk.map((t) => t.key)));

const classify = (s) => parseCommit(`${'a'.repeat(40)}\x1fT\x1f2026-12-15T00:00:00+01:00\x1f${s}\x1f`).likelyUserVisible;
check('classement: ci, test, docs, chore, refactor, deps, Update…, Merge → non visibles', ['ci: x', 'test: x', 'docs: x', 'chore: x', 'refactor(x): y', 'fix(deps): z', 'Update rust:1.100 Docker digest (#31)', 'Merge pull request #3'].every((s) => classify(s) === false));
check('classement: feat, fix, feat! → visibles', ['feat(x): y', 'fix: y', 'feat(api)!: y'].every((s) => classify(s) === true));

// --- Délai de déploiement ------------------------------------------------------------------------------------------------
const at = (minAgo) => ({ commits: [{ date: new Date(Date.now() - minAgo * 60000).toISOString() }] });
check('délai: un commit de 5 min attend encore ~15 min, un de 30 min peut être testé', settleRemainingMinutes([at(5)], new Date(), 20) >= 14 && settleRemainingMinutes([at(5)], new Date(), 20) <= 15 && settleRemainingMinutes([at(30)], new Date(), 20) === 0);
check('délai: c’est le commit le plus récent de tous les dépôts qui compte', settleRemainingMinutes([at(60), at(2)], new Date(), 20) > 0);

check('délai: il part de la première observation du HEAD, pas de la date du commit', settleRemainingMinutes([{ ...at(600), observedAt: Date.now() - 2 * 60000 }], new Date(), 20) > 0 && settleRemainingMinutes([{ ...at(1), observedAt: Date.now() - 30 * 60000 }], new Date(), 20) === 0);

// --- Verrou ----------------------------------------------------------------------------------------------------------------
const lockFile = path.join(tmp, 'lock', 'x.lock');
const rel = acquireLock(lockFile);
check('verrou: pris une fois, refusé la seconde', typeof rel === 'function' && acquireLock(lockFile) === null);
rel();
check('verrou: relâché, il se reprend', typeof acquireLock(lockFile) === 'function');
writeFileSync(lockFile, JSON.stringify({ pid: 2 ** 22 + 12345, since: Date.now() }));
check('verrou: d’un processus disparu, il est repris', typeof acquireLock(lockFile) === 'function');
writeFileSync(lockFile, JSON.stringify({ pid: process.pid, since: Date.now() - 5 * 3600 * 1000 }));
check('verrou: périmé au-delà de 4 h, même si le processus existe', typeof acquireLock(lockFile) === 'function');

writeFileSync(lockFile, '');
check('verrou: un fichier vide et récent (création en cours) n’est jamais repris', acquireLock(lockFile) === null);
const rel2 = (writeFileSync(lockFile, JSON.stringify({ pid: 2 ** 22 + 1, since: 1 })), acquireLock(lockFile));
writeFileSync(lockFile, JSON.stringify({ pid: process.pid, since: 42 }));
rel2();
check('verrou: une libération ne retire pas le verrou d’un autre', existsSync(lockFile));

// --- Résultat de l'agent -------------------------------------------------------------------------------------------------
const good = () => ({
  version: 1, date: '2026-12-15', env: 'dev', reportDir: 'reports/2026-12-15-dev-abcd', summary: 'Tout va bien.',
  changes: [{ id: 'MAIR-1500', title: 'Ajouter un membre à un groupe depuis la fiche', repos: ['Mairie360_BFF'], tickets: ['MAIR-1500'], verdict: 'fonctionne', reason: 'Joué.', evidence: 'journal 12' }],
  smoke: { verdict: 'fonctionne', features: ['F1', 'F18', 'F21', 'F38', 'F46', 'F53'].map((id) => ({ id, status: 'passé', note: '' })) },
  bugs: [],
});
check('validateResult: un résultat complet est valide', validateResult(good()).length === 0, validateResult(good()).join('; '));
const bad = (mut) => { const x = good(); mut(x); return validateResult(x).length > 0; };
check('validateResult: refuse verdict inconnu, ticket mal typé, smoke absent, bug sans étapes, env staging, date fausse', [
  (x) => { x.changes[0].verdict = 'ok'; }, (x) => { x.changes[0].tickets = 'MAIR-1'; }, (x) => { delete x.smoke; },
  (x) => { x.bugs = [{ title: 't', severity: 'Critique', steps: [], expected: 'a', observed: 'b' }]; }, (x) => { x.env = 'staging'; }, (x) => { x.date = '15/12/2026'; },
].every(bad));
check('validateResult: les six features du smoke sont exigées, une seule fois chacune', bad((x) => { x.smoke.features = [{ id: 'F1', status: 'passé' }]; }) && bad((x) => { x.smoke.features.push({ id: 'F1', status: 'passé' }); }) && bad((x) => { x.smoke.features[0].id = 'F2'; }) && !bad((x) => { x.smoke.features[5].status = 'non joué'; }));
check('validateResult: "non testable" est permis pour un changement, pas pour le smoke', !bad((x) => { x.changes[0].verdict = 'non testable'; }) && bad((x) => { x.smoke.verdict = 'non testable'; }));
const oc = (mut) => { const x = good(); mut(x); return computeOverall(x); };
check('computeOverall: ok si tout passe et rien de cassé', oc(() => {}) === 'ok');
check('computeOverall: attention pour une réserve, un bug, un changement introuvable', ['fonctionne avec réserves', 'introuvable ou non déployée'].every((v) => oc((x) => { x.changes[0].verdict = v; }) === 'attention') && oc((x) => { x.bugs = [{ title: 't', severity: 'Faible', steps: ['1'], expected: 'a', observed: 'b' }]; }) === 'attention');
check('computeOverall: attention si un changement ne fonctionne pas', oc((x) => { x.changes[0].verdict = 'ne fonctionne pas'; }) === 'attention');
check('computeOverall: bloqué si rien n’a pu être jugé', oc((x) => { x.changes[0].verdict = 'non concluant'; x.smoke.verdict = 'non concluant'; }) === 'bloque');

// --- Le pilote de bout en bout, avec un faux claude ----------------------------------------------------------------------
const state = path.join(tmp, 'state');
const fakeClaude = path.join(tmp, 'claude');
const reportDir = path.join(ROOT, 'reports', `zz-test-nightly-${process.pid}`);
const writeFake = (body) => { writeFileSync(fakeClaude, `#!/usr/bin/env node\n${body}\n`); chmodSync(fakeClaude, 0o755); };
const env = { ...process.env, QA_GIT_BASE: base, QA_NIGHTLY_STATE_DIR: state, QA_NIGHTLY_SKIP_PREFLIGHT: '1', QA_CLAUDE_BIN: fakeClaude, QA_DOTENV_DIR: tmp, QA_NIGHTLY_MAX_ATTEMPTS: '2', QA_ENV: '' };
delete env.QA_ENV;
delete env.QA_PUBLISH_CMD; // le test ne doit jamais atteindre le vrai hook de publication
const run = (...args) => spawnSync(process.execPath, [path.join(ROOT, 'nightly', 'run.mjs'), ...args], { cwd: ROOT, env, encoding: 'utf8', timeout: 120000 });
const stateOf = () => JSON.parse(readFileSync(path.join(state, 'nightly.json'), 'utf8'));

let p = run();
check('pilote: premier passage = point de référence, rien n’est testé', p.status === 0 && /point de référence/.test(p.stdout) && stateOf().heads.Auth_API === heads1.Auth_API, p.stderr.trim().slice(0, 200));
p = run();
check('pilote: rien de neuf, rien à faire', p.status === 0 && /Rien de neuf/.test(p.stdout));

commit('Auth_API', 'fix(auth): MAIR-1600 Keep the session open after a password change', '', new Date());
p = run();
check('pilote: un commit tout neuf attend le délai de déploiement', p.status === 0 && /trop récent/.test(p.stdout) && stateOf().heads.Auth_API !== (await remoteHeads(cfg, { base })).Auth_API);

p = run('--detect');
const detected = JSON.parse(p.stdout);
check('pilote --detect: montre le commit en attente', detected.changes.length === 1 && detected.changes[0].repo === 'Auth_API' && detected.changes[0].commits[0].tickets[0] === 'MAIR-1600');

p = run('--no-settle', '--dry-run');
check('pilote --dry-run: les consignes contiennent le commit et le format de sortie', /MAIR-1600/.test(p.stdout) && /nightly_result/.test(p.stdout) && /Passage de nuit/.test(p.stdout));
check('pilote --dry-run: tickets à lire, Jira en lecture seule, seuls getJiraIssue et la recherche autorisés', /"tickets": \[/.test(p.stdout) && /"access": "lecture seule"/.test(p.stdout) && /mcp__claude_ai_Atlassian_Rovo__getJiraIssue/.test(p.stdout) && !/createJiraIssue|editJiraIssue|transitionJiraIssue|addCommentToJiraIssue/.test(p.stdout.split('## Entrées de ce passage')[0].split('\n')[0]));

// Faux claude qui n'écrit aucun résultat: échec technique, le point de référence n'avance pas…
writeFake('process.stdin.resume(); process.stdin.on("end", () => { console.log(JSON.stringify({ is_error: true, result: "boum", num_turns: 3 })); });');
p = run('--no-settle');
check('pilote: pas de résultat → échec technique (code 3), la référence n’avance pas', p.status === 3 && stateOf().attempts === 1 && stateOf().heads.Auth_API !== (await remoteHeads(cfg, { base })).Auth_API, `${p.status} ${p.stdout.trim().slice(-120)}`);
// …et après le nombre maximal de tentatives, il abandonne ces commits et le dit
p = run('--no-settle');
check('pilote: au bout de 2 tentatives il abandonne ces commits (état « bloqué »)', p.status === 3 && stateOf().heads.Auth_API === (await remoteHeads(cfg, { base })).Auth_API && stateOf().lastRun.overall === 'bloque');

// Faux claude qui écrit un résultat valide
mkdirSync(reportDir, { recursive: true });
const okResult = { ...good(), reportDir: path.relative(ROOT, reportDir) };
writeFake(`const fs = require("node:fs"); process.stdin.resume(); process.stdin.on("end", () => { fs.writeFileSync(${JSON.stringify(path.join(reportDir, 'nightly.json'))}, ${JSON.stringify(JSON.stringify(okResult))}); console.log(JSON.stringify({ is_error: false, result: "ok", num_turns: 42 })); });`);
commit('Mairie360_API', 'feat(calendar): MAIR-1700 Show the week number', '', new Date(Date.now() - 3600 * 1000));
// Un commit vieux d'une heure mais vu à l'instant attend quand même: le délai part de l'observation du HEAD.
p = run();
check('pilote: un commit ancien mais poussé à l’instant attend le délai de déploiement', p.status === 0 && /trop récent/.test(p.stdout) && stateOf().observed?.Mairie360_API?.at > Date.now() - 120000);
{ const f = path.join(state, 'nightly.json'); const x = stateOf(); for (const o of Object.values(x.observed)) o.at -= 30 * 60000; writeFileSync(f, JSON.stringify(x)); }
p = run();
const st = stateOf();
check('pilote: résultat valide → passage terminé, référence avancée, verdict calculé', p.status === 0 && st.lastRun.status === 'ok' && st.lastRun.overall === 'ok' && st.heads.Mairie360_API === (await remoteHeads(cfg, { base })).Mairie360_API, `${p.status} ${p.stdout.trim().slice(-160)}`);
const saved = readdirSync(path.join(state, 'results')).map((f) => JSON.parse(readFileSync(path.join(state, 'results', f), 'utf8')));
const okSaved = saved.filter((x) => x.overall === 'ok');
check('pilote: le résultat est conservé avec ce qui a été testé', okSaved.length === 1 && okSaved[0].tested.some((t) => t.repo === 'Mairie360_API') && okSaved[0].model === 'claude-sonnet-5-5');

// Verrou occupé à l'heure du passage de nuit: la demande est gardée, un poll ordinaire la joue ensuite.
const busyLock = path.join(state, 'nightly.lock');
writeFileSync(busyLock, JSON.stringify({ pid: process.pid, since: Date.now() }));
p = run('--nightly');
check('pilote --nightly avec le verrou pris: demande mise en attente', p.status === 0 && /mis en attente/.test(p.stdout) && existsSync(path.join(state, 'nightly.pending')) && !stateOf().lastNightlyDate);
rmSync(busyLock);
p = run();
check('pilote: un poll ordinaire joue le smoke de nuit en attente', p.status === 0 && Boolean(stateOf().lastNightlyDate) && /Passage smoke/.test(p.stdout) && !existsSync(path.join(state, 'nightly.pending')));
p = run('--nightly');
check('pilote --nightly le même jour que le smoke: rien à faire', p.status === 0 && /Rien de neuf/.test(p.stdout));

rmSync(reportDir, { recursive: true, force: true });
rmSync(tmp, { recursive: true, force: true });
console.log(failed ? `\n${failed} échec(s).` : '\nTout est OK.');
process.exit(failed ? 1 : 0);
