#!/usr/bin/env node
/**
 * Le seed contre un faux Mairie360_BFF d'administration en mémoire, joint comme par le relais du front unique
 * (`/admin/...`, session cookie of the login page): création, idempotence, évolution (ajout), aucune suppression.
 * `node tests/seed.test.mjs` — aucun réseau, aucun staging.
 */
import http from 'node:http';
import { spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync, cpSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import YAML from 'yaml';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const db = {
  nextId: 100,
  roles: [{ id: 1, name: 'Admin' }, { id: 2, name: 'Maire' }, { id: 3, name: 'Responsable' }, { id: 4, name: 'User' }, { id: 5, name: 'Guest' }],
  users: [],
  groups: [],
  members: new Map(),
  courses: [],
  learners: new Map(),
};
// What the real BFF checks on a course creation (`admin_body.rs`): a new content is a link, a quiz or other, a link has an https URL.
const courseProblem = (b) => {
  if (!b.title?.trim() || typeof b.description !== 'string') return 'title/description';
  if (!b.details || !Array.isArray(b.details.chapters) || !b.details.title) return 'details';
  for (const ch of b.details.chapters) {
    if (!ch.id || !ch.title?.trim()) return 'chapter id/title';
    for (const c of ch.contents ?? []) {
      if (!c.id || !c.title?.trim() || !['link', 'quiz', 'other'].includes(c.type)) return `content type ${c.type}`;
      if (c.type === 'link' && !/^https:\/\/[^\s/]+/.test(c.href ?? '')) return 'href';
    }
  }
  return null;
};
let calls = [];
// What Login answers over https: the former shared cookies cleared (empty value), then its own host-only session.
const HOST_SESSION = {
  setCookie: [
    'accessToken=; Path=/; Max-Age=0; Domain=.example.com; Secure; HttpOnly; SameSite=strict',
    'refreshToken=; Path=/api; Max-Age=0; Domain=.example.com; Secure; HttpOnly; SameSite=strict',
    '__Host-accessToken=tok; Path=/; Max-Age=3599; Secure; HttpOnly; SameSite=strict',
    '__Secure-refreshToken=ref; Path=/api; Max-Age=2592000; Secure; HttpOnly; SameSite=strict',
  ],
  cookie: '__Host-accessToken=tok',
};
const PLAIN_SESSION = { setCookie: ['accessToken=tok; HttpOnly'], cookie: 'accessToken=tok' };
const CLEARED_SESSION = { setCookie: HOST_SESSION.setCookie.slice(0, 2), cookie: null };
let session = HOST_SESSION;

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  let body = '';
  for await (const c of req) body += c;
  const json = body ? JSON.parse(body) : {};
  const send = (status, data) => { res.writeHead(status, { 'content-type': 'application/json' }); res.end(data === undefined ? '' : JSON.stringify(data)); };
  calls.push(`${req.method} ${url.pathname}`);
  const p = url.pathname;
  let m;
  if (p === '/api/auth/login') { res.writeHead(200, { 'set-cookie': session.setCookie, 'content-type': 'application/json' }); return res.end('{}'); }
  // Le relais du front unique ignore Authorization: seule la session du cookie compte.
  if (req.headers.cookie !== session.cookie) return send(401, {});
  if (p === '/admin/roles' && req.method === 'GET') return send(200, { roles: db.roles });
  if (p === '/admin/roles' && req.method === 'POST') { db.roles.push({ id: ++db.nextId, name: json.name }); return send(201, {}); }
  if (p === '/admin/users' && req.method === 'GET') {
    const q = (url.searchParams.get('search') ?? '').toLowerCase();
    return send(200, { users: db.users.filter((u) => u.email.toLowerCase().includes(q)), page: 1, page_size: 20, total: 0, total_pages: 1 });
  }
  if (p === '/admin/users' && req.method === 'POST') {
    if (db.users.some((u) => u.email === json.email)) return send(409, {});
    if ((json.password ?? '').length < 12) return send(400, { error: 'password: 12 caractères minimum' });
    // Comme la base: un compte créé reçoit le rôle par défaut `Guest`.
    db.users.push({ id: ++db.nextId, email: json.email, first_name: json.first_name, last_name: json.last_name, roles: [{ id: 5, name: 'Guest' }] });
    return send(201, {});
  }
  if ((m = p.match(/^\/admin\/users\/(\d+)$/)) && req.method === 'PATCH') { Object.assign(db.users.find((u) => u.id === +m[1]), json); return send(200, {}); }
  if ((m = p.match(/^\/admin\/users\/(\d+)\/roles$/)) && req.method === 'POST') {
    const u = db.users.find((x) => x.id === +m[1]);
    const r = db.roles.find((x) => x.id === json.role_id);
    // Comme la base (un rôle par compte): le nouveau rôle remplace l'ancien.
    u.roles = [{ id: r.id, name: r.name }];
    return send(200, {});
  }
  if (p === '/admin/groups' && req.method === 'GET') return send(200, { groups: db.groups });
  if (p === '/admin/groups' && req.method === 'POST') { db.groups.push({ id: ++db.nextId, name: json.name, description: json.description, owner_id: 1 }); return send(201, {}); }
  if ((m = p.match(/^\/admin\/groups\/(\d+)\/users$/))) {
    const set = db.members.get(+m[1]) ?? new Set();
    if (req.method === 'GET') return send(200, { users: [...set].map((id) => ({ id })) });
    set.add(json.user_id); db.members.set(+m[1], set); return send(201, {});
  }
  // E-learning (merged BFF): the administrator sees every course of the catalogue.
  if (p === '/elearning/catalog' && req.method === 'GET') return send(200, { catalog: { courses: db.courses.map((c) => ({ id: String(c.id), title: c.title })) } });
  if (p === '/elearning/admin/courses' && req.method === 'POST') {
    const problem = courseProblem(json);
    if (problem) return send(400, { error: problem });
    const course = { id: ++db.nextId, title: json.title, body: json };
    db.courses.push(course);
    return send(201, { id: String(course.id), course: { id: String(course.id), title: json.title, description: json.description } });
  }
  if ((m = p.match(/^\/elearning\/admin\/courses\/(\d+)\/learners$/))) {
    if (!db.courses.some((c) => c.id === +m[1])) return send(404, {});
    const set = db.learners.get(+m[1]) ?? new Set();
    if (req.method === 'GET') return send(200, { courseId: m[1], learners: [...set].map((id) => ({ userId: id, status: 'not-started' })), total: set.size, limit: 200, offset: 0, nextOffset: null });
    if (!Array.isArray(json.userIds) || !json.userIds.every((id) => typeof id === 'string' && /^[1-9]\d{0,14}$/.test(id))) return send(400, { error: 'userIds' });
    const enrolled = json.userIds.filter((id) => !set.has(id));
    enrolled.forEach((id) => set.add(id)); db.learners.set(+m[1], set);
    return send(200, { courseId: m[1], enrolled, alreadyEnrolled: json.userIds.filter((id) => !enrolled.includes(id)), failed: [] });
  }
  return send(404, { path: p });
});
await new Promise((r) => server.listen(0, r));
const base = `http://127.0.0.1:${server.address().port}`;

