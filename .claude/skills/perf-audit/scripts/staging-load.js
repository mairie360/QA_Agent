// k6 ramp-and-stop load test against a real environment (staging by domain, but the script takes
// any base URL — never hardcode an environment here). Read by perf-audit/SKILL.md, step 3bis.
//
// Goal: find the request rate at which the environment starts to degrade, WITHOUT pushing it all
// the way to an outage. Unlike APIs/Mairie360_API/k6 (which runs on a local stack with a
// self-signed admin JWT and a seeded volume table), this logs in for real through the public
// Login front, so it only ever has the rights a real account has, and it ramps slowly with
// `abortOnFail` thresholds so k6 itself stops the whole run the moment the service degrades —
// that stop IS the finding (the breaking point), not a step on the way to a bigger one.
//
// Env:
//   LOGIN_BASE   e.g. https://login.staging.mairie360-eip.fr   (required)
//   APP_BASE     e.g. https://app.staging.mairie360-eip.fr     (required)
//   LOAD_EMAIL, LOAD_PASSWORD   a normal test account (not necessarily admin) — never a real
//                               municipality's account. Routes hit are read-only.
//   MAX_VUS      ramp ceiling (default 40 — small on purpose: this finds the knee of the curve,
//                it does not need to reach the ceiling to be useful; raise it only if the run
//                finishes `normal_completion` well under it)
//
// Run with the wrapper (`staging-load.sh`), which checks for the explicit opt-in first.
import http from 'k6/http';
import { check, sleep } from 'k6';

const LOGIN_BASE = (__ENV.LOGIN_BASE || '').replace(/\/+$/, '');
const APP_BASE = (__ENV.APP_BASE || '').replace(/\/+$/, '');
const EMAIL = __ENV.LOAD_EMAIL;
const PASSWORD = __ENV.LOAD_PASSWORD;
const MAX_VUS = Number(__ENV.MAX_VUS || 40);

if (!LOGIN_BASE || !APP_BASE) throw new Error('LOGIN_BASE and APP_BASE are required.');
if (!EMAIL || !PASSWORD) throw new Error('LOAD_EMAIL and LOAD_PASSWORD are required: a real test account, never forged.');

// Read-only screens only: never a create/update/delete route. One request per iteration, picked
// in turn, so no single route takes the whole load.
const PAGES = ['/', '/projets', '/calendrier', '/messagerie', '/e-learning', '/parametres'];

// Reference budget (p95, ms) on a healthy instance; past this the run is already degraded, so the
// threshold aborts close to that rather than letting latency climb into the tens of seconds.
const P95_BUDGET_MS = 1500;

export const options = {
  // Ramp slowly: each stage doubles roughly every 2 minutes, so the report can point at the exact
  // stage where things turned, not just "somewhere between 1 and 40 VUs".
  stages: [
    { duration: '1m', target: 5 },
    { duration: '2m', target: 10 },
    { duration: '2m', target: 20 },
    { duration: '2m', target: MAX_VUS },
    { duration: '1m', target: MAX_VUS }, // hold at the ceiling only if nothing has tripped yet
  ],
  thresholds: {
    // abortOnFail: the first time either condition holds over a 10s window, k6 stops the WHOLE
    // run immediately — this is the safety rail that replaces "push to a real outage".
    http_req_failed: [{ threshold: 'rate<0.05', abortOnFail: true, delayAbortEval: '10s' }],
    'http_req_duration{expected_response:true}': [
      { threshold: `p(95)<${P95_BUDGET_MS}`, abortOnFail: true, delayAbortEval: '10s' },
    ],
  },
  // Never let a single VU hang indefinitely on a dying service and distort the stage timing.
  httpReqTimeout: '15s',
};

let cookie;

export function setup() {
  const res = http.post(
    `${LOGIN_BASE}/api/auth/login`,
    JSON.stringify({ email: EMAIL, password: PASSWORD }),
    { headers: { 'Content-Type': 'application/json' } },
  );
  if (res.status !== 200 && res.status !== 204) {
    throw new Error(`Login failed (status ${res.status}): check LOAD_EMAIL/LOAD_PASSWORD and that the account is not mid-forced-password-change.`);
  }
  const setCookie = res.headers['Set-Cookie'] || res.cookies?.accessToken?.[0]?.value;
  if (!setCookie) throw new Error('No session cookie received from login.');
  return { cookie: typeof setCookie === 'string' ? setCookie.split(';')[0] : `accessToken=${setCookie}` };
}

export default function (data) {
  const page = PAGES[__ITER % PAGES.length];
  const res = http.get(`${APP_BASE}${page}`, { headers: { Cookie: data.cookie }, tags: { page } });
  check(res, { [`${page} answers`]: (r) => r.status > 0 });
  sleep(1); // one request per VU per second: this measures request rate, not raw connection flood
}

export function teardown() {
  // No server-side cleanup needed: this made no write. Reported in the run summary instead.
}
