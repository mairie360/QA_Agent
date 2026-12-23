#!/usr/bin/env node
/**
 * Le plan de recette ATP (missions/atp/): toutes les features du plan, une seule fois, complètes, et aucun mot de passe
 * de production. `node tests/atp.test.mjs`, sans réseau.
 */
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import YAML from 'yaml';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIR = path.join(ROOT, 'missions', 'atp');
let failed = 0;
const check = (label, ok, detail = '') => { console.log(`  ${ok ? 'OK    ' : 'ECHEC '} ${label}${detail ? ` — ${detail}` : ''}`); if (!ok) failed += 1; };

const missions = readdirSync(DIR).filter((f) => /^\d\d-.+\.md$/.test(f)).sort();
check('six missions, une par module', missions.join(',') === '01-administration.md,02-dashboard.md,03-projets.md,04-calendrier.md,05-messagerie.md,06-elearning.md', missions.join(', '));

const blocks = missions.flatMap((f) => [...readFileSync(path.join(DIR, f), 'utf8').matchAll(/^### (F\d+) — [^\n]+\n([\s\S]*?)(?=^### |^## |(?![\s\S]))/gm)].map(([, id, body]) => ({ f, id, body })));
const ids = blocks.map((b) => b.id);
const expected = Array.from({ length: 55 }, (_, i) => `F${i + 1}`).filter((id) => id !== 'F24'); // F24 n'existe pas dans le plan
check('F1-F55 (sans F24), une fois chacune, dans l’ordre', JSON.stringify(ids) === JSON.stringify(expected), `${ids.length} features`);
const incomplete = blocks.filter((b) => !['**Objectif**', '**Prérequis**', '**Étapes**', '**Résultat attendu**'].every((k) => b.body.includes(k)) || !/^\s+1\. /m.test(b.body));
check('chaque feature a objectif, prérequis, étapes numérotées, résultat attendu', incomplete.length === 0, incomplete.map((b) => b.id).join(', '));

// Les mots de passe de production de l'onglet « Info & Access » ne doivent jamais arriver dans le dépôt.
const all = readdirSync(DIR).map((f) => readFileSync(path.join(DIR, f), 'utf8')).join('\n');
check('aucun mot de passe du plan', !/password_(employe|responsable|admin|maire)/i.test(all));

// Les comptes que le README fait correspondre existent dans le seed.
const seedUsers = YAML.parse(readFileSync(path.join(ROOT, 'seed', 'data', 'users.yaml'), 'utf8')).items;
const keys = new Set(seedUsers.map((u) => u.key));
const named = [...new Set([...readFileSync(path.join(DIR, 'README.md'), 'utf8').matchAll(/clé `(atp-[a-z]+)`/g)].map((m) => m[1]))];
check('comptes atp-* du README présents dans le seed', named.length === 4 && named.every((k) => keys.has(k)), named.join(', '));

// E-learning (F53-F55): the mission and the README name the demonstration course the seed creates, by its exact title.
const courseTitles = (YAML.parse(readFileSync(path.join(ROOT, 'seed', 'data', 'courses.yaml'), 'utf8')).items ?? []).map((c) => c.title);
const elearning = readFileSync(path.join(DIR, '06-elearning.md'), 'utf8');
const atpReadme = readFileSync(path.join(DIR, 'README.md'), 'utf8');
check('cours de démonstration du seed nommé dans 06-elearning.md et le README', courseTitles.length > 0 && courseTitles.some((t) => elearning.includes(t) && atpReadme.includes(t)), courseTitles.join(', '));

// MAIR-1514: each run uses up one learner of F53-F55. The seed holds several dedicated ones, enrolled, and the mission names them all.
const courseLearners = YAML.parse(readFileSync(path.join(ROOT, 'seed', 'data', 'courses.yaml'), 'utf8')).items.find((c) => elearning.includes(c.title))?.learners ?? [];
const dedicated = seedUsers.filter((u) => /^atp-apprenant-\d+$/.test(u.key));
check('MAIR-1514: au moins cinq apprenants dédiés, rôle User, inscrits au cours', dedicated.length >= 5 && dedicated.every((u) => u.role === 'User' && courseLearners.includes(u.key)), `${dedicated.length} apprenants`);
const range = `\`${dedicated[0]?.key}\` à \`${dedicated.at(-1)?.key}\``;
check('MAIR-1514: 06-elearning.md et le README nomment ces apprenants', elearning.includes(range) && atpReadme.includes(range), range);

console.log(failed ? `\n${failed} échec(s)` : '\nTout est OK');
process.exit(failed ? 1 : 0);
