/**
 * Client d'administration RÉSERVÉ AU SEED (hors agent).
 * L'agent testeur n'appelle jamais le BFF ni l'API: il passe par l'interface web. Le seed, lui, prépare le terrain
 * par les routes d'administration de Mairie360_BFF, donc avec les vraies règles métier (hash, validation).
 * Il passe par le relais du front unique, comme le navigateur: `https://app.<domaine>/admin/...` (comptes, rôles, groupes)
 * et `/elearning/...` (catalogue, cours, apprenants), cookie de session de la page de connexion
 * (le relais ignore l'en-tête Authorization).
 */
import { SEED_FRONT, cfg, frontUrl } from './config.mjs';

// The session cookie of Login: host-only `__Host-accessToken` over https, `accessToken` otherwise. Login also clears the
// former shared `accessToken` in the same answer (empty value): an empty cookie is never a session.
const SESSION_COOKIES = ['__Host-accessToken', 'accessToken'];

let sessionCookie;

// Test hors réseau (tests/seed.test.mjs): base de substitution, jamais utilisée en vrai.
const base = (front) => process.env.QA_API_BASE || frontUrl(front);

async function adminCookie() {
  if (sessionCookie) return sessionCookie;
  const origin = base('login');
  const res = await fetch(`${origin}/api/auth/login`, {
    method: 'POST',
    // La route de connexion du front n'accepte que sa propre page: on reproduit les en-têtes du navigateur.
    headers: { 'content-type': 'application/json', origin, 'sec-fetch-site': 'same-origin' },
    body: JSON.stringify({ email: cfg.adminEmail, password: cfg.adminPassword }),
    redirect: 'manual',
  });
  const cookies = (res.headers.getSetCookie?.() ?? []).map((l) => l.split(';')[0]);
  const cookie = SESSION_COOKIES.map((name) => cookies.find((c) => c.startsWith(`${name}=`) && c.length > name.length + 1)).find(Boolean);
  if (res.status !== 200 || !cookie) throw new Error(`Connexion admin refusée (HTTP ${res.status}). Vérifier QA_ADMIN_EMAIL / QA_ADMIN_PASSWORD.`);
  sessionCookie = cookie;
  return sessionCookie;
}

export async function admin(method, path, body) {
  const origin = base(SEED_FRONT);
  const res = await fetch(`${origin}${path}`, {
    method,
    headers: { cookie: await adminCookie(), origin, 'sec-fetch-site': 'same-origin', ...(body ? { 'content-type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  return { status: res.status, data };
}

export async function must(method, path, body, ok = [200, 201, 204]) {
  const res = await admin(method, path, body);
  if (!ok.includes(res.status)) throw new Error(`${method} ${path} -> ${res.status} ${JSON.stringify(res.data)?.slice(0, 200)}`);
  return res.data;
}

export async function findUserByEmail(email) {
  const data = await must('GET', `/admin/users?search=${encodeURIComponent(email)}&page_size=20`, undefined, [200]);
  return (data.users ?? []).find((u) => u.email.toLowerCase() === email.toLowerCase());
}