// Copie du seed pour pouvoir l'« faire évoluer » sans toucher au vrai.
const tmp = mkdtempSync(path.join(tmpdir(), 'seed-'));
cpSync(path.join(ROOT, 'seed'), path.join(tmp, 'seed'), { recursive: true });
cpSync(path.join(ROOT, 'harness'), path.join(tmp, 'harness'), { recursive: true });
cpSync(path.join(ROOT, 'node_modules'), path.join(tmp, 'node_modules'), { recursive: true });
writeFileSync(path.join(tmp, 'package.json'), '{"type":"module"}');

const env = { ...process.env, QA_API_BASE: base, QA_ADMIN_EMAIL: 'a@b.c', QA_ADMIN_PASSWORD: 'x', QA_SEED_PASSWORD: 'Seed-Password-1', QA_MAILBOX: 'testeur@example.com', QA_DOMAIN: 'staging.mairie360-eip.fr' };
// Asynchrone: le faux BFF tourne dans ce processus, un spawnSync le figerait.
const seed = (...args) =>
  new Promise((resolve) => {
    calls = [];
    const child = spawn(process.execPath, [path.join(tmp, 'seed', 'seed.mjs'), ...args], { env });
    let out = '';
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (out += d));
    child.on('close', (code) => resolve({ out, code, writes: calls.filter((c) => !c.startsWith('GET') && !c.endsWith('/api/auth/login')).length }));
  });

let failed = 0;
const check = (label, ok, detail = '') => { console.log(`  ${ok ? 'OK    ' : 'ECHEC '} ${label}${detail ? ` — ${detail}` : ''}`); if (!ok) failed += 1; };

