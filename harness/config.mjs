import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/**
 * Environnements cibles: staging, dev et local (la stack docker compose de local/). Jamais la production.
 * Les secrets de chaque environnement vivent dans .env.<env> (mots de passe de base, Redis, admin, seed);
 * .env porte ce qui est commun (boîte de test, clé Resend, environnement par défaut).
 */
export const PROFILES = {
  staging: { domain: 'staging.mairie360-eip.fr', kubeContext: 'staging', namespace: 'mairie360-staging', release: 'staging', dbName: 'mairie_db_staging', dbPort: 55432, redisPort: 55379, mail: 'resend', redisAuth: true },
  dev: { domain: 'dev.mairie360-eip.fr', kubeContext: 'dev', namespace: 'mairie360-dev', release: 'dev', dbName: 'mairie_db_dev', dbPort: 56432, redisPort: 56379, mail: 'resend', redisAuth: true },
  // Stack locale (local/docker-compose.yml): e-mails dans Mailpit, Redis sans compte, administrateur « modèle » de la migration.
  local: {
    domain: 'mairie360.localtest.me', kubeContext: null, namespace: null, release: null, dbName: 'mairie_db_local', dbPort: 57432, redisPort: 57379,
    mail: 'mailpit', mailpitUrl: 'http://127.0.0.1:58025', redisAuth: false,
    defaults: { QA_MAILBOX: 'qa@mairie360.local', QA_ADMIN_EMAIL: 'admin@example.invalid', QA_ADMIN_PASSWORD: 'password_template', QA_SEED_PASSWORD: 'Seed-Password-Local-1', QA_DB_USER: 'qa_readonly', QA_DB_PASSWORD: 'qa_readonly_local' },
  },
};

function parseDotenv(file) {
  const out = {};
  if (!existsSync(file)) return out;
  for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
    if (line.trimStart().startsWith('#')) continue;
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m) out[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2');
  }
  return out;
}

// QA_DOTENV_DIR: dossier des fichiers .env (tests hors réseau: un dossier vide, pour ne pas dépendre des secrets du poste).
const DOTENV_DIR = process.env.QA_DOTENV_DIR || ROOT;
const common = parseDotenv(path.join(DOTENV_DIR, '.env'));
const perEnv = Object.fromEntries(Object.keys(PROFILES).map((name) => [name, parseDotenv(path.join(DOTENV_DIR, `.env.${name}`))]));

let active = process.env.QA_ENV || common.QA_ENV || 'staging';
if (!PROFILES[active]) throw new Error(`QA_ENV=${active} inconnu (staging, dev ou local).`);

export const currentEnv = () => active;

/** Change d'environnement en cours de route (run_start, --env du seed). */
export function selectEnv(name) {
  if (!PROFILES[name]) throw new Error(`Environnement inconnu: ${name} (staging, dev ou local).`);
  active = name;
  return active;
}

// Ordre: variable du shell, .env.<env>, .env, valeur par défaut du profil (stack locale seulement), valeur de repli.
const val = (key, fallback) => {
  for (const v of [process.env[key], perEnv[active]?.[key], common[key], PROFILES[active].defaults?.[key]]) if (v !== undefined && v !== '') return v;
  return fallback;
};

/** Names of the variables whose value is a secret (passwords, API keys, tokens). */
export const SECRET_KEY = /(PASSWORD|_KEY|TOKEN|SECRET)$/;
/** Shorter values are not scrubbed: they would match ordinary text. */
export const MIN_SECRET_LENGTH = 6;

/**
 * Values of every secret variable of the active environment (shell, .env.<env>, .env, profile defaults), to scrub
 * them from the files a session leaves behind. Empty and very short values are skipped. Never log the result.
 */
export function secretValues() {
  const values = new Set();
  for (const source of [process.env, perEnv[active], common, PROFILES[active].defaults ?? {}]) {
    for (const [key, value] of Object.entries(source ?? {})) {
      if (SECRET_KEY.test(key) && typeof value === 'string' && value.length >= MIN_SECRET_LENGTH) values.add(value);
    }
  }
  return [...values];
}

