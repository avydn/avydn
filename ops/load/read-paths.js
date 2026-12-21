// Read-path baseline: health, auth-guarded plans, authenticated conversation list/quota.
// Run against a local or staging API, e.g.:
//   BASE_URL=http://127.0.0.1:3001/api/v1 k6 run ops/load/read-paths.js
// Under same-IP load the per-IP throttler answers 429, which k6's generic
// http_req_failed counts as failed; the always-on gate here is http_5xx.
// Opt into the strict generic threshold for the clean 1-VU baseline:
//   VUS=1 DURATION=20s SLEEP=1 STRICT_HTTP_FAILED=1 k6 run ops/load/read-paths.js
import http from 'k6/http';
import { check, sleep } from 'k6';
import { Rate } from 'k6/metrics';

const BASE = (__ENV.BASE_URL || 'http://127.0.0.1:3001/api/v1').replace(/\/$/, '');
const ORIGIN = BASE.replace(/\/api\/v1$/, '');

const serverErrors = new Rate('http_5xx');

const thresholds = {
  // Real failures only: 5xx responses and network errors (status 0).
  http_5xx: ['rate<0.01'],
  http_req_duration: ['p(95)<2000'],
};
if (__ENV.STRICT_HTTP_FAILED === '1') {
  // Clean baseline: nothing may fail, including 429s.
  thresholds.http_req_failed = ['rate<0.01'];
}

export const options = {
  // Tunable for baseline vs limiter-saturation runs, e.g.
  // VUS=1 DURATION=20s SLEEP=1 k6 run ops/load/read-paths.js
  vus: Number(__ENV.VUS || 10),
  duration: __ENV.DURATION || '30s',
  thresholds,
};

const SLEEP_SECONDS = Number(__ENV.SLEEP || 0.2);

function trackRealFailure(res) {
  serverErrors.add(res.status === 0 || res.status >= 500);
  return res;
}

function get(url, params) {
  return trackRealFailure(http.get(url, params));
}

export function setup() {
  const email = `k6-${Date.now()}@loadtest.local`;
  const res = trackRealFailure(http.post(
    `${BASE}/auth/register`,
    JSON.stringify({
      email,
      password: 'load-test-pass-123',
      fullName: 'k6 baseline',
      role: 'student',
      acceptedTerms: true,
      parentalConsent: true,
    }),
    { headers: { 'Content-Type': 'application/json' } },
  ));
  check(res, { 'setup register ok': (r) => r.status === 200 || r.status === 201 });
  return { token: res.json('accessToken') };
}

export default function (data) {
  const auth = { Authorization: `Bearer ${data.token}` };

  const health = get(`${ORIGIN}/health`);
  check(health, { 'GET /health 200': (r) => r.status === 200 });

  // Note: BillingController is class-guarded, so even the public plan list needs auth.
  const plans = get(`${BASE}/billing/plans`, { headers: auth });
  check(plans, { 'GET /billing/plans 200': (r) => r.status === 200 });

  const conversations = get(`${BASE}/conversations`, { headers: auth });
  check(conversations, {
    'GET /conversations 200': (r) => r.status === 200,
    'conversations returns an array': (r) => Array.isArray(r.json()),
  });

  const quota = get(`${BASE}/conversations/quota`, { headers: auth });
  check(quota, { 'GET /conversations/quota 200': (r) => r.status === 200 });

  sleep(SLEEP_SECONDS);
}