let r = await seed('plan');
check('cookie de session __Host-accessToken utilisé, cookie effacé ignoré', r.code === 0 && !/401/.test(r.out), r.out.split('\n').find((l) => /Error/.test(l)));
session = PLAIN_SESSION;
r = await seed('plan');
check('cookie accessToken sans préfixe toujours accepté', r.code === 0, r.out.split('\n').find((l) => /Error/.test(l)));
session = CLEARED_SESSION;
r = await seed('plan');
check('connexion sans session: arrêt avant tout appel au BFF', r.code !== 0 && /Connexion admin refusée/.test(r.out) && !calls.some((c) => c.includes('/admin/')));
session = HOST_SESSION;
r = await seed('plan');
check('plan: aucune écriture', r.code === 0 && r.writes === 0 && db.users.length === 0, r.out.split('\n').find((l) => l.startsWith('users')));
r = await seed('apply');
check('apply crée comptes, groupes, rôle', r.code === 0 && db.users.length === 23 && db.groups.length === 5 && db.roles.length === 6, `${db.users.length} comptes, ${db.groups.length} groupes`);
const rhRoles = db.users.find((u) => u.email.includes('seed-rh-1@') || u.email.includes('seed-rh-1'))?.roles.map((x) => x.name).sort().join(',');
check('un seul rôle par compte, celui du seed', rhRoles === 'Référent numérique' && db.users.every((u) => u.roles.length === 1), rhRoles);
check('alias de la boîte de test', db.users.every((u) => /^testeur\+seed-[a-z0-9-]+@example\.com$/.test(u.email)), db.users[0].email);
const FIRST_LEARNERS = ['atp-employe', 'atp-responsable', 'atp-maire'];
const DEDICATED_LEARNERS = [1, 2, 3, 4, 5].map((n) => `atp-apprenant-${n}`);
const idsOf = (keys) => keys.map((k) => String(db.users.find((u) => u.email.includes(`seed-${k}@`))?.id));
const atpIds = idsOf([...FIRST_LEARNERS, ...DEDICATED_LEARNERS]);
const demo = db.courses[0];
check('cours de démonstration [QA] créé une fois', db.courses.length === 1 && /^\[QA\] /.test(demo?.title ?? ''), demo?.title);
check('cours: chapitres et contenus que l’apprenant peut terminer', demo?.body.details.chapters.flatMap((ch) => ch.contents).length >= 2, `${demo?.body.details.chapters.length} chapitre(s)`);
check('cours: aucun lien hors de l’environnement', demo?.body.details.chapters.flatMap((ch) => ch.contents).every((c) => c.type !== 'link' && !c.href));
check('apprenants: les trois comptes ATP non administrateurs et les cinq apprenants dédiés', JSON.stringify([...(db.learners.get(demo?.id) ?? [])].sort()) === JSON.stringify(atpIds.sort()), [...(db.learners.get(demo?.id) ?? [])].join(','));
// MAIR-1514: in a flow mapping, an unquoted text is cut at its first comma and its end becomes an unknown key without a value.
const CONTENT_KEYS = ['title', 'type', 'description', 'duration', 'href', 'required'];
const cutContents = (yaml) => YAML.parse(yaml).items.flatMap((c) => c.chapters.flatMap((ch) => ch.contents)).filter((c) => Object.keys(c).some((k) => !CONTENT_KEYS.includes(k))).map((c) => c.title);
const coursesYaml = readFileSync(path.join(ROOT, 'seed/data/courses.yaml'), 'utf8');
check('MAIR-1514: aucune description de contenu coupée à une virgule', cutContents(coursesYaml).length === 0, cutContents(coursesYaml).join(', '));
check('MAIR-1514: une description sans guillemets serait détectée', cutContents(coursesYaml.replace(/description: "([^"]*,[^"]*)" \}/g, 'description: $1 }')).length > 0);
const sentDescriptions = demo?.body.details.chapters.flatMap((ch) => ch.contents).map((c) => c.description) ?? [];
check('MAIR-1514: descriptions envoyées entières au BFF', sentDescriptions.length > 0 && sentDescriptions.every((d) => d?.endsWith('.')), sentDescriptions.find((d) => !d?.endsWith('.')));
check('membres des groupes', [...db.members.values()].reduce((n, s) => n + s.size, 0) === 12, `${[...db.members.values()].reduce((n, s) => n + s.size, 0)} adhésions`);

const state = () => JSON.stringify({ u: db.users, g: db.groups, m: [...db.members].map(([k, v]) => [k, [...v]]), c: db.courses, l: [...db.learners].map(([k, v]) => [k, [...v]]) });
const before = state();
r = await seed('apply');
check('2e apply: idempotent (aucune écriture)', r.code === 0 && r.writes === 0, `${r.writes} écriture(s)`);
check('2e apply: état identique', before === state());

// A learner unenrolled by hand: enrolled again, in one write, and the course itself is never edited.
db.learners.get(demo.id).delete(atpIds[0]);
r = await seed('apply');
check('apprenant désinscrit: réinscrit en une écriture', r.code === 0 && r.writes === 1 && db.learners.get(demo.id).has(atpIds[0]) && db.courses.length === 1, `${r.writes} écriture(s)`);
check('cours existant jamais modifié', !calls.some((c) => /^(PATCH|DELETE) \/elearning/.test(c)));

