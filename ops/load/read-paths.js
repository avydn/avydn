// Read-path baseline: health, auth-guarded plans, authenticated conversation list/quota.
// Run against a local or staging API, e.g.:
//   BASE_URL=http://127.0.0.1:3001/api/v1 k6 run ops/load/read-paths.js
// Thresholds are deliberately loose: this is a measurement baseline, not a gate.
import http from 'k6/http';
import { check, sleep } from 'k6';

const BASE = (__ENV.BASE_URL || 'http://127.0.0.1:3001/api/v1').replace(/\/$/, '');
const ORIGIN = BASE.replace(/\/api\/v1$/, '');

export const options = {
  // Tunable for baseline vs limiter-saturation runs, e.g.
  // VUS=1 DURATION=20s SLEEP=1 k6 run ops/load/read-paths.js
  vus: Number(__ENV.VUS || 10),
  duration: __ENV.DURATION || '30s',
  thresholds: {
    http_req_failed: ['rate<0.5'],
    http_req_duration: ['p(95)<2000'],
  },
};

const SLEEP_SECONDS = Number(__ENV.SLEEP || 0.2);

export function setup() {
  const email = `k6-${Date.now()}@loadtest.local`;
  const res = http.post(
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
  );
  check(res, { 'setup register ok': (r) => r.status === 200 || r.status === 201 });
  return { token: res.json('accessToken') };
}

export default function (data) {
  const auth = { Authorization: `Bearer ${data.token}` };

  const health = http.get(`${ORIGIN}/health`);
  check(health, { 'GET /health 200': (r) => r.status === 200 });

  // Note: BillingController is class-guarded, so even the public plan list needs auth.
  const plans = http.get(`${BASE}/billing/plans`, { headers: auth });
  check(plans, { 'GET /billing/plans 200': (r) => r.status === 200 });

  const conversations = http.get(`${BASE}/conversations`, { headers: auth });
  check(conversations, {
    'GET /conversations 200': (r) => r.status === 200,
    'conversations returns an array': (r) => Array.isArray(r.json()),
  });

  const quota = http.get(`${BASE}/conversations/quota`, { headers: auth });
  check(quota, { 'GET /conversations/quota 200': (r) => r.status === 200 });

  sleep(SLEEP_SECONDS);
}