export function need(key) {
  const value = val(key);
  if (!value) throw new Error(`Variable ${key} manquante pour l’environnement ${active} (voir .env.example, .env.${active})`);
  return value;
}

/**
 * Les deux fronts de la plateforme fusionnée: `login` (connexion, Auth_API) et `app` (front unique, une section par
 * module: administration, projets, calendrier, messagerie, e-learning, parametres). Les hôtes des anciens fronts
 * (dashboard., admin., …) ne servent plus qu'une redirection vers `app`.
 */
export const FRONTS = ['login', 'app'];

/** Le front dont le relais (`/<chemin du contrat du BFF>`) sert au seed: le front unique. */
export const SEED_FRONT = 'app';

export const cfg = {
  get env() { return active; },
  get profile() { return PROFILES[active]; },
  get domain() {
    const domain = val('QA_DOMAIN', PROFILES[active].domain);
    // Garde-fou: jamais autre chose que staging/dev ou la stack locale.
    if (!/^(staging|dev)\.|(^|\.)localtest\.me$|(^|\.)localhost$/.test(domain) && val('QA_ALLOW_ANY_ENV') !== 'true') {
      throw new Error(`QA_DOMAIN=${domain} n'est pas un environnement staging/dev/local: refus.`);
    }
    return domain;
  },
  get maxActions() { return Number(val('QA_MAX_ACTIONS', '150')); },
  get adminEmail() { return need('QA_ADMIN_EMAIL'); },
  get adminPassword() { return need('QA_ADMIN_PASSWORD'); },
  get seedPassword() { return need('QA_SEED_PASSWORD'); },
  get mailbox() { return need('QA_MAILBOX'); },
  get resendKey() { return need('RESEND_API_KEY'); },
  get mail() { return { provider: PROFILES[active].mail, mailpitUrl: val('QA_MAILPIT_URL', PROFILES[active].mailpitUrl) }; },
  db: {
    get host() { return val('QA_DB_HOST', '127.0.0.1'); },
    get port() { return Number(val('QA_DB_PORT', String(PROFILES[active].dbPort))); },
    get database() { return val('QA_DB_NAME', PROFILES[active].dbName); },
    get user() { return val('QA_DB_USER', 'qa_readonly'); },
    get password() { return need('QA_DB_PASSWORD'); },
  },
  redis: {
    get host() { return val('QA_REDIS_HOST', '127.0.0.1'); },
    get port() { return Number(val('QA_REDIS_PORT', String(PROFILES[active].redisPort))); },
    // Staging/dev: compte « admin » du chart. Local: Redis sans authentification (ni compte ni mot de passe).
    get username() { return PROFILES[active].redisAuth ? val('QA_REDIS_USERNAME', 'admin') : undefined; },
    get password() { return PROFILES[active].redisAuth ? need('QA_REDIS_PASSWORD') : undefined; },
  },
};

export const frontUrl = (name) => `https://${name}.${cfg.domain}`;

/**
 * Dossier des dépôts Mairie360 (Fronts/, BFFs/, APIs/) pour vérifier un bug dans le code APRÈS la session:
 * QA_SOURCE_DIR, sinon le checkout EIP qui contient ce dépôt (../..). null s'il n'y a pas de code lisible.
 */
export function sourceDir() {
  const dir = val('QA_SOURCE_DIR', path.resolve(ROOT, '..', '..'));
  return ['Fronts', 'BFFs', 'APIs'].some((d) => existsSync(path.join(dir, d))) ? dir : null;
}

/**
 * Hôte vers lequel une réponse redirige, s'il diffère de celui du front interrogé (null sinon). Un front qui renvoie
 * vers un autre hôte n'est plus servi là: c'est un ancien front, ou un déploiement qui ne correspond pas au profil.
 */
export function foreignRedirect(requestUrl, status, location) {
  if (status < 300 || status >= 400 || !location) return null;
  const target = new URL(location, requestUrl).host;
  return target === new URL(requestUrl).host ? null : target;
}

/** Alias de la boîte de test: vous+<tag>@domaine. */
export function mailboxAlias(tag) {
  const [local, host] = cfg.mailbox.split('@');
  return `${local}+${tag.toLowerCase().replace(/[^a-z0-9-]+/g, '-')}@${host}`;
}
