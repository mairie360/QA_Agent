#!/usr/bin/env node
/**
 * Serveur MCP « qa-observer »: les outils de l'agent testeur qui ne sont PAS le navigateur.
 *  - cadre de la session: run_start, run_alias, journal, report_write
 *  - observation en lecture seule: db_*, redis_read, mail_wait
 *  - effets d'une session: snapshot, snapshot_diff
 * Aucun outil n'écrit dans l'application: les actions passent par l'interface web (Playwright MCP).
 * Transport stdio: Claude Code/Desktop, Codex CLI, Cursor, SDK Agents d'OpenAI…
 */
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { BUG_FIELDS, FEATURE_SECTIONS, MISSION_SECTIONS, alias, describeRun, journal, snapshot, snapshotDiff, startRun, writeReport, currentRun, restoreSessionEnv } from '../harness/run.mjs';
import { describe, query, tables } from '../harness/db.mjs';
import { redis } from '../harness/redis.mjs';
import { waitForMail } from '../harness/mail.mjs';
import { cfg, secretValues } from '../harness/config.mjs';
import { validateResult } from '../nightly/lib.mjs';
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { emailOf } from '../seed/drivers/users.mjs';

const server = new McpServer({ name: 'qa-observer', version: '1.0.0' });

const text = (value) => ({ content: [{ type: 'text', text: typeof value === 'string' ? value : JSON.stringify(value, null, 2) }] });
const fail = (e) => ({ isError: true, content: [{ type: 'text', text: String(e?.message ?? e) }] });
const safe = (fn) => async (args) => {
  try { return text(await fn(args)); } catch (e) { return fail(e); }
};
// Outils qui lisent la configuration de l'environnement: d'abord celui de la session en cours.
const inSession = (fn) => safe((args) => { restoreSessionEnv(); return fn(args); });

server.registerTool(
  'run_start',
  {
    description: 'À appeler EN PREMIER. Ouvre une session de test sur un environnement (staging, dev ou local): crée l’identifiant, le marqueur [QA-xxxx] à mettre dans tout ce que tu crées, le journal, et donne la date du jour (pour les dates relatives), les URL des fronts et les sections attendues du rapport. Deux modes: « mission » (persona + mission écrites dans le dépôt) et « feature » (un développeur te décrit une fonctionnalité à vérifier; persona facultative, tu choisis les profils nécessaires).',
    inputSchema: {
      mode: z.enum(['mission', 'feature']).optional().describe('mission (défaut) ou feature'),
      env: z.enum(['staging', 'dev', 'local']).optional().describe('Environnement cible (staging, dev, ou local = stack docker compose de la machine du développeur); sinon celui par défaut du serveur'),
      persona: z.string().optional().describe('Mode mission: nom de la persona jouée'),
      mission: z.string().optional().describe('Mode mission: la mission en une phrase'),
      feature: z.string().optional().describe('Mode feature: la fonctionnalité à vérifier, telle que le développeur l’a décrite'),
      behavior: z.string().optional().describe('Trait de comportement (pressé, hésitant, lit peu…)'),
    },
  },
  safe((a) => describeRun(startRun(a))),
);

server.registerTool(
  'run_alias',
  {
    description: 'Adresse e-mail unique pour un compte que tu crées dans cette session (alias de la vraie boîte de test, les e-mails arrivent bien). Un compte supprimé reste archivé: ne réutilise jamais une adresse.',
    inputSchema: { label: z.string().describe('Court libellé: nouvel-arrivant, invite-1…') },
  },
  safe(({ label }) => alias(label)),
);

server.registerTool(
  'seed_account',
  {
    description: 'Identifiants d’un compte du seed sur l’environnement de la session: « admin » pour l’administrateur de base, ou la clé d’une persona (ex. accueil-1, rh-resp, nouvel-arrivant, voir seed/data/users.yaml). Ne recopie jamais ces identifiants dans le journal ni le rapport. Si la connexion échoue (mot de passe changé par un run précédent), c’est à toi de t’en sortir par l’interface: « Mot de passe oublié ? » sur la page de connexion, lien lu avec mail_wait, puis note-le comme friction/donnée. L’écran d’administration ne permet pas de changer le mot de passe d’un compte.',
    inputSchema: { key: z.string() },
  },
  inSession(({ key }) => (key === 'admin'
    ? { email: cfg.adminEmail, password: cfg.adminPassword }
    : { email: emailOf(key), password: cfg.seedPassword, note: 'Compte du seed: première connexion = changement de mot de passe forcé, sauf si un run précédent l’a déjà fait.' })),
);

server.registerTool(
  'journal',
  {
    description: 'Note ce que tu fais et ce que tu constates. kind: action (chaque action sur l’interface), observation (ce que tu vois), friction (gêne d’usage), bug (erreur, incohérence), data (objet créé/modifié/supprimé, avec son nom exact), note. Appelle-le après CHAQUE action; le rapport final s’appuie dessus.',
    inputSchema: {
      kind: z.enum(['action', 'observation', 'friction', 'bug', 'data', 'note']),
      text: z.string().describe('Ce que tu as fait/vu, en une ou deux phrases'),
      evidence: z.string().optional().describe('Preuve: chemin de capture, URL, extrait de message d’erreur'),
    },
  },
  safe(journal),
);

server.registerTool(
  'db_tables',
  { description: 'Observation (lecture seule): liste des tables et vues de la base de l’environnement de la session.', inputSchema: {} },
  inSession(() => tables()),
);

server.registerTool(
  'db_describe',
  { description: 'Observation (lecture seule): colonnes d’une table.', inputSchema: { table: z.string() } },
  inSession(({ table }) => describe(table)),
);