// MAIR-1514: an instance seeded with version 4 (dev) has the course, with its cut description, and three learners who used it.
db.users = db.users.filter((u) => !/seed-atp-apprenant-/.test(u.email));
db.learners.set(demo.id, new Set(idsOf(FIRST_LEARNERS)));
demo.body.details.chapters[0].contents[0].description = 'Texte coupé';
const courseBefore = JSON.stringify(db.courses);
r = await seed('apply');
const nowEnrolled = [...db.learners.get(demo.id)];
check('MAIR-1514: cours déjà présent, les cinq apprenants dédiés sont créés et inscrits', r.code === 0 && idsOf(DEDICATED_LEARNERS).every((id) => nowEnrolled.includes(id)) && nowEnrolled.length === 8, `${nowEnrolled.length} inscrits`);
check('MAIR-1514: cours déjà présent laissé tel quel (texte coupé compris)', JSON.stringify(db.courses) === courseBefore);
r = await seed('apply');
check('MAIR-1514: apply suivant sans écriture', r.code === 0 && r.writes === 0, `${r.writes} écriture(s)`);

// Trace d'un run précédent + objet de l'agent: le seed n'y touche pas.
db.users.push({ id: 900, email: 'testeur+qa-ab12-visiteur@example.com', first_name: 'QA', last_name: 'Visiteur', roles: [] });
db.groups.push({ id: 901, name: 'Réunion [QA-ab12]', description: '', owner_id: 1 });
// Évolution du seed: un agent de plus, une dérive de nom.
const users = readFileSync(path.join(tmp, 'seed/data/users.yaml'), 'utf8') + "  - { key: urbanisme-2, first_name: Élodie, last_name: Roche, role: User }\n";
writeFileSync(path.join(tmp, 'seed/data/users.yaml'), users);
db.users.find((u) => u.email.includes('seed-maire@')).last_name = 'Modifié';
r = await seed('apply');
check('évolution: 1 compte ajouté, 1 nom corrigé', db.users.length === 23 + 1 + 1 && db.users.find((u) => u.email.includes('seed-maire@')).last_name === 'Marchand', `${db.users.length} comptes`);
check('traces des runs précédents intactes', db.users.some((u) => u.id === 900) && db.groups.some((g) => g.id === 901));
check('aucune suppression', !calls.some((c) => c.startsWith('DELETE')));

// Rôle changé à la main: le seed remet celui du fichier, une seule écriture, puis plus rien.
db.users.find((u) => u.email.includes('seed-maire@')).roles = [{ id: 4, name: 'User' }];
r = await seed('apply');
check('rôle changé: remis à celui du seed', r.code === 0 && r.writes === 1 && db.users.find((u) => u.email.includes('seed-maire@')).roles[0].name === 'Maire', `${r.writes} écriture(s)`);
r = await seed('apply');
check('rôle remis: apply suivant sans écriture', r.code === 0 && r.writes === 0, `${r.writes} écriture(s)`);

// Ancienne forme `roles: [...]`: refusée avant toute écriture (la base remplaçait un rôle par l'autre à chaque apply).
const usersYaml = readFileSync(path.join(tmp, 'seed/data/users.yaml'), 'utf8');
writeFileSync(path.join(tmp, 'seed/data/users.yaml'), usersYaml + "  - { key: double-role, first_name: A, last_name: B, roles: [User, Guest] }\n");
r = await seed('apply');
check('`roles: [...]` refusé', r.code !== 0 && /un seul rôle/.test(r.out) && r.writes === 0, r.out.split('\n').find((l) => /roles/.test(l)));
writeFileSync(path.join(tmp, 'seed/data/users.yaml'), usersYaml);

// Plateforme fusionnée: tout passe par /admin/... du relais du front unique, plus rien par les routes /bff/ des anciens BFF.
r = await seed('apply');
check('routes du BFF fusionné seulement', calls.every((c) => / \/(admin\/|elearning\/|api\/auth\/login$)/.test(c)), calls.find((c) => !/ \/(admin\/|elearning\/|api\/auth\/login$)/.test(c)));
r = await seed('apply', '--reset-passwords');
check('--reset-passwords refusé (plus de route pour changer un mot de passe)', r.code !== 0 && /reset-passwords/.test(r.out) && calls.length === 0, r.out.trim().split('\n')[0]);

server.close();
rmSync(tmp, { recursive: true, force: true });
console.log(failed ? `\n${failed} échec(s)` : '\nTout est OK');
process.exit(failed ? 1 : 0);