server.registerTool(
  'db_query',
  {
    description: 'Observation (lecture seule): une requête SELECT sur la base de l’environnement de la session, pour vérifier ce qui s’est vraiment passé derrière l’écran. Une seule instruction, 200 lignes maximum, colonnes secrètes masquées. N’essaie pas de modifier quoi que ce soit.',
    inputSchema: { sql: z.string() },
  },
  inSession(({ sql }) => query(sql)),
);

server.registerTool(
  'redis_read',
  {
    description: 'Observation (lecture seule) de Redis: exists | ttl | get | scan. Ex. revoked:<sid> pour vérifier une révocation de session.',
    inputSchema: { command: z.enum(['exists', 'ttl', 'get', 'scan']), key: z.string().describe('Clé, ou motif pour scan') },
  },
  inSession(({ command, key }) => redis(command, key)),
);

server.registerTool(
  'mail_wait',
  {
    description: 'Attend un e-mail réellement envoyé par l’environnement de la session à une adresse (Resend sur staging/dev, Mailpit en local) et renvoie sujet, expéditeur, liens, extrait de texte et statut de remise (delivered, bounced…).',
    inputSchema: {
      to: z.string().describe('Adresse destinataire exacte (utilise celle de run_alias)'),
      subject: z.string().optional().describe('Expression régulière sur le sujet'),
      after: z.string().optional().describe('Date ISO: ignorer les e-mails plus anciens'),
      timeout_s: z.number().int().min(5).max(180).optional(),
    },
  },
  inSession(({ to, subject, after, timeout_s }) => waitForMail({ to, subject, after, timeoutS: timeout_s ?? 90 })),
);

server.registerTool(
  'snapshot',
  {
    description: 'Fige l’état de ce qui concerne ta mission (résultats de requêtes SELECT) sous un nom, par ex. « avant » puis « après ». Sert à vérifier les EFFETS de la session (+1 réunion, −1 invité) sans présumer de l’état de départ, qui est inconnu.',
    inputSchema: {
      label: z.string().regex(/^[a-z0-9-]+$/),
      queries: z.array(z.object({ name: z.string(), sql: z.string() })).min(1).max(10),
    },
  },
  safe(async ({ label, queries }) => {
    const results = {};
    for (const q of queries) results[q.name] = await query(q.sql);
    return { saved: snapshot(label, results), counts: Object.fromEntries(Object.entries(results).map(([k, v]) => [k, v.length])) };
  }),
);

server.registerTool(
  'snapshot_diff',
  {
    description: 'Compare deux instantanés: pour chaque requête, lignes ajoutées, retirées, nombre inchangé. L’écart doit correspondre à la liste de données de la mission, ni plus ni moins.',
    inputSchema: { before: z.string(), after: z.string() },
  },
  safe(({ before, after }) => snapshotDiff(before, after)),
);

server.registerTool(
  'report_write',
  {
    description: `À appeler EN DERNIER: enregistre ton compte rendu de session (Markdown). Sections de niveau 2 (##) obligatoires — mode mission: ${MISSION_SECTIONS.join(' ; ')} — mode feature: ${FEATURE_SECTIONS.join(' ; ')}. Chaque affirmation renvoie à une ligne du journal, une capture ou une requête. Ce qui n’a pas été vérifié est écrit « non vérifié ». Dans « Bugs et incohérences », un « ### <titre> (gravité) » par bug avec ${BUG_FIELDS.map((f) => `**${f}**`).join(', ')}; sans bug, écrire « Aucun bug constaté. ». À l’enregistrement, les secrets connus de l’environnement (mots de passe, clés, jetons) sont remplacés par « [secret retiré] » dans les fichiers texte de reports/captures/ et du dossier de la session (scrubbed: nombre de fichiers et de remplacements).`,
    inputSchema: { markdown: z.string().min(200) },
  },
  safe(({ markdown }) => writeReport(markdown)),
);

server.registerTool(
  'nightly_result',
  {
    description: 'Passage de nuit seulement (nightly/prompt.md): enregistre le résultat structuré du passage dans le dossier de la session (nightly.json), APRÈS report_write. Refusé avec la liste des problèmes si le format n’est pas respecté ou si une valeur secrète de l’environnement s’y trouve: corrige et réessaie.',
    inputSchema: { result: z.record(z.string(), z.unknown()).describe('Objet au format décrit dans nightly/prompt.md (version, date, env, reportDir, summary, changes, smoke, bugs)') },
  },
  safe(({ result }) => {
    const run = currentRun();
    const problems = validateResult(result);
    const body = JSON.stringify(result, null, 2);
    // Les chaînes sont contrôlées avant la sérialisation: JSON échappe `"` et `\`, ce qui masquerait un mot de passe qui en contient.
    const strings = [];
    (function walk(x) { if (typeof x === 'string') strings.push(x); else if (x && typeof x === 'object') Object.entries(x).forEach(([k, v]) => { strings.push(k); walk(v); }); })(result);
    if (secretValues().some((v) => v && (body.includes(v) || strings.some((s) => s.includes(v))))) problems.push('le résultat contient une valeur secrète de l’environnement: retire-la');
    if (problems.length) return { ok: false, problems };
    const file = path.join(run.dir, 'nightly.json');
    writeFileSync(file, `${body}\n`);
    return { ok: true, path: path.relative(process.cwd(), file) };
  }),
);

server.registerTool(
  'run_status',
  { description: 'État de la session en cours (actions faites, budget restant, dossier du rapport).', inputSchema: {} },
  safe(() => {
    const run = currentRun();
    return { runId: run.runId, marker: run.marker, env: run.env, mode: run.mode, actions: run.actions, remaining: run.maxActions - run.actions, reportDir: run.dir };
  }),
);

await server.connect(new StdioServerTransport());
